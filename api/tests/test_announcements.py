import pytest

from accounts.models import User
from accounts import services
from members.models import Member
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def post(client, auth, path, body=None):
    return client.post(f"/api/v1/{path}", body or {}, content_type="application/json", **auth)


def test_only_allowed_roles_publish_and_everyone_reads(client):
    member = headers()
    assert post(client, member, "announcements", {"body": "No"}).status_code == 403
    assert post(client, headers("Secretary"), "announcements", {"body": "Rehearsal moved"}).status_code == 201
    assert client.get("/api/v1/library", **member).json()["announcements"][0]["body"] == "Rehearsal moved"


def test_approval_links_the_existing_record_without_duplicate(client):
    director = headers("Administrator")
    Member.objects.create(full_name="Grégoire Amani")
    waiting = services.register("grégoire  amani", "482915")
    assert post(client, director, f"accounts/{waiting.id}/approve", {"voice": "alto"}).status_code == 204
    assert Member.objects.get().user == User.objects.get(id=waiting.id)


def test_admin_without_record_creates_it_once(client):
    director = headers("Administrator")
    assert client.get("/api/v1/me/dues", **director).status_code == 404
    for _ in range(2):
        assert post(client, director, "me/member").status_code == 204
    assert Member.objects.count() == 1
    assert client.get("/api/v1/me/dues", **director).status_code == 200
