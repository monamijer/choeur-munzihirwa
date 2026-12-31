import uuid
from datetime import timedelta

import pytest

from accounts import services as account_services
from accounts.models import AuditLog, User
from cash import services
from cash.models import CashEntry, PaymentRequest
from members.linking import ensure_member
from members.models import Member

pytestmark = pytest.mark.django_db
PIN = "482915"


def account(name, role=None):
    user = account_services.register(name, PIN)
    user.status = User.Status.ACTIVE
    user.save()
    ensure_member(user)
    if role:
        user.groups.add(account_services.role_group(role))
    return user, {"HTTP_AUTHORIZATION": f"Bearer {account_services.open_session(user)}"}


def post(client, auth, path, body=None):
    return client.post(f"/api/v1/{path}", body or {}, content_type="application/json", **auth)


def declare(client, auth, treasurer, amount=2000, request_id=None, **extra):
    body = {"id": str(request_id or uuid.uuid4()), "treasurer": str(treasurer.id), "amount": amount,
            "paid_on": services.today().isoformat(), "note": "Mobile money 123", **extra}
    return post(client, auth, "cash/requests", body), body


def test_only_treasurers_can_be_chosen_and_never_yourself(client):
    member, auth = account("Marie Kitoko")
    treasurer, treasurer_auth = account("Tresor One", "Treasurer")
    secretary, _ = account("Secretary Person", "Secretary")
    admin, _ = account("Admin Person", "Administrator")
    listed = [t["id"] for t in client.get("/api/v1/cash/treasurers", **auth).json()]
    assert listed == [str(treasurer.id)]
    for wrong in (secretary, admin, member):
        assert declare(client, auth, wrong)[0].json() == {"code": "invalid_treasurer"}
    own, _ = declare(client, treasurer_auth, treasurer)
    assert own.status_code == 400 and own.json()["code"] in {"own_request", "invalid_treasurer"}


def test_declaring_is_idempotent_and_validated(client):
    _, auth = account("Marie Kitoko")
    treasurer, _ = account("Tresor One", "Treasurer")
    request_id = uuid.uuid4()
    first, _ = declare(client, auth, treasurer, request_id=request_id)
    second, _ = declare(client, auth, treasurer, request_id=request_id)
    assert (first.status_code, second.status_code) == (201, 200)
    assert PaymentRequest.objects.count() == 1
    assert declare(client, auth, treasurer, amount=50)[0].status_code == 400
    future = (services.today() + timedelta(days=2)).isoformat()
    assert declare(client, auth, treasurer, paid_on=future)[0].json() == {"code": "invalid_date"}


def test_only_the_chosen_treasurer_decides_and_approval_writes_one_entry(client):
    member, auth = account("Marie Kitoko")
    chosen, chosen_auth = account("Tresor One", "Treasurer")
    other, other_auth = account("Tresor Two", "Treasurer")
    admin, admin_auth = account("Admin Person", "Administrator")
    _, body = declare(client, auth, chosen)
    url = f"cash/requests/{body['id']}"
    for who in (auth, other_auth, admin_auth):  # The payer, another treasurer, an administrator.
        assert post(client, who, f"{url}/approve").status_code == 404
    assert CashEntry.objects.count() == 0
    assert [post(client, chosen_auth, f"{url}/approve").status_code for _ in range(2)] == [200, 200]
    entry = CashEntry.objects.get()
    assert (entry.amount, entry.category, entry.direction, entry.created_by_id) == (2000, "dues", "in", chosen.id)
    assert entry.member == Member.objects.get(user=member)
    assert post(client, chosen_auth, f"{url}/reject", {"reason": "late"}).status_code == 409


def test_rejection_needs_a_reason_and_creates_no_entry(client):
    _, auth = account("Marie Kitoko")
    chosen, chosen_auth = account("Tresor One", "Treasurer")
    _, body = declare(client, auth, chosen)
    url = f"cash/requests/{body['id']}/reject"
    assert post(client, chosen_auth, url, {}).json() == {"code": "reason_required"}
    assert post(client, chosen_auth, url, {"reason": "Not received"}).json()["status"] == "rejected"
    assert CashEntry.objects.count() == 0
    mine = client.get("/api/v1/cash/requests", **auth).json()["mine"]
    assert (mine[0]["status"], mine[0]["reject_reason"]) == ("rejected", "Not received")


