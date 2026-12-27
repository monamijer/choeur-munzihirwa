"""PDF documents: the cash report and a member's payment sheet. Plain tables, light enough for a phone."""
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

WINE, GOLD = colors.HexColor("#6B1A2A"), colors.HexColor("#805A14")

TEXT = {
    "fr": {"choir": "Chœur Mgr Christophe Munzihirwa", "cash_title": "Rapport de caisse", "sheet_title": "Fiche de paiements",
           "period": "Période", "to": "au", "opening": "Solde au début", "income": "Entrées", "spent": "Sorties", "closing": "Solde à la fin",
           "date": "Date", "label": "Libellé", "category": "Catégorie", "in": "Entrée", "out": "Sortie", "cancelled": "Annulation",
           "dues": "Cotisation", "donation": "Don", "expense": "Dépense", "generated": "Établi le", "page": "Page", "none": "Aucune écriture.",
           "monthly": "Cotisation mensuelle", "paid_year": "Payé cette année", "left_year": "Reste cette année", "late": "Mois de retard",
           "late_amount": "Montant en retard", "advance": "Avance", "month": "Mois", "due": "Dû", "paid": "Payé", "payments": "Paiements reçus", "exempt": "Dispensé de cotisation"},
    "en": {"choir": "Chœur Mgr Christophe Munzihirwa", "cash_title": "Cash report", "sheet_title": "Payment sheet",
           "period": "Period", "to": "to", "opening": "Opening balance", "income": "Income", "spent": "Spent", "closing": "Closing balance",
           "date": "Date", "label": "Description", "category": "Category", "in": "In", "out": "Out", "cancelled": "Cancellation",
           "dues": "Dues", "donation": "Donation", "expense": "Expense", "generated": "Issued on", "page": "Page", "none": "No entries.",
           "monthly": "Monthly dues", "paid_year": "Paid this year", "left_year": "Left this year", "late": "Months late",
           "late_amount": "Amount late", "advance": "Paid in advance", "month": "Month", "due": "Due", "paid": "Paid", "payments": "Payments received", "exempt": "Exempt from dues"},
    "sw": {"choir": "Chœur Mgr Christophe Munzihirwa", "cash_title": "Ripoti ya hazina", "sheet_title": "Karatasi ya malipo",
           "period": "Kipindi", "to": "hadi", "opening": "Salio la mwanzo", "income": "Mapato", "spent": "Matumizi", "closing": "Salio la mwisho",
           "date": "Tarehe", "label": "Maelezo", "category": "Aina", "in": "Pato", "out": "Matumizi", "cancelled": "Kufutwa",
           "dues": "Mchango", "donation": "Zawadi", "expense": "Gharama", "generated": "Imetolewa tarehe", "page": "Ukurasa", "none": "Hakuna rekodi.",
           "monthly": "Mchango wa kila mwezi", "paid_year": "Kilicholipwa mwaka huu", "left_year": "Kilichobaki mwaka huu", "late": "Miezi ya kuchelewa",
           "late_amount": "Kiasi cha kuchelewa", "advance": "Malipo ya mapema", "month": "Mwezi", "due": "Kinachodaiwa", "paid": "Kilicholipwa", "payments": "Malipo yaliyopokelewa", "exempt": "Amesamehewa mchango"},
}


def safe(value):
    """Standard PDF fonts hold Western characters only; anything else becomes a question mark."""
    return str(value).encode("cp1252", "replace").decode("cp1252")


def money(value):
    return f"{value:,}".replace(",", " ") + " FC"


def day(value):
    return value.strftime("%d/%m/%Y")


def build(title, lines, blocks, text, issued_on):
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=20 * mm, bottomMargin=18 * mm,
                            title=safe(title), author=safe(text["choir"]))
    head = ParagraphStyle("head", fontName="Helvetica-Bold", fontSize=11, textColor=GOLD)
    big = ParagraphStyle("big", fontName="Helvetica-Bold", fontSize=18, textColor=WINE, spaceAfter=2, leading=22)
    small = ParagraphStyle("small", fontName="Helvetica", fontSize=9, textColor=colors.HexColor("#444444"), leading=12)
    story = [Paragraph(escape(safe(text["choir"])), head), Paragraph(escape(safe(title)), big),
             *[Paragraph(escape(safe(line)), small) for line in lines], Spacer(1, 6 * mm), *blocks]

    def footer(canvas, document):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#666666"))
        canvas.drawString(18 * mm, 10 * mm, safe(f"{text['generated']} {day(issued_on)}"))
        canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, safe(f"{text['page']} {document.page}"))
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()


