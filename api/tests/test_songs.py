from datetime import timedelta

import pytest
from django.utils import timezone

from attendance.models import Rehearsal
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def post(client, auth, path, body):
    return client.post(f"/api/v1/{path}", body, content_type="application/json", **auth)


def test_choir_master_builds_the_programme_and_members_read_it(client):
    master, member = headers("Choir master"), headers()
    start = timezone.now() + timedelta(days=1)
    rehearsal = Rehearsal.objects.create(starts_at=start, ends_at=start + timedelta(hours=2))
    song = post(client, master, "songs", {"title": "Test hymn", "mass_part": "entrance"}).json()
    assert post(client, master, "programme", {"rehearsal": str(rehearsal.id), "songs": [song["id"]]}).status_code == 204
    library = client.get("/api/v1/library", **member).json()
    assert library["rehearsals"][0]["songs"] == [song["id"]]
    assert library["songs"][0]["title"] == "Test hymn"


def test_members_cannot_edit_and_visitors_cannot_read(client):
    assert post(client, headers(), "songs", {"title": "No"}).status_code == 403
    assert client.get("/api/v1/library").status_code == 401


def test_only_youtube_video_links_are_kept_in_one_form(client):
    master = headers("Choir master")
    body = {"title": "With video", "video_url": "https://youtu.be/abcdefghijk?si=tracking"}
    assert post(client, master, "songs", body).json()["video_url"] == "https://www.youtube.com/watch?v=abcdefghijk"
    for link in ("https://example.com/watch?v=abcdefghijk", "javascript:alert(1)", "https://youtube.com/@channel"):
        assert post(client, master, "songs", {"title": "Bad", "video_url": link}).status_code == 400


def test_a_score_needs_a_secure_link_and_a_licence(client):
    master = headers("Choir master")
    link = "https://example.org/score.pdf"
    assert post(client, master, "songs", {"title": "A", "score_url": link}).status_code == 400
    body = {"title": "B", "score_url": "http://example.org/x.pdf", "score_licence": "public_domain"}
    assert post(client, master, "songs", body).status_code == 400
    body = {"title": "C", "score_url": link, "score_licence": "public_domain"}
    assert post(client, master, "songs", body).json()["score_url"] == link
