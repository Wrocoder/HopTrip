import json
import os
from pathlib import Path
from time import time

import httpx
import pytest
from app.db.base import Base
from app.jobs import explore_ingest
from app.models.explore import GuideRevision
from app.models.job import JobRun, JobStatus
from app.providers import explore_wikimedia as sources
from app.schemas.explore import GuideSeed
from app.services.explore import edit_revision, guide, load_draft
from app.services.explore_import import Enrichment, apply_enrichment, input_hash, prepare_draft
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker

FIXTURE = Path(__file__).parent / "fixtures/explore/example.json"


@pytest.fixture
def seed():
    return GuideSeed.model_validate_json(FIXTURE.read_bytes())


def test_retry_cache_and_fixed_hosts(tmp_path, monkeypatch):
    sleeps = []
    monkeypatch.setattr(sources, "sleep", sleeps.append)
    calls = []

    def respond(request):
        calls.append(request)
        assert request.url.host == "www.wikidata.org"
        assert "HopTripExplore" in request.headers["User-Agent"]
        if len(calls) == 1:
            return httpx.Response(429, headers={"Retry-After": "3"})
        return httpx.Response(200, json={"entities": {"Q1": {"labels": {}}}})

    with httpx.Client(transport=httpx.MockTransport(respond)) as client:
        wiki = sources.Wikimedia(client, tmp_path)
        assert "Q1" in wiki.entities(["Q1"])
        cached = next(tmp_path.iterdir())
        moment = time() + 1
        os.utime(cached, (moment, moment))
        assert "Q1" in wiki.entities(["Q1", "Q1"])
        with pytest.raises(sources.SourceError, match="Invalid Wikidata ID"):
            wiki.entities(["Q1|Q2"])
        assert wiki.requests == 2
    assert sleeps == [3, 1]


@pytest.mark.parametrize("code", [302, 429, 503])
def test_bad_provider_response(code, tmp_path, monkeypatch):
    monkeypatch.setattr(sources, "sleep", lambda _: None)
    with httpx.Client(transport=httpx.MockTransport(
        lambda _: httpx.Response(code, headers={"Location": "https://example.org"})
    )) as client:
        wiki = sources.Wikimedia(client, tmp_path)
        with pytest.raises(sources.SourceError):
            wiki.entities(["Q1"])
        assert wiki.requests == (1 if code == 302 else 3)
        assert not list(tmp_path.iterdir())


def test_timeouts_are_bounded_and_invalid_area_never_queries(tmp_path, monkeypatch):
    monkeypatch.setattr(sources, "sleep", lambda _: None)

    def timeout(request):
        raise httpx.ReadTimeout("fixture", request=request)

    with httpx.Client(transport=httpx.MockTransport(timeout)) as client:
        wiki = sources.Wikimedia(client, tmp_path)
        with pytest.raises(sources.SourceError, match="bounded city area"):
            wiki.discover((10, 10, 90, 90))
        assert wiki.requests == 0
        with pytest.raises(sources.SourceError, match="temporarily unavailable"):
            wiki.entities(["Q1"])
        assert wiki.requests == 3


def test_commons_metadata(tmp_path):
    metadata = {
        "LicenseShortName": {"value": "CC BY-SA 4.0"},
        "LicenseUrl": {"value": "https://creativecommons.org/licenses/by-sa/4.0"},
        "Artist": {"value": "<a href='/wiki/User:Example'>Example author</a>"},
    }
    photo = {"width": 960, "height": 720, "mime": "image/jpeg",
             "descriptionurl": "https://commons.wikimedia.org/wiki/File:Example.jpg",
             "url": "https://upload.wikimedia.org/wikipedia/commons/Example.jpg",
             "extmetadata": metadata}

    def respond(_):
        return httpx.Response(200, json={"query": {"pages": [{"imageinfo": [photo]}]}})

    with httpx.Client(transport=httpx.MockTransport(respond)) as client:
        wiki = sources.Wikimedia(client, tmp_path)
        assert wiki.photo("File:Example.jpg")["author"] == "Example author"
        metadata["Restrictions"] = {"value": "Other legal restrictions"}
        with pytest.raises(sources.SourceError, match="unsupported"):
            wiki.photo("File:Different.jpg")


