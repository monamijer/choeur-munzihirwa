"""A member's own profile: what they may edit, and what the rest of the choir may see."""
import base64
import binascii
from datetime import date

from django.core.exceptions import ValidationError
from django.utils import timezone

from .models import Member

EDITABLE = ["birth_date", "birthplace", "sex", "father_name", "mother_name", "bio", "photo"]
# Only these can be hidden or shown. The birth date is public for everybody, by rule.
CHOOSABLE = ["birthplace", "sex", "father_name", "mother_name", "bio", "photo", "alb_date"]
PHOTO_PREFIX, PHOTO_LIMIT = "data:image/jpeg;base64,", 80_000


def check_photo(value):
    """Accept an empty value or a small, real JPEG."""
    if value == "":
        return
    if isinstance(value, str) and value.startswith(PHOTO_PREFIX) and len(value) <= PHOTO_LIMIT:
        try:
            if base64.b64decode(value[len(PHOTO_PREFIX):], validate=True).startswith(b"\xff\xd8\xff"):
                return
        except binascii.Error:
            pass
    raise ValidationError({"photo": "invalid_photo"})


def update_profile(member, values):
    unknown = set(values) - set(EDITABLE) - {"public_fields"}
    if unknown:
        raise ValidationError({"fields": sorted(unknown)})
    if "birth_date" in values:
        try:
            born = date.fromisoformat(str(values["birth_date"]))
        except ValueError:
            raise ValidationError({"birth_date": "invalid_date"})
        if born > timezone.localdate():
            raise ValidationError({"birth_date": "invalid_date"})
        values = {**values, "birth_date": born}
    if values.get("sex", "F") not in {"F", "M"}:
        raise ValidationError({"sex": "invalid_sex"})
    if len(values.get("bio", "")) > 280:
        raise ValidationError({"bio": "too_long"})
    if "photo" in values:
        check_photo(values["photo"])
    # Older records may still list a field that no longer exists.
    kept = [name for name in member.public_fields if name in CHOOSABLE]
    shown = values.get("public_fields", kept)
    if not isinstance(shown, list) or set(shown) - set(CHOOSABLE):
        raise ValidationError({"public_fields": "invalid_choice"})
    for name, value in values.items():
        setattr(member, name, sorted(set(shown)) if name == "public_fields" else value)
    member.save()
    return member


def public_card(member):
    """What any signed-in member sees about another member."""
    card = {"id": str(member.id), "full_name": member.full_name, "birth_date": member.birth_date,
            "voice": member.voice if member.voice_validated else ""}
    card.update({name: getattr(member, name) for name in CHOOSABLE if name in member.public_fields})
    return card


def own_card(member):
    card = {name: getattr(member, name) for name in EDITABLE}
    card.update(id=str(member.id), full_name=member.full_name, public_fields=member.public_fields, alb_date=member.alb_date,
                voice=member.voice, voice_validated=member.voice_validated,
                needs_sex=not member.sex)
    return card
