from io import BytesIO

import pytest
from django.utils import timezone
from openpyxl import load_workbook

from accounts.models import User
from attendance.models import Attendance, Rehearsal
from cash.models import CashEntry
from members.models import Member
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def test_attendance_report_counts_and_neutralises_formulas(client):
    member = Member.objects.create(full_name="=1+1")
    for status in ("present", "absent", "excused"):
        now = timezone.now()
        rehearsal = Rehearsal.objects.create(starts_at=now, ends_at=now)
        Attendance.objects.create(rehearsal=rehearsal, member=member, status=status, captured_at=now)
    auth = headers("Choir master")
    row = client.get("/api/v1/reports/attendance", **auth).json()["members"][0]
    assert (row["present"], row["absent"], row["excused"], row["rate"]) == (1, 1, 1, 50)
    response = client.get("/api/v1/reports/attendance.xlsx", **auth)
    cell = load_workbook(BytesIO(response.content))["Présences"]["A2"]
    assert (cell.value, cell.data_type) == ("=1+1", "s")


def test_cash_report_is_reserved(client):
    assert client.get("/api/v1/reports/cash.xlsx", **headers("Secretary")).status_code == 403
    assert client.get("/api/v1/reports/cash.xlsx", **headers("Treasurer")).status_code == 200
    assert client.get("/api/v1/reports/attendance", **headers()).status_code == 403


def test_cash_preview_matches_the_period_and_is_reserved(client):
    cashier = headers("Treasurer")
    author = User.objects.get()
    for when, amount in (("2027-01-10", 3000), ("2027-02-10", 2000)):
        CashEntry.objects.create(direction="in", category="donation", amount=amount, occurred_on=when,
                                 created_by=author)
    data = client.get("/api/v1/reports/cash?from=2027-02-01&to=2027-02-28", **cashier).json()
    assert (data["opening"], data["income"], data["closing"], len(data["entries"])) == (3000, 2000, 5000, 1)
    assert client.get("/api/v1/reports/cash", **headers()).status_code == 403
