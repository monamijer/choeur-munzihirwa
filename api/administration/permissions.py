from rest_framework.permissions import BasePermission

from members.permissions import allowed

READ = "admin.read"


class CanAdminister(BasePermission):
    """Dashboard, journals and system information are for the administrator only."""

    def has_permission(self, request, view):
        return request.user.is_authenticated and READ in allowed(request.user)
