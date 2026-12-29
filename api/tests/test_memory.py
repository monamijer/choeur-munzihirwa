from datetime import date, timedelta

import pytest
from django.utils import timezone

from accounts import services as account_services
from accounts.models import AuditLog, User
from members.linking import ensure_member
from members.models import Member, Presidency
from tests.test_members import headers

pytestmark = pytest.mark.django_db
PIN = "482915"
ROLES = ["Administrator", "President", "Secretary", "Choir master", "Discipline officer", "Treasurer"]


def send(client, auth, method, path, body=None):
    return getattr(client, method)(f"/api/v1/{path}", body or {}, content_type="application/json", **auth)


def account(name):
    user = account_services.register(name, PIN)
    user.status = User.Status.ACTIVE
    user.save()
    member = ensure_member(user)
    return member, {"HTTP_AUTHORIZATION": f"Bearer {account_services.open_session(user)}"}


def term(name, start, end=None):
    return {"name": name, "started_on": start, "ended_on": end}


def test_everybody_reads_presidents_and_only_an_administrator_writes(client):
    for role in ROLES:
        expected = 201 if role == "Administrator" else 403
        response = send(client, headers(role), "post", "presidents", term(f"Pres {role}", "2020-01-01", "2020-12-31"))
        assert response.status_code == expected, role
    _, ordinary = account("Marie Kitoko")
    assert send(client, ordinary, "post", "presidents", term("X", "2021-01-01")).status_code == 403
    assert send(client, ordinary, "get", "presidents").status_code == 200
    assert client.get("/api/v1/presidents").status_code == 401


def test_a_new_term_closes_the_running_one_the_day_before(client):
    admin = headers("Administrator")
    send(client, admin, "post", "presidents", term("First", "2015-01-01"))
    second = send(client, admin, "post", "presidents", term("Second", "2020-06-01"))
    assert second.status_code == 201
    first = Presidency.objects.get(name="First")
    assert first.ended_on == date(2020, 5, 31)
    assert Presidency.objects.filter(ended_on=None).count() == 1
    assert {"presidency.added", "presidency.closed"} <= set(AuditLog.objects.values_list("action", flat=True))


def test_terms_cannot_overlap_or_be_nonsense(client):
    admin = headers("Administrator")
    send(client, admin, "post", "presidents", term("Old", "2010-01-01", "2014-12-31"))
    assert send(client, admin, "post", "presidents", term("Clash", "2014-06-01", "2016-01-01")).json() == {"code": "overlap"}
    assert send(client, admin, "post", "presidents", term("Backwards", "2019-01-01", "2018-01-01")).json() == {"code": "invalid_period"}
    assert send(client, admin, "post", "presidents", term("Future", (timezone.localdate() + timedelta(days=40)).isoformat())).status_code == 400
    assert send(client, admin, "post", "presidents", term("", "2016-01-01")).json() == {"code": "name_required"}
    assert send(client, admin, "post", "presidents", term("Bad", "not a date")).json() == {"code": "invalid_date"}
    assert send(client, admin, "post", "presidents", {**term("Bad", "2016-01-01"), "member": "nope"}).status_code == 404
    # A running term cannot be replaced by an older, open-ended one.
    send(client, admin, "post", "presidents", term("Current", "2020-01-01"))
    assert send(client, admin, "post", "presidents", term("Earlier", "2019-01-01")).json() == {"code": "overlap"}


def test_a_term_can_name_a_member_and_ends_once(client):
    admin = headers("Administrator")
    member, _ = account("Paul Bahati")
    created = send(client, admin, "post", "presidents", {"member": str(member.id), "started_on": "2022-01-01"}).json()
    assert created["name"] == "Paul Bahati"
    url = f"presidents/{created['id']}/end"
    assert send(client, headers("Secretary"), "post", url, {"ended_on": "2023-01-01"}).status_code == 403
    assert send(client, admin, "post", url, {"ended_on": "2021-01-01"}).json() == {"code": "invalid_period"}
    assert send(client, admin, "post", url, {"ended_on": "2023-01-01"}).status_code == 200
    assert send(client, admin, "post", url, {"ended_on": "2023-02-01"}).json() == {"code": "already_ended"}
    assert send(client, admin, "post", "presidents/9999/end", {"ended_on": "2023-01-01"}).status_code == 404


