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
    assert api_client.get(url).status_code == 404
    monkeypatch.setattr(get_settings(), "explore_enabled", True)
    assert api_client.get(url).json() == []
    assert api_client.get(url+"/it/example").status_code == 404

    def change(rev, action, **opts):
        edit_revision(db, "it", "example", rev.id, rev.checksum, "fixture", action, **opts)

    change(original, "review", locale="pl")
    with pytest.raises(ValueError, match="approvals"):
        change(original, "publish", expected=0)
    change(original, "review", locale="en")
    change(original, "publish", expected=0)
    change(original, "publish", expected=0)
    db.commit()
    assert len(search(db, "łODź", "en", 8)) == 1
    assert not search(db, "%", "en", 8)
    assert api_client.get(url, params={"limit": 21}).status_code == 422
    assert api_client.get(url+"/it/example?locale=uk").status_code == 422
    assert api_client.get(url+"/it/example?locale=en").json()["name"] == "Example"
    seed.translations.en.name = "Replacement"
    second = load_draft(db, seed, "test")
    assert guide(db, "it", "example", "en")["name"] == "Example"
    for locale in ("en", "pl"):
        change(second, "review", locale=locale)
    with pytest.raises(ValueError, match="changed"):
        change(second, "publish", expected=0)
    with pytest.raises(ValueError, match="previously"):
        change(second, "rollback", expected=original.id)
    with pytest.raises(ValueError, match="mismatch"):
        edit_revision(db, "fr", "example", second.id, second.checksum, "test", "publish")
    change(second, "publish", expected=original.id)
    change(original, "rollback", expected=second.id)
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
    assert api_client.get("/api/v1/explore/cities/it/example").status_code == 503
