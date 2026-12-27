import pyotp
import pytest
from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.core.management import call_command

from accounts import services
from accounts.models import AuditLog, User

pytestmark = pytest.mark.django_db
PIN = "482915"


@pytest.fixture(autouse=True)
def reset_throttle():
    cache.clear()


def make_user(name, active=True):
    user = services.register(name, PIN)
    if active:
        User.objects.filter(id=user.id).update(status=User.Status.ACTIVE)
    return User.objects.get(id=user.id)


def login(client, identifier, pin=PIN):
    return client.post("/api/v1/auth/login", {"identifier": identifier, "pin": pin}, content_type="application/json")


def bearer(client, user):
    return {"HTTP_AUTHORIZATION": f"Bearer {services.open_session(user)}"}


def test_new_account_cannot_log_in_before_approval(client):
    body = {"full_name": "Jérôme Bahati", "pin": PIN}
    response = client.post("/api/v1/auth/register", body, content_type="application/json")
    assert response.json() == {"username": "jerome.bahati", "status": "pending"}
    assert login(client, "jerome.bahati").json() == {"code": "account_pending"}


def test_weak_pin_is_rejected(client):
    body = {"full_name": "Weak Pin", "pin": "123456"}
    assert client.post("/api/v1/auth/register", body, content_type="application/json").status_code == 400


def test_five_failures_lock_the_account(client):
    user = make_user("Locked User")
    for _ in range(5):
        login(client, user.username, "000001")
    assert login(client, user.username).json() == {"code": "account_locked"}


def test_only_an_approver_can_approve(client):
    member, waiting, admin = make_user("Member"), make_user("Waiting", active=False), make_user("Admin")
    admin.user_permissions.add(Permission.objects.get(codename="approve_user"))
    admin.totp_confirmed = True
    admin.save()
    url = f"/api/v1/accounts/{waiting.id}/approve"
    assert client.post(url).status_code == 401
    assert client.post(url, **bearer(client, member)).status_code == 403
    assert client.post(url, **bearer(client, admin)).status_code == 400  # The voice must be confirmed.
    ok = client.post(url, {"voice": "tenor"}, content_type="application/json", **bearer(client, admin))
    assert ok.status_code == 204
    assert login(client, waiting.username).status_code == 200


def test_logout_revokes_the_token(client):
    headers = bearer(client, make_user("Leaving User"))
    assert client.post("/api/v1/auth/logout", **headers).status_code == 204
    assert client.get("/api/v1/me", **headers).status_code == 401


def test_audit_log_is_append_only():
    make_user("Audited")
    with pytest.raises(PermissionError):
        AuditLog.objects.first().delete()


def test_create_admin_command_and_pending_list(client, monkeypatch):
    monkeypatch.setattr("accounts.management.commands.create_admin.getpass", lambda prompt: PIN)
    call_command("create_admin", "Chief Admin")
    make_user("Waiting", active=False)
    admin = User.objects.get(username="chief.admin")
    admin.totp_confirmed = True
    admin.save()
    response = client.get("/api/v1/accounts/pending", **bearer(client, admin))
    assert [row["username"] for row in response.json()] == ["waiting"]


def test_roles_and_last_administrator_protection(client):
    director, other = make_user("Director"), make_user("President")
    director.groups.add(services.role_group("Administrator"))
    director.totp_confirmed = True
    director.save()
    headers = bearer(client, director)

    def post(user, action, body=None):
        url = f"/api/v1/accounts/{user.id}/{action}"
        return client.post(url, body or {}, content_type="application/json", **headers)

    assert post(director, "roles", {"roles": []}).json() == {"code": "last_admin"}
    assert post(director, "suspend").status_code == 409
    assert post(other, "roles", {"roles": ["Root"]}).status_code == 400
    assert post(other, "roles", {"roles": ["Administrator"]}).status_code == 204
    assert post(other, "suspend").status_code == 204
    assert login(client, other.username).json() == {"code": "account_suspended"}


def test_member_cannot_manage_roles(client):
    member = make_user("Simple Member")
    headers = bearer(client, member)
    assert client.get("/api/v1/accounts", **headers).status_code == 403
    assert client.post(f"/api/v1/accounts/{member.id}/roles", **headers).status_code == 403


def test_second_factor_is_optional_then_enforced_once_enabled(client, monkeypatch):
    admin = make_user("New Admin")
    admin.groups.add(services.role_group("Administrator"))
    headers = bearer(client, admin)
    assert client.get("/api/v1/accounts", **headers).status_code == 200
    secret = client.post("/api/v1/auth/totp/setup", **headers).json()["secret"]
    clock = [1_800_000_000]
    monkeypatch.setattr("accounts.totp.time.time", lambda: clock[0])
    code = pyotp.TOTP(secret).at(clock[0])
    assert client.post("/api/v1/auth/totp/confirm", {"code": code}, **headers).status_code == 200
    assert client.get("/api/v1/accounts", **headers).status_code == 200
    assert client.post("/api/v1/auth/totp/setup", **headers).status_code == 403
    assert login(client, admin.username).json() == {"code": "totp_required"}

    def with_code(value):
        body = {"identifier": admin.username, "pin": PIN, "code": value}
        return client.post("/api/v1/auth/login", body, content_type="application/json")

    assert with_code(code).json() == {"code": "invalid_code"}  # A used code cannot be replayed.
    clock[0] += 30
    assert with_code(pyotp.TOTP(secret).at(clock[0])).status_code == 200
