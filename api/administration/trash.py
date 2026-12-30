"""The trash: announcements and songs that were deleted stay for 30 days, then go for good."""
from datetime import timedelta

from django.utils import timezone

from accounts.models import AuditLog
from announcements.models import Announcement
from songs.models import Song

TRASH_DAYS = 30
# Each kind maps to its model and to the field that names an item in the list
KINDS = {"announcement": (Announcement, "body"), "song": (Song, "title")}


class TrashError(Exception):
    def __init__(self, code, status=400):
        super().__init__(code)
        self.code, self.status = code, status


def purge_expired(actor=None):
    """Erase what has been in the trash for more than 30 days; the count goes to the journal."""
    limit = timezone.now() - timedelta(days=TRASH_DAYS)
    total = 0
    for model, _ in KINDS.values():
        removed, _by_model = model.objects.filter(deleted_at__lt=limit).delete()
        total += removed
    if total:
        AuditLog.objects.create(actor=actor, action="trash.purged", target=str(total))
    return total


def items(actor=None):
    purge_expired(actor)
    rows = []
    for kind, (model, label) in KINDS.items():
        for row in model.objects.exclude(deleted_at=None).values("id", label, "deleted_at"):
            rows.append({
                "kind": kind,
                "id": str(row["id"]),
                "label": row[label][:80],
                "deleted_at": row["deleted_at"],
                "purge_on": row["deleted_at"] + timedelta(days=TRASH_DAYS),
            })
    return sorted(rows, key=lambda row: row["deleted_at"], reverse=True)


def restore(actor, kind, pk):
    if kind not in KINDS:
        raise TrashError("not_found", 404)
    model, _ = KINDS[kind]
    restored = model.objects.filter(pk=pk).exclude(deleted_at=None).update(deleted_at=None)
    if not restored:
        raise TrashError("not_found", 404)
    AuditLog.objects.create(actor=actor, action="trash.restored", target=f"{kind}:{pk}")
