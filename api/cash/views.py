from datetime import timedelta

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from accounts.models import AuditLog
from members.models import Member
from members.permissions import allowed

from . import services
from .models import CashEntry, DueSetting, PaymentRequest, Pledge

LOCK_AFTER = timedelta(hours=24)


def needs(permission):
    class Needs(BasePermission):
        def has_permission(self, request, view):
            return request.user.is_authenticated and permission in allowed(request.user)

    return Needs


def audit(request, action, target=""):
    AuditLog.objects.create(actor=request.user, action=action, target=str(target))


def balance():
    totals = CashEntry.objects.aggregate(
        income=Sum("amount", filter=Q(direction="in")), spent=Sum("amount", filter=Q(direction="out")))
    return (totals["income"] or 0) - (totals["spent"] or 0)


class EntrySerializer(serializers.Serializer):
    id = serializers.UUIDField()  # Chosen by the phone: a double tap cannot record twice.
    category = serializers.ChoiceField(["dues", "donation", "expense"])
    amount = serializers.IntegerField(min_value=1, max_value=100_000_000)
    member = serializers.PrimaryKeyRelatedField(queryset=Member.objects.all(), allow_null=True, required=False)
    label = serializers.CharField(max_length=120, allow_blank=True, required=False)
    def validate(self, data):
        if data["category"] == "dues" and not data.get("member"):
            raise serializers.ValidationError({"member": "required"})
        if data["category"] == "expense" and not data.get("label"):
            raise serializers.ValidationError({"label": "required"})
        if data["category"] == "expense":
            if data["amount"] > balance():
                raise serializers.ValidationError({"amount": "over_balance"})
        else:
            # Money received starts at the due amount: the member's own, or the default one.
            month = max(services.FIRST_MONTH, services.today().replace(day=1))
            member = data.get("member")
            least = services.monthly_amount(member, month) if member else services.default_amount(month)
            if data["amount"] < least:
                raise serializers.ValidationError({"amount": "below_default"})
        return data


class AmountSerializer(serializers.Serializer):
    amount = serializers.IntegerField(min_value=100, max_value=1_000_000)


@api_view(["GET"])
@permission_classes([needs("cash.read")])
def overview(request):
    totals = CashEntry.objects.aggregate(
        income=Sum("amount", filter=Q(direction="in")), spent=Sum("amount", filter=Q(direction="out")))
    entries = CashEntry.objects.select_related("member", "reversal").order_by("-created_at")[:50]
    return Response({
        "balance": (totals["income"] or 0) - (totals["spent"] or 0),
        "default": services.default_amount(services.next_month(services.today())),
        "members": [{"id": m.id, "full_name": m.full_name, **services.statement(m)}
                    for m in Member.objects.exclude(status="former")],
        "entries": [{
            "id": e.id, "direction": e.direction, "amount": e.amount, "occurred_on": e.occurred_on,
            "label": e.label or (e.member.full_name if e.member else ""), "category": e.category,
            "cancellable": e.reverses_id is None and not hasattr(e, "reversal"),
        } for e in entries],
    })


@api_view(["POST"])
@permission_classes([needs("cash.write")])
def create(request):
    # A retry of an entry already recorded must not be judged again.
    if CashEntry.objects.filter(pk=str(request.data.get("id") or "") or None).exists():
        return Response(status=200)
    data = EntrySerializer(data=request.data)
    data.is_valid(raise_exception=True)
    values = dict(data.validated_data)
    values["direction"] = "out" if values["category"] == "expense" else "in"
    values["occurred_on"] = services.today()  # Never typed: the moment of recording.
    entry, is_new = CashEntry.objects.get_or_create(
        id=values.pop("id"), defaults={**values, "created_by": request.user})
    if is_new:
        audit(request, "cash.recorded", entry.pk)
        services.announce_entry(entry, request.user)
    return Response(status=201 if is_new else 200)


