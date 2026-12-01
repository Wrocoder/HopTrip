"""Build a reviewable revision from curated inputs and optional external evidence."""
import hashlib
import json
from itertools import combinations
from math import asin, cos, isfinite, log1p, radians, sin, sqrt
from typing import Annotated, Any
from urllib.parse import unquote, urlsplit

from app.providers.explore_wikimedia import SourceError, Wikimedia
from app.schemas.explore import Copy, GuideSeed, Locale, Place, Record, Slug
from app.services.explore import normalize
from pydantic import Field

RANKING_VERSION = "explore-v1"


class SuggestedCopy(Record):
    poi_id: Slug
    locale: Locale
    text: Copy
    source_urls: list[str] = Field(min_length=1, max_length=8)


class Enrichment(Record):
    input_hash: Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]
    suggestions: list[SuggestedCopy] = Field(min_length=1, max_length=20)


def input_hash(seed: GuideSeed) -> str:
    payload = seed.model_dump(mode="json", exclude_none=True)
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()


def apply_enrichment(seed: GuideSeed, draft: Enrichment) -> GuideSeed:
    """An offline draft, tied to the exact input and its approved evidence URLs."""
    if draft.input_hash != input_hash(seed):
        raise ValueError("Enrichment input does not match the evidence")
    seed = seed.model_copy(deep=True)
    places = {p.poi_id: p for p in seed.items}
    seen = set()
    for suggestion in draft.suggestions:
        key = (suggestion.poi_id, suggestion.locale)
        place = places.get(suggestion.poi_id)
        if place is None or key in seen:
            raise ValueError("Unknown or duplicate enrichment target")
        if not set(suggestion.source_urls) <= {str(s.url) for s in place.sources}:
            raise ValueError("Enrichment references an unapproved source")
        if any(c in value for c in "<>" for value in (suggestion.text.name, suggestion.text.summary)):
            raise ValueError("Enrichment must contain plain text")
        setattr(place.translations, suggestion.locale, suggestion.text)
        seen.add(key)
    return seed


def distance_km(first: tuple[float, float], second: tuple[float, float]) -> float:
    a, b = map(radians, first)
    c, d = map(radians, second)
    h = sin((c - a) / 2)**2 + cos(a) * cos(c) * sin((d - b) / 2)**2
    return 12742 * asin(sqrt(min(1, h)))


def location(place: Place) -> tuple[float, float]:
    return place.latitude, place.longitude


def entity_coordinates(entity: dict) -> tuple[float, float]:
    claims = entity.get("claims", {}).get("P625", [])
    for claim in sorted(claims, key=lambda row: row.get("rank") != "preferred"):
        value = claim.get("mainsnak", {}).get("datavalue", {}).get("value", {})
        if claim.get("rank") == "deprecated" or not isinstance(value, dict):
            continue
        lat, lon = value.get("latitude"), value.get("longitude")
        if (value.get("globe") == "http://www.wikidata.org/entity/Q2"
                and isinstance(lat, (int, float)) and isinstance(lon, (int, float))
                and isfinite(lat) and isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
            return float(lat), float(lon)
    raise SourceError("No verifiable Wikidata Earth coordinate")


def prepare_draft(seed: GuideSeed, provider: Wikimedia | None, *, ranked: bool = False):
    for first, second in combinations(seed.items, 2):
        names = {normalize(first.translations.pl.name), normalize(first.translations.en.name)}
        other = {normalize(second.translations.pl.name), normalize(second.translations.en.name)}
        if names & other and distance_km(location(first), location(second)) < 0.2:
            raise ValueError(f"Possible duplicate: {first.poi_id}, {second.poi_id}")
    ids = [p.wikidata_qid for p in seed.items if p.wikidata_qid]
    entities = provider.entities(ids) if provider and ids else {}
    south, west, north, east = seed.bounds
    centre = ((south + north) / 2, (west + east) / 2)
    radius = distance_km(centre, (north, east))
    rows: list[dict[str, Any]] = []
    for place in seed.items:
        entity: dict = {}
        if provider and place.wikidata_qid:
            entity = entities.get(place.wikidata_qid, {})
            if distance_km(location(place), entity_coordinates(entity)) > 1:
                raise SourceError(f"Coordinate mismatch: {place.poi_id}")
        if provider and place.photo:
            source = urlsplit(str(place.photo.source))
            info = provider.photo(unquote(source.path.removeprefix("/wiki/")))
            if (info["author"], info["license"], info["width"], info["height"]) != (
                    place.photo.author, place.photo.license, place.photo.width, place.photo.height):
                raise SourceError(f"Photo metadata changed: {place.poi_id}")
        # Candidates come from a curated tourist shortlist. Extra independent evidence
        # can improve the score but lack of sitelinks contributes zero prominence.
        evidence = min(1.0, len({str(s.url.host) for s in place.sources}) / 2)
        components = {
            "prominence": min(1.0, log1p(len(entity.get("sitelinks", {}))) / log1p(100)),
            "tourist_relevance": 1.0,
            "evidence": evidence,
            "proximity": max(0.0, 1 - distance_km(centre, location(place)) / radius),
        }
        score = round(100 * sum(components[k] * w for k, w in (
            ("prominence", .35), ("tourist_relevance", .35), ("evidence", .20), ("proximity", .10)
        )), 3)
        rows.append({"id": place.poi_id, "category": place.category, "score": score,
                     "components": components, "photo": bool(place.photo),
                     "source_count": len(place.sources), "wikidata_checked": bool(entity)})

    categories = sorted({place.category for place in seed.items})
    if ranked:
        # Keep all reviewed candidates in the 5–10 item seed. Lower-priority
        # repeats follow more diverse entries.
        ordering = sorted(rows, key=lambda row: (-row["score"], row["id"]))
        counts: dict[str, int] = {}
        primary: list[dict[str, Any]] = []
        overflow: list[dict[str, Any]] = []
        for row in ordering:
            category = row["category"]
            count = counts.get(category, 0)
            (primary if count < 4 else overflow).append(row)
            counts[category] = count + 1
        rows = primary + overflow
    places = {place.poi_id: place for place in seed.items}
    draft = seed.model_copy(update={"items": [places[row["id"]] for row in rows]})
    return draft, {
        "city": f"{seed.country}/{seed.slug}", "input_hash": input_hash(seed),
        "ranking": RANKING_VERSION, "order": "ranked" if ranked else "editorial",
        "category_count": len(categories), "categories": categories, "items": rows,
        "requests": provider.requests if provider else 0,
    }
