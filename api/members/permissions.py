"""Role matrix for member records. Roles are Django groups."""
from rest_framework.permissions import SAFE_METHODS, BasePermission

from accounts import totp

READ, WRITE = "members.read", "members.write"
ROLE_PERMISSIONS = {
    "Administrator": {READ, WRITE},
    "Secretary": {READ, WRITE},
    "Choir master": {READ},
    "Discipline officer": {READ},
    "Treasurer": {READ},
}


def allowed(user):
    # A privileged account gets nothing until its second factor is set up.
    if totp.needs_setup(user):
        return set()
    return set().union(*(ROLE_PERMISSIONS.get(g.name, set()) for g in user.groups.all()))


class MemberPermission(BasePermission):
    def has_permission(self, request, view):
        needed = READ if request.method in SAFE_METHODS else WRITE
        return request.user.is_authenticated and needed in allowed(request.user)
