from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from accounts.models import AuditLog
from announcements.views import latest
from attendance.models import Rehearsal
from attendance.schedule import ensure_next, follow_up
from members.permissions import allowed

from notifications import services as alerts
from .models import Song
from .youtube import normalize


class CanEditSongs(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and "songs.write" in allowed(request.user)


class SongSerializer(serializers.ModelSerializer):
    # Longer than the stored form, so that shared links with tracking parameters are accepted.
    video_url = serializers.CharField(max_length=300, required=False, allow_blank=True)

    def validate_video_url(self, value):
        if not value:
            return ""
        link = normalize(value)
        if link is None:
            raise serializers.ValidationError("invalid_video")
        return link

    def validate_score_url(self, value):
        if value and not value.startswith("https://"):
            raise serializers.ValidationError("invalid_score")
        return value

    def validate(self, data):
        url = data.get("score_url", getattr(self.instance, "score_url", ""))
        licence = data.get("score_licence", getattr(self.instance, "score_licence", ""))
        if url and not licence:
            raise serializers.ValidationError({"score_licence": "required"})
        return data

    class Meta:
        model = Song
        exclude = ["rehearsals"]


class ProgrammeSerializer(serializers.Serializer):
    rehearsal = serializers.PrimaryKeyRelatedField(queryset=Rehearsal.objects.all())
    songs = serializers.PrimaryKeyRelatedField(queryset=Song.live.all(), many=True)


def audit(request, action, target):
    AuditLog.objects.create(actor=request.user, action=action, target=str(target))


@api_view(["GET"])
def library(request):
    """Songs and upcoming rehearsals: what every signed-in member keeps offline."""
    ensure_next()
    follow_up()
    upcoming = Rehearsal.objects.filter(ends_at__gte=timezone.now()).order_by("starts_at").prefetch_related("songs")[:5]
    return Response({
        "announcements": latest(request.user),
        "songs": SongSerializer(Song.live.all(), many=True).data,
        "rehearsals": [
            {"id": str(r.id), "starts_at": r.starts_at, "place": r.place, "songs": [str(s.id) for s in r.songs.filter(deleted_at=None)]}
            for r in upcoming
        ],
    })


@api_view(["POST"])
@permission_classes([CanEditSongs])
def create(request):
    data = SongSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    song = data.save()
    audit(request, "song.created", song.pk)
    alerts.emit([user for user in alerts.everyone() if user != request.user], "song", song.pk, song.title)
    return Response(data.data, status=201)


@api_view(["PATCH", "DELETE"])
@permission_classes([CanEditSongs])
def detail(request, song_id):
    song = Song.live.filter(pk=song_id).first()
    if song is None:
        return Response({"code": "not_found"}, status=404)
    if request.method == "DELETE":
        audit(request, "song.deleted", song_id)
        # Moved to the trash, not erased: the administrator can restore it for 30 days
        song.deleted_at = timezone.now()
        song.save(update_fields=["deleted_at"])
        return Response(status=204)
    data = SongSerializer(song, data=request.data, partial=True)
    data.is_valid(raise_exception=True)
    data.save()
    audit(request, "song.updated", song_id)
    return Response(data.data)


@api_view(["POST"])
@permission_classes([CanEditSongs])
def programme(request):
    data = ProgrammeSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    rehearsal = data.validated_data["rehearsal"]
    rehearsal.songs.set(data.validated_data["songs"])
    audit(request, "programme.changed", rehearsal.pk)
    return Response(status=204)
