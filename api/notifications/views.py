from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .birthdays import announce
from .models import Notification


class ReadSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.IntegerField(min_value=1), max_length=50)


@api_view(["GET"])
def mine(request):
    """Only the signed-in person's alerts; nobody can read someone else's."""
    announce()
    return Response(list(Notification.objects.filter(user=request.user).values(
        "id", "kind", "ref", "detail", "created_at", "read")[:50]))


@api_view(["POST"])
def mark_read(request):
    data = ReadSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    Notification.objects.filter(user=request.user, pk__in=data.validated_data["ids"]).update(read=True)
    return Response(status=204)
