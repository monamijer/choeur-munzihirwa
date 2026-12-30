import pytest

from feedback import views
from feedback.models import Feedback
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def send(client, auth, body):
    return client.post("/api/v1/feedback", {"body": body}, content_type="application/json", **auth)


def test_members_write_and_only_the_administrator_reads_or_deletes(client):
    admin, member = headers("Administrator"), headers()
    assert send(client, {}, "Anonymous").status_code == 401
    assert send(client, member, "x" * 501).status_code == 400
    assert send(client, member, "Bigger letters please").status_code == 201
    assert client.get("/api/v1/feedback", **member).status_code == 403
    item = client.get("/api/v1/feedback", **admin).json()[0]
    assert item["body"] == "Bigger letters please" and item["author"]
    assert [n["kind"] for n in client.get("/api/v1/notifications", **admin).json()] == ["feedback"]
    url = f"/api/v1/feedback/{item['id']}"
    assert client.delete(url, **member).status_code == 403
    assert client.delete(url, **admin).status_code == 204
    assert not Feedback.objects.exists()


def test_one_person_cannot_fill_the_server(client):
    member = headers()
    for number in range(views.PER_DAY):
        assert send(client, member, f"Idea {number}").status_code == 201
    assert send(client, member, "One too many").status_code == 429