def test_only_staff_who_write_members_set_the_alb_date(client):
    member = Member.objects.create(full_name="Marie Kitoko", birth_date=date(2012, 3, 1))
    for role, expected in [("Administrator", 200), ("Secretary", 200), ("Choir master", 403), ("Discipline officer", 403), ("Treasurer", 403)]:
        response = send(client, headers(role), "patch", f"members/{member.id}", {"alb_date": "2023-04-09"})
        assert response.status_code == expected, role
    assert Member.objects.get(pk=member.pk).alb_date == date(2023, 4, 9)


def test_alb_date_must_be_possible(client):
    member = Member.objects.create(full_name="Marie Kitoko", birth_date=date(2012, 3, 1))
    auth = headers("Administrator")
    for bad in ("2011-01-01", (timezone.localdate() + timedelta(days=3)).isoformat()):
        assert send(client, auth, "patch", f"members/{member.id}", {"alb_date": bad}).status_code == 400
    assert send(client, auth, "patch", f"members/{member.id}", {"alb_date": None}).status_code == 200


def test_a_member_cannot_set_their_own_alb_date_or_staff_fields(client):
    member, auth = account("Marie Kitoko")
    assert send(client, auth, "patch", "me/profile", {"alb_date": "2023-04-09"}).status_code == 400
    assert send(client, auth, "get", "me/profile").json()["alb_date"] is None
    Member.objects.filter(pk=member.pk).update(alb_date=date(2023, 4, 9))
    assert send(client, auth, "get", "me/profile").json()["alb_date"] == "2023-04-09"


def test_staff_form_cannot_validate_a_voice_or_change_what_a_member_shows(client):
    member = Member.objects.create(full_name="Marie Kitoko", public_fields=["bio"])
    send(client, headers("Secretary"), "patch", f"members/{member.id}", {"voice": "alto", "voice_validated": True, "public_fields": ["sex"]})
    member.refresh_from_db()
    assert (member.voice, member.voice_validated, member.public_fields) == ("alto", False, ["bio"])


def test_alb_history_groups_by_day_and_hides_names_that_are_not_public(client):
    Member.objects.create(full_name="Shown One", alb_date=date(2023, 4, 9), public_fields=["alb_date"])
    Member.objects.create(full_name="Hidden Two", alb_date=date(2023, 4, 9))
    Member.objects.create(full_name="Older Three", alb_date=date(2019, 4, 21), public_fields=["alb_date"])
    Member.objects.create(full_name="No Alb")
    _, auth = account("Paul Bahati")
    history = send(client, auth, "get", "alb").json()
    assert [(day["date"], day["count"]) for day in history] == [("2023-04-09", 2), ("2019-04-21", 1)]
    assert history[0]["names"] == ["Shown One"]
    assert "Hidden Two" not in str(history)
    assert client.get("/api/v1/alb").status_code == 401


def test_alb_date_shows_in_the_directory_only_when_public(client):
    _, auth = account("Marie Kitoko")
    Member.objects.filter(user__full_name="Marie Kitoko").update(alb_date=date(2023, 4, 9))
    other, other_auth = account("Paul Bahati")
    card = lambda: next(c for c in send(client, other_auth, "get", "choir").json() if c["full_name"] == "Marie Kitoko")
    assert "alb_date" not in card()
    send(client, auth, "patch", "me/profile", {"public_fields": ["alb_date"]})
    assert card()["alb_date"] == "2023-04-09"
