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

    def days(self):
        return [int(day) for day in self.weekdays.split(",") if day]
