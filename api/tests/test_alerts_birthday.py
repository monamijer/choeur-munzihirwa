import pytest
from django.utils import timezone

from members.models import Member
from notifications.models import Notification
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def test_a_birthday_rings_once_for_each_person(client):
    born = timezone.localdate().replace(year=2012)
    Member.objects.create(full_name="Feted Child", birth_date=born)
    auth = headers()
    for _ in range(2):
        alerts = client.get("/api/v1/notifications", **auth).json()
    assert [a["detail"] for a in alerts if a["kind"] == "birthday"] == ["Feted Child"]
    assert Notification.objects.filter(kind="birthday").count() == 1
