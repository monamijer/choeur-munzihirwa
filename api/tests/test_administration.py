from datetime import date

import pytest

from accounts.models import AuditLog, LoginEvent
from cash.models import CashEntry
from tests.test_members import headers
from tests.test_memory import ROLES, account, send

pytestmark = pytest.mark.django_db
ROUTES = ("admin/dashboard", "admin/activity", "admin/sign-ins", "admin/system", "admin/trash")


def test_only_the_administrator_reads_the_administration_screens(client):
    for role in ROLES:
        if role == "Administrator":
            continue
        for route in ROUTES:
            assert send(client, headers(role), "get", route).status_code == 403, (role, route)
    for route in ROUTES:
        assert client.get(f"/api/v1/{route}").status_code == 401
        assert send(client, headers("Administrator"), "get", route).status_code == 200, route


def test_dashboard_figures_are_exact(client):
    admin = headers("Administrator")
    base = send(client, admin, "get", "admin/dashboard").json()
    member, _ = account("Paul Bahati")
    user = member.user
    LoginEvent.objects.create(user=user, result="invalid_credentials")
    LoginEvent.objects.create(user=user, result="ok")
    CashEntry.objects.bulk_create([
        CashEntry(direction="in", category="donation", amount=5000, occurred_on=date(2026, 12, 1), created_by=user),
        CashEntry(direction="out", category="expense", amount=1200, occurred_on=date(2026, 12, 1), created_by=user),
    ])
    now = send(client, admin, "get", "admin/dashboard").json()
    assert now["balance"] - base["balance"] == 3800
    assert now["refused_sign_ins_24h"] - base["refused_sign_ins_24h"] == 1
    assert now["members"]["active"] - base["members"]["active"] == 1
    assert now["members"]["without_alb"] - base["members"]["without_alb"] == 1


def test_activity_journal_filters_and_pages(client):
    admin = headers("Administrator")
    member, _ = account("Paul Bahati")
    user = member.user
    for index in range(60):
        AuditLog.objects.create(actor=user, action="cash.recorded" if index % 2 else "member.created", target=str(index))
    first = send(client, admin, "get", "admin/activity").json()
    assert len(first["items"]) == 50
    assert first["next"] is not None
    second = send(client, admin, "get", f"admin/activity?before={first['next']}").json()
    assert second["items"] and second["items"][0]["id"] < first["items"][-1]["id"] + 1
    only_cash = send(client, admin, "get", "admin/activity?action=cash").json()
    assert only_cash["items"] and all(item["action"].startswith("cash") for item in only_cash["items"])
    assert first["items"][0]["actor"] == "Paul Bahati"


def test_sign_in_journal_can_show_refusals_only(client):
    admin = headers("Administrator")
    member, _ = account("Paul Bahati")
    user = member.user
    for result in ("ok", "invalid_credentials", "account_locked", "logout"):
        LoginEvent.objects.create(user=user, result=result)
    refused = send(client, admin, "get", "admin/sign-ins?result=refused").json()["items"]
    assert {item["result"] for item in refused} == {"invalid_credentials", "account_locked"}
    assert send(client, admin, "get", "admin/sign-ins?result=logout").json()["items"][0]["user"] == "Paul Bahati"


def test_system_information_has_no_secret(client):
    data = send(client, headers("Administrator"), "get", "admin/system").json()
    assert data["counts"]["accounts"] >= 1
    assert "SECRET" not in str(data).upper()
    assert set(data) == {"database_bytes", "server_time", "time_zone", "counts"}


def test_dashboard_week_is_seven_days_oldest_first_and_counts_today(client):
    admin = headers("Administrator")
    member, _ = account("Paul Bahati")
    before = send(client, admin, "get", "admin/dashboard").json()["week"]
    assert len(before) == 7
    assert [d["day"] for d in before] == sorted(d["day"] for d in before)
    LoginEvent.objects.create(user=member.user, result="invalid_code")
    AuditLog.objects.create(actor=member.user, action="member.updated", target="x")
    after = send(client, admin, "get", "admin/dashboard").json()["week"]
    assert after[-1]["actions"] - before[-1]["actions"] == 1
    assert after[-1]["refused"] - before[-1]["refused"] == 1
    assert [d["actions"] for d in after[:-1]] == [d["actions"] for d in before[:-1]]


def test_dashboard_recent_keeps_the_five_latest_actions_newest_first(client):
    admin = headers("Administrator")
    member, _ = account("Paul Bahati")
    for number in range(7):
        AuditLog.objects.create(actor=member.user, action="member.updated", target=str(number))
    recent = send(client, admin, "get", "admin/dashboard").json()["recent"]
    assert len(recent) == 5
    assert [row["target"] for row in recent][:2] == ["6", "5"]
