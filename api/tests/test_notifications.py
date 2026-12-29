import pytest

from accounts import services
from accounts.models import User
from notifications import services as alerts
from notifications.models import Notification
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def post(client, auth, url, body):
    return client.post(f"/api/v1/{url}", body, content_type="application/json", **auth)


def test_each_person_reads_and_marks_only_their_own_alerts(client):
    first, second = headers(), headers("Secretary")
    one, two = User.objects.order_by("date_joined") if hasattr(User, "date_joined") else User.objects.all()[:2]
    alerts.emit([one, two], "song", "s1", "Gloria")
    alerts.emit([one, two], "song", "s1", "Gloria")  # The same event is announced once.
    assert Notification.objects.count() == 2
    assert client.get("/api/v1/notifications").status_code == 401
    mine = client.get("/api/v1/notifications", **first).json()
    assert len(mine) == 1 and mine[0]["read"] is False
    post(client, second, "notifications/read", {"ids": [mine[0]["id"]]})
    assert client.get("/api/v1/notifications", **first).json()[0]["read"] is False
    post(client, first, "notifications/read", {"ids": [mine[0]["id"]]})
    assert client.get("/api/v1/notifications", **first).json()[0]["read"] is True


def test_old_and_surplus_alerts_are_removed(client):
    user = services.register("Retention Essai", "482915")
    for number in range(alerts.KEEP_PER_USER + 5):
        alerts.emit([user], "song", number)
    assert Notification.objects.filter(user=user).count() == alerts.KEEP_PER_USER


def test_messages_reach_the_chosen_voice_and_raise_an_alert(client):
    secretary, soprano, bass = headers("Secretary"), headers(), headers("Treasurer")
    for account, voice in zip(User.objects.exclude(groups__name="Secretary"), ("soprano", "bass")):
        account.status = User.Status.ACTIVE
        account.save()
        member = services.ensure_member(account)
        member.voice = "soprano" if account.groups.count() == 0 else "bass"
        member.save()
    assert post(client, secretary, "announcements", {"body": "Sopranos", "audience": "soprano"}).status_code == 201
    assert post(client, secretary, "announcements", {"body": "x", "audience": "nobody"}).status_code == 400
    bodies = lambda auth: [m["body"] for m in client.get("/api/v1/library", **auth).json()["announcements"]]
    assert bodies(soprano) == ["Sopranos"] and bodies(bass) == [] and bodies(secretary) == ["Sopranos"]
    assert [n["kind"] for n in client.get("/api/v1/notifications", **soprano).json()] == ["message"]
    assert client.get("/api/v1/notifications", **bass).json() == []
