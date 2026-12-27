import io
import uuid
from datetime import date

import pytest
from pypdf import PdfReader

from accounts import services as account_services
from accounts.models import AuditLog, User
from cash import services
from cash.models import CashEntry
from members.linking import ensure_member
from members.models import Member
from tests.test_members import headers

pytestmark = pytest.mark.django_db
PIN = "482915"


def text_of(response):
    assert response["Content-Type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")
    return "\n".join(page.extract_text() for page in PdfReader(io.BytesIO(response.content)).pages)


def entry(member=None, amount=5000, category="dues", direction="in", label="", on=date(2027, 2, 3), who=None, reverses=None):
    who = who or User.objects.first() or account_services.register("Cashier One", PIN)
    return CashEntry.objects.create(id=uuid.uuid4(), direction=direction, category=category, amount=amount,
                                    member=member, label=label, occurred_on=on, created_by=who, reverses=reverses)


def test_cash_report_rights_per_role(client):
    for role, expected in [("Treasurer", 200), ("Administrator", 200), ("Secretary", 403), ("Choir master", 403), ("Discipline officer", 403)]:
        assert client.get("/api/v1/reports/cash.pdf", **headers(role)).status_code == expected, role
    assert client.get("/api/v1/reports/cash.pdf").status_code == 401


def test_cash_report_totals_period_and_cancellations(client):
    member = Member.objects.create(full_name="Marie Kitoko")
    entry(member, 5000, on=date(2026, 12, 20))  # Before the period: opening balance only.
    entry(member, 3000, on=date(2027, 1, 10), label="January dues")
    entry(None, 1000, category="expense", direction="out", label="Candles", on=date(2027, 1, 12))
    wrong = entry(member, 2000, on=date(2027, 1, 15))
    entry(member, -2000, label="typing mistake", on=date(2027, 1, 16), reverses=wrong)
    response = client.get("/api/v1/reports/cash.pdf?from=2027-01-01&to=2027-01-31&lang=en", **headers("Treasurer"))
    text = text_of(response)
    assert "Cash report" in text and "Chœur Mgr Christophe Munzihirwa" in text
    assert "Candles" in text and "January dues" in text and "Cancellation: typing mistake" in text
    # Opening 5 000, income 3 000 + 2 000 - 2 000, spent 1 000 -> closing 7 000.
    assert "5 000 FC" in text and "7 000 FC" in text
    assert AuditLog.objects.filter(action="report.downloaded", target="cash.pdf").exists()


def test_period_must_be_valid(client):
    auth = headers("Treasurer")
    for query in ("from=banana", "to=2027-13-40", "from=2027-05-01&to=2027-01-01"):
        assert client.get(f"/api/v1/reports/cash.pdf?{query}", **auth).json() == {"code": "invalid_date"}


def test_report_is_small_and_unusual_characters_do_not_break_it(client):
    member = Member.objects.create(full_name="Ñandú <b>Bold</b> 😀 Ольга")
    for number in range(300):
        entry(member, 1000 + number, label=f"Payment {number} <script>")
    response = client.get("/api/v1/reports/cash.pdf?from=2027-01-01&to=2027-12-31", **headers("Treasurer"))
    assert response.status_code == 200 and len(response.content) < 1_000_000
    assert "<script>" in text_of(response)  # Shown as plain text, never interpreted.


def test_language_is_chosen_and_falls_back_to_french(client):
    auth = headers("Treasurer")
    assert "Rapport de caisse" in text_of(client.get("/api/v1/reports/cash.pdf?lang=zz", **auth))
    assert "Ripoti ya hazina" in text_of(client.get("/api/v1/reports/cash.pdf?lang=sw", **auth))


def member_with_account(name):
    user = account_services.register(name, PIN)
    user.status = User.Status.ACTIVE
    user.save()
    member = ensure_member(user)
    return member, {"HTTP_AUTHORIZATION": f"Bearer {account_services.open_session(user)}"}


def test_member_sheet_rights_per_role(client):
    member = Member.objects.create(full_name="Marie Kitoko")
    url = f"/api/v1/reports/members/{member.id}/sheet.pdf"
    for role, expected in [("Treasurer", 200), ("Administrator", 200), ("Secretary", 403), ("Choir master", 403)]:
        assert client.get(url, **headers(role)).status_code == expected, role
    ordinary, auth = member_with_account("Paul Bahati")
    assert client.get(url, **auth).status_code == 403  # A member never opens someone else's sheet.
    assert client.get(f"/api/v1/reports/members/{uuid.uuid4()}/sheet.pdf", **headers("Treasurer")).status_code == 404


def test_member_sheet_content_and_own_sheet(client):
    member, auth = member_with_account("Marie Kitoko")
    entry(member, 2500, label="MM 998877", on=date(2027, 1, 5), who=User.objects.get(full_name="Marie Kitoko"))
    text = text_of(client.get("/api/v1/me/dues/sheet.pdf?lang=fr", **auth))
    assert "Fiche de paiements" in text and "Marie Kitoko" in text and "MM 998877" in text and "2 500 FC" in text
    assert "Paul Bahati" not in text
    assert client.get("/api/v1/me/dues/sheet.pdf").status_code == 401
    accountless = Member.objects.create(full_name="No Account")
    assert accountless.user is None


def test_exempt_member_sheet_says_so(client):
    member = Member.objects.create(full_name="Father Exempt", is_exempt=True)
    text = text_of(client.get(f"/api/v1/reports/members/{member.id}/sheet.pdf?lang=en", **headers("Treasurer")))
    assert "Exempt from dues" in text


def test_schedule_refactor_keeps_the_statement_identical():
    member = Member.objects.create(full_name="A", joined_on=date(2027, 1, 15))
    months, left, year, _ = services.schedule(member, on=date(2027, 4, 10))
    state = services.statement(member, on=date(2027, 4, 10))
    assert (year, left) == (2027, 0) and state["year_due"] == sum(m["due"] for m in months)
