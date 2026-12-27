import uuid

from django.conf import settings
from django.db import models


class DueSetting(models.Model):
    amount = models.PositiveIntegerField()
    effective_month = models.DateField(unique=True)


class Pledge(models.Model):
    member = models.ForeignKey("members.Member", on_delete=models.PROTECT)
    amount = models.PositiveIntegerField()
    effective_month = models.DateField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["member", "effective_month"], name="one_pledge_per_month")]


class CashEntry(models.Model):
    """Never edited or deleted: a mistake is cancelled by a negative counter-entry."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    direction = models.CharField(max_length=3, choices=[("in", "in"), ("out", "out")])
    category = models.CharField(max_length=8, choices=[(c, c) for c in ("dues", "donation", "expense")])
    amount = models.IntegerField()  # Congolese francs, no decimals.
    member = models.ForeignKey("members.Member", null=True, blank=True, on_delete=models.PROTECT)
    label = models.CharField(max_length=120, blank=True)
    occurred_on = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    reverses = models.OneToOneField("self", null=True, blank=True, on_delete=models.PROTECT, related_name="reversal")


class PaymentRequest(models.Model):
    """A member declares a payment and names the treasurer who checks it. Approval writes the cash entry."""

    class Status(models.TextChoices):
        PENDING = "pending"
        APPROVED = "approved"
        REJECTED = "rejected"
        CANCELLED = "cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)  # Chosen by the phone.
    member = models.ForeignKey("members.Member", on_delete=models.PROTECT, related_name="payment_requests")
    treasurer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="payment_checks")
    amount = models.PositiveIntegerField()  # Congolese francs.
    paid_on = models.DateField()
    note = models.CharField(max_length=60, blank=True)  # For example a mobile money reference.
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    reject_reason = models.CharField(max_length=100, blank=True)
    entry = models.OneToOneField(CashEntry, null=True, blank=True, on_delete=models.PROTECT, related_name="request")

    class Meta:
        ordering = ["-created_at"]
