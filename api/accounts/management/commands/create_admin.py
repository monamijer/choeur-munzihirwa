from getpass import getpass

from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand, CommandError

from accounts import services
from accounts.models import User


class Command(BaseCommand):
    help = "Create an active administrator account"

    def add_arguments(self, parser):
        parser.add_argument("full_name")

    def handle(self, *args, full_name, **options):
        pin = getpass("6-digit PIN: ")
        if not (len(pin) == 6 and pin.isdigit()) or services.is_weak_pin(pin) or pin != getpass("Repeat PIN: "):
            raise CommandError("PIN must be 6 digits, not trivial, and typed twice identically")
        group, _ = Group.objects.get_or_create(name="Administrator")
        group.permissions.add(Permission.objects.get(codename="approve_user"))
        user = services.register(full_name, pin)
        user.status = User.Status.ACTIVE
        user.save(update_fields=["status"])
        user.groups.add(group)
        self.stdout.write(f"Administrator created. Username: {user.username}")