def table(rows, widths, right=(), header=True):
    grid = Table([[safe(cell) for cell in row] for row in rows], colWidths=widths, repeatRows=1 if header else 0, hAlign="LEFT")
    style = [("FONTNAME", (0, 0), (-1, -1), "Helvetica"), ("FONTSIZE", (0, 0), (-1, -1), 9),
             ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.HexColor("#CCCCCC")),
             ("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]
    if header:
        style += [("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"), ("TEXTCOLOR", (0, 0), (-1, 0), WINE), ("LINEBELOW", (0, 0), (-1, 0), 1, GOLD)]
    style += [("ALIGN", (column, 0), (column, -1), "RIGHT") for column in right]
    grid.setStyle(TableStyle(style))
    return grid


def cash_report(entries, opening, start, end, lang, issued_on):
    text = TEXT[lang]
    income = sum(e.amount for e in entries if e.direction == "in")
    spent = sum(e.amount for e in entries if e.direction == "out")
    rows = [[text["date"], text["label"], text["category"], text["in"], text["out"]]]
    for e in entries:
        label = e.label or (e.member.full_name if e.member else "")
        if e.reverses_id:
            label = f"{text['cancelled']}: {label}"
        rows.append([day(e.occurred_on), label, text[e.category],
                     money(e.amount) if e.direction == "in" else "", money(e.amount) if e.direction == "out" else ""])
    summary = table([[text["opening"], money(opening)], [text["income"], money(income)], [text["spent"], money(spent)],
                     [text["closing"], money(opening + income - spent)]], [60 * mm, 40 * mm], right=(1,), header=False)
    summary.setStyle(TableStyle([("FONTNAME", (0, 3), (-1, 3), "Helvetica-Bold")]))
    body = table(rows, [24 * mm, 66 * mm, 26 * mm, 29 * mm, 29 * mm], right=(3, 4)) if entries else Paragraph(escape(text["none"]), ParagraphStyle("n"))
    return build(text["cash_title"], [f"{text['period']}: {day(start)} {text['to']} {day(end)}"], [summary, Spacer(1, 6 * mm), body], text, issued_on)


def member_sheet(member, state, months, payments, lang, issued_on):
    text = TEXT[lang]
    summary = [[text["monthly"], money(state["monthly"])], [text["paid_year"], money(state["year_paid"])],
               [text["left_year"], money(state["year_due"] - state["year_paid"])], [text["late"], str(state["late_months"])],
               [text["late_amount"], money(state["late_amount"])], [text["advance"], money(state["advance"])]]
    blocks = [table([[member.full_name, str(state["year"])], *summary], [90 * mm, 40 * mm], right=(1,)), Spacer(1, 6 * mm)]  # First row is the header.
    if member.is_exempt:
        blocks.append(Paragraph(escape(text["exempt"]), ParagraphStyle("e")))
    else:
        rows = [[text["month"], text["due"], text["paid"]]] + [[m["month"].strftime("%m/%Y"), money(m["due"]), money(m["paid"])] for m in months]
        blocks += [table(rows, [40 * mm, 45 * mm, 45 * mm], right=(1, 2)), Spacer(1, 6 * mm)]
    rows = [[text["date"], text["label"], text["paid"]]] + [[day(p.occurred_on), p.label, money(p.amount)] for p in payments]
    blocks += [Paragraph(escape(text["payments"]), ParagraphStyle("h", fontName="Helvetica-Bold", fontSize=11, textColor=WINE, spaceAfter=3)),
               table(rows, [30 * mm, 70 * mm, 40 * mm], right=(2,)) if payments else Paragraph(escape(text["none"]), ParagraphStyle("n2"))]
    return build(text["sheet_title"], [], blocks, text, issued_on)
