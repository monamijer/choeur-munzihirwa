"""Optional second factor for privileged accounts (RFC 6238, via pyotp)."""
import secrets
import time

import pyotp

PERIOD = 30
PRIVILEGED_ROLES = {"Administrator", "Treasurer"}


def needs_setup(user):
    return not user.totp_confirmed and user.groups.filter(name__in=PRIVILEGED_ROLES).exists()


def new_secret(user):
    user.totp_secret = pyotp.random_base32()
    user.save(update_fields=["totp_secret"])
    return pyotp.TOTP(user.totp_secret).provisioning_uri(name=user.username, issuer_name="Choeur Munzihirwa")


def verify(user, code):
    """Accept one period of clock drift, and never the same code twice."""
    current = int(time.time()) // PERIOD
    totp = pyotp.TOTP(user.totp_secret)
    for step in (current - 1, current, current + 1):
        if step > user.totp_last_step and secrets.compare_digest(totp.at(step * PERIOD), code):
            user.totp_last_step = step
            user.save(update_fields=["totp_last_step"])
            return True
    return False
