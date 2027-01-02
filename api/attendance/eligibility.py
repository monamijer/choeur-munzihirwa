"""Who may sing at the coming Sunday Mass: roll calls attended in the week before, and optionally dues up to date."""
from datetime import datetime, time, timedelta

from cash import services as cash

from .models import Attendance, Rehearsal, Schedule
from .schedule import LOCAL

SUNDAY = 6


def next_mass_day(today):
    """The Sunday that counts: today when it is a Sunday, otherwise the next one."""
    return today + timedelta(days=(SUNDAY - today.weekday()) % 7)


def week_before(mass_day):
    start = datetime.combine(mass_day - timedelta(days=7), time.min, LOCAL)
    return start, datetime.combine(mass_day, time.min, LOCAL)


def required_rolls(settings, start, end):
    """Never more than the rehearsals that took place that week, so a short week locks nobody out."""
    held = Rehearsal.objects.filter(starts_at__gte=start, starts_at__lt=end).count()
    return min(settings.min_rolls, held)


def eligibility(member, today=None):
    today = today or cash.today()
    settings = Schedule.objects.first() or Schedule()
    mass_day = next_mass_day(today)
    start, end = week_before(mass_day)
    attended = Attendance.objects.filter(
        member=member, rehearsal__starts_at__gte=start, rehearsal__starts_at__lt=end,
        status__in=[Attendance.Status.PRESENT, Attendance.Status.LATE],
    ).count()
    required = required_rolls(settings, start, end)
    # None means the choir does not ask for it
    dues_ok = cash.statement(member)["late_months"] == 0 if settings.require_dues else None
    return {
        "mass_day": mass_day, "attended": attended, "required": required, "dues_ok": dues_ok,
        "eligible": attended >= required and dues_ok is not False,
    }