def test_draft_ranking_and_near_duplicate(seed):
    _, original = prepare_draft(seed, None)
    assert original["order"] == "editorial" and original["requests"] == 0
    draft, ranked = prepare_draft(seed, None, ranked=True)
    again, report = prepare_draft(seed, None, ranked=True)
    assert draft == again and ranked == report
    assert ranked["items"][0]["score"] >= ranked["items"][-1]["score"]
    seed.items[1].translations.en.name = seed.items[0].translations.en.name
    seed.items[1].latitude = seed.items[0].latitude
    seed.items[1].longitude = seed.items[0].longitude
    with pytest.raises(ValueError, match="Possible duplicate"):
        prepare_draft(seed, None)


def test_enrichment_accepts_only_existing_targets_and_sources(seed):
    place = seed.items[0]
    suggestion = {"poi_id": place.poi_id, "locale": "en",
                  "text": {"name": "Edited name", "summary": "Edited draft copy"},
                  "source_urls": [str(place.sources[0].url)]}
    payload = {"input_hash": input_hash(seed), "suggestions": [suggestion]}
    draft = apply_enrichment(seed, Enrichment.model_validate(payload))
    assert draft.items[0].translations.en.name == "Edited name"
    assert draft.items[0].latitude == place.latitude
    assert draft.items[0].sources == place.sources
    suggestion["source_urls"] = ["https://example.test/unknown"]
    with pytest.raises(ValueError, match="unapproved source"):
        apply_enrichment(seed, Enrichment.model_validate(payload))
    suggestion["latitude"] = 2
    with pytest.raises(ValueError, match="Extra inputs"):
        Enrichment.model_validate(payload)


def test_idempotent_import_and_provider_failure_preserve_publication(tmp_path, seed, monkeypatch):
    engine = create_engine("sqlite:///" + str(tmp_path / "import.db"))
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine)
    monkeypatch.setattr(explore_ingest, "SessionLocal", factory)
    with factory.begin() as db:
        current = load_draft(db, seed, "fixture")
        for locale in ("en", "pl"):
            edit_revision(db, seed.country, seed.slug, current.id, current.checksum,
                          "fixture", "review", locale=locale)
        edit_revision(db, seed.country, seed.slug, current.id, current.checksum,
                      "fixture", "publish", expected=0)
        published_id = current.id

    seed.items[0].wikidata_qid = "Q1"
    dry = explore_ingest.import_draft(seed, "fixture", "import", None, ranked=False, apply=False)
    assert dry["applied"] is False
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(GuideRevision)) == 1
        assert db.scalar(select(func.count()).select_from(JobRun)) == 0

    with factory.begin() as db:
        db.add(JobRun(job_type="explore_import", status=JobStatus.RUNNING))
    result = explore_ingest.import_draft(seed, "fixture", "import", None, ranked=False, apply=True)
    again = explore_ingest.import_draft(seed, "fixture", "refresh", None, ranked=False, apply=True)
    assert result["revision"] == again["revision"] != published_id
    monkeypatch.setattr(sources, "sleep", lambda _: None)
    with httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(503))) as client:
        wiki = sources.Wikimedia(client, tmp_path / "cache")
        with pytest.raises(sources.SourceError):
            explore_ingest.import_draft(seed, "fixture", "refresh", wiki, ranked=False, apply=True)
    with factory() as db:
        assert guide(db, seed.country, seed.slug, "en")["revision_id"] == published_id
        runs = list(db.scalars(select(JobRun).order_by(JobRun.id)))
        assert [run.status for run in runs] == [
            JobStatus.INTERRUPTED, JobStatus.SUCCEEDED, JobStatus.SUCCEEDED, JobStatus.FAILED,
        ]
        assert runs[-1].error == "SOURCE_UNAVAILABLE"
        assert runs[-1].result_json["requests"] == 3
        assert db.scalar(select(func.count()).select_from(GuideRevision)) == 2
    engine.dispose()


def test_curated_guide_catalog_mapping():
    data = FIXTURE.parents[3] / "app/data"
    destinations = json.loads((data / "destinations.json").read_text(encoding="utf-8-sig"))
    known = {(row["country_code"].lower(), row["slug"]) for row in destinations["destinations"]}
    cities = [GuideSeed.model_validate_json(p.read_bytes()) for p in (data / "explore").glob("*/*.json")]
    assert {(city.country, city.destination) for city in cities} == known
    assert len(cities) == len(known)
    for city in cities:
        assert (city.country, city.destination) in known
        assert len(city.items) == 5
        assert len({place.category for place in city.items}) >= 3
        prepare_draft(city, None)
        for place in city.items:
            if not place.wikidata_qid:
                assert {source.url.host for source in place.sources} - {"www.openstreetmap.org"}
                assert any(source.url.host == "www.openstreetmap.org" for source in place.sources)
