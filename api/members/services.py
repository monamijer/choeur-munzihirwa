"""Rules for the choir's memory: presidents and the alb ceremonies."""
import uuid
from datetime import date, timedelta

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from accounts.models import AuditLog

from .models import Member, Presidency

FAR_FUTURE = date.max


class PresidencyError(Exception):
    def __init__(self, code, status=400):
        super().__init__(code)
        self.code, self.status = code, status


def _end(term):
    return term.ended_on or FAR_FUTURE


@transaction.atomic
def add_presidency(actor, name, started_on, ended_on=None, member=None):
    """Add a term. A new open term closes the running one the day before it starts."""
    name = (member.full_name if member else name or "").strip()[:80]
    if not name:
        raise PresidencyError("name_required")
    if ended_on and ended_on < started_on:
        raise PresidencyError("invalid_period")
    if started_on > timezone.localdate() + timedelta(days=1):
        raise PresidencyError("invalid_period")  # A term cannot start in the future.
    overlapping = [t for t in Presidency.objects.select_for_update() if t.started_on <= (ended_on or FAR_FUTURE) and _end(t) >= started_on]
    for term in overlapping:
        is_running = term.ended_on is None and ended_on is None and term.started_on < started_on
        if not is_running:
            raise PresidencyError("overlap", 409)
        term.ended_on = started_on - timedelta(days=1)
        term.save(update_fields=["ended_on"])
        AuditLog.objects.create(actor=actor, action="presidency.closed", target=str(term.pk))
    created = Presidency.objects.create(name=name, member=member, started_on=started_on, ended_on=ended_on, created_by=actor)
    AuditLog.objects.create(actor=actor, action="presidency.added", target=str(created.pk))
    return created


@transaction.atomic
def end_presidency(actor, term_id, ended_on):
    term = Presidency.objects.select_for_update().filter(pk=term_id).first()
    if term is None:
        raise PresidencyError("not_found", 404)
    if term.ended_on is not None:
        raise PresidencyError("already_ended", 409)
    if ended_on < term.started_on or ended_on > timezone.localdate():
        raise PresidencyError("invalid_period")
    term.ended_on = ended_on
    term.save(update_fields=["ended_on"])
    AuditLog.objects.create(actor=actor, action="presidency.closed", target=str(term.pk))
    return term


_UNSET = object()


def _log(actor, action, target):
    AuditLog.objects.create(actor=actor, action=action, target=target[:80])


@transaction.atomic
def change_presidency(actor, term_id, name=_UNSET, started_on=_UNSET, ended_on=_UNSET):
    """Correct a term. Same checks as adding one; each changed field is logged with its old and new value."""
    term = Presidency.objects.select_for_update().filter(pk=term_id).first()
    if term is None:
        raise PresidencyError("not_found", 404)
    new_name = term.name if name is _UNSET else (name or "").strip()[:80]
    new_start = term.started_on if started_on is _UNSET else started_on
    new_end = term.ended_on if ended_on is _UNSET else ended_on
    if not new_name:
        raise PresidencyError("name_required")
    if new_end and new_end < new_start or new_start > timezone.localdate() + timedelta(days=1):
        raise PresidencyError("invalid_period")
    for other in Presidency.objects.select_for_update().exclude(pk=term.pk):
        if other.started_on <= (new_end or FAR_FUTURE) and _end(other) >= new_start:
            raise PresidencyError("overlap", 409)
    for field, old, new in (("name", term.name, new_name), ("start", term.started_on, new_start), ("end", term.ended_on, new_end)):
        if old != new:
            _log(actor, "presidency.changed", f"{term.pk}:{field}:{old}>{new}")
    term.name, term.started_on, term.ended_on = new_name, new_start, new_end
    term.save(update_fields=["name", "started_on", "ended_on"])
    return term


class CeremonyError(Exception):
    def __init__(self, code, names=(), status=400):
        super().__init__(code)
        self.code, self.names, self.status = code, list(names), status


def _check_ceremony_date(alb_date, members):
    if alb_date > timezone.localdate():
        raise CeremonyError("invalid_date")
    early = [m.full_name for m in members if m.birth_date and alb_date < m.birth_date]
    if early:
        raise CeremonyError("before_birth", early)


@transaction.atomic
def record_ceremony(actor, alb_date, member_ids):
    """Give many members the same alb date at once. All or nothing, so a mistake never leaves half a ceremony."""
    try:
        ids = sorted({uuid.UUID(str(member_id)) for member_id in member_ids})
    except ValueError:
        raise CeremonyError("not_found", status=404)
    if not ids:
        raise CeremonyError("no_members")
    members = list(Member.objects.select_for_update().filter(pk__in=ids))
    if len(members) != len(ids):
        raise CeremonyError("not_found", status=404)
    _check_ceremony_date(alb_date, members)
    taken = [m.full_name for m in members if m.alb_date and m.alb_date != alb_date]
    if taken:
        raise CeremonyError("already_set", taken, status=409)
    added = [m for m in members if m.alb_date is None]
    for member in added:
        member.alb_date = alb_date
        member.save(update_fields=["alb_date"])
        _log(actor, "alb.set", str(member.id))
    _log(actor, "alb.ceremony", f"{alb_date.isoformat()}:{len(added)}")
    return len(added)


def ceremony_members(alb_date):
    """Staff see everybody in a ceremony, whatever each member chose to show."""
    return [{"id": str(m.id), "full_name": m.full_name} for m in Member.objects.filter(alb_date=alb_date).order_by("full_name")]


@transaction.atomic
def move_ceremony(actor, old_date, new_date):
    members = list(Member.objects.select_for_update().filter(alb_date=old_date))
    if not members:
        raise CeremonyError("not_found", status=404)
    if new_date == old_date:
        return len(members)
    _check_ceremony_date(new_date, members)
    for member in members:
        member.alb_date = new_date
        member.save(update_fields=["alb_date"])
    _log(actor, "alb.moved", f"{old_date.isoformat()}>{new_date.isoformat()}:{len(members)}")
    return len(members)


@transaction.atomic
def remove_from_ceremony(actor, alb_date, member_id):
    member = Member.objects.select_for_update().filter(pk=member_id, alb_date=alb_date).first()
    if member is None:
        raise CeremonyError("not_found", status=404)
    member.alb_date = None
    member.save(update_fields=["alb_date"])
    _log(actor, "alb.removed", f"{member.id}:{alb_date.isoformat()}")


def alb_ceremonies():
    """Members grouped by the day they took the alb. Names appear only for those who chose to show it."""
    days = {}
    for member in Member.objects.exclude(alb_date=None).order_by("full_name"):
        day = days.setdefault(member.alb_date, {"date": member.alb_date, "count": 0, "names": []})
        day["count"] += 1
        if "alb_date" in member.public_fields:
            day["names"].append(member.full_name)
    return sorted(days.values(), key=lambda day: day["date"], reverse=True)


def check_alb_date(alb_date, birth_date):
    if alb_date is None:
        return
    if alb_date > timezone.localdate():
        raise ValidationError({"alb_date": "invalid_date"})
    if birth_date and alb_date < birth_date:
        raise ValidationError({"alb_date": "invalid_date"})
