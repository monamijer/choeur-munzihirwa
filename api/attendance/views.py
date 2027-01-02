from datetime import datetime, time, timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.response import Response

from accounts.models import AuditLog
from members.models import Member
from members.permissions import TAKE, allowed, by_role

from notifications import services as alerts
from .eligibility import eligibility
from .schedule import LOCAL, ensure_next, follow_up, upcoming
from .models import Schedule
from .models import Attendance, Rehearsal


class AttendancePermission(BasePermission):
    def has_permission(self, request, view):
        needed = "attendance.read" if request.method in SAFE_METHODS else "attendance.write"
        return request.user.is_authenticated and needed in allowed(request.user)


class RehearsalSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()
    place = serializers.CharField(max_length=80, allow_blank=True)

    def validate(self, data):
        if data["ends_at"] <= data["starts_at"]:
            raise serializers.ValidationError("invalid_period")
        return data


class MarkSerializer(serializers.Serializer):
    rehearsal = serializers.PrimaryKeyRelatedField(queryset=Rehearsal.objects.all())
    member = serializers.PrimaryKeyRelatedField(queryset=Member.objects.all())
    status = serializers.ChoiceField(Attendance.Status.values)
    base = serializers.ChoiceField(Attendance.Status.values, allow_null=True)
    captured_at = serializers.DateTimeField()


@api_view(["GET"])
@permission_classes([AttendancePermission])
def bundle(request):
    """Everything a phone needs to take attendance offline."""
    ensure_next()
    follow_up()
    rehearsals = Rehearsal.objects.filter(starts_at__gte=timezone.now() - timedelta(days=14)).order_by("-starts_at")
    members = Member.objects.filter(status__in=["active", "trainee"])
    marks = Attendance.objects.filter(rehearsal__in=rehearsals)
    return Response({
        "rehearsals": RehearsalSerializer(rehearsals, many=True).data,
        "members": list(members.values("id", "full_name")),
        "marks": list(marks.values("rehearsal", "member", "status")),
        "default_time": (Schedule.objects.first() or Schedule()).starts.strftime("%H:%M"),
    })


