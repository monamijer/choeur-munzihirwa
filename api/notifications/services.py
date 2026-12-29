"""Creates alerts and keeps the table small (the server has 1 GB in all)."""
from datetime import timedelta

from django.utils import timezone

from accounts.models import User

from .models import Notification

KEEP_DAYS, KEEP_PER_USER = 60, 50


def everyone():
    return list(User.objects.filter(status=User.Status.ACTIVE))


def emit(users, kind, ref="", detail=""):
    users = [user for user in users if user is not None]
    if not users:
        return
    Notification.objects.bulk_create(
        [Notification(user=user, kind=kind, ref=str(ref)[:40], detail=str(detail)[:80]) for user in users],
        ignore_conflicts=True,
    )
    prune(users)


def prune(users):
    Notification.objects.filter(created_at__lt=timezone.now() - timedelta(days=KEEP_DAYS)).delete()
    for user in users:
        old = list(Notification.objects.filter(user=user).values_list("pk", flat=True)[KEEP_PER_USER:])
        if old:
            Notification.objects.filter(pk__in=old).delete()
