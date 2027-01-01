from django.apps import AppConfig


class MembersConfig(AppConfig):
    name = "members"

    def ready(self):
        from . import identity  # noqa: F401  Importing it connects the receiver
