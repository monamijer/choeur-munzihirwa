import base64

import pytest

from members.history import PREFIX
from members.models import HistoryItem
from tests.test_members import headers

pytestmark = pytest.mark.django_db

EXIF = b"\xff\xe1\x00\x0cExif\x00\x00GPS!"
SCAN = b"\xff\xda\x00\x04ab\x11\x22\xff\xd9"
PHOTO = PREFIX + base64.b64encode(b"\xff\xd8\xff\xe0\x00\x04JF" + EXIF + SCAN + b"trailing Exif").decode()


def send(client, method, url, auth, body):
    return getattr(client, method)(url, body, content_type="application/json", **auth)


def test_only_the_administrator_writes_and_every_member_reads(client):
    admin, member, secretary = headers("Administrator"), headers(), headers("Secretary")
    body = {"title": "Fondation", "body": "Texte", "happened_on": "2001-02-03"}
    assert client.get("/api/v1/history").status_code == 401
    assert send(client, "post", "/api/v1/history", secretary, body).status_code == 403
    item = send(client, "post", "/api/v1/history", admin, body).json()
    url = f"/api/v1/history/{item['id']}"
    assert client.get("/api/v1/history", **member).json()[0]["title"] == "Fondation"
    assert send(client, "patch", url, member, {"title": "Autre"}).status_code == 403
    assert send(client, "patch", url, admin, {"title": "Nouveau"}).json()["body"] == "Texte"
    assert client.delete(url, **admin).status_code == 204
    assert not HistoryItem.objects.exists()


def test_photos_need_consent_and_lose_their_metadata(client):
    admin = headers("Administrator")
    body = {"title": "Aube", "photo": PHOTO, "in_carousel": True}
    refused = send(client, "post", "/api/v1/history", admin, body)
    assert refused.json() == {"code": "consent_required"}
    item = send(client, "post", "/api/v1/history", admin, {**body, "consent": True}).json()
    stored = base64.b64decode(item["photo"][len(PREFIX):])
    assert b"Exif" not in stored and stored.endswith(SCAN)
    assert client.get("/api/v1/history?carousel=1", **admin).json()[0]["id"] == item["id"]
    bad = send(client, "post", "/api/v1/history", admin, {"title": "x", "photo": PREFIX + "aGVsbG8=", "consent": True})
    assert bad.json() == {"code": "invalid_photo"}
    wrong = send(client, "post", "/api/v1/history", admin, {"title": "x", "happened_on": "2001-13-40"})
    assert wrong.json() == {"code": "invalid_date"}
