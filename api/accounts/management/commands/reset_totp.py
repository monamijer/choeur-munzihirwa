from django.core.management.base import BaseCommand, CommandError

from accounts.models import AuditLog, DeviceSession, User


class Command(BaseCommand):
    help = "Remove the second factor of an account (lost phone)"

    def add_arguments(self, parser):
        parser.add_argument("username")

    def handle(self, *args, username, **options):
        user = User.objects.filter(username=username).first()
        if user is None:
            raise CommandError("Unknown username")
        user.totp_secret, user.totp_confirmed = "", False
        user.save(update_fields=["totp_secret", "totp_confirmed"])
        DeviceSession.objects.filter(user=user).delete()
        AuditLog.objects.create(action="account.totp_reset", target=str(user.id))
        self.stdout.write("Second factor removed. Set it up again at next login.")
