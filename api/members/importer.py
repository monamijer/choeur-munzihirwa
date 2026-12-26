"""Read the choir's Excel template (French headers) into validated rows."""
from datetime import date, datetime

from openpyxl import load_workbook

COLUMNS = {
    "Nom complet": "full_name",
    "Date de naissance": "birth_date",
    "Téléphone": "phone",
    "E-mail": "email",
    "Date d’adhésion": "joined_on",
    "Nom du tuteur": "guardian_name",
    "Téléphone du tuteur": "guardian_phone",
    "Consentement signé le": "consent_on",
    "Exempté (oui/non)": "is_exempt",
}
DATE_FIELDS = {"birth_date", "joined_on", "consent_on"}
MAX_ROWS = 1000


def convert(field, value):
    if field == "is_exempt":
        return str(value or "").strip().lower() == "oui"
    if field in DATE_FIELDS:
        if value in (None, ""):
            return None
        if isinstance(value, datetime):
            return value.date()
        return value if isinstance(value, date) else datetime.strptime(str(value).strip(), "%d/%m/%Y").date()
    return str(value or "").strip()


def read_rows(file):
    """Yield (line_number, data, bad_column). Raise ValueError for an unusable file."""
    try:
        book = load_workbook(file, read_only=True, data_only=True)
        sheet = book["Membres"] if "Membres" in book.sheetnames else book.worksheets[0]
        rows = sheet.iter_rows(values_only=True, max_row=MAX_ROWS + 1)
        header = [str(cell or "").strip() for cell in next(rows)]
    except Exception as error:  # openpyxl raises many types for damaged files.
        raise ValueError("unreadable_file") from error
    if "Nom complet" not in header:
        raise ValueError("missing_name_column")
    for line, row in enumerate(rows, start=2):
        if not any(cell not in (None, "") for cell in row):
            continue
        data, bad = {}, None
        for title, value in zip(header, row):
            if field := COLUMNS.get(title):
                try:
                    data[field] = convert(field, value)
                except ValueError:
                    bad = title
        yield line, data, bad
