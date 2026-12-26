from django.http import JsonResponse
from django.urls import path
from django.views.decorators.http import require_GET

from accounts import views as accounts


@require_GET
def health(request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("api/v1/health", health),
    path("api/v1/auth/register", accounts.register),
    path("api/v1/auth/login", accounts.login),
    path("api/v1/auth/logout", accounts.logout),
    path("api/v1/me", accounts.me),
    path("api/v1/auth/totp/setup", accounts.totp_setup),
    path("api/v1/auth/totp/confirm", accounts.totp_confirm),
    path("api/v1/accounts", accounts.active_accounts),
    path("api/v1/accounts/pending", accounts.pending),
    path("api/v1/accounts/<uuid:user_id>/roles", accounts.roles),
    path("api/v1/accounts/<uuid:user_id>/suspend", accounts.suspend),
    path("api/v1/accounts/<uuid:user_id>/approve", accounts.approve),
]
