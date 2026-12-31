from django.apps import AppConfig


class MembersConfig(AppConfig):
    name = "members"

    def ready(self):
        from django.db.models.signals import post_save

        from .identity import FIELDS, sync_identity
        from .models import Member

        def keep_account_in_step(sender, instance, update_fields, **kwargs):
            # Photo and profile saves name their fields and leave the account alone
            if update_fields is None or FIELDS & set(update_fields):
                sync_identity(instance)

        post_save.connect(keep_account_in_step, sender=Member, dispatch_uid="members.identity")
