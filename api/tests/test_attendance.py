import uuid
from datetime import timedelta

import pytest
from django.utils import timezone

from attendance.models import Attendance, Rehearsal
from members.models import Member
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def send(client, auth, rehearsals=(), marks=()):
    body = {"rehearsals": list(rehearsals), "marks": list(marks)}
    return client.post("/api/v1/attendance/sync", body, content_type="application/json", **auth)


def rehearsal(age=timedelta()):
    start = timezone.now() - age
    return {"id": str(uuid.uuid4()), "starts_at": start.isoformat(),
            "ends_at": (start + timedelta(hours=2)).isoformat(), "place": "Church"}


def mark(event, member, status, base=None, captured=None):
    return {"rehearsal": event["id"], "member": str(member.id), "status": status, "base": base,
            "captured_at": (captured or timezone.now()).isoformat()}


def test_resending_is_harmless_and_conflicts_are_not_overwritten(client):
    auth, member, event = headers("Discipline officer"), Member.objects.create(full_name="A"), rehearsal()
    for _ in range(2):
        assert send(client, auth, [event], [mark(event, member, "present")]).json() == {"conflicts": [], "locked": []}
    assert (Rehearsal.objects.count(), Attendance.objects.count()) == (1, 1)
    conflict = send(client, auth, marks=[mark(event, member, "absent")]).json()["conflicts"]
    assert conflict[0]["status"] == "present"
    send(client, auth, marks=[mark(event, member, "absent", base="present")])
    assert Attendance.objects.get().status == "absent"


def test_lock_after_48_hours(client):
    auth, member, old = headers("Administrator"), Member.objects.create(full_name="B"), rehearsal(timedelta(days=5))
    assert len(send(client, auth, [old], [mark(old, member, "present")]).json()["locked"]) == 1
    taken_in_time = timezone.now() - timedelta(days=5)
    send(client, auth, marks=[mark(old, member, "present", captured=taken_in_time)])
    assert Attendance.objects.get().received_late is True


def test_readers_cannot_write(client):
    auth = headers("Choir master")
    assert client.get("/api/v1/attendance", **auth).status_code == 200
    assert send(client, auth).status_code == 403


def test_a_second_rehearsal_the_same_day_replaces_the_first(client):
    auth, member = headers("Administrator"), Member.objects.create(full_name="Z")
    first, second = rehearsal(), rehearsal()
    second["place"] = "New place"
    send(client, auth, [first], [mark(first, member, "present")])
    send(client, auth, [second], [mark(second, member, "late", base="present")])
    assert (Rehearsal.objects.count(), Rehearsal.objects.get().place) == (1, "New place")
    assert Attendance.objects.get().status == "late"
