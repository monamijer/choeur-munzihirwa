from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from accounts.models import AuditLog, User

from .importer import read_rows
from .linking import ensure_member
from .models import Member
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

    def validate(self, data):
        user = data.get("user")
        if user and Member.objects.filter(user=user).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError({"account": "already_linked"})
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
