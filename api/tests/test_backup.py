import pytest
from django.core.management import CommandError, call_command

from accounts.models import AuditLog, User
from members.models import Member
from tests.test_members import headers

pytestmark = pytest.mark.django_db(transaction=True)
PHRASE = "a long test passphrase"


def download(client, auth, pin="482915"):
    body = {"pin": pin, "passphrase": PHRASE}
    return client.post("/api/v1/backup", body, content_type="application/json", **auth)


def test_backup_then_restore_brings_everything_back(client, tmp_path, monkeypatch):
    auth = headers("Administrator")
    Member.objects.create(full_name="Kept Member")
    response = download(client, auth)
    assert response.status_code == 200 and b"Kept Member" not in response.content
    file = tmp_path / "copy.backup"
    file.write_bytes(response.content)
    monkeypatch.setattr("backup.management.commands.restore_backup.getpass", lambda prompt: PHRASE)
    with pytest.raises(CommandError):
        call_command("restore_backup", str(file))
    Member.objects.all().delete()
    call_command("restore_backup", str(file), replace=True)
    admin = User.objects.get()
    assert Member.objects.get().full_name == "Kept Member"
    assert admin.check_password("482915") and admin.has_perm("accounts.approve_user")
    assert not AuditLog.objects.filter(action="backup.downloaded").exists()


def test_wrong_pin_and_other_roles_get_nothing(client):
    assert download(client, headers("Treasurer")).status_code == 403
    assert download(client, headers("Administrator"), pin="000001").json() == {"code": "invalid_credentials"}
