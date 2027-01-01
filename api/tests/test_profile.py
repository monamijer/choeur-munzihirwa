import base64

import pytest
from django.core.exceptions import ValidationError
from django.core.cache import cache

from accounts import services
from accounts.models import AuditLog, LoginEvent, User
from members.linking import ensure_member
from members.models import Member
from members.profile import PHOTO_PREFIX, public_card, update_profile

pytestmark = pytest.mark.django_db
PIN = "482915"


@pytest.fixture(autouse=True)
def reset_throttle():
    cache.clear()


def account(name, role=None):
    user = services.register(name, PIN)
    user.status = User.Status.ACTIVE
    user.save()
    ensure_member(user)  # Approval creates the record in real life.
    if role:
        user.groups.add(services.role_group(role))
    return user, {"HTTP_AUTHORIZATION": f"Bearer {services.open_session(user)}"}


def patch(client, auth, body):
    return client.patch("/api/v1/me/profile", body, content_type="application/json", **auth)


def test_profile_requires_sign_in(client):
    assert client.get("/api/v1/me/profile").status_code == 401
    assert client.get("/api/v1/choir").status_code == 401


def test_every_role_edits_its_own_profile(client):
    for role in [None, "Secretary", "Treasurer", "Choir master", "Discipline officer", "Administrator"]:
        _, auth = account(f"Person {role}", role)
        response = patch(client, auth, {"birthplace": "Uvira", "sex": "F", "bio": "I sing."})
        assert response.status_code == 200, role
        assert response.json()["birthplace"] == "Uvira"


def test_profile_edits_only_touch_the_callers_record(client):
    _, mine = account("Marie Kitoko")
    _, other_auth = account("Paul Bahati")
    patch(client, mine, {"birthplace": "Uvira"})
    assert patch(client, other_auth, {"bio": "Hello"}).json()["birthplace"] == ""
    assert Member.objects.get(user__full_name="Paul Bahati").birthplace == ""


def test_validation_rules(client):
    _, auth = account("Marie Kitoko")
    assert patch(client, auth, {"sex": "X"}).status_code == 400
    assert patch(client, auth, {"sex": ""}).status_code == 400  # Female or male: the answer is required.
    assert patch(client, auth, {"bio": "a" * 281}).status_code == 400
    assert patch(client, auth, {"birth_date": "2999-01-01"}).status_code == 400
    assert patch(client, auth, {"birth_date": "not a date"}).status_code == 400
    assert patch(client, auth, {"public_fields": ["bio", "birth_date"]}).status_code == 400
    assert patch(client, auth, {"full_name": "Someone Else"}).status_code == 400  # Not editable here.
    assert patch(client, auth, {"status": "active"}).status_code == 400


def test_directory_shows_only_what_each_person_made_public(client):
    _, marie = account("Marie Kitoko")
    _, paul = account("Paul Bahati")
    patch(client, marie, {"birth_date": "2010-05-04", "birthplace": "Uvira", "sex": "F", "bio": "Alto", "public_fields": ["bio"]})
    card = next(c for c in client.get("/api/v1/choir", **paul).json() if c["full_name"] == "Marie Kitoko")
    assert card["bio"] == "Alto"
    assert card["birth_date"] == "2010-05-04"  # Always public.
    assert "birthplace" not in card and "sex" not in card and "father_name" not in card


def test_directory_never_leaks_contact_or_consent_data(client):
    _, auth = account("Marie Kitoko")
    Member.objects.filter(user__full_name="Marie Kitoko").update(phone="099", email="m@x.cd", guardian_phone="088")
    card = client.get("/api/v1/choir", **auth).json()[0]
    assert set(card) <= {"id", "full_name", "birth_date", "voice"}


def test_approval_needs_a_voice_and_marks_it_validated(client):
    admin, auth = account("Admin Person", "Administrator")
    waiting = services.register("Joseph Mwamba", PIN, voice="bass")
    url = f"/api/v1/accounts/{waiting.id}/approve"
    assert client.post(url, {"voice": "baritone"}, content_type="application/json", **auth).status_code == 400
    assert client.post(url, {}, content_type="application/json", **auth).status_code == 400
    assert client.post(url, {"voice": "tenor"}, content_type="application/json", **auth).status_code == 204
    member = Member.objects.get(user=waiting)
    assert (member.voice, member.voice_validated) == ("tenor", True)
    assert AuditLog.objects.filter(action="account.approved", actor=admin).exists()


def test_an_unvalidated_voice_is_not_shown(client):
    _, auth = account("Marie Kitoko")
    Member.objects.filter(user__full_name="Marie Kitoko").update(voice="alto", voice_validated=False)
    assert client.get("/api/v1/choir", **auth).json()[0]["voice"] == ""


def test_sign_in_history_records_success_failure_and_logout(client):
    user, _ = account("Marie Kitoko")
    body = {"identifier": user.username}
    client.post("/api/v1/auth/login", {**body, "pin": "111112"}, content_type="application/json")
    token = client.post("/api/v1/auth/login", {**body, "pin": PIN}, content_type="application/json").json()["token"]
    auth = {"HTTP_AUTHORIZATION": f"Bearer {token}"}
    results = [e["result"] for e in client.get("/api/v1/me/logins", **auth).json()]
    assert results == ["ok", "invalid_credentials"]
    client.post("/api/v1/auth/logout", **auth)
    assert LoginEvent.objects.filter(user=user).first().result == "logout"


def test_sign_in_history_is_private(client):
    _, marie = account("Marie Kitoko")
    paul_user, paul = account("Paul Bahati")
    services.log_login(paul_user, "ok")
    assert client.get("/api/v1/me/logins", **marie).json() == []
    assert len(client.get("/api/v1/me/logins", **paul).json()) == 1


def test_photo_is_private_until_shared_and_must_be_a_jpeg():
    member = Member.objects.create(full_name="Photo Owner")
    with pytest.raises(ValidationError):
        update_profile(member, {"photo": "data:image/svg+xml;base64,PHN2Zz4="})
    photo = PHOTO_PREFIX + base64.b64encode(b"\xff\xd8\xff\xe0test").decode()
    update_profile(member, {"photo": photo})
    assert "photo" not in public_card(member)
    update_profile(member, {"public_fields": ["photo"]})
    assert public_card(member)["photo"] == photo


def jpeg(tag):
    return PHOTO_PREFIX + base64.b64encode(b"\xff\xd8\xff\xe0" + tag).decode()


def test_a_replaced_or_removed_photo_leaves_no_copy_behind(client):
    user, auth = account("Marie Kitoko")
    first, second = jpeg(b"first-picture"), jpeg(b"second-picture")
    for photo in (first, second):
        assert client.patch("/api/v1/me/profile", {"photo": photo}, content_type="application/json", **auth).status_code == 200
    assert not Member.objects.filter(photo=first).exists()
    assert client.patch("/api/v1/me/profile", {"photo": ""}, content_type="application/json", **auth).status_code == 200
    assert Member.objects.get(user=user).photo == ""
    # The journal names who changed what, never the picture itself
    kept = " ".join(str(row.target) + row.action for row in AuditLog.objects.all())
    assert "first-picture" not in kept and first[-20:] not in kept and second[-20:] not in kept
