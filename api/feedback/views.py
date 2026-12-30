from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.response import Response

from members.permissions import allowed
from notifications import services as alerts

from .models import Feedback

# Small on purpose: the server has 1 GB in all.
PER_DAY, KEEP, KEEP_DAYS = 5, 100, 180


class BodySerializer(serializers.Serializer):
    body = serializers.CharField(max_length=500)


def prune():
    Feedback.objects.filter(created_at__lt=timezone.now() - timedelta(days=KEEP_DAYS)).delete()
    old = list(Feedback.objects.values_list("pk", flat=True)[KEEP:])
    Feedback.objects.filter(pk__in=old).delete()


@api_view(["GET", "POST"])
def entries(request):
    """Every member may write; only holders of feedback.read may read."""
    if request.method == "GET":
        if "feedback.read" not in allowed(request.user):
            return Response({"code": "forbidden"}, status=403)
        return Response([
            {"id": item.pk, "body": item.body, "author": item.user.full_name, "created_at": item.created_at}
            for item in Feedback.objects.select_related("user")
        ])
    data = BodySerializer(data=request.data)
    data.is_valid(raise_exception=True)
    since = timezone.now() - timedelta(days=1)
    if Feedback.objects.filter(user=request.user, created_at__gte=since).count() >= PER_DAY:
        return Response({"code": "feedback_limit"}, status=429)
    item = Feedback.objects.create(user=request.user, body=data.validated_data["body"])
    readers = [user for user in alerts.everyone() if "feedback.read" in allowed(user) and user != request.user]
    alerts.emit(readers, "feedback", item.pk, item.body[:80])
    prune()
    return Response(status=201)


@api_view(["DELETE"])
def entry(request, feedback_id):
    if "feedback.read" not in allowed(request.user):
        return Response({"code": "forbidden"}, status=403)
    Feedback.objects.filter(pk=feedback_id).delete()
    return Response(status=204)
