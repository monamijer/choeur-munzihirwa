from django.core.validators import RegexValidator
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, BasePermission
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.validators import UniqueValidator

from . import services
from .models import User


class AuthThrottle(AnonRateThrottle):
    rate = "20/min"


class CanApprove(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.has_perm("accounts.approve_user")


pin_field = RegexValidator(r"^[0-9]{6}\Z", "invalid_pin")


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(min_length=3, max_length=120)
    pin = serializers.CharField(validators=[pin_field])
    phone = serializers.RegexField(r"^\+?[0-9]{9,15}\Z", required=False, validators=[UniqueValidator(User.objects.all())])
    email = serializers.EmailField(required=False, validators=[UniqueValidator(User.objects.all())])

    def validate_pin(self, value):
        if services.is_weak_pin(value):
            raise serializers.ValidationError("weak_pin")
        return value

    def validate_email(self, value):
        return value.lower()


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254)
    pin = serializers.CharField(validators=[pin_field])


def profile(user):
    return {
        "id": str(user.id),
        "username": user.username,
        "full_name": user.full_name,
        "can_approve": user.has_perm("accounts.approve_user"),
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
    request.auth.delete()
    return Response(status=204)


@api_view(["GET"])
def me(request):
    return Response(profile(request.user))


@api_view(["GET"])
@permission_classes([CanApprove])
def pending(request):
    users = User.objects.filter(status=User.Status.PENDING).order_by("full_name")
    return Response(list(users.values("id", "username", "full_name", "phone", "email")))


@api_view(["POST"])
@permission_classes([CanApprove])
def approve(request, user_id):
    user = User.objects.filter(id=user_id, status=User.Status.PENDING).first()
    if user is None:
        return Response({"code": "not_found"}, status=404)
    services.approve(user, request.user)
    return Response(status=204)
