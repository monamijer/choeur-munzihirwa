from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed

from .models import DeviceSession, User
from .services import hash_token


class DeviceTokenAuthentication(BaseAuthentication):
    def authenticate(self, request):
        parts = get_authorization_header(request).decode("latin-1").split()
        if len(parts) != 2 or parts[0] != "Bearer":
            return None
        session = DeviceSession.objects.select_related("user").filter(
            token_hash=hash_token(parts[1]),
            expires_at__gt=timezone.now(),
            user__status=User.Status.ACTIVE,
        ).first()
        if session is None:
            raise AuthenticationFailed("invalid_session")
        return session.user, session

    def authenticate_header(self, request):
        return "Bearer"
