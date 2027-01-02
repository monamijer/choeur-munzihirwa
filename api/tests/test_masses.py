from datetime import date, timedelta

import pytest
from django.db import IntegrityError

from accounts.models import AuditLog, User
from attendance.models import SungMass
from cash import services as cash
from tests.test_members import headers

pytestmark = pytest.mark.django_db

SUNDAY = "2026-12-27"


def record(client, auth, day=SUNDAY, mass=1):
    return client.post("/api/v1/masses", {"date": day, "mass": mass}, content_type="application/json", **auth)


def test_the_administrator_records_a_mass_and_everyone_on_the_staff_reads_it(client):
    admin = headers("Administrator")
    assert record(client, admin, mass=2).status_code == 201
    for role in ("Secretary", "Parent", "Discipline officer"):
        rows = client.get("/api/v1/masses", **headers(role)).json()
        assert [(r["date"], r["mass"]) for r in rows] == [(SUNDAY, 2)]
    assert client.get("/api/v1/masses", **headers()).status_code == 403


def test_nobody_else_writes(client):
    for role in ("Secretary", "Discipline officer", "President", "Parent", "Treasurer", None):
        assert record(client, headers(role)).status_code == 403
    assert not SungMass.objects.exists()


def test_the_three_masses_of_one_sunday_are_three_records_but_never_twice_the_same(client):
    admin = headers("Administrator")
    assert [record(client, admin, mass=n).status_code for n in (1, 2, 3)] == [201, 201, 201]
    assert record(client, admin, mass=2).status_code == 409
    assert record(client, admin, mass=4).status_code == 400
    assert SungMass.objects.count() == 3


def test_only_a_sunday_that_has_come_can_be_recorded(client):
    admin = headers("Administrator")
    today = cash.today()
    weekday = record(client, admin, "2026-12-28")
    assert weekday.status_code == 400 and weekday.json()["date"] == ["not_sunday"]
    coming = today + timedelta(days=7 + (6 - today.weekday()) % 7)
    future = record(client, admin, coming.isoformat())
    assert future.status_code == 400 and future.json()["date"] == ["future_date"]


def test_the_database_itself_refuses_a_fourth_mass():
    user = User.objects.create(username="x", full_name="X")
    with pytest.raises(IntegrityError):
        SungMass.objects.create(date=date(2026, 12, 27), mass=4, recorded_by=user)


def test_recording_and_removing_are_logged(client):
    admin = headers("Administrator")
    created = record(client, admin).json()
    assert AuditLog.objects.filter(action="mass.recorded", target=f"{SUNDAY}:1").count() == 1
    assert client.delete(f"/api/v1/masses/{created['id']}", **headers("Secretary")).status_code == 403
    assert client.delete(f"/api/v1/masses/{created['id']}", **admin).status_code == 204
    assert client.delete(f"/api/v1/masses/{created['id']}", **admin).status_code == 404
    assert AuditLog.objects.filter(action="mass.removed", target=f"{SUNDAY}:1").count() == 1
