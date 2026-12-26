from getpass import getpass
from pathlib import Path
from tempfile import TemporaryDirectory

from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from accounts.models import User
from backup.crypto import unseal


class Command(BaseCommand):
    help = "Restore an encrypted backup file"

    def add_arguments(self, parser):
        parser.add_argument("file")
        parser.add_argument("--replace", action="store_true", help="Erase the current data first")

    def handle(self, *args, file, replace, **options):
        if User.objects.exists() and not replace:
            raise CommandError("The database is not empty. Add --replace to erase it first.")
        try:
            text = unseal(Path(file).read_bytes(), getpass("Passphrase: "))
        except (OSError, ValueError) as error:
            raise CommandError(str(error)) from error
        with TemporaryDirectory() as folder, transaction.atomic():
            dump = Path(folder) / "backup.json"
            dump.write_text(text, encoding="utf-8")
            call_command("flush", interactive=False, verbosity=0)
            ContentType.objects.clear_cache()
            call_command("loaddata", str(dump), verbosity=0)
        self.stdout.write("Backup restored.")
