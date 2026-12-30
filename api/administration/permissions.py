from rest_framework.permissions import BasePermission

from members.permissions import allowed

READ = "admin.read"
TRASH_WRITE = "trash.write"


class CanAdminister(BasePermission):
    """Dashboard, journals and system information are for the administrator only."""

    def has_permission(self, request, view):
        return request.user.is_authenticated and READ in allowed(request.user)


class CanRestore(BasePermission):
    """Restoring from the trash is for the administrator only."""

    def has_permission(self, request, view):
        return request.user.is_authenticated and TRASH_WRITE in allowed(request.user)
