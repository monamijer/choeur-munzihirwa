from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils.dateparse import parse_date
from rest_framework import serializers
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from accounts.models import AuditLog, User

from .identity import taken
from .importer import read_rows
from . import services
from .linking import ensure_member
from .models import Member, Presidency
from .profile import own_card, public_card, update_profile
from .permissions import WRITE, MemberPermission, allowed


class MemberSerializer(serializers.ModelSerializer):
    account = serializers.SlugRelatedField(
        source="user", slug_field="username", queryset=User.objects.all(), required=False, allow_null=True
    )
    needs_consent = serializers.BooleanField(read_only=True)

    class Meta:
        model = Member
        exclude = ["user", "photo"]
        # The voice is confirmed when an account is approved, and what is shown is the member's own choice
        read_only_fields = ["voice_validated", "public_fields"]

    def validate(self, data):
        user = data.get("user")
        if user and Member.objects.filter(user=user).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError({"account": "already_linked"})
        account = data.get("user", getattr(self.instance, "user", None))
        if account:
            for field in ("phone", "email"):
                if field in data and taken(account, field, data[field]):
                    raise serializers.ValidationError({field: "already_used"})
        born = data.get("birth_date", getattr(self.instance, "birth_date", None))
        try:
            services.check_alb_date(data.get("alb_date"), born)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.message_dict)
        return data


def audit(request, action, target=""):
    AuditLog.objects.create(actor=request.user, action=action, target=str(target))


@api_view(["GET", "POST"])
@permission_classes([MemberPermission])
def member_list(request):
    if request.method == "POST":
        data = MemberSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        member = data.save()
        audit(request, "member.created", member.pk)
        return Response(data.data, status=201)
    members = MemberSerializer(Member.objects.select_related("user"), many=True).data
    if WRITE not in allowed(request.user):  # Readers only get what their task needs.
        members = [{k: m[k] for k in ("id", "full_name", "status")} for m in members]
    return Response(members)


@api_view(["PATCH"])
@permission_classes([MemberPermission])
def member_detail(request, member_id):
    member = Member.objects.filter(pk=member_id).first()
    if member is None:
        return Response({"code": "not_found"}, status=404)
    data = MemberSerializer(member, data=request.data, partial=True)
    data.is_valid(raise_exception=True)
    data.save()
    audit(request, "member.updated", member.pk)
    return Response(data.data)


def key(name, birth_date):
    return " ".join(name.split()).casefold(), str(birth_date or "")


@api_view(["POST"])
@permission_classes([MemberPermission])
@parser_classes([MultiPartParser])
@transaction.atomic
def member_import(request):
    file = request.FILES.get("file")
    if file is None or file.size > 1_000_000:
        return Response({"code": "unreadable_file"}, status=400)
    known = {key(*row) for row in Member.objects.values_list("full_name", "birth_date")}
    new, errors, duplicates = [], [], 0
    try:
        for line, row, bad in read_rows(file):
            serializer = MemberSerializer(data={k: v for k, v in row.items() if v is not None})
            if bad or not serializer.is_valid():
                errors.append({"line": line, "field": bad or next(iter(serializer.errors))})
                continue
            identity = key(row["full_name"], row.get("birth_date"))
            if identity in known:
                duplicates += 1
                continue
            known.add(identity)
            new.append(Member(**serializer.validated_data))
    except ValueError as error:
        return Response({"code": str(error)}, status=400)
    commit = request.data.get("commit") == "1"
    if commit and errors:  # All or nothing: fix the file, then import again.
        return Response({"code": "has_errors"}, status=400)
    if commit:
        Member.objects.bulk_create(new)
        audit(request, "members.imported", len(new))
    return Response({
        "new": len(new), "duplicates": duplicates, "errors": errors[:20],
        "needs_consent": sum(m.needs_consent for m in new), "saved": commit,
    })


@api_view(["POST"])
@permission_classes([MemberPermission])
def my_member(request):
    """Administrators and secretaries create their own record; others get one at approval."""
    audit(request, "member.self_linked", ensure_member(request.user).pk)
    return Response(status=204)


@api_view(["GET", "PATCH"])
def my_profile(request):
    """Everybody edits their own profile, and only their own."""
    member = ensure_member(request.user)
    if request.method == "PATCH":
        try:
            update_profile(member, request.data)
        except DjangoValidationError as error:
            return Response(error.message_dict, status=400)
        audit(request, "profile.updated", member.pk)
    return Response(own_card(member))


@api_view(["GET"])
def choir(request):
    """The choir directory: names, birthdays, and only the fields each person made public."""
    members = Member.objects.exclude(status=Member.Status.FORMER).exclude(user=None)
    return Response([public_card(m) for m in members])


