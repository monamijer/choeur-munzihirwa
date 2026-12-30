from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from accounts.models import AuditLog
from members.models import Member
from members.permissions import allowed
from members.voices import VOICES
from notifications import services as alerts

from .models import Announcement


class CanAnnounce(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and "announcements.write" in allowed(request.user)


class BodySerializer(serializers.Serializer):
    body = serializers.CharField(max_length=1000)
    audience = serializers.ChoiceField(["", *VOICES], required=False, default="")


KEEP, KEEP_DAYS = 50, 180


def latest(user):
    """What this person may read. Publishers see every message, to be able to remove it."""
    items = Announcement.live.all()
    if "announcements.write" not in allowed(user):
        voice = Member.objects.filter(user=user).values_list("voice", flat=True).first()
        items = items.filter(audience__in=["", voice or ""])
    return list(items.values("id", "body", "audience", "created_at")[:20])


def prune():
    Announcement.live.filter(created_at__lt=timezone.now() - timedelta(days=KEEP_DAYS)).delete()
    old = list(Announcement.live.values_list("pk", flat=True)[KEEP:])
    Announcement.live.filter(pk__in=old).delete()


@api_view(["POST"])
@permission_classes([CanAnnounce])
def publish(request):
    data = BodySerializer(data=request.data)
    data.is_valid(raise_exception=True)
    item = Announcement.objects.create(author=request.user, **data.validated_data)
    AuditLog.objects.create(actor=request.user, action="announcement.published", target=str(item.pk))
    readers = alerts.everyone()
    if item.audience:
        singers = set(Member.objects.filter(voice=item.audience).values_list("user_id", flat=True))
        readers = [user for user in readers if user.pk in singers]
    alerts.emit([user for user in readers if user != request.user], "message", item.pk, item.body[:80])
    prune()
    return Response(status=201)


@api_view(["DELETE"])
@permission_classes([CanAnnounce])
def remove(request, announcement_id):
    # Moved to the trash, not erased: the administrator can restore it for 30 days
    moved = Announcement.live.filter(pk=announcement_id).update(deleted_at=timezone.now())
    if not moved:
        return Response({"code": "not_found"}, status=404)
    AuditLog.objects.create(actor=request.user, action="announcement.deleted", target=str(announcement_id))
    return Response(status=204)
