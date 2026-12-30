import uuid

from django.conf import settings
from django.db import models


class LiveManager(models.Manager):
    """Rows that are not in the trash."""

    def get_queryset(self):
        return super().get_queryset().filter(deleted_at=None)


class Announcement(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    body = models.TextField(max_length=1000)
    audience = models.CharField(max_length=10, blank=True)  # Empty: the whole choir; else a voice.
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)
    deleted_at = models.DateTimeField(null=True, blank=True)  # Set when moved to the trash

    objects = models.Manager()
    live = LiveManager()

    class Meta:
        ordering = ["-created_at"]