def term_card(term):
    return {"id": term.id, "name": term.name, "started_on": term.started_on, "ended_on": term.ended_on}


@api_view(["GET", "POST"])
def presidents(request):
    """Everybody reads the list of presidents; only an administrator adds a term."""
    if request.method == "POST":
        if "presidents.write" not in allowed(request.user):
            return Response({"code": "forbidden"}, status=403)
        started_on = parse_date(str(request.data.get("started_on", "")))
        ended_on = parse_date(str(request.data.get("ended_on") or "")) if request.data.get("ended_on") else None
        try:
            member = Member.objects.filter(pk=request.data["member"]).first() if request.data.get("member") else None
        except (ValueError, DjangoValidationError):
            return Response({"code": "not_found"}, status=404)
        if started_on is None or (request.data.get("ended_on") and ended_on is None):
            return Response({"code": "invalid_date"}, status=400)
        try:
            term = services.add_presidency(request.user, request.data.get("name", ""), started_on, ended_on, member)
        except services.PresidencyError as error:
            return Response({"code": error.code}, status=error.status)
        return Response(term_card(term), status=201)
    return Response([term_card(term) for term in Presidency.objects.all()])


@api_view(["PATCH"])
def president_detail(request, term_id):
    """Correct a term (name, start, end). The administrator only; every change is logged."""
    if "presidents.write" not in allowed(request.user):
        return Response({"code": "forbidden"}, status=403)
    changes = {}
    if "name" in request.data:
        changes["name"] = str(request.data["name"])
    for key in ("started_on", "ended_on"):
        if key in request.data:
            raw = request.data[key]
            value = parse_date(str(raw)) if raw else None
            if (raw and value is None) or (key == "started_on" and value is None):
                return Response({"code": "invalid_date"}, status=400)
            changes[key] = value
    try:
        return Response(term_card(services.change_presidency(request.user, term_id, **changes)))
    except services.PresidencyError as error:
        return Response({"code": error.code}, status=error.status)


@api_view(["POST"])
def end_president(request, term_id):
    if "presidents.write" not in allowed(request.user):
        return Response({"code": "forbidden"}, status=403)
    ended_on = parse_date(str(request.data.get("ended_on", "")))
    if ended_on is None:
        return Response({"code": "invalid_date"}, status=400)
    try:
        return Response(term_card(services.end_presidency(request.user, term_id, ended_on)))
    except services.PresidencyError as error:
        return Response({"code": error.code}, status=error.status)


def _ceremony_failure(error):
    return Response({"code": error.code, "names": error.names}, status=error.status)


@api_view(["GET", "POST"])
def alb_history(request):
    """Everybody reads the ceremonies; the administrator and the president record a whole ceremony at once."""
    if request.method == "GET":
        return Response(services.alb_ceremonies())
    if "alb.write" not in allowed(request.user):
        return Response({"code": "forbidden"}, status=403)
    alb_date = parse_date(str(request.data.get("date", "")))
    ids = request.data.get("members")
    if alb_date is None:
        return Response({"code": "invalid_date"}, status=400)
    if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
        return Response({"code": "no_members"}, status=400)
    try:
        saved = services.record_ceremony(request.user, alb_date, ids)
    except services.CeremonyError as error:
        return _ceremony_failure(error)
    return Response({"saved": saved}, status=201)


@api_view(["GET", "PATCH"])
def alb_day(request, day):
    """One ceremony: staff with alb.write read its members and may move it to another date."""
    if "alb.write" not in allowed(request.user):
        return Response({"code": "forbidden"}, status=403)
    alb_date = parse_date(day)
    if alb_date is None:
        return Response({"code": "invalid_date"}, status=400)
    if request.method == "GET":
        members = services.ceremony_members(alb_date)
        if not members:
            return Response({"code": "not_found"}, status=404)
        return Response({"date": alb_date, "members": members})
    new_date = parse_date(str(request.data.get("date", "")))
    if new_date is None:
        return Response({"code": "invalid_date"}, status=400)
    try:
        moved = services.move_ceremony(request.user, alb_date, new_date)
    except services.CeremonyError as error:
        return _ceremony_failure(error)
    return Response({"date": new_date, "count": moved})


@api_view(["DELETE"])
def alb_member(request, day, member_id):
    if "alb.write" not in allowed(request.user):
        return Response({"code": "forbidden"}, status=403)
    alb_date = parse_date(day)
    if alb_date is None:
        return Response({"code": "invalid_date"}, status=400)
    try:
        services.remove_from_ceremony(request.user, alb_date, member_id)
    except services.CeremonyError as error:
        return _ceremony_failure(error)
    return Response(status=204)
