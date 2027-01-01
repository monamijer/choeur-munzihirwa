import pytest

from members.permissions import CASH_READ, ROLE_PERMISSIONS, ROLL
from tests.test_members import headers

pytestmark = pytest.mark.django_db
API = "/api/v1/"


def test_parent_rights_are_exactly_the_two_reports():
    assert ROLE_PERMISSIONS["Parent"] == {ROLL, CASH_READ}


@pytest.mark.parametrize("path", [
    "reports/cash", "reports/cash.pdf", "reports/cash.xlsx", "reports/attendance", "reports/attendance.xlsx", "cash", "attendance",
])
def test_parent_reads_the_full_reports(client, path):
    assert client.get(API + path, **headers("Parent")).status_code == 200


@pytest.mark.parametrize("path", [
    "admin/dashboard", "admin/activity", "admin/sign-ins", "admin/system", "admin/trash", "members", "accounts", "accounts/pending",
])
def test_parent_cannot_read_what_belongs_to_staff(client, path):
    assert client.get(API + path, **headers("Parent")).status_code == 403


@pytest.mark.parametrize("path,body", [
    ("cash/entries", {"category": "donation", "amount": 1000}),
    ("cash/default", {"amount": 1000}),
    ("attendance/sync", {"marks": []}),
    ("members", {"full_name": "New Member"}),
])
def test_parent_cannot_change_anything(client, path, body):
    response = client.post(API + path, body, content_type="application/json", **headers("Parent"))
    assert response.status_code == 403
