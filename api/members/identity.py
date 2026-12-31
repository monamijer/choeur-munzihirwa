"""A person's name, phone and e-mail live on the member record. The account keeps a copy for sign-in and lists."""
from accounts.models import User

FIELDS = {"full_name", "phone", "email", "user"}


def clean(value):
    """The account stores an empty phone or e-mail as null, so that the unique rule ignores it."""
    return (value or "").strip() or None


def taken(user, field, value):
    """Whether another account already holds this phone or e-mail."""
    value = clean(value)
    return bool(value) and User.objects.filter(**{field: value}).exclude(pk=user.pk).exists()


def sync_identity(member):
    """Make the linked account say the same as the member record."""
    user = member.user
    if user is None:
        return
    changed = []
    if user.full_name != member.full_name:
        user.full_name = member.full_name
        changed.append("full_name")
    for field in ("phone", "email"):
        value = clean(getattr(member, field))
        # A value held by another account is refused when the record is edited; here it would only break the save.
        if getattr(user, field) != value and not taken(user, field, value):
            setattr(user, field, value)
            changed.append(field)
    if changed:
        user.save(update_fields=changed)
