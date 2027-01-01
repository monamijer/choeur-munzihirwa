"""Figures and journals for the administrator. Read only: nothing here changes data."""
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import connection
from django.db.models import Sum
from django.utils import timezone

from accounts.models import AuditLog, DeviceSession, LoginEvent, User
from attendance.models import Rehearsal
from cash.models import CashEntry, PaymentRequest
from members.models import Member

PAGE = 50
ADULT_AGE_YEARS = 18
ZONE = ZoneInfo("Africa/Lubumbashi")
RECENT = 5


def week():
    """The last seven days in the choir's time zone, oldest first: actions done and sign-ins refused."""
    today = datetime.now(ZONE).date()
    days = []
    for back in range(6, -1, -1):
        day = today - timedelta(days=back)
        start = datetime.combine(day, time.min, ZONE)
        end = start + timedelta(days=1)
        days.append({
            "day": day.isoformat(),
            "actions": AuditLog.objects.filter(at__gte=start, at__lt=end).count(),
            "refused": LoginEvent.objects.filter(at__gte=start, at__lt=end).exclude(result__in=["ok", "logout"]).count(),
        })
    return days


def dashboard():
    now = timezone.now()
    day_ago = now - timedelta(days=1)
    today = timezone.localdate()
    adult_since = today.replace(year=today.year - ADULT_AGE_YEARS)
    accounts = {status.value: User.objects.filter(status=status.value).count() for status in User.Status}
    totals = {
        row["direction"]: row["total"] or 0
        for row in CashEntry.objects.values("direction").annotate(total=Sum("amount"))
    }
    return {
        "accounts": accounts,
        "members": {
            "active": Member.objects.filter(status=Member.Status.ACTIVE).count(),
            "minors": Member.objects.filter(birth_date__gt=adult_since).count(),
            "without_alb": Member.objects.filter(status=Member.Status.ACTIVE, alb_date=None).count(),
        },
        "payments_waiting": PaymentRequest.objects.filter(status=PaymentRequest.Status.PENDING).count(),
        "balance": totals.get("in", 0) - totals.get("out", 0),
        "refused_sign_ins_24h": LoginEvent.objects.filter(at__gte=day_ago).exclude(result__in=["ok", "logout"]).count(),
        "actions_24h": AuditLog.objects.filter(at__gte=day_ago).count(),
        "week": week(),
        "recent": activity(limit=RECENT)["items"],
    }


def _page(queryset, before, limit):
    if before:
        queryset = queryset.filter(pk__lt=before)
    rows = list(queryset.order_by("-pk")[: limit + 1])
    more = len(rows) > limit
    return rows[:limit], (rows[limit - 1].pk if more else None)


def activity(before=None, prefix="", limit=PAGE):
    queryset = AuditLog.objects.select_related("actor")
    if prefix:
        queryset = queryset.filter(action__startswith=prefix)
    rows, next_page = _page(queryset, before, limit)
    items = [
        {"id": row.pk, "at": row.at, "actor": row.actor.full_name if row.actor else None, "action": row.action, "target": row.target}
        for row in rows
    ]
    return {"items": items, "next": next_page}


def sign_ins(before=None, result="", limit=PAGE):
    queryset = LoginEvent.objects.select_related("user")
    if result == "refused":
        queryset = queryset.exclude(result__in=["ok", "logout"])
    elif result:
        queryset = queryset.filter(result=result)
    rows, next_page = _page(queryset, before, limit)
    return {"items": [{"id": row.pk, "at": row.at, "user": row.user.full_name, "result": row.result} for row in rows], "next": next_page}


def system():
    size = None
    if connection.vendor == "sqlite" and connection.settings_dict["NAME"] != ":memory:":
        try:
            size = connection.settings_dict["NAME"].stat().st_size
        except (AttributeError, OSError):
            size = None
    # Only what the administrator can act on: no language, framework or version numbers
    return {
        "database_bytes": size,
        "server_time": timezone.now(),
        "time_zone": settings.TIME_ZONE,
        "counts": {
            "accounts": User.objects.count(),
            "members": Member.objects.count(),
            "rehearsals": Rehearsal.objects.count(),
            "cash_entries": CashEntry.objects.count(),
            "journal_entries": AuditLog.objects.count(),
            "sign_ins": LoginEvent.objects.count(),
            "open_sessions": DeviceSession.objects.filter(expires_at__gt=timezone.now()).count(),
        },
    }
