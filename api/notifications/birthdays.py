"""Ring the bell on a member's birthday. Birth dates are visible to the whole choir by rule."""
from calendar import isleap
from datetime import datetime
from zoneinfo import ZoneInfo

from members.models import Member

from . import services


def announce(today=None):
    today = today or datetime.now(ZoneInfo("Africa/Lubumbashi")).date()
    days = [today.day]
    # Born on 29 February: celebrated on the 28th in other years.
    if today.month == 2 and today.day == 28 and not isleap(today.year):
        days.append(29)
    born = Member.objects.exclude(status=Member.Status.FORMER).filter(
        birth_date__month=today.month, birth_date__day__in=days)
    for member in born:
        # One alert per person and per year, however often the app is opened.
        services.emit(services.everyone(), "birthday", f"{member.pk.hex}:{today.year}", member.full_name)
