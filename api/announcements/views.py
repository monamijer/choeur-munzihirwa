from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from accounts.models import AuditLog
from members.permissions import allowed

from .models import Announcement


class CanAnnounce(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and "announcements.write" in allowed(request.user)


class BodySerializer(serializers.Serializer):
    body = serializers.CharField(max_length=1000)


def latest():
    return list(Announcement.objects.values("id", "body", "created_at")[:10])


@api_view(["POST"])
@permission_classes([CanAnnounce])
def publish(request):
    data = BodySerializer(data=request.data)
    data.is_valid(raise_exception=True)
    item = Announcement.objects.create(author=request.user, **data.validated_data)
    AuditLog.objects.create(actor=request.user, action="announcement.published", target=str(item.pk))
    return Response(status=201)


@api_view(["DELETE"])
@permission_classes([CanAnnounce])
def remove(request, announcement_id):
    deleted, _ = Announcement.objects.filter(pk=announcement_id).delete()
    if not deleted:
        return Response({"code": "not_found"}, status=404)
    AuditLog.objects.create(actor=request.user, action="announcement.deleted", target=str(announcement_id))
    return Response(status=204)
