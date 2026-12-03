from pathlib import Path

from app.config import get_settings
from app.models.location import Destination, DestinationAlias
from app.schemas.explore import GuideSeed
from app.services.explore import edit_revision, load_draft
from sqlalchemy import event

FIXTURE = Path(__file__).parent / "fixtures/explore/example.json"
ENDPOINT = "/api/v1/explore/flight-guides"


def test_explore_flight_mappings_use_active_catalog_identity_and_one_select(
    api_client, isolated_db, monkeypatch,
):
    db = isolated_db
    seed = GuideSeed.model_validate_json(FIXTURE.read_bytes())
    destinations = [
        Destination(slug=slug, city=name, country="Italy", country_code="IT")
        for slug, name in (("rome", "Rome"), ("milan", "Milan"))
    ]
    db.add_all(destinations)
    db.flush()
    rome, milan = destinations
    db.add_all(DestinationAlias(destination_id=rome.id, provider_code="travelpayouts_data",
                                code=iata, kind="AIRPORT") for iata in ("FCO", "CIA"))
    mapped = load_draft(db, seed.model_copy(update={"destination": rome.slug}), "test")
    load_draft(db, seed.model_copy(update={"slug": "milan-draft", "destination": milan.slug}), "test")
    unmapped = load_draft(db, seed.model_copy(update={"slug": "unmapped"}), "test")
    db.commit()

    def publish(slug, revision):
        for locale in ("pl", "en"):
            edit_revision(db, "it", slug, revision.id, revision.checksum, "test",
                          "review", locale=locale)
        edit_revision(db, "it", slug, revision.id, revision.checksum, "test", "publish", expected=0)
        db.commit()

    endpoint = ENDPOINT + "?destination=rome&destination=milan&destination=rome&locale=en"
    assert api_client.get(endpoint).status_code == 404
    monkeypatch.setattr(get_settings(), "explore_enabled", True)
    assert api_client.get(endpoint).json() == []
    publish(seed.slug, mapped)
    publish("unmapped", unmapped)

    selects = []

    def count_select(connection, cursor, statement, params, context, many):
        if statement.lstrip().upper().startswith("SELECT"):
            selects.append(statement)

    engine = db.get_bind()
    event.listen(engine, "before_cursor_execute", count_select)
    try:
        response = api_client.get(endpoint)
    finally:
        event.remove(engine, "before_cursor_execute", count_select)
    assert response.status_code == 200
    assert len(selects) == 1
    assert [(row["destination_slug"], row["name"]) for row in response.json()] == [
        ("rome", "Example"),
    ]
    assert api_client.get(ENDPOINT, params={"destination": "FCO"}).status_code == 422
    assert api_client.get(ENDPOINT, params=[("destination", "rome")] * 21).status_code == 422
    assert api_client.get("/api/v1/explore/cities/it/example").json()["destination_slug"] == "rome"
    assert api_client.get("/api/v1/explore/cities/it/unmapped").json()["destination_slug"] is None

    rome.is_active = False
    db.commit()
    assert api_client.get(endpoint).json() == []
    assert api_client.get("/api/v1/explore/cities/it/example").json()["destination_slug"] is None
    rome.is_active, rome.country_code = True, "FR"
    db.commit()
    assert api_client.get(endpoint).json() == []
    assert api_client.get("/api/v1/explore/cities/it/example").json()["destination_slug"] is None

    rome.country_code = "IT"
    conflict = load_draft(db, seed.model_copy(update={"slug": "other", "destination": "rome"}), "test")
    publish("other", conflict)
    assert api_client.get(endpoint).json() == []
