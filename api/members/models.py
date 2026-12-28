import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from .voices import VOICE_CHOICES


class Member(models.Model):
    class Status(models.TextChoices):
        TRAINEE = "trainee"
        ACTIVE = "active"
        SUSPENDED = "suspended"
        FORMER = "former"  # Members are never deleted: history refers to them.

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    full_name = models.CharField(max_length=120)
    birth_date = models.DateField(null=True, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    joined_on = models.DateField(null=True, blank=True)
    guardian_name = models.CharField(max_length=120, blank=True)
    father_name = models.CharField(max_length=120, blank=True)
    mother_name = models.CharField(max_length=120, blank=True)
    guardian_phone = models.CharField(max_length=20, blank=True)
    consent_on = models.DateField(null=True, blank=True)
    is_exempt = models.BooleanField(default=False)
    sex = models.CharField(max_length=1, choices=[("F", "female"), ("M", "male")], blank=True)
    birthplace = models.CharField(max_length=80, blank=True)
    bio = models.CharField(max_length=280, blank=True)
    # A small JPEG as a data URL: it travels with JSON and with the encrypted backup.
    photo = models.TextField(blank=True)
    voice = models.CharField(max_length=10, choices=VOICE_CHOICES, blank=True)
    voice_validated = models.BooleanField(default=False)
    alb_date = models.DateField(null=True, blank=True)  # The day the member took the alb; set by staff.
    # Fields the member chose to show to the choir. The birth date is always shown.
    public_fields = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE)

    class Meta:
        ordering = ["full_name"]

    @property
    def needs_consent(self):
        if not self.birth_date or self.consent_on:
            return False
        today, born = timezone.localdate(), self.birth_date
        return today.year - born.year - ((today.month, today.day) < (born.month, born.day)) < 18


class Presidency(models.Model):
    """One term of a president of the choir. Terms are never deleted: they are the choir's memory."""

    name = models.CharField(max_length=80)
    member = models.ForeignKey(Member, null=True, blank=True, on_delete=models.PROTECT, related_name="presidencies")
    started_on = models.DateField()
    ended_on = models.DateField(null=True, blank=True)  # Empty while the term is running.
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")

    class Meta:
        ordering = ["-started_on"]
        constraints = [models.CheckConstraint(
            condition=models.Q(ended_on__isnull=True) | models.Q(ended_on__gte=models.F("started_on")), name="presidency_dates_in_order")]


class HistoryItem(models.Model):
    """A story or a photo of the choir's history."""

    id = models.BigAutoField(primary_key=True)
    title = models.CharField(max_length=120)
    body = models.TextField(blank=True)
    happened_on = models.DateField(null=True, blank=True)
    # A re-encoded JPEG without metadata, as a data URL: it travels with the encrypted backup.
    photo = models.TextField(blank=True)
    in_carousel = models.BooleanField(default=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = [models.F("happened_on").desc(nulls_last=True), "-created_at"]
