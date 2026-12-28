"""Rules for the choir's memory: presidents and the alb ceremonies."""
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
