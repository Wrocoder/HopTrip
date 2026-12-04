import pytest
from app.config import get_settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.analytics import AnalyticsEvent
from fastapi.testclient import TestClient
from helpers import catalog_fixture
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool


def test_analytics_event_is_recorded_without_personal_identity() -> None:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)

    def override_get_db():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    try:
        client = TestClient(app)
        response = client.post(
            "/api/v1/analytics/events",
            json={
                "event_name": "DEAL_VIEW",
                "anonymous_session_id": "session-1234",
                "source": "homepage",
            },
        )
        assert response.status_code == 202
        assert response.json() == {"accepted": True}

        with Session(engine) as db:
            event = db.scalar(select(AnalyticsEvent))
            assert event is not None
            assert event.event_name == "DEAL_VIEW"
            assert event.anonymous_session_id == "session-1234"
    finally:
        app.dependency_overrides.clear()


def test_analytics_rejects_unknown_event_name() -> None:
    response = TestClient(app).post(
        "/api/v1/analytics/events",
        json={"event_name": "USER_EMAIL", "anonymous_session_id": "session-1234"},
    )
    assert response.status_code == 422


@pytest.fixture
def explore_analytics_client(api_client):
    # Keep these requests out of the default peer's shared rate-limit bucket.
    with TestClient(api_client.app, client=("explore-analytics-test", 50000)) as client:
        yield client


@pytest.mark.parametrize(("name", "context"), [
    ("EXPLORE_SEARCH", {"result_count": 0, "search_kind": "form"}),
    ("EXPLORE_CITY_VIEW", {"city_id": 1, "entry": "destination"}),
    ("EXPLORE_ATTRACTION_SELECT", {"city_id": 1, "place_id": "test-0", "rank": 1}),
    ("EXPLORE_MAP_OPEN", {"city_id": 1, "map_trigger": "button"}),
    ("EXPLORE_GOOGLE_MAPS_CLICK", {"city_id": 1, "place_id": "test-0", "rank": 1}),
    ("EXPLORE_FLIGHT_CTA_CLICK", {"city_id": 1, "flight_kind": "city", "placement": "guide_header"}),
    ("EXPLORE_CITY_CARD_CLICK", {"city_id": 1}),
    ("EXPLORE_FLIGHT_TO_GUIDE", {"city_id": 1}),
])
def test_explore_analytics_stores_bounded_context(
    explore_analytics_client, isolated_db, monkeypatch, name, context,
):
    monkeypatch.setattr(get_settings(), "explore_enabled", True)
    payload = {
        "event_name": name, "anonymous_session_id": "synthetic-session",
        "explore": context, "metadata": {
            "locale": "en", "page_type": "explore", "referrer": "https://example.test?private=1",
        },
    }
    response = explore_analytics_client.post("/api/v1/analytics/events", json=payload)
    assert response.status_code == 202
    event = isolated_db.scalars(select(AnalyticsEvent)).one()
    assert event.metadata_json == {"locale": "en", "page_type": "explore", "explore": context}
    summary = explore_analytics_client.get("/api/v1/admin/analytics/summary", headers={
        "X-Admin-Token": get_settings().admin_token,
    }).json()
    assert summary["by_event"][name] == 1
    assert summary["explore_zero_result_searches"] == (1 if name == "EXPLORE_SEARCH" else 0)


@pytest.mark.parametrize("context", [
    {"result_count": 0, "search_kind": "form", "q": "private text"},
    {"result_count": 0, "search_kind": "form", "latitude": 51.1},
    {"result_count": 0, "search_kind": "form", "city_id": None},
    {"result_count": "0", "search_kind": "form"},
    {"result_count": 21, "search_kind": "form"},
    {"result_count": -1, "search_kind": "form"},
    {"result_count": 0, "search_kind": "invalid"},
    {"search_kind": "form"},
    None,
])
def test_explore_analytics_rejects_unexpected_context(explore_analytics_client, monkeypatch, context):
    monkeypatch.setattr(get_settings(), "explore_enabled", True)
    assert explore_analytics_client.post("/api/v1/analytics/events", json={
        "event_name": "EXPLORE_SEARCH", "anonymous_session_id": "synthetic-session",
        "explore": context,
    }).status_code == 422


def test_explore_analytics_flag_and_event_boundary(explore_analytics_client, monkeypatch):
    monkeypatch.setattr(get_settings(), "explore_enabled", False)
    payload = {
        "event_name": "EXPLORE_CITY_VIEW", "anonymous_session_id": "synthetic-session",
        "explore": {"city_id": 1, "entry": "direct"},
    }
    assert explore_analytics_client.post("/api/v1/analytics/events", json=payload).status_code == 404
    assert explore_analytics_client.post("/api/v1/analytics/events", json={
        **payload, "event_name": "PAGE_VIEW",
    }).status_code == 422


@pytest.mark.parametrize(("slug", "status"), [
    ("known", 202), ("missing", 404), (None, 422), ("deal?email=private@example.test", 422),
])
def test_flight_card_click_only_accepts_a_public_slug(explore_analytics_client, isolated_db, slug, status):
    deal, _ = catalog_fixture(isolated_db)
    response = explore_analytics_client.post("/api/v1/analytics/events", json={
        "event_name": "DEAL_CARD_CLICK",
        "anonymous_session_id": "synthetic-session",
        "deal_slug": deal.slug if slug == "known" else slug,
    })
    assert response.status_code == status
    if status == 202:
        assert isolated_db.scalars(select(AnalyticsEvent)).one().deal_id == deal.id
