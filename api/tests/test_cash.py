import uuid
from datetime import date, timedelta

import pytest
from django.utils import timezone

from accounts.models import User
from cash import services
from cash.models import CashEntry, Pledge
from members.models import Member
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def post(client, auth, path, body):
    return client.post(f"/api/v1/{path}", body, content_type="application/json", **auth)


def payment(member, amount, entry_id=None):
    return {"id": entry_id or str(uuid.uuid4()), "category": "dues", "amount": amount,
            "member": str(member.id), "occurred_on": "2027-01-05"}


def test_late_months_pledges_and_joining_month(client):
    auth, member = headers("Treasurer"), Member.objects.create(full_name="A", joined_on=date(2027, 1, 15))
    Pledge.objects.create(member=member, amount=1500, effective_month=date(2027, 3, 1))
    body = payment(member, 1000)
    assert [post(client, auth, "cash/entries", body).status_code for _ in range(2)] == [201, 200]
    state = services.statement(member, on=date(2027, 4, 10))
    # February is covered, March (pledged 1500) is late, January is not due.
    assert (state["late_months"], state["late_amount"], state["year_paid"]) == (1, 1500, 1000)


def test_cancellation_needs_a_second_person_after_24_hours(client):
    cashier, director, member = headers("Treasurer"), headers("Administrator"), Member.objects.create(full_name="B")
    entry = payment(member, 2000)
    post(client, cashier, "cash/entries", entry)
    CashEntry.objects.update(created_at=timezone.now() - timedelta(days=2))
    url = f"cash/entries/{entry['id']}/void"
    assert post(client, cashier, url, {"reason": "typo"}).json() == {"code": "cash_locked"}
    assert post(client, director, url, {"reason": "typo"}).status_code == 204
    assert post(client, director, url, {"reason": "typo"}).status_code == 404
    assert client.get("/api/v1/cash", **director).json()["balance"] == 0


def test_only_cashiers_record_and_pledges_cannot_go_below_default(client):
    plain = headers()
    member = Member.objects.create(full_name="C", user=User.objects.get())
    assert post(client, plain, "cash/entries", payment(member, 1000)).status_code == 403
    assert client.get("/api/v1/cash", **plain).status_code == 403
    assert post(client, plain, "me/dues", {"amount": 500}).json() == {"code": "below_default"}
    assert post(client, plain, "me/dues", {"amount": 2000}).status_code == 200


def test_receipts_start_at_the_due_and_spending_stops_at_the_balance(client):
    cashier, member = headers("Treasurer"), Member.objects.create(full_name="D")

    def record(category, amount, **extra):
        body = {"id": str(uuid.uuid4()), "category": category, "amount": amount, **extra}
        return post(client, cashier, "cash/entries", body)

    assert record("dues", 1, member=str(member.id)).status_code == 400
    assert record("donation", 999).status_code == 400
    assert record("donation", 1500, occurred_on="2001-01-01").status_code == 201
    assert CashEntry.objects.get().occurred_on == services.today()  # The server dates the entry.
    assert record("expense", 1501, label="Candles").json() == {"amount": ["over_balance"]}
    assert record("expense", 1500, label="Candles").status_code == 201
