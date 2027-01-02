from django.core.validators import RegexValidator
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, BasePermission
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle
from rest_framework.validators import UniqueValidator

from members.permissions import allowed
from members.voices import VOICES

from . import services, totp
from .models import User


class AuthThrottle(AnonRateThrottle):
    rate = "20/min"


class CodeThrottle(UserRateThrottle):
    rate = "10/min"


class CanApprove(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return user.is_authenticated and user.has_perm("accounts.approve_user")


pin_field = RegexValidator(r"^[0-9]{6}\Z", "invalid_pin")


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(min_length=3, max_length=120)
    pin = serializers.CharField(validators=[pin_field])
    phone = serializers.RegexField(r"^\+?[0-9]{9,15}\Z", required=False, validators=[UniqueValidator(User.objects.all())])
    email = serializers.EmailField(required=False, validators=[UniqueValidator(User.objects.all())])
    voice = serializers.ChoiceField(VOICES, required=False)

    def validate_pin(self, value):
        if services.is_weak_pin(value):
            raise serializers.ValidationError("weak_pin")
        return value

    def validate_email(self, value):
        return value.lower()


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254)
    pin = serializers.CharField(validators=[pin_field])
    code = serializers.CharField(required=False, max_length=6)


def profile(user):
    return {
        "id": str(user.id),
        "username": user.username,
        "full_name": user.full_name,
        "can_approve": user.has_perm("accounts.approve_user"),
        "totp_setup": totp.needs_setup(user),
        "permissions": sorted(allowed(user)),
        "roles": sorted(user.groups.values_list("name", flat=True)),
    }


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
def register(request):
    data = RegisterSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    user = services.register(**data.validated_data)
    return Response({"username": user.username, "status": user.status}, status=201)


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
def login(request):
    data = LoginSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    user, error = services.authenticate(**data.validated_data)
    if error:
        return Response({"code": error}, status=403)
    return Response({"token": services.open_session(user), "user": profile(user)})


@api_view(["POST"])
def logout(request):
    services.log_login(request.user, "logout")
    request.auth.delete()
    return Response(status=204)


@api_view(["GET"])
def me(request):
    return Response(profile(request.user))


@api_view(["GET"])
@permission_classes([CanApprove])
def pending(request):
    users = User.objects.filter(status=User.Status.PENDING).order_by("full_name")
    return Response(list(users.values("id", "username", "full_name", "phone", "email", "voice_requested")))


@api_view(["POST"])
@permission_classes([CanApprove])
def approve(request, user_id):
    user = User.objects.filter(id=user_id, status=User.Status.PENDING).first()
    if user is None:
        return Response({"code": "not_found"}, status=404)
    try:
        services.approve(user, request.user, request.data.get("voice"))
    except services.VoiceRequired:
        return Response({"code": "voice_required"}, status=400)
    return Response(status=204)


@api_view(["GET"])
def my_logins(request):
    """The owner's own sign-in history, newest first."""
    events = request.user.login_events.all()[:30]
    return Response([{"at": e.at, "result": e.result} for e in events])


def role_names(user):
    return sorted(group.name for group in user.groups.all())


class RolesSerializer(serializers.Serializer):
    roles = serializers.ListField(child=serializers.ChoiceField(services.ROLES))


@api_view(["GET"])
@permission_classes([CanApprove])
def active_accounts(request):
    users = User.objects.filter(status=User.Status.ACTIVE).prefetch_related("groups").order_by("full_name")
    return Response([
        {"id": str(u.id), "full_name": u.full_name, "username": u.username, "roles": role_names(u), "stand_in": u.roll_stand_in} for u in users
    ])


def change_account(user_id, change):
    user = User.objects.filter(id=user_id, status=User.Status.ACTIVE).first()
    if user is None:
        return Response({"code": "not_found"}, status=404)
    try:
        change(user)
    except services.LastAdminError:
        return Response({"code": "last_admin"}, status=409)
    return Response(status=204)


@api_view(["POST"])
@permission_classes([CanApprove])
def roles(request, user_id):
    data = RolesSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    return change_account(user_id, lambda user: services.set_roles(user, data.validated_data["roles"], request.user))


class StandInSerializer(serializers.Serializer):
    value = serializers.BooleanField()


@api_view(["POST"])
@permission_classes([CanApprove])
def stand_in(request, user_id):
    data = StandInSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    user = User.objects.filter(id=user_id, status=User.Status.ACTIVE).first()
    if user is None:
        return Response({"code": "not_found"}, status=404)
    try:
        services.set_stand_in(user, data.validated_data["value"], request.user)
    except services.NotStaffError:
        return Response({"code": "not_staff"}, status=400)
    return Response(status=204)


@api_view(["POST"])
@permission_classes([CanApprove])
def suspend(request, user_id):
    return change_account(user_id, lambda user: services.suspend(user, request.user))


@api_view(["POST"])
def totp_setup(request):
    # A confirmed secret is never replaced here: that needs the server console.
    if not totp.needs_setup(request.user):
        return Response({"code": "not_allowed"}, status=403)
    return Response({"uri": totp.new_secret(request.user), "secret": request.user.totp_secret})


@api_view(["POST"])
@throttle_classes([CodeThrottle])
def totp_confirm(request):
    user = request.user
    code = str(request.data.get("code", ""))
    if user.totp_confirmed or not user.totp_secret or not totp.verify(user, code):
        return Response({"code": "invalid_code"}, status=400)
    services.confirm_totp(user, keep=request.auth)
    return Response(profile(user))
