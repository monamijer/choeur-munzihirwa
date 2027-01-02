import hashlib
import secrets
from datetime import timedelta

from django.contrib.auth.models import Group, Permission
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.text import slugify

from members.linking import ensure_member
from members.permissions import STAND_IN_ROLES
from members.voices import VOICES

from . import totp
from .models import AuditLog, DeviceSession, LoginEvent, User

MAX_ATTEMPTS = 5
LOCK_DURATION = timedelta(minutes=15)
SESSION_DURATION = timedelta(days=30)


def hash_token(token):
    return hashlib.sha256(token.encode()).hexdigest()


def is_weak_pin(pin):
    return len(set(pin)) == 1 or pin in "01234567890" or pin in "09876543210"


def unique_username(full_name):
    base = ".".join(slugify(full_name).split("-"))[:70] or "member"
    username, index = base, 2
    while User.objects.filter(username=username).exists():
        username, index = f"{base}{index}", index + 1
    return username


@transaction.atomic
def register(full_name, pin, phone=None, email=None, voice=""):
    user = User(username=unique_username(full_name), full_name=full_name, phone=phone, email=email, voice_requested=voice)
    user.set_password(pin)
    user.save()
    AuditLog.objects.create(actor=user, action="account.registered", target=str(user.id))
    return user


def record_failure(user, now):
    user.failed_attempts += 1
    if user.failed_attempts >= MAX_ATTEMPTS:
        user.failed_attempts, user.locked_until = 0, now + LOCK_DURATION
        AuditLog.objects.create(action="account.locked", target=str(user.id))
    user.save(update_fields=["failed_attempts", "locked_until"])


def log_login(user, result):
    LoginEvent.objects.create(user=user, result=result)


def authenticate(identifier, pin, code=""):
    """Return (user, error_code). Failed attempts are counted and lock the account."""
    user = User.objects.filter(
        Q(username=identifier.lower()) | Q(phone=identifier) | Q(email=identifier.lower())
    ).first()
    if user is None:
        User().set_password(pin)  # Same hashing cost, so timing does not reveal accounts.
        return None, "invalid_credentials"
    now = timezone.now()
    if user.locked_until and user.locked_until > now:
        log_login(user, "account_locked")
        return None, "account_locked"
    if not user.check_password(pin):
        record_failure(user, now)
        log_login(user, "invalid_credentials")
        return None, "invalid_credentials"
    if user.status != User.Status.ACTIVE:
        log_login(user, f"account_{user.status}")
        return None, f"account_{user.status}"
    if user.totp_confirmed:
        if not code:
            return None, "totp_required"
        if not totp.verify(user, code):
            record_failure(user, now)
            log_login(user, "invalid_code")
            return None, "invalid_code"
    user.failed_attempts, user.locked_until, user.last_login = 0, None, now
    user.save(update_fields=["failed_attempts", "locked_until", "last_login"])
    AuditLog.objects.create(actor=user, action="session.opened")
    log_login(user, "ok")
    return user, None


def open_session(user):
    token = secrets.token_urlsafe(32)
    DeviceSession.objects.create(user=user, token_hash=hash_token(token), expires_at=timezone.now() + SESSION_DURATION)
    return token


class VoiceRequired(Exception):
    pass


@transaction.atomic
def approve(user, actor, voice):
    """The approver confirms the voice part: the member's voice is only trusted after this."""
    if voice not in VOICES:
        raise VoiceRequired
    user.status = User.Status.ACTIVE
    user.save(update_fields=["status"])
    member = ensure_member(user)
    member.voice, member.voice_validated = voice, True
    member.save(update_fields=["voice", "voice_validated"])
    AuditLog.objects.create(actor=actor, action="account.approved", target=str(user.id))
    from notifications import services as alerts  # Imported here: notifications reads accounts.

    alerts.emit([user], "account_approved", user.pk)


ADMIN_ROLE = "Administrator"
ROLES = [ADMIN_ROLE, "President", "Choir master", "Discipline officer", "Treasurer", "Secretary", "Parent"]


class LastAdminError(Exception):
    pass


def role_group(name):
    group, _ = Group.objects.get_or_create(name=name)
    if name == ADMIN_ROLE:
        group.permissions.add(Permission.objects.get(codename="approve_user"))
    return group


def ensure_another_admin(user):
    """Refuse any change that would leave the choir without an active administrator."""
    admins = User.objects.filter(status=User.Status.ACTIVE, groups__name=ADMIN_ROLE)
    if admins.filter(id=user.id).exists() and not admins.exclude(id=user.id).exists():
        raise LastAdminError


@transaction.atomic
def set_roles(user, roles, actor):
    if ADMIN_ROLE not in roles:
        ensure_another_admin(user)
    user.groups.set([role_group(name) for name in roles])
    # Without a staff role there is nobody to stand in for
    if user.roll_stand_in and not STAND_IN_ROLES & set(roles):
        user.roll_stand_in = False
        user.save(update_fields=["roll_stand_in"])
    AuditLog.objects.create(actor=actor, action="account.roles_changed", target=str(user.id))


class NotStaffError(Exception):
    pass


@transaction.atomic
def set_stand_in(user, value, actor):
    if value and not STAND_IN_ROLES & {group.name for group in user.groups.all()}:
        raise NotStaffError
    user.roll_stand_in = value
    user.save(update_fields=["roll_stand_in"])
    AuditLog.objects.create(actor=actor, action="account.stand_in_changed", target=f"{user.id}:{'on' if value else 'off'}")


@transaction.atomic
def suspend(user, actor):
    ensure_another_admin(user)
    user.status = User.Status.SUSPENDED
    user.save(update_fields=["status"])
    DeviceSession.objects.filter(user=user).delete()
    AuditLog.objects.create(actor=actor, action="account.suspended", target=str(user.id))


@transaction.atomic
def confirm_totp(user, keep):
    user.totp_confirmed = True
    user.save(update_fields=["totp_confirmed"])
    DeviceSession.objects.filter(user=user).exclude(pk=keep.pk).delete()
    AuditLog.objects.create(actor=user, action="account.totp_enabled", target=str(user.id))
