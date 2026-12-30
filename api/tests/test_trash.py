from datetime import timedelta

import pytest
from django.utils import timezone

from accounts.models import AuditLog
from attendance.models import Rehearsal
from announcements.models import Announcement
from songs.models import Song
from tests.test_members import headers
from tests.test_memory import ROLES, send

pytestmark = pytest.mark.django_db


def publish(auth, client, body="Rehearsal moved to 4 pm"):
    assert send(client, auth, "post", "announcements", {"body": body}).status_code == 201
    return Announcement.objects.get(body=body)


def test_deleting_an_announcement_moves_it_to_the_trash(client):
    secretary, member = headers("Secretary"), headers()
    item = publish(secretary, client)
    assert send(client, secretary, "delete", f"announcements/{item.pk}").status_code == 204
    item.refresh_from_db()
    assert item.deleted_at is not None
    assert send(client, member, "get", "library").json()["announcements"] == []
    assert send(client, secretary, "delete", f"announcements/{item.pk}").status_code == 404
    assert AuditLog.objects.filter(action="announcement.deleted", target=str(item.pk)).count() == 1


def test_deleting_a_song_moves_it_to_the_trash_and_out_of_programmes(client):
    master, member = headers("Choir master"), headers()
    song = Song.objects.create(title="Ave Maria")
    assert send(client, master, "delete", f"songs/{song.pk}").status_code == 204
    song.refresh_from_db()
    assert song.deleted_at is not None
    assert send(client, member, "get", "library").json()["songs"] == []
    assert send(client, master, "patch", f"songs/{song.pk}", {"title": "x"}).status_code == 404


def test_only_the_administrator_reads_and_restores_the_trash(client):
    item = publish(headers("Secretary"), client)
    Announcement.objects.filter(pk=item.pk).update(deleted_at=timezone.now())
    route = f"admin/trash/announcement/{item.pk}/restore"
    for role in ROLES:
        if role == "Administrator":
            continue
        assert send(client, headers(role), "get", "admin/trash").status_code == 403, role
        assert send(client, headers(role), "post", route).status_code == 403, role
    assert client.get("/api/v1/admin/trash").status_code == 401
    admin = headers("Administrator")
    listed = send(client, admin, "get", "admin/trash").json()
    assert [(row["kind"], row["id"], row["label"]) for row in listed] == [("announcement", str(item.pk), item.body)]
    assert send(client, admin, "post", route).status_code == 204
    assert Announcement.live.filter(pk=item.pk).exists()
    assert send(client, admin, "get", "admin/trash").json() == []
    assert AuditLog.objects.filter(action="trash.restored", target=f"announcement:{item.pk}").count() == 1


def test_restore_refuses_unknown_things(client):
    admin = headers("Administrator")
    song = Song.objects.create(title="Still here")
    assert send(client, admin, "post", f"admin/trash/song/{song.pk}/restore").status_code == 404
    assert send(client, admin, "post", f"admin/trash/member/{song.pk}/restore").status_code == 404


def test_the_trash_is_emptied_after_thirty_days(client):
    admin = headers("Administrator")
    old, recent = Song.objects.create(title="Old"), Song.objects.create(title="Recent")
    Song.objects.filter(pk=old.pk).update(deleted_at=timezone.now() - timedelta(days=31))
    Song.objects.filter(pk=recent.pk).update(deleted_at=timezone.now() - timedelta(days=29))
    listed = send(client, admin, "get", "admin/trash").json()
    assert [row["label"] for row in listed] == ["Recent"]
    assert not Song.objects.filter(pk=old.pk).exists()
    assert AuditLog.objects.filter(action="trash.purged", target="1").count() == 1


def test_a_song_in_the_trash_cannot_join_a_programme_and_leaves_old_ones(client):
    master, member = headers("Choir master"), headers()
    start = timezone.now() + timedelta(days=2)
    rehearsal = Rehearsal.objects.create(starts_at=start, ends_at=start + timedelta(hours=2))
    kept, gone = Song.objects.create(title="Kept"), Song.objects.create(title="Gone")
    body = {"rehearsal": str(rehearsal.pk), "songs": [str(kept.pk), str(gone.pk)]}
    assert send(client, master, "post", "programme", body).status_code == 204
    assert send(client, master, "delete", f"songs/{gone.pk}").status_code == 204
    assert send(client, master, "post", "programme", body).status_code == 400
    shown = send(client, member, "get", "library").json()["rehearsals"][0]["songs"]
    assert shown == [str(kept.pk)]
