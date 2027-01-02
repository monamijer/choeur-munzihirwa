from datetime import timedelta

import pytest
from django.utils import timezone

from accounts import services
from accounts.models import AuditLog, User
from attendance.models import Rehearsal
from attendance.schedule import follow_up
from members.models import Member
from members.permissions import allowed
from notifications.models import Notification
from tests.test_attendance import mark, rehearsal, send
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def account(role):
    """Signs in a fresh account with one role and returns its headers and its user."""
    auth = headers(role)
    return auth, User.objects.get(groups__name=role)


def designate(client, admin, user, value=True):
    return client.post(f"/api/v1/accounts/{user.id}/stand-in", {"value": value}, content_type="application/json", **admin)


def test_the_secretary_takes_the_roll_by_her_role(client):
    secretary, _ = account("Secretary")
    event = rehearsal()
    assert send(client, secretary, rehearsals=[event]).status_code == 200


def test_a_president_cannot_take_the_roll_until_designated(client):
    president, user = account("President")
    assert send(client, president).status_code == 403
    assert designate(client, headers("Administrator"), user).status_code == 204
    assert send(client, president).status_code == 200
    assert designate(client, headers("Administrator"), user, False).status_code == 204
    assert send(client, president).status_code == 403


def test_only_the_administrator_designates(client):
    _, user = account("Choir master")
    assert designate(client, headers("Secretary"), user).status_code == 403
    assert designate(client, headers(), user).status_code == 403


def test_an_account_without_a_staff_role_cannot_be_designated(client):
    admin = headers("Administrator")
    _, plain = account("Parent")
    assert designate(client, admin, plain).status_code == 400
    nobody = services.register("Nobody Here", "482915")
    nobody.status = User.Status.ACTIVE
    nobody.save()
    assert designate(client, admin, nobody).status_code == 400


def test_losing_the_staff_role_ends_the_designation(client):
    _, user = account("Choir master")
    designate(client, headers("Administrator"), user)
    user.refresh_from_db()
    assert "attendance.write" in allowed(user)
    services.set_roles(user, [], user)
    user.refresh_from_db()
    assert user.roll_stand_in is False
    assert "attendance.write" not in allowed(user)


def test_a_substitution_is_logged_once_per_rehearsal_and_a_regular_roll_is_not(client):
    officer, _ = account("Discipline officer")
    stand_in, user = account("Treasurer")
    designate(client, headers("Administrator"), user)
    member = Member.objects.create(full_name="Ange Mushi")
    event = rehearsal()
    send(client, officer, rehearsals=[event], marks=[mark(event, member, "present")])
    assert not AuditLog.objects.filter(action="attendance.substitute").exists()
    for status in ("late", "present"):
        send(client, stand_in, marks=[mark(event, member, status, base="present" if status == "late" else "late")])
    logged = AuditLog.objects.filter(action="attendance.substitute")
    assert logged.count() == 1
    assert logged.get().actor == user and logged.get().target == event["id"]


def test_the_designation_itself_is_logged(client):
    _, user = account("Secretary")
    designate(client, headers("Administrator"), user)
    assert AuditLog.objects.filter(action="account.stand_in_changed", target=f"{user.id}:on").count() == 1


def test_the_reminder_reaches_the_designated_stand_in_only():
    designated, other = services.register("Stand In", "482915"), services.register("Other Staff", "482915")
    for user, flag in ((designated, True), (other, False)):
        user.status, user.roll_stand_in = User.Status.ACTIVE, flag
        user.save()
        user.groups.add(services.role_group("President"))
    now = timezone.now()
    Rehearsal.objects.create(starts_at=now + timedelta(minutes=10), ends_at=now + timedelta(hours=2))
    follow_up(now)
    assert Notification.objects.filter(user=designated, kind="roll_call").count() == 1
    assert not Notification.objects.filter(user=other, kind="roll_call").exists()


def test_the_account_list_shows_who_is_designated(client):
    _, user = account("Choir master")
    admin = headers("Administrator")
    designate(client, admin, user)
    rows = {row["id"]: row for row in client.get("/api/v1/accounts", **admin).json()}
    assert rows[str(user.id)]["stand_in"] is True
