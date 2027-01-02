"""The history of the Sunday Masses the choir sang: which Sunday, and which of the three Masses."""
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.response import Response

from accounts.models import AuditLog
from cash import services as cash
from members.permissions import allowed

from .models import SungMass

SHOWN = 200


class MassSerializer(serializers.Serializer):
    date = serializers.DateField()
    mass = serializers.ChoiceField([1, 2, 3])

    def validate_date(self, value):
        if value.weekday() != 6:
            raise serializers.ValidationError("not_sunday")
        if value > cash.today():
            raise serializers.ValidationError("future_date")
        return value


def row(item):
    return {"id": item.pk, "date": item.date, "mass": item.mass}


@api_view(["GET", "POST"])
def masses(request):
    needed = "attendance.read" if request.method == "GET" else "mass.write"
    if needed not in allowed(request.user):
        return Response({"code": "forbidden"}, status=403)
    if request.method == "GET":
        return Response([row(item) for item in SungMass.objects.all()[:SHOWN]])
    data = MassSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    values = data.validated_data
    item, is_new = SungMass.objects.get_or_create(
        date=values["date"], mass=values["mass"], defaults={"recorded_by": request.user},
    )
    if not is_new:
        return Response({"code": "already_recorded"}, status=409)
    AuditLog.objects.create(actor=request.user, action="mass.recorded", target=f"{item.date}:{item.mass}")
    return Response(row(item), status=201)


@api_view(["DELETE"])
def remove_mass(request, mass_id):
    """A mistake is corrected by removing the line; the removal stays in the activity journal."""
    if "mass.write" not in allowed(request.user):
        return Response({"code": "forbidden"}, status=403)
    item = SungMass.objects.filter(pk=mass_id).first()
    if item is None:
        return Response({"code": "not_found"}, status=404)
    AuditLog.objects.create(actor=request.user, action="mass.removed", target=f"{item.date}:{item.mass}")
    item.delete()
    return Response(status=204)
