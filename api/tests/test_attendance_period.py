from datetime import datetime, timedelta
from io import BytesIO

import pytest
from openpyxl import load_workbook

from attendance.models import Attendance, Rehearsal
from cash import services
from members.models import Member
from tests.test_members import headers

pytestmark = pytest.mark.django_db

ZONE = services.ZoneInfo("Africa/Lubumbashi")


def rehearse(day, status, member):
    """One rehearsal at 16:00 local time on the given day, with one mark."""
    starts = datetime(day.year, day.month, day.day, 16, tzinfo=ZONE)
    rehearsal = Rehearsal.objects.create(starts_at=starts, ends_at=starts + timedelta(hours=2))
    Attendance.objects.create(rehearsal=rehearsal, member=member, status=status, captured_at=starts)


def report(client, query="", **auth):
    return client.get(f"/api/v1/reports/attendance{query}", **auth)


def test_default_is_the_year_so_far_and_month_is_narrower(client, monkeypatch):
    monkeypatch.setattr(services, "today", lambda: datetime(2027, 3, 10).date())
    member = Member.objects.create(full_name="Ada")
    rehearse(datetime(2027, 1, 5).date(), "present", member)
    rehearse(datetime(2027, 3, 2).date(), "absent", member)
    auth = headers("Choir master")
    year = report(client, **auth).json()
    assert (year["from"], year["to"], year["rehearsals"]) == ("2027-01-01", "2027-03-10", 2)
    assert year["members"][0]["rate"] == 50
    month = report(client, "?period=month", **auth).json()
    assert (month["from"], month["to"], month["rehearsals"]) == ("2027-03-01", "2027-03-10", 1)
    assert month["members"][0]["rate"] == 0


def test_past_year_covers_it_whole_and_the_years_are_listed(client, monkeypatch):
    monkeypatch.setattr(services, "today", lambda: datetime(2028, 2, 1).date())
    member = Member.objects.create(full_name="Ada")
    rehearse(datetime(2027, 12, 31).date(), "present", member)
    rehearse(datetime(2028, 1, 3).date(), "absent", member)
    data = report(client, "?period=year&year=2027", **headers("Choir master")).json()
    assert (data["from"], data["to"], data["year"], data["years"]) == ("2027-01-01", "2027-12-31", 2027, [2027, 2028])
    assert (data["rehearsals"], data["members"][0]["rate"]) == (1, 100)


def test_day_limits_follow_local_time(client, monkeypatch):
    monkeypatch.setattr(services, "today", lambda: datetime(2027, 3, 31).date())
    member = Member.objects.create(full_name="Ada")
    # 23:30 local on 28 February is already 1 March in another zone, it must stay in February
    late = datetime(2027, 2, 28, 23, 30, tzinfo=ZONE)
    rehearsal = Rehearsal.objects.create(starts_at=late, ends_at=late + timedelta(hours=1))
    Attendance.objects.create(rehearsal=rehearsal, member=member, status="present", captured_at=late)
    data = report(client, "?period=month", **headers("Choir master")).json()
    assert data["rehearsals"] == 0


@pytest.mark.parametrize("query", ["?period=week", "?year=2026", "?year=2099", "?year=abc", "?period=year&year=2027.5"])
def test_invalid_periods_are_refused(client, monkeypatch, query):
    monkeypatch.setattr(services, "today", lambda: datetime(2027, 3, 10).date())
    auth = headers("Choir master")
    assert report(client, query, **auth).status_code == 400
    assert client.get(f"/api/v1/reports/attendance.xlsx{query}", **auth).status_code == 400


def test_excel_follows_the_same_period(client, monkeypatch):
    monkeypatch.setattr(services, "today", lambda: datetime(2027, 3, 10).date())
    member = Member.objects.create(full_name="Ada")
    rehearse(datetime(2027, 1, 5).date(), "present", member)
    rehearse(datetime(2027, 3, 2).date(), "present", member)
    auth = headers("Choir master")
    year = load_workbook(BytesIO(client.get("/api/v1/reports/attendance.xlsx", **auth).content))["Présences"]
    month = load_workbook(BytesIO(client.get("/api/v1/reports/attendance.xlsx?period=month", **auth).content))["Présences"]
    assert (year.max_column, month.max_column) == (8, 7)


def test_every_reader_role_gets_the_report_and_others_do_not(client):
    for role in ("Administrator", "President", "Secretary", "Choir master", "Discipline officer", "Parent"):
        assert report(client, "?period=month", **headers(role)).status_code == 200, role
    assert report(client, **headers("Treasurer")).status_code == 403
    assert report(client, "?period=month", **headers()).status_code == 403
