from django.db import migrations


def forget_titles(apps, schema_editor):
    apps.get_model("songs", "ApprovedChannel").objects.update(title="")


class Migration(migrations.Migration):
    dependencies = [("songs", "0003_approved_channel")]
    operations = [migrations.RunPython(forget_titles, migrations.RunPython.noop)]
