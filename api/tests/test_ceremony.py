from datetime import date, timedelta

import pytest
from django.utils import timezone

from accounts.models import AuditLog
from members.models import Member, Presidency
from tests.test_members import headers
from tests.test_memory import ROLES, account, send

pytestmark = pytest.mark.django_db
OPEN_TO = ("Administrator", "President")


def test_administrator_and_president_record_a_ceremony_for_many_members(client):
    first, _ = account("Paul Bahati")
    second, _ = account("Marie Kitoko")
    body = {"date": "2025-12-08", "members": [str(first.id), str(second.id)]}
    for role in OPEN_TO:
        Member.objects.update(alb_date=None)
        assert send(client, headers(role), "post", "alb", body).json() == {"saved": 2}
        assert set(Member.objects.values_list("alb_date", flat=True)) >= {date(2025, 12, 8)}
    assert AuditLog.objects.filter(action="alb.set").count() == 4
    assert AuditLog.objects.filter(action="alb.ceremony", target="2025-12-08:2").count() == 2


def test_other_roles_cannot_touch_a_ceremony(client):
    member, _ = account("Paul Bahati")
    Member.objects.filter(pk=member.pk).update(alb_date=date(2025, 12, 8))
    for role in ROLES:
        if role in OPEN_TO:
            continue
        auth = headers(role)
        assert send(client, auth, "post", "alb", {"date": "2025-12-09", "members": [str(member.id)]}).status_code == 403, role
        assert send(client, auth, "get", "alb/2025-12-08").status_code == 403, role
        assert send(client, auth, "patch", "alb/2025-12-08", {"date": "2025-12-09"}).status_code == 403, role
        assert send(client, auth, "delete", f"alb/2025-12-08/members/{member.id}").status_code == 403, role
    assert client.post("/api/v1/alb", {}, content_type="application/json").status_code == 401
    assert Member.objects.get(pk=member.pk).alb_date == date(2025, 12, 8)


def test_a_ceremony_is_all_or_nothing(client):
    president = headers("President")
    ok, _ = account("Paul Bahati")
    young, _ = account("Marie Kitoko")
    Member.objects.filter(pk=young.pk).update(birth_date=date(2025, 12, 20))
    done, _ = account("Grégoire Amani")
    Member.objects.filter(pk=done.pk).update(alb_date=date(2024, 1, 1))

    def post(day, ids):
        return send(client, president, "post", "alb", {"date": day, "members": [str(i) for i in ids]})

    result = post("2025-12-08", [ok.id, young.id])
    assert (result.status_code, result.json()) == (400, {"code": "before_birth", "names": ["Marie Kitoko"]})
    result = post("2025-12-08", [ok.id, done.id])
    assert (result.status_code, result.json()) == (409, {"code": "already_set", "names": ["Grégoire Amani"]})
    assert Member.objects.get(pk=ok.pk).alb_date is None
    assert post((timezone.localdate() + timedelta(days=3)).isoformat(), [ok.id]).json()["code"] == "invalid_date"
    assert post("2025-12-08", []).json()["code"] == "no_members"
    assert post("2025-12-08", ["999999"]).status_code == 404
    assert post("nope", [ok.id]).json() == {"code": "invalid_date"}
    assert post("2025-12-08", [ok.id]).json() == {"saved": 1}
    assert post("2025-12-08", [ok.id]).json() == {"saved": 0}  # Sending it twice changes nothing


def test_a_ceremony_can_be_moved_and_a_member_removed_with_a_log(client):
    president = headers("President")
    first, _ = account("Paul Bahati")
    second, _ = account("Marie Kitoko")
    Member.objects.filter(pk__in=[first.pk, second.pk]).update(alb_date=date(2025, 12, 8))
    detail = send(client, president, "get", "alb/2025-12-08").json()
    assert [m["full_name"] for m in detail["members"]] == ["Marie Kitoko", "Paul Bahati"]
    assert send(client, president, "patch", "alb/2025-12-08", {"date": "2025-12-15"}).json() == {"date": "2025-12-15", "count": 2}
    assert set(Member.objects.filter(pk__in=[first.pk, second.pk]).values_list("alb_date", flat=True)) == {date(2025, 12, 15)}
    assert send(client, president, "get", "alb/2025-12-08").status_code == 404
    Member.objects.filter(pk=second.pk).update(birth_date=date(2025, 12, 20))
    assert send(client, president, "patch", "alb/2025-12-15", {"date": "2025-12-10"}).json()["code"] == "before_birth"
    assert send(client, president, "delete", f"alb/2025-12-15/members/{first.id}").status_code == 204
    assert Member.objects.get(pk=first.pk).alb_date is None
    assert send(client, president, "delete", f"alb/2025-12-15/members/{first.id}").status_code == 404
    assert AuditLog.objects.filter(action="alb.moved", target="2025-12-08>2025-12-15:2").exists()
    assert AuditLog.objects.filter(action="alb.removed", target=f"{first.id}:2025-12-15").exists()


def test_only_the_administrator_corrects_a_president_term(client):
    admin = headers("Administrator")
    first = send(client, admin, "post", "presidents", {"name": "Jérôme Bahati", "started_on": "2020-01-01", "ended_on": "2022-12-31"}).json()
    second = send(client, admin, "post", "presidents", {"name": "Grégoire Amani", "started_on": "2023-01-01"}).json()
    for role in ROLES:
        if role != "Administrator":
            assert send(client, headers(role), "patch", f"presidents/{first['id']}", {"name": "X"}).status_code == 403, role
    changed = send(client, admin, "patch", f"presidents/{first['id']}", {"name": "Jérôme Bahati Mushi", "ended_on": "2022-06-30"})
    assert (changed.status_code, changed.json()["name"], changed.json()["ended_on"]) == (200, "Jérôme Bahati Mushi", "2022-06-30")
    logged = set(AuditLog.objects.filter(action="presidency.changed").values_list("target", flat=True))
    assert logged == {f"{first['id']}:name:Jérôme Bahati>Jérôme Bahati Mushi", f"{first['id']}:end:2022-12-31>2022-06-30"}
    assert send(client, admin, "patch", f"presidents/{second['id']}", {"started_on": "2022-06-01"}).json()["code"] == "overlap"
    assert send(client, admin, "patch", f"presidents/{second['id']}", {"name": " "}).json()["code"] == "name_required"
    assert send(client, admin, "patch", f"presidents/{second['id']}", {"started_on": "2023-01-01", "ended_on": "2022-01-01"}).json()["code"] == "invalid_period"
    assert send(client, admin, "patch", f"presidents/{second['id']}", {"started_on": "nope"}).json()["code"] == "invalid_date"
    assert send(client, admin, "patch", "presidents/999999", {"name": "X"}).status_code == 404
    assert Presidency.objects.get(pk=second["id"]).started_on == date(2023, 1, 1)
