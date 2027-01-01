import gc

import pytest

from accounts import services as account_services
from accounts.models import User
from members.linking import ensure_member
from members.models import Member
from tests.test_members import headers

pytestmark = pytest.mark.django_db
PIN = "482915"


def account(name, **extra):
    user = account_services.register(name, PIN, **extra)
    user.status = User.Status.ACTIVE
    user.save()
    return user


def edit(client, member, role="Secretary", **values):
    return client.patch(f"/api/v1/members/{member.pk}", values, content_type="application/json", **headers(role))


def test_renaming_a_member_renames_the_account(client):
    user = account("Marie Kitoko")
    member = ensure_member(user)
    assert edit(client, member, full_name="Marie Kitoko Bahati").status_code == 200
    user.refresh_from_db()
    assert user.full_name == "Marie Kitoko Bahati"
    assert user.username == "marie.kitoko"  # Signing in does not change under the person's feet.


@pytest.mark.parametrize("role", ["Secretary", "Administrator"])
def test_every_role_that_can_edit_keeps_both_in_step(client, role):
    user = account("Grace Amani")
    member = ensure_member(user)
    assert edit(client, member, role, full_name="Grace Neema", phone="+243990000001", email="grace@example.org").status_code == 200
    user.refresh_from_db()
    assert (user.full_name, user.phone, user.email) == ("Grace Neema", "+243990000001", "grace@example.org")


def test_clearing_a_phone_clears_it_on_the_account(client):
    user = account("David Bahati", phone="+243990000002")
    member = ensure_member(user)
    assert member.phone == "+243990000002"  # Linking fills the blank record from the account.
    assert edit(client, member, phone="").status_code == 200
    user.refresh_from_db()
    assert user.phone is None


def test_a_phone_held_by_another_account_is_refused_and_nothing_changes(client):
    account("Ruth Neema", phone="+243990000003")
    other = account("Samuel Kabila")
    member = ensure_member(other)
    response = edit(client, member, full_name="Samuel K", phone="+243990000003")
    assert response.status_code == 400 and response.json() == {"phone": ["already_used"]}
    other.refresh_from_db()
    member.refresh_from_db()
    assert (other.full_name, member.full_name) == ("Samuel Kabila", "Samuel Kabila")


def test_two_records_without_an_account_may_share_a_phone(client):
    first = Member.objects.create(full_name="Jean Mukendi", phone="+243990000004")
    assert edit(client, first, phone="+243990000005").status_code == 200


def test_linking_a_namesake_record_keeps_the_sign_up_details(client):
    record = Member.objects.create(full_name="Esther Zawadi")
    user = account("Esther Zawadi", email="esther@example.org")
    assert ensure_member(user).pk == record.pk
    record.refresh_from_db()
    user.refresh_from_db()
    assert (record.email, user.email) == ("esther@example.org", "esther@example.org")


def test_saving_the_photo_does_not_touch_the_account():
    user = account("Lydie Furaha")
    member = ensure_member(user)
    User.objects.filter(pk=user.pk).update(full_name="Changed elsewhere")
    member.photo = ""
    member.save(update_fields=["photo"])
    user.refresh_from_db()
    assert user.full_name == "Changed elsewhere"


def test_the_sync_survives_a_garbage_collection(client):
    # Signals hold their receivers weakly: a receiver made inside a function would vanish here
    gc.collect()
    user = account("Ruth Neema")
    member = ensure_member(user)
    assert edit(client, member, full_name="Ruth Neema Bahati").status_code == 200
    user.refresh_from_db()
    assert user.full_name == "Ruth Neema Bahati"
