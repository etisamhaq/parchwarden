from django.db import migrations


def mark_first(apps, schema_editor):
    User = apps.get_model('accounts', 'User')
    first = User.objects.order_by('date_joined').first()
    if first and not User.objects.filter(is_staff=True).exists():
        User.objects.filter(pk=first.pk).update(is_staff=True)


class Migration(migrations.Migration):
    dependencies = [('accounts', '0001_initial')]
    operations = [migrations.RunPython(mark_first, migrations.RunPython.noop)]
