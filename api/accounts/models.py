import uuid

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models

from members.voices import VOICE_CHOICES


class User(AbstractBaseUser, PermissionsMixin):
    class Status(models.TextChoices):
        PENDING = "pending"
        ACTIVE = "active"
        SUSPENDED = "suspended"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=80, unique=True)
    full_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20, unique=True, null=True, blank=True)
    email = models.EmailField(unique=True, null=True, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    totp_secret = models.CharField(max_length=32, blank=True)
    totp_confirmed = models.BooleanField(default=False)
    totp_last_step = models.PositiveIntegerField(default=0)
    voice_requested = models.CharField(max_length=10, choices=VOICE_CHOICES, blank=True)
    # Designated by the administrator to take the roll when the discipline officer is away
    roll_stand_in = models.BooleanField(default=False)

    objects = BaseUserManager()
    USERNAME_FIELD = "username"

    class Meta:
        permissions = [("approve_user", "Can approve accounts")]


class DeviceSession(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()


class AuditLog(models.Model):
    """Append-only trail: rows are never updated or deleted by the application."""

    actor = models.ForeignKey(User, null=True, on_delete=models.PROTECT)
    action = models.CharField(max_length=40)
    target = models.CharField(max_length=80, blank=True)
    at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        if self.pk:
            raise PermissionError("Audit entries are immutable")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionError("Audit entries are immutable")


class LoginEvent(models.Model):
    """What happened at each sign-in attempt on an account; shown to its owner. Never edited."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="login_events")
    result = models.CharField(max_length=30)  # "ok", "logout" or the refusal code
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-at"]
