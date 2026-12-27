import pytest
from django.core.cache import cache

from songs import search
from tests.test_members import headers

pytestmark = pytest.mark.django_db


def test_search_is_reserved_cached_and_limited(client, settings, monkeypatch):
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    cache.clear()
    calls = []
    monkeypatch.setattr(search, "fetch", lambda query: calls.append(query) or [])
    url = "/api/v1/library/search?q=gloria"
    assert client.get(url).status_code == 401
    member = headers()
    settings.YOUTUBE_API_KEY = ""
    assert client.get(url, **member).status_code == 503
    settings.YOUTUBE_API_KEY = "test-key"
    for _ in range(2):
        assert client.get(url, **member).status_code == 200
    assert calls == ["gloria chant catholique"]
    for number in range(search.DAILY_LIMIT - 1):
        client.get(f"{url}{number}", **member)
    assert client.get(f"{url}-more", **member).json() == {"code": "search_limit"}
