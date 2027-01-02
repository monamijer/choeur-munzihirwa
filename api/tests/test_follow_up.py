from datetime import timedelta

import pytest
from django.utils import timezone

from accounts.models import AuditLog, User
from attendance.models import Attendance, Rehearsal, Schedule
from attendance.schedule import follow_up
from members.models import Member
from notifications.models import Notification
from tests.test_attendance import mark, send
from tests.test_members import headers

pytestmark = pytest.mark.django_db

NOW = timezone.now()


def rehearsal_at(start, hours=2):
    return Rehearsal.objects.create(starts_at=start, ends_at=start + timedelta(hours=hours))


def holder(role):
    headers(role)
    return User.objects.get(groups__name=role)


def kinds(user):
    return list(Notification.objects.filter(user=user).values_list("kind", flat=True))


def test_the_roll_reminder_goes_to_those_who_take_the_roll_once():
    officer, administrator, chorister = holder("Discipline officer"), holder("Administrator"), holder("Choir master")
    rehearsal_at(NOW + timedelta(minutes=20))
    follow_up(NOW)
    follow_up(NOW + timedelta(minutes=1))
    assert kinds(officer) == ["roll_call"]
    assert kinds(administrator) == ["roll_call"]
    assert kinds(chorister) == []


def test_no_reminder_before_the_lead_time():
    officer = holder("Discipline officer")
    rehearsal_at(NOW + timedelta(minutes=45))
    follow_up(NOW)
    assert kinds(officer) == []


def test_the_lead_time_is_the_one_the_administrator_chose():
    officer = holder("Discipline officer")
    Schedule.objects.create(reminder_minutes=60)
    rehearsal_at(NOW + timedelta(minutes=45))
    follow_up(NOW)
    assert kinds(officer) == ["roll_call"]


def test_a_roll_never_taken_is_logged_once_after_the_grace_period():
    event = rehearsal_at(NOW - timedelta(hours=4))
    follow_up(NOW)
    follow_up(NOW + timedelta(minutes=5))
    assert AuditLog.objects.filter(action="attendance.missed", target=str(event.pk), actor=None).count() == 1


def test_a_rehearsal_just_over_is_not_called_missed_yet():
    rehearsal_at(NOW - timedelta(hours=2, minutes=30))
    follow_up(NOW)
    assert not AuditLog.objects.filter(action="attendance.missed").exists()


def test_a_roll_taken_after_being_logged_missed_is_logged_with_its_time(client):
    officer = headers("Discipline officer")
    member = Member.objects.create(full_name="Ange Mushi")
    event = rehearsal_at(NOW - timedelta(hours=6))
    follow_up(NOW)
    assert AuditLog.objects.filter(action="attendance.missed").count() == 1
    phone_event = {"id": str(event.id)}
    assert send(client, officer, marks=[mark(phone_event, member, "present")]).status_code == 200
    send(client, officer, marks=[mark(phone_event, member, "present")])
    late = AuditLog.objects.filter(action="attendance.taken_late", target=str(event.pk))
    assert late.count() == 1
    assert late.get().actor is not None


def test_the_number_present_is_announced_once_after_the_rehearsal():
    user = holder("Choir master")
    event = rehearsal_at(NOW - timedelta(hours=3))
    for name, status in [("A", "present"), ("B", "late"), ("C", "absent"), ("D", "excused")]:
        Attendance.objects.create(rehearsal=event, member=Member.objects.create(full_name=name), status=status, captured_at=NOW)
    follow_up(NOW)
    follow_up(NOW + timedelta(minutes=2))
    alert = Notification.objects.get(user=user, kind="presence_count")
    assert alert.detail == "2"


def test_nothing_is_announced_while_the_rehearsal_is_running():
    user = holder("Choir master")
    event = rehearsal_at(NOW - timedelta(hours=1))
    Attendance.objects.create(rehearsal=event, member=Member.objects.create(full_name="A"), status="present", captured_at=NOW)
    follow_up(NOW)
    assert "presence_count" not in kinds(user)


def test_only_the_administrator_sets_the_reminder_time(client):
    body = {"weekdays": [2], "starts": "15:00", "hours": 2, "place": "", "reminder_minutes": 45}
    assert client.post("/api/v1/schedule", body, content_type="application/json", **headers("Secretary")).status_code == 403
    admin = headers("Administrator")
    assert client.post("/api/v1/schedule", body, content_type="application/json", **admin).json()["reminder_minutes"] == 45
    assert client.post("/api/v1/schedule", {**body, "reminder_minutes": 2}, content_type="application/json", **admin).status_code == 400
