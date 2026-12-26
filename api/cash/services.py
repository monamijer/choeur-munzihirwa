from datetime import date, datetime
from zoneinfo import ZoneInfo

from django.db.models import Sum

from .models import CashEntry, DueSetting, Pledge

FIRST_MONTH = date(2027, 1, 1)
BASE_AMOUNT = 1000


def today():
    return datetime.now(ZoneInfo("Africa/Lubumbashi")).date()


def next_month(day):
    return date(day.year + day.month // 12, day.month % 12 + 1, 1)


def default_amount(month):
    setting = DueSetting.objects.filter(effective_month__lte=month).order_by("-effective_month").first()
    return setting.amount if setting else BASE_AMOUNT


def monthly_amount(member, month):
    pledge = Pledge.objects.filter(member=member, effective_month__lte=month).order_by("-effective_month").first()
    return max(default_amount(month), pledge.amount if pledge else 0)


def first_due_month(member):
    joined = member.joined_on
    if not joined:
        return FIRST_MONTH
    start = joined if joined.day == 1 else next_month(joined)
    return max(FIRST_MONTH, start)


def statement(member, on=None):
    """Payments cover the oldest month first. A month is late once it has ended."""
    on = on or today()
    paid = CashEntry.objects.filter(member=member, category="dues").aggregate(total=Sum("amount"))["total"] or 0
    year_shown = max(on.year, FIRST_MONTH.year)  # Before 2027, show the first dues year.
    month, left, months = first_due_month(member), paid, []
    while not member.is_exempt and month <= date(year_shown, 12, 1):
        due = monthly_amount(member, month)
        covered = min(due, left)
        left -= covered
        months.append({"month": month, "due": due, "paid": covered})
        month = next_month(month)
    current = date(on.year, on.month, 1)
    late = [m for m in months if m["month"] < current and m["paid"] < m["due"]]
    year = [m for m in months if m["month"].year == year_shown]
    return {
        "monthly": 0 if member.is_exempt else monthly_amount(member, max(current, FIRST_MONTH)),
        "late_months": len(late),
        "late_amount": sum(m["due"] - m["paid"] for m in late),
        "year": year_shown,
        "year_due": sum(m["due"] for m in year),
        "year_paid": sum(m["paid"] for m in year),
        "advance": left,
    }
