from io import StringIO

from django.core.management import call_command
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from accounts import services
from accounts.models import AuditLog
from members.permissions import allowed

from .crypto import seal

# Device sessions are left out: everyone signs in again after a restore.
CONTENT = ["auth.group", "accounts", "members", "attendance", "songs", "cash", "announcements"]


class BackupThrottle(UserRateThrottle):
    rate = "5/hour"


class CanBackUp(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and "backup" in allowed(request.user)


class BackupSerializer(serializers.Serializer):
    pin = serializers.CharField(max_length=6)
    passphrase = serializers.CharField(min_length=12, max_length=128, trim_whitespace=False)


@api_view(["POST"])
@permission_classes([CanBackUp])
@throttle_classes([BackupThrottle])
def backup(request):
    data = BackupSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    user, now = request.user, timezone.now()
    # The PIN is asked again: an unlocked phone must not be enough to copy everything.
    if user.locked_until and user.locked_until > now:
        return Response({"code": "account_locked"}, status=403)
    if not user.check_password(data.validated_data["pin"]):
        services.record_failure(user, now)
        return Response({"code": "invalid_credentials"}, status=403)
    dump = StringIO()
    call_command("dumpdata", *CONTENT, exclude=["accounts.devicesession"], natural_foreign=True, stdout=dump)
    AuditLog.objects.create(actor=user, action="backup.downloaded")
    return HttpResponse(seal(dump.getvalue(), data.validated_data["passphrase"]), content_type="application/octet-stream")
