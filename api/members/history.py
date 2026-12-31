"""The choir's written memory: stories and photos, edited by the administrator, read by every member."""
import base64
import binascii

from django.utils.dateparse import parse_date
from rest_framework.decorators import api_view
from rest_framework.response import Response

from accounts.models import AuditLog

from .models import HistoryItem
from .permissions import allowed

PREFIX = "data:image/jpeg;base64,"
PHOTO_LIMIT, BODY_LIMIT, ITEM_LIMIT, CAROUSEL_LIMIT = 220_000, 5000, 100, 8
PAGE_SIZE = 5  # Photos travel with their story, so a page stays near 1 MB at most.


def strip_metadata(jpeg):
    """Keep the picture only: APP1-APP15 (EXIF, GPS, XMP), comments and trailing bytes are dropped."""
    if not jpeg.startswith(b"\xff\xd8"):
        raise ValueError("not a JPEG")
    kept, position = [b"\xff\xd8"], 2
    while position + 4 <= len(jpeg) and jpeg[position] == 0xFF:
        marker = jpeg[position + 1]
        end = position + 2 + int.from_bytes(jpeg[position + 2:position + 4], "big")
        if marker == 0xDA:  # Start of the picture data: copy up to the end-of-image marker.
            last = jpeg.find(b"\xff\xd9", end)
            if last < 0:
                break
            return b"".join(kept) + jpeg[position:last + 2]
        if not (0xE1 <= marker <= 0xEF or marker == 0xFE):
            kept.append(jpeg[position:end])
        position = end
    raise ValueError("damaged JPEG")


def clean_photo(value):
    if not isinstance(value, str) or not value.startswith(PREFIX) or len(value) > PHOTO_LIMIT:
        raise ValueError("photo")
    try:
        data = base64.b64decode(value[len(PREFIX):], validate=True)
    except binascii.Error as error:
        raise ValueError("photo") from error
    return PREFIX + base64.b64encode(strip_metadata(data)).decode()


def card(item):
    return {"id": item.pk, "title": item.title, "body": item.body, "happened_on": item.happened_on,
            "photo": item.photo, "in_carousel": item.in_carousel}


def apply(item, data):
    """Copy the accepted fields onto the item. Returns an error code, or None."""
    title = str(data.get("title", item.title)).strip()
    body = str(data.get("body", item.body)).strip()
    if not title or len(title) > 120:
        return "invalid_title"
    if len(body) > BODY_LIMIT:
        return "too_long"
    item.title, item.body = title, body
    if "happened_on" in data:
        raw = data["happened_on"]
        try:
            item.happened_on = parse_date(str(raw)) if raw else None
        except ValueError:
            return "invalid_date"
        if raw and item.happened_on is None:
            return "invalid_date"
    if "photo" in data:
        if not data["photo"]:
            item.photo = ""
        else:
            try:
                item.photo = clean_photo(data["photo"])
            except ValueError:
                return "invalid_photo"
    item.in_carousel = bool(data.get("in_carousel", item.in_carousel)) and bool(item.photo)
    return None


def save(request, item, data, action, status):
    error = apply(item, data)
    if error:
        return Response({"code": error}, status=400)
    item.save()
    AuditLog.objects.create(actor=request.user, action=action, target=str(item.pk))
    return Response(card(item), status=status)


def forbidden(request):
    return "history.write" not in allowed(request.user)


@api_view(["GET", "POST"])
def entries(request):
    if request.method == "POST":
        if forbidden(request):
            return Response({"code": "forbidden"}, status=403)
        if HistoryItem.objects.count() >= ITEM_LIMIT:
            return Response({"code": "history_full"}, status=400)
        return save(request, HistoryItem(created_by=request.user), request.data, "history.added", 201)
    items = HistoryItem.objects.all()
    if request.query_params.get("carousel"):
        items = items.filter(in_carousel=True)[:CAROUSEL_LIMIT]
    else:
        offset = request.query_params.get("offset", "")
        start = int(offset) if offset.isdigit() else 0
        items = items[start:start + PAGE_SIZE]
    return Response([card(item) for item in items])


@api_view(["PATCH", "DELETE"])
def entry(request, item_id):
    if forbidden(request):
        return Response({"code": "forbidden"}, status=403)
    item = HistoryItem.objects.filter(pk=item_id).first()
    if item is None:
        return Response({"code": "not_found"}, status=404)
    if request.method == "DELETE":
        AuditLog.objects.create(actor=request.user, action="history.removed", target=str(item.pk))
        item.delete()
        return Response(status=204)
    return save(request, item, request.data, "history.changed", 200)