def test_requester_can_cancel_only_while_pending(client):
    _, auth = account("Marie Kitoko")
    _, other_auth = account("Paul Bahati")
    chosen, chosen_auth = account("Tresor One", "Treasurer")
    _, body = declare(client, auth, chosen)
    assert post(client, other_auth, f"cash/requests/{body['id']}/cancel").status_code == 404
    assert post(client, auth, f"cash/requests/{body['id']}/cancel").json()["status"] == "cancelled"
    assert post(client, chosen_auth, f"cash/requests/{body['id']}/approve").status_code == 409
    _, second = declare(client, auth, chosen)
    post(client, chosen_auth, f"cash/requests/{second['id']}/approve")
    assert post(client, auth, f"cash/requests/{second['id']}/cancel").status_code == 409


def test_lists_show_each_person_only_what_concerns_them(client):
    _, marie = account("Marie Kitoko")
    _, paul = account("Paul Bahati")
    chosen, chosen_auth = account("Tresor One", "Treasurer")
    other, other_auth = account("Tresor Two", "Treasurer")
    declare(client, marie, chosen)
    assert len(client.get("/api/v1/cash/requests", **marie).json()["mine"]) == 1
    assert client.get("/api/v1/cash/requests", **paul).json() == {"mine": [], "to_check": [], "waiting": 0}
    assert client.get("/api/v1/cash/requests", **other_auth).json()["to_check"] == []
    seen = client.get("/api/v1/cash/requests", **chosen_auth).json()
    assert (seen["waiting"], seen["to_check"][0]["member"]) == (1, "Marie Kitoko")
    assert client.get("/api/v1/cash/requests").status_code == 401


def test_every_step_is_in_the_log(client):
    _, auth = account("Marie Kitoko")
    chosen, chosen_auth = account("Tresor One", "Treasurer")
    _, one = declare(client, auth, chosen)
    _, two = declare(client, auth, chosen)
    _, three = declare(client, auth, chosen)
    post(client, chosen_auth, f"cash/requests/{one['id']}/approve")
    post(client, chosen_auth, f"cash/requests/{two['id']}/reject", {"reason": "No"})
    post(client, auth, f"cash/requests/{three['id']}/cancel")
    actions = set(AuditLog.objects.values_list("action", flat=True))
    assert {"cash.request_created", "cash.request_approved", "cash.request_rejected", "cash.request_cancelled"} <= actions
    assert AuditLog.objects.filter(action="cash.request_created").count() == 3


def test_an_approved_payment_reduces_what_is_late(client):
    member, auth = account("Marie Kitoko")
    chosen, chosen_auth = account("Tresor One", "Treasurer")
    record = Member.objects.get(user=member)
    before = services.statement(record)["year_paid"]
    _, body = declare(client, auth, chosen, amount=3000)
    post(client, chosen_auth, f"cash/requests/{body['id']}/approve")
    assert services.statement(record)["year_paid"] == before + 3000


def alert_kinds(user):
    return list(user.notifications.values_list("kind", "detail"))


def test_cash_followers_hear_about_money_in_and_out_but_not_the_one_who_did_it(client):
    treasurer, auth = account("Tresor One", "Treasurer")
    admin, _ = account("Admin Person", "Administrator")
    secretary, _ = account("Secretary Person", "Secretary")
    member, _ = account("Marie Kitoko")
    income = {"id": str(uuid.uuid4()), "category": "dues", "amount": 3000, "member": str(Member.objects.get(user=member).id),
              "occurred_on": services.today().isoformat()}
    assert [post(client, auth, "cash/entries", income).status_code for _ in range(2)] == [201, 200]
    spent = {"id": str(uuid.uuid4()), "category": "expense", "amount": 500, "label": "Candles",
             "occurred_on": services.today().isoformat()}
    post(client, auth, "cash/entries", spent)
    assert sorted(alert_kinds(admin)) == [("payment_in", "3000"), ("payment_out", "500")]
    assert alert_kinds(treasurer) == [] and alert_kinds(secretary) == [] and alert_kinds(member) == []


def test_an_approved_payment_alerts_the_administrator_and_the_member(client):
    member, auth = account("Marie Kitoko")
    treasurer, treasurer_auth = account("Tresor One", "Treasurer")
    admin, _ = account("Admin Person", "Administrator")
    created, body = declare(client, auth, treasurer, amount=2500)
    post(client, treasurer_auth, f"cash/requests/{body['id']}/approve")
    assert ("payment_in", "2500") in alert_kinds(admin)
    assert ("payment_approved", "2500") in alert_kinds(member)
    assert all(kind != "payment_in" for kind, _ in alert_kinds(treasurer))
