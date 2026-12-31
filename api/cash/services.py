from datetime import date, datetime
from zoneinfo import ZoneInfo

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from accounts.models import AuditLog, User
from members.permissions import CASH_READ, ROLE_PERMISSIONS, allowed

from notifications import services as alerts
from .models import CashEntry, DueSetting, PaymentRequest, Pledge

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


def schedule(member, on=None):
    """Month by month: what is due and what the payments cover, oldest month first."""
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
    return months, left, year_shown, on


def statement(member, on=None):
    """Payments cover the oldest month first. A month is late once it has ended."""
    months, left, year_shown, on = schedule(member, on)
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


# Payment requests: a member declares, the chosen treasurer checks.
class RequestError(Exception):
    def __init__(self, code, status=400):
        super().__init__(code)
        self.code, self.status = code, status


def treasurers():
    """Active accounts that can record cash: the people a member may choose from."""
    return [u for u in User.objects.filter(status=User.Status.ACTIVE, groups__name="Treasurer").distinct()
            if "cash.write" in allowed(u)]


def announce_entry(entry, actor):
    """Tells the people who follow the cash register that money came in or went out, except the one who did it."""
    roles = [role for role, rights in ROLE_PERMISSIONS.items() if CASH_READ in rights]
    watchers = User.objects.filter(status=User.Status.ACTIVE, groups__name__in=roles).exclude(pk=actor.pk).distinct()
    alerts.emit(list(watchers), "payment_out" if entry.direction == "out" else "payment_in", entry.pk, entry.amount)


def _log(actor, action, request):
    AuditLog.objects.create(actor=actor, action=action, target=str(request.pk))


@transaction.atomic
def create_request(user, member, request_id, treasurer_id, amount, paid_on, note=""):
    existing = PaymentRequest.objects.filter(pk=request_id).first()
    if existing:  # A double tap or a retry after a lost answer.
        if existing.member_id != member.pk:
            raise RequestError("not_found", 404)
        return existing, False
    treasurer = next((t for t in treasurers() if str(t.pk) == str(treasurer_id)), None)
    if treasurer is None:
        raise RequestError("invalid_treasurer")
    if treasurer.pk == user.pk:
        raise RequestError("own_request")  # Nobody validates their own payment.
    if paid_on > today():
        raise RequestError("invalid_date")
    request = PaymentRequest.objects.create(
        pk=request_id, member=member, treasurer=treasurer, amount=amount, paid_on=paid_on, note=note)
    _log(user, "cash.request_created", request)
    alerts.emit([treasurer], "payment_declared", request.pk, amount)
    return request, True


def _pending_for(user, request_id):
    request = PaymentRequest.objects.select_for_update().filter(pk=request_id).first()
    if request is None or request.treasurer_id != user.pk:
        raise RequestError("not_found", 404)
    return request


@transaction.atomic
def approve_request(user, request_id):
    request = _pending_for(user, request_id)
    if request.status == PaymentRequest.Status.APPROVED:
        return request  # Already done: a second tap changes nothing.
    if request.status != PaymentRequest.Status.PENDING:
        raise RequestError("already_decided", 409)
    if "cash.write" not in allowed(user):
        raise RequestError("not_found", 404)
    request.entry = CashEntry.objects.create(
        direction="in", category="dues", amount=request.amount, member=request.member,
        label=request.note, occurred_on=request.paid_on, created_by=user)
    request.status, request.decided_at, request.decided_by = PaymentRequest.Status.APPROVED, timezone.now(), user
    request.save()
    _log(user, "cash.request_approved", request)
    announce_entry(request.entry, user)
    alerts.emit([request.member.user], "payment_approved", request.pk, request.amount)
    return request


@transaction.atomic
def reject_request(user, request_id, reason):
    reason = (reason or "").strip()[:100]
    if not reason:
        raise RequestError("reason_required")
    request = _pending_for(user, request_id)
    if request.status == PaymentRequest.Status.REJECTED:
        return request
    if request.status != PaymentRequest.Status.PENDING:
        raise RequestError("already_decided", 409)
    request.status, request.reject_reason = PaymentRequest.Status.REJECTED, reason
    request.decided_at, request.decided_by = timezone.now(), user
    request.save()
    _log(user, "cash.request_rejected", request)
    alerts.emit([request.member.user], "payment_rejected", request.pk, request.amount)
    return request


@transaction.atomic
def cancel_request(user, member, request_id):
    request = PaymentRequest.objects.select_for_update().filter(pk=request_id, member=member).first()
    if request is None:
        raise RequestError("not_found", 404)
    if request.status == PaymentRequest.Status.CANCELLED:
        return request
    if request.status != PaymentRequest.Status.PENDING:
        raise RequestError("already_decided", 409)
    request.status, request.decided_at, request.decided_by = PaymentRequest.Status.CANCELLED, timezone.now(), user
    request.save()
    _log(user, "cash.request_cancelled", request)
    return request
