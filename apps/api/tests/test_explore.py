from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from app.config import get_settings
from app.models.explore import GuideChange
from app.schemas.explore import GuideSeed
from app.services.explore import edit_revision, guide, load_draft, search
from sqlalchemy import func, select

FIXTURE = Path(__file__).parent / "fixtures/explore/example.json"


def test_publication(isolated_db, api_client, monkeypatch):
    db = isolated_db
    seed = GuideSeed.model_validate_json(FIXTURE.read_bytes())
    original = load_draft(db, seed, "fixture")
    assert load_draft(db, seed, "retry").id == original.id
    url = "/api/v1/explore/cities"
    index = "/api/v1/explore/index"
    directory = "/api/v1/explore/directory"
    assert api_client.get(url).status_code == 404
    assert api_client.get(index).status_code == 404
    assert api_client.get(directory).status_code == 404
    monkeypatch.setattr(get_settings(), "explore_enabled", True)
    assert api_client.get(url).json() == []
    assert api_client.get(index).json() == []
    assert api_client.get(directory).json() == []
    assert api_client.get(url+"/it/example").status_code == 404

    def change(rev, action, **opts):
        edit_revision(db, "it", "example", rev.id, rev.checksum, "fixture", action, **opts)

    change(original, "review", locale="pl")
    assert api_client.get(index).json() == []
    with pytest.raises(ValueError, match="approvals"):
        change(original, "publish", expected=0)
    change(original, "review", locale="en")
    change(original, "publish", expected=0)
    change(original, "publish", expected=0)
    db.commit()
    published = api_client.get(index).json()
    assert len(published) == 1
    assert (published[0]["country"], published[0]["slug"]) == ("it", "example")
    assert len(search(db, "łODź", "en", 8)) == 1
    assert not search(db, "%", "en", 8)
    assert api_client.get(url, params={"limit": 21}).status_code == 422
    assert api_client.get(url+"/it/example?locale=uk").status_code == 422
    assert api_client.get(url+"/it/example?locale=en").json()["name"] == "Example"
    assert api_client.get(url).json()[0]["places_count"] == len(seed.items)
    cards = api_client.get(directory, params={"locale": "en"}).json()
    assert len(cards) == 1
    assert cards[0]["name"] == "Example"
    assert cards[0]["places_count"] == len(seed.items)
    seed.translations.en.name = "Replacement"
    seed.items.append(seed.items[0].model_copy(update={"poi_id": "replacement-place", "wikidata_qid": None}))
    second = load_draft(db, seed, "test")
    assert guide(db, "it", "example", "en")["name"] == "Example"
    assert api_client.get(index).json() == published
    for locale in ("en", "pl"):
        change(second, "review", locale=locale)
    with pytest.raises(ValueError, match="changed"):
        change(second, "publish", expected=0)
    with pytest.raises(ValueError, match="previously"):
        change(second, "rollback", expected=original.id)
    with pytest.raises(ValueError, match="mismatch"):
        edit_revision(db, "fr", "example", second.id, second.checksum, "test", "publish")
    change(second, "publish", expected=original.id)
    assert search(db, "", "en", 8)[0]["places_count"] == len(seed.items)
    change(original, "rollback", expected=second.id)
    assert search(db, "", "en", 8)[0]["places_count"] == len(seed.items) - 1
    rollback = db.scalars(select(GuideChange).where(GuideChange.operation == "rollback")).one()
    next_day = datetime.fromisoformat(published[0]["modified_at"]) + timedelta(days=1)
    rollback.changed_at = next_day
    db.commit()
    current = api_client.get(index).json()
    assert datetime.fromisoformat(current[0]["modified_at"]).astimezone(UTC) == next_day
    assert guide(db, "it", "example", "en")["name"] == "Example"
    assert db.scalar(select(func.count()).select_from(GuideChange)) == 3


def test_bad_location():
    seed = GuideSeed.model_validate_json(FIXTURE.read_bytes()).model_dump()
    seed["items"][0]["longitude"] = -120
    with pytest.raises(ValueError, match="outside"):
        GuideSeed.model_validate(seed)


def test_ambiguous_names_and_unavailable_database(api_client, isolated_db, monkeypatch):
    from app.services import explore
    from sqlalchemy.exc import OperationalError

    monkeypatch.setattr(get_settings(), "explore_enabled", True)
    seed = GuideSeed.model_validate_json(FIXTURE.read_bytes())
    for country in ("it", "fr"):
        seed.country = country
        rev = load_draft(isolated_db, seed, "fixture")
        for locale in ("en", "pl"):
            edit_revision(isolated_db, country, seed.slug, rev.id, rev.checksum,
                          "fixture", "review", locale=locale)
        edit_revision(isolated_db, country, seed.slug, rev.id, rev.checksum,
                      "fixture", "publish", expected=0)
    assert [row["country"] for row in search(isolated_db, "lodz", "pl", 2)] == ["fr", "it"]
    assert search(isolated_db, "_", "en", 8) == []

    def unavailable(*args):
        raise OperationalError("read", {}, RuntimeError())

    monkeypatch.setattr(explore, "guide", unavailable)
    monkeypatch.setattr(explore, "index_entries", unavailable)
    assert api_client.get("/api/v1/explore/cities/it/example").status_code == 503
    assert api_client.get("/api/v1/explore/index").status_code == 503


def test_search_limit_is_separate_and_recovers(monkeypatch):
    from app import security
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    now = 100.0
    monkeypatch.setattr(security, "monotonic", lambda: now)
    app = FastAPI()
    app.add_middleware(security.SecurityMiddleware, rate_limit=1, explore_search_limit=2)

    @app.get("/api/v1/explore/cities")
    @app.get("/api/v1/deals")
    @app.post("/api/v1/analytics/events")
    def ok():
        return []

    with TestClient(app) as client:
        path = "/api/v1/explore/cities"
        assert client.get(path, params={"q": "rome"}).status_code == 200
        assert client.get(path, params={"q": "prague"}).status_code == 200
        limited = client.get(path, headers={"X-Forwarded-For": "192.0.2.1"})
        assert limited.status_code == 429
        assert limited.headers["Retry-After"] == "60"
        assert client.get("/api/v1/deals").status_code == 200
        assert client.post("/api/v1/analytics/events").status_code == 200
        assert client.post("/api/v1/analytics/events").status_code == 429
        now += 60
        assert client.get(path).status_code == 200
