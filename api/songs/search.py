"""Online search for church songs and concerts through the official YouTube Data API.

The free quota allows about 100 searches a day for the whole choir, so answers are cached
and each person is limited. Nothing is downloaded: only titles and links are returned.
"""
import hashlib
import html
import json
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from django.conf import settings
from django.core.cache import cache
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.models import AuditLog
from members.permissions import allowed

from .models import ApprovedChannel
from .views import CanEditSongs

ENDPOINT = "https://www.googleapis.com/youtube/v3/search"
CONTEXT = {"song": "chant catholique", "concert": "concert chorale catholique"}
CACHE_SECONDS = 30 * 86400
DAILY_LIMIT = 10


def fetch(query):
    params = urlencode({
        "key": settings.YOUTUBE_API_KEY, "part": "snippet", "type": "video", "videoCategoryId": "10",
        "safeSearch": "strict", "relevanceLanguage": "fr", "maxResults": 12, "q": query,
    })
    with urlopen(f"{ENDPOINT}?{params}", timeout=10) as response:
        items = json.load(response).get("items", [])
    return [{
        "title": html.unescape(item["snippet"]["title"]),
        "channel": html.unescape(item["snippet"]["channelTitle"]),
        "channel_id": item["snippet"]["channelId"],
        "video_url": f"https://www.youtube.com/watch?v={item['id']['videoId']}",
    } for item in items]


@api_view(["GET"])
def search(request):
    text = " ".join(request.query_params.get("q", "").split())[:80]
    kind = request.query_params.get("kind", "song")
    if len(text) < 3 or kind not in CONTEXT:
        return Response({"code": "short_query"}, status=400)
    if not settings.YOUTUBE_API_KEY:
        return Response({"code": "search_unavailable"}, status=503)
    key = "youtube2:" + hashlib.sha256(f"{kind}|{text.casefold()}".encode()).hexdigest()
    results = cache.get(key)
    if results is None:
        # Only real calls to YouTube count against a person's allowance.
        counter = f"youtube-count:{request.user.pk}:{timezone.localdate()}"
        used = cache.get(counter, 0)
        if used >= DAILY_LIMIT:
            return Response({"code": "search_limit"}, status=429)
        cache.set(counter, used + 1, 86400)
        try:
            results = fetch(f"{text} {CONTEXT[kind]}")
        except (URLError, TimeoutError, ValueError, KeyError):
            return Response({"code": "search_unavailable"}, status=503)
        cache.set(key, results, CACHE_SECONDS)
    approved = set(ApprovedChannel.objects.values_list("channel_id", flat=True))
    results = [{**item, "approved": item["channel_id"] in approved} for item in results]
    if "songs.write" not in allowed(request.user):
        # Choristers never see unreviewed channels.
        results = [item for item in results if item["approved"]]
    return Response(results)


@api_view(["POST"])
@permission_classes([CanEditSongs])
def channels(request):
    """Approve a channel, or withdraw the approval."""
    channel_id = str(request.data.get("channel_id", ""))[:40]
    if not channel_id.startswith("UC"):
        return Response({"code": "invalid_channel"}, status=400)
    if request.data.get("approved"):
        title = str(request.data.get("title", ""))[:120]
        ApprovedChannel.objects.update_or_create(channel_id=channel_id, defaults={"title": title})
    else:
        ApprovedChannel.objects.filter(channel_id=channel_id).delete()
    AuditLog.objects.create(actor=request.user, action="channel.changed", target=channel_id)
    return Response(status=204)
