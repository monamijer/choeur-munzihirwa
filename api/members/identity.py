"""A person's name, phone and e-mail live on the member record. The account keeps a copy for sign-in and lists."""
from django.db.models.signals import post_save
from django.dispatch import receiver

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


# Module level on purpose: signals hold their receivers weakly, so a function made inside ready() can be collected and silently stop working
@receiver(post_save, sender="members.Member", dispatch_uid="members.identity")
def keep_account_in_step(sender, instance, update_fields, **kwargs):
    # Photo and profile saves name their fields and leave the account alone
    if update_fields is None or FIELDS & set(update_fields):
        sync_identity(instance)
