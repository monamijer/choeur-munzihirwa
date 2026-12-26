from django.utils import timezone

from .models import Member


def ensure_member(user):
    """Give an account its member record: reuse a single unlinked namesake, else create one."""
    member = Member.objects.filter(user=user).first()
    if member:
        return member
    name = " ".join(user.full_name.split()).casefold()
    matches = [m for m in Member.objects.filter(user=None) if " ".join(m.full_name.split()).casefold() == name]
    if len(matches) == 1:
        matches[0].user = user
        matches[0].save(update_fields=["user"])
        return matches[0]
    return Member.objects.create(user=user, full_name=user.full_name, joined_on=timezone.localdate())
