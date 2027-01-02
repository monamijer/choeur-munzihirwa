"""Create the next usual rehearsal when someone opens the app (the free host has no scheduler)."""
import uuid
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone

from notifications import services as alerts

from .models import Rehearsal, Schedule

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
