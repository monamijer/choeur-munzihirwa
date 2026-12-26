from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from openpyxl import Workbook

from accounts import services
from accounts.models import User
from members.importer import COLUMNS
from members.models import Member

pytestmark = pytest.mark.django_db


def headers(role=None):
    user = services.register(f"User {role}", "482915")
    user.status, user.totp_confirmed = User.Status.ACTIVE, True
    user.save()
    if role:
        user.groups.add(services.role_group(role))
    return {"HTTP_AUTHORIZATION": f"Bearer {services.open_session(user)}"}


def excel(*rows):
    book = Workbook()
    book.active.append(list(COLUMNS))
    for row in rows:
        book.active.append(row)
    buffer = BytesIO()
    book.save(buffer)
    return SimpleUploadedFile("members.xlsx", buffer.getvalue())


def upload(client, auth, commit, *rows):
    return client.post("/api/v1/members/import", {"file": excel(*rows), "commit": commit}, **auth).json()


def test_import_previews_then_saves_without_duplicates(client):
    auth = headers("Secretary")
    rows = [["Jérôme Bahati", "14/03/2012"], ["jérôme  bahati", "14/03/2012"], ["Grégoire Amani", "02/07/2004"]]
    preview = upload(client, auth, "0", *rows)
    assert (preview["new"], preview["duplicates"], preview["needs_consent"], Member.objects.count()) == (2, 1, 1, 0)
    assert upload(client, auth, "1", *rows)["saved"] is True
    assert upload(client, auth, "1", *rows)["new"] == 0
    assert Member.objects.count() == 2


def test_one_bad_line_blocks_the_whole_import(client):
    auth = headers("Administrator")
    rows = [["Ambroise Mushagalusa"], ["Augustine Furaha", "2010-99-99"]]
    assert upload(client, auth, "0", *rows)["errors"] == [{"line": 3, "field": "Date de naissance"}]
    assert upload(client, auth, "1", *rows) == {"code": "has_errors"}
    assert Member.objects.count() == 0


@pytest.mark.parametrize("role,read,write", [
    (None, 403, 403), ("Choir master", 200, 403), ("Treasurer", 200, 403),
    ("Secretary", 200, 201), ("Administrator", 200, 201),
])
def test_role_matrix(client, role, read, write):
    auth = headers(role)
    assert client.get("/api/v1/members", **auth).status_code == read
    assert client.post("/api/v1/members", {"full_name": "New Member"}, **auth).status_code == write


def test_readers_do_not_receive_personal_data(client):
    Member.objects.create(full_name="Private", phone="+243000000000")
    row = client.get("/api/v1/members", **headers("Discipline officer")).json()[0]
    assert set(row) == {"id", "full_name", "status"}
