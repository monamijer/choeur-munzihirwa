from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from . import services
from .permissions import CanAdminister


def _number(value):
    return int(value) if str(value or "").isdigit() else None


@api_view(["GET"])
@permission_classes([CanAdminister])
def dashboard(request):
    return Response(services.dashboard())


@api_view(["GET"])
@permission_classes([CanAdminister])
def activity(request):
    return Response(services.activity(_number(request.query_params.get("before")), request.query_params.get("action", "")[:20]))


@api_view(["GET"])
@permission_classes([CanAdminister])
def sign_ins(request):
    return Response(services.sign_ins(_number(request.query_params.get("before")), request.query_params.get("result", "")[:30]))


@api_view(["GET"])
@permission_classes([CanAdminister])
def system(request):
    return Response(services.system())
