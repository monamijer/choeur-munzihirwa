"""Attendance and cash reports, on screen and as Excel files."""
from datetime import date, timedelta
from io import BytesIO

from django.db.models import Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Font
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.models import AuditLog
from attendance.models import Attendance, Rehearsal
from cash import services
from cash.models import CashEntry
from cash.views import needs
from members.models import Member

from . import pdf

LETTERS = {"present": "P", "absent": "A", "late": "R", "excused": "E"}


def attendance_data():
    """Marks of the last twelve months. Excused absences do not lower the rate."""
    since = timezone.now() - timedelta(days=365)
    rehearsals = list(Rehearsal.objects.filter(starts_at__gte=since).order_by("starts_at"))
    marks = {(m.member_id, m.rehearsal_id): m.status for m in Attendance.objects.filter(rehearsal__in=rehearsals)}
    rows = []
    for member in Member.objects.all():
        statuses = [marks.get((member.id, r.id)) for r in rehearsals]
        if member.status == "former" and not any(statuses):
            continue
        totals = {name: statuses.count(name) for name in LETTERS}
        counted = totals["present"] + totals["late"] + totals["absent"]
        rate = round(100 * (totals["present"] + totals["late"]) / counted) if counted else None
        rows.append({"full_name": member.full_name, "rate": rate, **totals, "statuses": statuses})
    return rehearsals, rows


def sheet(book, title, header, rows):
    page = book.create_sheet(title)
    for row in [header, *rows]:
        page.append(row)
        for cell in page[page.max_row]:
            if cell.data_type == "f":  # Names and reasons are user input, never formulas.
                cell.data_type = "s"
    for cell in page[1]:
        cell.font = Font(bold=True)
    page.column_dimensions["A"].width = 30
    page.freeze_panes = "B2"


def excel(request, name, sheets):
    book = Workbook()
    book.remove(book.active)
    for title, header, rows in sheets:
        sheet(book, title, header, rows)
    buffer = BytesIO()
    book.save(buffer)
    AuditLog.objects.create(actor=request.user, action="report.downloaded", target=name)
    return HttpResponse(buffer.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")


@api_view(["GET"])
@permission_classes([needs("attendance.read")])
def attendance_summary(request):
    rehearsals, rows = attendance_data()
    return Response({"rehearsals": len(rehearsals), "members": [{k: v for k, v in r.items() if k != "statuses"} for r in rows]})


@api_view(["GET"])
@permission_classes([needs("attendance.read")])
def attendance_file(request):
    rehearsals, rows = attendance_data()
    dates = [timezone.localtime(r.starts_at, services.ZoneInfo("Africa/Lubumbashi")).strftime("%d/%m/%Y %H:%M") for r in rehearsals]
    header = ["Nom", "Présent", "Retard", "Absent", "Excusé", "Taux %", *dates]
    body = [[r["full_name"], r["present"], r["late"], r["absent"], r["excused"], r["rate"],
             *[LETTERS.get(s, "") for s in r["statuses"]]] for r in rows]
    return excel(request, "attendance", [("Présences", header, body)])


@api_view(["GET"])
@permission_classes([needs("cash.read")])
def cash_file(request):
    journal = [[e.occurred_on.strftime("%d/%m/%Y"), {"in": "Entrée", "out": "Sortie"}[e.direction], e.amount,
                e.member.full_name if e.member else "", e.label, "Annulation" if e.reverses_id else ""]
               for e in CashEntry.objects.select_related("member").order_by("occurred_on", "created_at")]
    dues = []
    for member in Member.objects.exclude(status="former"):
        state = services.statement(member)
        dues.append([member.full_name, state["monthly"], state["year_paid"], state["year_due"] - state["year_paid"],
                     state["late_months"], state["late_amount"]])
    return excel(request, "cash", [
        ("Journal", ["Date", "Sens", "Montant (FC)", "Membre", "Motif", "Note"], journal),
        ("Cotisations", ["Nom", "Mensuel", "Payé (année)", "Reste (année)", "Mois de retard", "Retard (FC)"], dues),
    ])


def pdf_file(request, name, content):
    AuditLog.objects.create(actor=request.user, action="report.downloaded", target=name)
    return HttpResponse(content, content_type="application/pdf")


def language(request):
    value = request.query_params.get("lang", "fr")
    return value if value in pdf.TEXT else "fr"


def parse_day(value, default):
    return default if not value else date.fromisoformat(value)


def journal(request):
    """Return (entries, opening balance, start, end) of the asked period, or None."""
    today = services.today()
    try:
        start = parse_day(request.query_params.get("from"), date(today.year, 1, 1))
        end = parse_day(request.query_params.get("to"), today)
    except ValueError:
        return None
    if start > end:
        return None
    before = CashEntry.objects.filter(occurred_on__lt=start).aggregate(
        income=Sum("amount", filter=Q(direction="in")), spent=Sum("amount", filter=Q(direction="out")))
    opening = (before["income"] or 0) - (before["spent"] or 0)
    entries = CashEntry.objects.filter(occurred_on__range=(start, end)).select_related("member")
    return list(entries.order_by("occurred_on", "created_at")), opening, start, end


@api_view(["GET"])
@permission_classes([needs("cash.read")])
def cash_preview(request):
    """The same figures as the PDF, for reading on screen before downloading."""
    data = journal(request)
    if data is None:
        return Response({"code": "invalid_date"}, status=400)
    entries, opening, start, end = data
    income = sum(e.amount for e in entries if e.direction == "in")
    spent = sum(e.amount for e in entries if e.direction == "out")
    return Response({
        "from": start, "to": end, "opening": opening, "income": income, "spent": spent,
        "closing": opening + income - spent,
        "entries": [{"occurred_on": e.occurred_on, "direction": e.direction, "amount": e.amount,
                     "category": e.category, "label": e.label or (e.member.full_name if e.member else "")}
                    for e in entries],
    })


@api_view(["GET"])
@permission_classes([needs("cash.read")])
def cash_pdf(request):
    """Cash journal of a period (this year by default) with opening and closing balance."""
    data = journal(request)
    if data is None:
        return Response({"code": "invalid_date"}, status=400)
    return pdf_file(request, "cash.pdf", pdf.cash_report(*data, language(request), services.today()))


def sheet_for(request, member):
    months, _, _, _ = services.schedule(member)
    payments = list(CashEntry.objects.filter(member=member, category="dues").order_by("occurred_on", "created_at"))
    content = pdf.member_sheet(member, services.statement(member), months, payments, language(request), services.today())
    return pdf_file(request, f"sheet:{member.pk}", content)


@api_view(["GET"])
@permission_classes([needs("cash.read")])
def member_sheet_pdf(request, member_id):
    member = Member.objects.filter(pk=member_id).first()
    if member is None:
        return Response({"code": "not_found"}, status=404)
    return sheet_for(request, member)


@api_view(["GET"])
def my_sheet_pdf(request):
    member = Member.objects.filter(user=request.user).first()
    if member is None:
        return Response({"code": "no_member"}, status=404)
    return sheet_for(request, member)
