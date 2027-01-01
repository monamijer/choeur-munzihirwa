import pytest
from django.db import connection

pytestmark = pytest.mark.django_db


def test_deleted_data_is_wiped_from_the_database_file():
    with connection.cursor() as cursor:
        cursor.execute("PRAGMA secure_delete")
        assert cursor.fetchone()[0] == 1
