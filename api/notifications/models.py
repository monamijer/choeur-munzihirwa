from django.conf import settings
from django.db import models


class Notification(models.Model):
    """One short alert for one person. No sentence is stored: the app words it from kind and detail."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=20)
    ref = models.CharField(max_length=40, blank=True)  # The event, so it is announced once.
    detail = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    read = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at", "-pk"]
        constraints = [models.UniqueConstraint(fields=["user", "kind", "ref"], name="one_alert_per_event")]
