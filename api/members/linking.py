from django.utils import timezone

from .models import Member


def ensure_member(user):
    """Give an account its member record: reuse a single unlinked namesake, else create one."""
    member = Member.objects.filter(user=user).first()
    if member:
        return member
    name = " ".join(user.full_name.split()).casefold()
    matches = [m for m in Member.objects.filter(user=None) if " ".join(m.full_name.split()).casefold() == name]
    # Linking must not lose what the person gave at sign-up, so a blank record takes it from the account
    if len(matches) == 1:
        record = matches[0]
        record.user = user
        record.phone = record.phone or user.phone or ""
        record.email = record.email or user.email or ""
        record.save(update_fields=["user", "phone", "email"])
        return record
    return Member.objects.create(user=user, full_name=user.full_name, phone=user.phone or "", email=user.email or "",
                                 joined_on=timezone.localdate())
