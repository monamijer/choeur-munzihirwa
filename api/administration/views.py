from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from . import services
from . import trash as trash_services
from .permissions import CanAdminister, CanRestore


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


@api_view(["GET"])
@permission_classes([CanAdminister])
def trash(request):
    return Response(trash_services.items(request.user))


@api_view(["POST"])
@permission_classes([CanRestore])
def trash_restore(request, kind, item_id):
    try:
        trash_services.restore(request.user, kind, item_id)
    except trash_services.TrashError as error:
        return Response({"code": error.code}, status=error.status)
    return Response(status=204)
