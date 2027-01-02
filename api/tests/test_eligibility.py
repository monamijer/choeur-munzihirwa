import re
from datetime import date, datetime, time, timedelta

import pytest
from django.utils import timezone

from attendance.eligibility import eligibility, next_mass_day
from attendance.models import Attendance, Rehearsal, Schedule
from attendance.schedule import LOCAL
from cash import services as cash
from members.models import Member
from notifications.models import Notification
from tests.test_attendance import mark, rehearsal, send
from tests.test_cash import payment, post
from tests.test_members import headers

pytestmark = pytest.mark.django_db

# Sunday 10 January 2027: the week that counts runs from Sunday the 3rd to Saturday the 9th
TODAY = date(2027, 1, 6)


def held(day, hour=15):
    start = datetime.combine(day, time(hour), LOCAL)
    return Rehearsal.objects.create(starts_at=start, ends_at=start + timedelta(hours=2))


def mark_as(event, member, status):
    return Attendance.objects.create(rehearsal=event, member=member, status=status, captured_at=timezone.now())


def test_the_coming_sunday_is_today_when_today_is_a_sunday():
    assert next_mass_day(date(2027, 1, 6)) == date(2027, 1, 10)
    assert next_mass_day(date(2027, 1, 10)) == date(2027, 1, 10)
    assert next_mass_day(date(2027, 1, 9)) == date(2027, 1, 10)


def test_only_present_and_late_count_and_only_inside_the_week():
    member = Member.objects.create(full_name="Ange Mushi")
    week = [held(date(2027, 1, day)) for day in (4, 5, 6, 7, 8)]
    before, after = held(date(2027, 1, 2)), held(date(2027, 1, 11))
    for event, status in zip(week, ["present", "late", "absent", "excused", "present"]):
        mark_as(event, member, status)
    mark_as(before, member, "present")
    mark_as(after, member, "present")
    assert eligibility(member, TODAY)["attended"] == 3


def test_the_threshold_decides():
    member = Member.objects.create(full_name="Ange Mushi")
    week = [held(date(2027, 1, day)) for day in (4, 5, 6, 7)]
    for event in week[:2]:
        mark_as(event, member, "present")
    assert eligibility(member, TODAY)["eligible"] is False
    mark_as(week[2], member, "late")
    result = eligibility(member, TODAY)
    assert (result["attended"], result["required"], result["eligible"]) == (3, 3, True)


def test_a_short_week_never_asks_for_more_than_was_held():
    member = Member.objects.create(full_name="Ange Mushi")
    first, second = held(date(2027, 1, 5)), held(date(2027, 1, 7))
    mark_as(first, member, "present")
    mark_as(second, member, "present")
    result = eligibility(member, TODAY)
    assert (result["required"], result["eligible"]) == (2, True)


def test_the_administrator_can_raise_the_threshold():
    Schedule.objects.create(min_rolls=5)
    member = Member.objects.create(full_name="Ange Mushi")
    week = [held(date(2027, 1, day)) for day in (4, 5, 6, 7, 8)]
    for event in week[:4]:
        mark_as(event, member, "present")
    assert eligibility(member, TODAY)["eligible"] is False
    mark_as(week[4], member, "present")
    assert eligibility(member, TODAY)["eligible"] is True


def test_dues_only_count_when_the_administrator_asks(client, monkeypatch):
    monkeypatch.setattr(cash, "today", lambda: date(2027, 6, 10))
    member = Member.objects.create(full_name="Ange Mushi", joined_on=date(2027, 1, 1))
    for day in (4, 5, 6):
        mark_as(held(date(2027, 1, day)), member, "present")
    assert eligibility(member, TODAY)["dues_ok"] is None
    Schedule.objects.create(require_dues=True)
    behind = eligibility(member, TODAY)
    assert (behind["dues_ok"], behind["eligible"]) == (False, False)
    assert post(client, headers("Treasurer"), "cash/entries", payment(member, 100000)).status_code == 201
    paid = eligibility(member, TODAY)
    assert (paid["dues_ok"], paid["eligible"]) == (True, True)


def test_a_member_reads_only_her_own_standing(client):
    auth = headers()
    assert client.get("/api/v1/me/eligibility", **auth).status_code == 404
    from accounts.models import User
    user = User.objects.get()
    Member.objects.create(full_name="Ange Mushi", user=user)
    body = client.get("/api/v1/me/eligibility", **auth).json()
    assert set(body) == {"mass_day", "attended", "required", "dues_ok", "eligible"}


def test_a_missed_rehearsal_tells_the_member_where_she_stands(client):
    from accounts.models import User
    auth = headers("Discipline officer")
    user = User.objects.get()
    member = Member.objects.create(full_name="Ange Mushi", user=user)
    event = rehearsal()
    assert send(client, auth, rehearsals=[event], marks=[mark(event, member, "absent")]).status_code == 200
    alert = Notification.objects.get(user=user, kind="roll_goal")
    assert re.fullmatch(r"\d+/\d+", alert.detail)


def test_only_the_administrator_sets_the_threshold_within_bounds(client):
    body = {"weekdays": [2], "starts": "15:00", "hours": 2, "place": "", "reminder_minutes": 30, "min_rolls": 4, "require_dues": True}
    assert client.post("/api/v1/schedule", body, content_type="application/json", **headers("Secretary")).status_code == 403
    admin = headers("Administrator")
    saved = client.post("/api/v1/schedule", body, content_type="application/json", **admin).json()
    assert (saved["min_rolls"], saved["require_dues"]) == (4, True)
    for bad in (0, 8):
        assert client.post("/api/v1/schedule", {**body, "min_rolls": bad}, content_type="application/json", **admin).status_code == 400
