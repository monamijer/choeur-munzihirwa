"""Create the next usual rehearsal when someone opens the app (the free host has no scheduler)."""
import uuid
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.db.models import Q
from django.utils import timezone

from accounts.models import AuditLog, User
from members.permissions import STAND_IN_ROLES, TAKE, roles_with
from notifications import services as alerts

from .models import Attendance, Rehearsal, Schedule

LOCAL = ZoneInfo("Africa/Lubumbashi")


def upcoming(schedule, now, count=1):
    """The next start times that follow the usual days, in the choir's own time."""
    days, found, day = schedule.days(), [], now.astimezone(LOCAL).date()
    while days and len(found) < count:
        start = datetime.combine(day, schedule.starts, LOCAL)
        if day.weekday() in days and start > now:
            found.append(start)
        day += timedelta(days=1)
    return found


def ensure_next():
    schedule = Schedule.objects.first()
    if schedule is None:
        return
    for start in upcoming(schedule, timezone.now()):
        day_start = datetime.combine(start.date(), datetime.min.time(), LOCAL)
        # A rehearsal already entered by hand for that day is enough.
        if Rehearsal.objects.filter(starts_at__gte=day_start, starts_at__lt=day_start + timedelta(days=1)).exists():
            continue
        # The same date always gives the same id, so two phones cannot create it twice.
        rehearsal, is_new = Rehearsal.objects.get_or_create(
            id=uuid.uuid5(uuid.NAMESPACE_URL, f"rehearsal:{start.date()}"),
            defaults={"starts_at": start, "ends_at": start + timedelta(hours=schedule.hours), "place": schedule.place},
        )
        if is_new:
            alerts.emit(alerts.everyone(), "rehearsal", rehearsal.pk)


# Phones often send the roll a little after the end, so nobody is called "missing" straight away
MISSED_AFTER = timedelta(hours=1)
# Older rehearsals are history, not news
RECENT = timedelta(days=14)


def claim(rehearsal, field, now):
    """Marks one follow-up step as done; False when another request already did it."""
    return Rehearsal.objects.filter(pk=rehearsal.pk, **{f"{field}__isnull": True}).update(**{field: now}) == 1


def follow_up(now=None):
    """Reminds the roll-takers, logs a roll never taken, and announces how many came.

    The free host has no scheduler, so this runs when someone opens the app. Each step is claimed
    first, which makes it safe when several phones open the app at the same moment.
    """
    now = now or timezone.now()
    lead = timedelta(minutes=(Schedule.objects.first() or Schedule()).reminder_minutes)
    takers = Q(groups__name__in=roles_with(TAKE)) | Q(roll_stand_in=True, groups__name__in=STAND_IN_ROLES)
    staff = list(User.objects.filter(takers, status=User.Status.ACTIVE).distinct())
    recent = Rehearsal.objects.filter(ends_at__gt=now - RECENT)
    for rehearsal in recent.filter(reminded_at__isnull=True, starts_at__lte=now + lead, ends_at__gt=now):
        if claim(rehearsal, "reminded_at", now):
            alerts.emit(staff, "roll_call", rehearsal.pk, rehearsal.starts_at.isoformat())
    for rehearsal in recent.filter(missed_logged_at__isnull=True, ends_at__lte=now - MISSED_AFTER):
        if not Attendance.objects.filter(rehearsal=rehearsal).exists() and claim(rehearsal, "missed_logged_at", now):
            AuditLog.objects.create(actor=None, action="attendance.missed", target=str(rehearsal.pk))
    for rehearsal in recent.filter(counted_at__isnull=True, ends_at__lte=now):
        marks = Attendance.objects.filter(rehearsal=rehearsal)
        if marks.exists() and claim(rehearsal, "counted_at", now):
            present = marks.filter(status__in=[Attendance.Status.PRESENT, Attendance.Status.LATE]).count()
            alerts.emit(alerts.everyone(), "presence_count", rehearsal.pk, present)
