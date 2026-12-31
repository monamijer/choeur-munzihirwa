import uuid

from django.db import models

from announcements.models import LiveManager


class Song(models.Model):
    class Season(models.TextChoices):
        ANY = "any"
        ADVENT = "advent"
        CHRISTMAS = "christmas"
        LENT = "lent"
        EASTER = "easter"
        ORDINARY = "ordinary"

    # Declared in the order of the Mass, which is also the display order.
    class Part(models.TextChoices):
        ENTRANCE = "entrance"
        KYRIE = "kyrie"
        GLORIA = "gloria"
        PSALM = "psalm"
        ALLELUIA = "alleluia"
        OFFERTORY = "offertory"
        SANCTUS = "sanctus"
        AGNUS = "agnus"
        COMMUNION = "communion"
        THANKSGIVING = "thanksgiving"
        SENDING = "sending"
        OTHER = "other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=120)
    lyrics = models.TextField(blank=True, max_length=8000)
    season = models.CharField(max_length=10, choices=Season.choices, default=Season.ANY)
    mass_part = models.CharField(max_length=12, choices=Part.choices, default=Part.OTHER)
    key = models.CharField(max_length=20, blank=True)
    video_url = models.CharField(max_length=60, blank=True)
    score_url = models.URLField(max_length=300, blank=True)
    # Why the choir may use the score; required as soon as there is a link.
    score_licence = models.CharField(max_length=20, blank=True, choices=[
        ("public_domain", "public_domain"), ("creative_commons", "creative_commons"), ("permission", "permission")])
    rehearsals = models.ManyToManyField("attendance.Rehearsal", blank=True, related_name="songs")
    deleted_at = models.DateTimeField(null=True, blank=True)  # Set when moved to the trash

    objects = models.Manager()
    live = LiveManager()

    class Meta:
        ordering = ["title"]


class ApprovedChannel(models.Model):
    """A YouTube channel the choir trusts: members only see results from these."""

    channel_id = models.CharField(max_length=40, unique=True)
    title = models.CharField(max_length=120)