@api_view(["POST"])
@transaction.atomic
def void(request, entry_id):
    entry = CashEntry.objects.filter(pk=entry_id, reverses=None, reversal=None).first()
    if entry is None:
        return Response({"code": "not_found"}, status=404)
    rights = allowed(request.user)
    fresh = timezone.now() - entry.created_at < LOCK_AFTER
    # Within 24 h the cashier fixes a mistake; afterwards a different person must approve.
    own = entry.created_by_id == request.user.id
    if not ((fresh and "cash.write" in rights) or ("cash.approve" in rights and not own)):
        return Response({"code": "cash_locked"}, status=403)
    reason = str(request.data.get("reason", "")).strip()[:100]
    if not reason:
        return Response({"code": "reason_required"}, status=400)
    CashEntry.objects.create(
        direction=entry.direction, category=entry.category, amount=-entry.amount, member=entry.member,
        label=reason, occurred_on=services.today(), created_by=request.user, reverses=entry)
    audit(request, "cash.cancelled", entry.pk)
    return Response(status=204)


@api_view(["POST"])
@permission_classes([needs("cash.approve")])
def set_default(request):
    data = AmountSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    month = max(services.FIRST_MONTH, services.next_month(services.today()))
    DueSetting.objects.update_or_create(effective_month=month, defaults=data.validated_data)
    audit(request, "cash.default_changed", data.validated_data["amount"])
    return Response(status=204)


@api_view(["GET", "POST"])
def my_dues(request):
    """A member's own statement; POST raises the monthly pledge from next month."""
    member = Member.objects.filter(user=request.user).first()
    if member is None:
        return Response({"code": "no_member"}, status=404)
    if request.method == "POST":
        data = AmountSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        month = max(services.FIRST_MONTH, services.next_month(services.today()))
        if data.validated_data["amount"] < services.default_amount(month):
            return Response({"code": "below_default"}, status=400)
        Pledge.objects.update_or_create(member=member, effective_month=month, defaults=data.validated_data)
        audit(request, "cash.pledged", member.pk)
    return Response(services.statement(member))


class RequestSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    treasurer = serializers.UUIDField()
    amount = serializers.IntegerField(min_value=100, max_value=1_000_000)
    paid_on = serializers.DateField()
    note = serializers.CharField(max_length=60, allow_blank=True, required=False)


def card(r, for_treasurer=False):
    data = {"id": r.id, "amount": r.amount, "paid_on": r.paid_on, "note": r.note, "status": r.status,
            "created_at": r.created_at, "reject_reason": r.reject_reason, "treasurer": r.treasurer.full_name}
    if for_treasurer:
        data["member"] = r.member.full_name
    return data


def failure(error):
    return Response({"code": error.code}, status=error.status)


@api_view(["GET"])
def treasurers(request):
    return Response([{"id": u.id, "full_name": u.full_name} for u in services.treasurers() if u.pk != request.user.pk])


@api_view(["GET", "POST"])
def requests(request):
    """GET: my own requests, plus the ones waiting for me when I am a treasurer. POST: declare a payment."""
    member = Member.objects.filter(user=request.user).first()
    if request.method == "POST":
        if member is None:
            return Response({"code": "no_member"}, status=404)
        data = RequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        values = data.validated_data
        try:
            created, is_new = services.create_request(
                request.user, member, values["id"], values["treasurer"], values["amount"], values["paid_on"], values.get("note", ""))
        except services.RequestError as error:
            return failure(error)
        return Response(card(created), status=201 if is_new else 200)
    mine = PaymentRequest.objects.filter(member=member).select_related("treasurer")[:30] if member else []
    to_check = PaymentRequest.objects.filter(treasurer=request.user).select_related("member", "treasurer")[:50] \
        if "cash.write" in allowed(request.user) else []
    return Response({
        "mine": [card(r) for r in mine],
        "to_check": [card(r, True) for r in to_check],
        "waiting": sum(r.status == "pending" for r in to_check),
    })


def decide(request, request_id, action):
    try:
        return Response(card(action(), True))
    except services.RequestError as error:
        return failure(error)


@api_view(["POST"])
def approve_request(request, request_id):
    return decide(request, request_id, lambda: services.approve_request(request.user, request_id))


@api_view(["POST"])
def reject_request(request, request_id):
    return decide(request, request_id, lambda: services.reject_request(request.user, request_id, request.data.get("reason")))


@api_view(["POST"])
def cancel_request(request, request_id):
    member = Member.objects.filter(user=request.user).first()
    if member is None:
        return Response({"code": "no_member"}, status=404)
    return decide(request, request_id, lambda: services.cancel_request(request.user, member, request_id))
