"""Role matrix for member records. Roles are Django groups."""
from rest_framework.permissions import SAFE_METHODS, BasePermission

READ, WRITE = "members.read", "members.write"
ROLL, TAKE = "attendance.read", "attendance.write"
SONGS = "songs.write"
CASH_READ, CASH_WRITE, CASH_APPROVE = "cash.read", "cash.write", "cash.approve"
ROLE_PERMISSIONS = {
    "Administrator": {READ, WRITE, ROLL, TAKE, SONGS, CASH_READ, CASH_APPROVE, "backup", "announcements.write", "presidents.write", "history.write", "alb.write", "admin.read", "trash.write", "feedback.read", "choir.settings"},
    "President": {READ, ROLL, "alb.write"},
    "Secretary": {READ, WRITE, ROLL, "announcements.write"},
    "Choir master": {READ, ROLL, SONGS},
    "Discipline officer": {READ, ROLL, TAKE},
    "Treasurer": {READ, CASH_READ, CASH_WRITE},
    # A committee seat: reads the whole cash and attendance reports, changes nothing
    "Parent": {ROLL, CASH_READ},
}


def roles_with(right):
    return [name for name, rights in ROLE_PERMISSIONS.items() if right in rights]


def allowed(user):
    return set().union(*(ROLE_PERMISSIONS.get(g.name, set()) for g in user.groups.all()))


class MemberPermission(BasePermission):
    def has_permission(self, request, view):
        needed = READ if request.method in SAFE_METHODS else WRITE
        return request.user.is_authenticated and needed in allowed(request.user)