@api_view(["POST"])
@permission_classes([AttendancePermission])
@transaction.atomic
def sync(request):
    created = RehearsalSerializer(data=request.data.get("rehearsals", []), many=True)
    created.is_valid(raise_exception=True)
    # One rehearsal a day: a second one for the same date updates the first.
    replaced = {}
    for item in created.validated_data:
        day = datetime.combine(item["starts_at"].astimezone(LOCAL).date(), time.min, LOCAL)
        current = Rehearsal.objects.filter(pk=item["id"]).first() or Rehearsal.objects.filter(
            starts_at__gte=day, starts_at__lt=day + timedelta(days=1)).order_by("starts_at").first()
        if current:
            replaced[str(item["id"])] = str(current.pk)
            changed = any(getattr(current, name) != item[name] for name in ("starts_at", "ends_at", "place"))
            if changed and timezone.now() <= current.locked_at:
                current.starts_at, current.ends_at, current.place = item["starts_at"], item["ends_at"], item["place"]
                current.save()
                AuditLog.objects.create(actor=request.user, action="rehearsal.changed", target=str(current.pk))
            continue
        Rehearsal.objects.create(**item)
        AuditLog.objects.create(actor=request.user, action="rehearsal.created", target=str(item["id"]))
        # A rehearsal entered long after the fact is not news.
        if item["starts_at"] > timezone.now() - timedelta(days=1):
            alerts.emit(alerts.everyone(), "rehearsal", item["id"], item["starts_at"].isoformat())
    sent = [{**mark, "rehearsal": replaced.get(str(mark.get("rehearsal")), mark.get("rehearsal"))}
            for mark in request.data.get("marks", [])]
    marks = MarkSerializer(data=sent, many=True)
    marks.is_valid(raise_exception=True)
    conflicts, locked, now, touched = [], [], timezone.now(), {}
    for mark in marks.validated_data:
        rehearsal, member = mark["rehearsal"], mark["member"]
        ref = {"rehearsal": str(rehearsal.id), "member": str(member.id)}
        late = now > rehearsal.locked_at
        # A phone clock proves nothing, so late arrivals are accepted but flagged.
        if late and mark["captured_at"] > rehearsal.locked_at:
            locked.append(ref)
            continue
        current = Attendance.objects.filter(rehearsal=rehearsal, member=member).first()
        if current and current.status == mark["status"]:
            continue
        # Someone else changed it since this phone last looked: never overwrite silently.
        if current and current.status != mark["base"]:
            conflicts.append({**ref, "status": current.status})
            continue
        Attendance.objects.update_or_create(
            rehearsal=rehearsal, member=member,
            defaults={"status": mark["status"], "captured_at": mark["captured_at"], "received_late": late},
        )
        if mark["status"] in ("absent", "late"):
            alerts.emit([member.user], "attendance", rehearsal.id, mark["status"])
        if mark["status"] == "absent" and member.user:
            # Says where the member stands against the Sunday threshold, once per rehearsal
            standing = eligibility(member)
            alerts.emit([member.user], "roll_goal", rehearsal.id, f"{standing['attended']}/{standing['required']}")
        AuditLog.objects.create(actor=request.user, action="attendance.marked", target=f"{rehearsal.id}:{member.id}"[:80])
        touched[rehearsal.id] = rehearsal
    for rehearsal in touched.values():
        # Someone who does not take the roll by role is standing in: the logs say so, once per rehearsal
        if TAKE not in by_role(request.user) and not AuditLog.objects.filter(
            actor=request.user, action="attendance.substitute", target=str(rehearsal.id),
        ).exists():
            AuditLog.objects.create(actor=request.user, action="attendance.substitute", target=str(rehearsal.id))
        # A roll that was logged as missed and then arrives is logged again, with the time it arrived
        if rehearsal.missed_logged_at and not AuditLog.objects.filter(action="attendance.taken_late", target=str(rehearsal.id)).exists():
            AuditLog.objects.create(actor=request.user, action="attendance.taken_late", target=str(rehearsal.id))
    return Response({"conflicts": conflicts, "locked": locked})


class ScheduleSerializer(serializers.Serializer):
    weekdays = serializers.ListField(child=serializers.IntegerField(min_value=0, max_value=6))
    starts = serializers.TimeField()
    hours = serializers.IntegerField(min_value=1, max_value=8)
    place = serializers.CharField(max_length=80, allow_blank=True)
    reminder_minutes = serializers.IntegerField(min_value=5, max_value=240, default=30)
    min_rolls = serializers.IntegerField(min_value=1, max_value=7, default=3)
    require_dues = serializers.BooleanField(default=False)


@api_view(["GET", "POST"])
def schedule(request):
    """The usual rehearsal days, for the administrator."""
    if "choir.settings" not in allowed(request.user):
        return Response({"code": "forbidden"}, status=403)
    current = Schedule.objects.first() or Schedule()
    if request.method == "POST":
        data = ScheduleSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        values = data.validated_data
        current.weekdays = ",".join(str(day) for day in sorted(set(values["weekdays"])))
        current.starts, current.hours, current.place = values["starts"], values["hours"], values["place"]
        current.reminder_minutes = values["reminder_minutes"]
        current.min_rolls, current.require_dues = values["min_rolls"], values["require_dues"]
        current.save()
        AuditLog.objects.create(actor=request.user, action="schedule.changed", target=current.weekdays)
        ensure_next()
    return Response({
        "weekdays": current.days(), "starts": current.starts.strftime("%H:%M"), "hours": current.hours,
        "place": current.place, "reminder_minutes": current.reminder_minutes, "min_rolls": current.min_rolls, "require_dues": current.require_dues, "next": upcoming(current, timezone.now(), count=4),
    })


@api_view(["GET"])
def my_eligibility(request):
    """Whether the signed-in member may sing at the coming Sunday Mass."""
    member = Member.objects.filter(user=request.user).first()
    if member is None:
        return Response({"code": "no_member"}, status=404)
    return Response(eligibility(member))
