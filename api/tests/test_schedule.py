from datetime import datetime

import pytest

from attendance.models import Rehearsal, Schedule
from attendance.schedule import LOCAL, upcoming
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def test_next_dates_follow_the_usual_days():
    schedule = Schedule(weekdays="2,5")  # Wednesday and Saturday.
    found = upcoming(schedule, datetime(2027, 1, 6, 16, 0, tzinfo=LOCAL), count=3)
    assert [(d.day, d.hour) for d in found] == [(9, 15), (13, 15), (16, 15)]


def test_only_an_administrator_sets_the_days_and_the_rehearsal_appears_once(client):
    body = {"weekdays": [0, 1, 2, 3, 4, 5, 6], "starts": "15:00", "hours": 2, "place": "Paroisse"}

    def save(auth):
        return client.post("/api/v1/schedule", body, content_type="application/json", **auth)

    assert save(headers("Secretary")).status_code == 403
    admin = headers("Administrator")
    assert save(admin).status_code == 200
    for _ in range(2):
        client.get("/api/v1/library", **admin)
    assert Rehearsal.objects.get().place == "Paroisse"
