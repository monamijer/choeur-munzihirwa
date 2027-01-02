import uuid
from datetime import time, timedelta

from django.db import models

LOCK_AFTER = timedelta(hours=48)


class Rehearsal(models.Model):
    # The id is created on the phone, so resending an offline rehearsal cannot duplicate it.
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    place = models.CharField(max_length=80, blank=True)
    # Each step of the follow-up happens once; the time is kept so the logs can say when
    reminded_at = models.DateTimeField(null=True, blank=True)
    missed_logged_at = models.DateTimeField(null=True, blank=True)
    counted_at = models.DateTimeField(null=True, blank=True)

    @property
    def locked_at(self):
        return self.ends_at + LOCK_AFTER


class Attendance(models.Model):
    class Status(models.TextChoices):
        PRESENT = "present"
        ABSENT = "absent"
        LATE = "late"
        EXCUSED = "excused"

    rehearsal = models.ForeignKey(Rehearsal, on_delete=models.PROTECT)
    member = models.ForeignKey("members.Member", on_delete=models.PROTECT)
    status = models.CharField(max_length=7, choices=Status.choices)
    captured_at = models.DateTimeField()
    received_late = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["rehearsal", "member"], name="one_mark_per_member")]


class Schedule(models.Model):
    """The choir's usual rehearsal days. A single row, edited by the administrator."""

    weekdays = models.CharField(max_length=13, blank=True)  # "2,5" with Monday as 0.
    starts = models.TimeField(default=time(15, 0))
    hours = models.PositiveSmallIntegerField(default=2)
    place = models.CharField(max_length=80, blank=True)
    # How long before the rehearsal the staff are reminded to take the roll
    reminder_minutes = models.PositiveSmallIntegerField(default=30)
    # To sing on a Sunday: at least this many roll calls attended in the week before, and optionally dues up to date
    min_rolls = models.PositiveSmallIntegerField(default=3)
    require_dues = models.BooleanField(default=False)

    def days(self):
        return [int(day) for day in self.weekdays.split(",") if day]


class SungMass(models.Model):
    """A Sunday Mass the choir sang. The parish has three each Sunday, so the date alone is not enough."""

    date = models.DateField()
    mass = models.PositiveSmallIntegerField()  # 1, 2 or 3
    recorded_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT)
    recorded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "mass"]
        constraints = [
            models.UniqueConstraint(fields=["date", "mass"], name="one_record_per_mass"),
            models.CheckConstraint(condition=models.Q(mass__gte=1, mass__lte=3), name="mass_is_one_to_three"),
        ]

