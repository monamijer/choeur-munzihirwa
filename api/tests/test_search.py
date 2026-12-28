import pytest
from django.core.cache import cache

from songs import search
from songs.models import ApprovedChannel
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def test_search_is_reserved_cached_and_limited(client, settings, monkeypatch):
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    cache.clear()
    calls = []
    monkeypatch.setattr(search, "fetch", lambda query: calls.append(query) or [])
    url = "/api/v1/library/search?q=gloria"
    assert client.get(url).status_code == 401
    member = headers()
    settings.YOUTUBE_API_KEY = ""
    assert client.get(url, **member).status_code == 503
    settings.YOUTUBE_API_KEY = "test-key"
    for _ in range(2):
        assert client.get(url, **member).status_code == 200
    assert calls == ["gloria chant catholique"]
    for number in range(search.DAILY_LIMIT - 1):
        client.get(f"{url}{number}", **member)
    assert client.get(f"{url}-more", **member).json() == {"code": "search_limit"}


def test_choristers_only_see_approved_channels(client, settings, monkeypatch):
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    settings.YOUTUBE_API_KEY = "test-key"
    cache.clear()
    result = {"title": "Gloria", "channel": "Choir", "channel_id": "UCabc", "video_url": "x"}
    monkeypatch.setattr(search, "fetch", lambda query: [result])
    url, member, master = "/api/v1/library/search?q=gloria", headers(), headers("Choir master")
    assert client.get(url, **member).json() == []
    assert client.get(url, **master).json()[0]["approved"] is False
    body = {"channel_id": "UCabc", "title": "Choir", "approved": True}

    def post(auth):
        return client.post("/api/v1/library/channels", body, content_type="application/json", **auth)

    assert post(member).status_code == 403
    assert post(master).status_code == 204
    assert client.get(url, **member).json()[0]["approved"] is True


def test_saved_videos_are_refreshed_and_channel_names_are_not_kept(client, settings, monkeypatch):
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    settings.YOUTUBE_API_KEY = "test-key"
    cache.clear()
    item = {"id": "abcdefghijk", "snippet": {"title": "Gloria &amp; Credo", "channelTitle": "Choir", "channelId": "UCabc"}}
    monkeypatch.setattr(search, "call", lambda endpoint, params: [item])
    url, member = "/api/v1/library/videos?ids=abcdefghijk", headers()
    assert client.get(url).status_code == 401
    result = client.get(url, **member).json()[0]
    assert result["title"] == "Gloria & Credo" and result["fetched_at"] and result["approved"] is False
    assert client.get("/api/v1/library/videos?ids=bad", **member).status_code == 400
    body = {"channel_id": "UCabc", "title": "Choir", "approved": True}
    client.post("/api/v1/library/channels", body, content_type="application/json", **headers("Choir master"))
    assert ApprovedChannel.objects.get().title == ""
    for _ in range(search.REFRESH_LIMIT):
        response = client.get(url, **member)
    assert response.status_code == 429
