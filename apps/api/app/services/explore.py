"""Local-only guide editing; the caller owns the transaction."""
import hashlib
import json
import unicodedata
from datetime import UTC

from app.models.explore import (
    GuideAlias,
    GuideChange,
    GuideCity,
    GuideItem,
    GuidePublication,
    GuideReview,
    GuideRevision,
)
from app.models.location import Destination
from app.schemas.explore import GuideSeed, Locale
from sqlalchemy import and_, case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


def normalize(value: str) -> str:
    folded = unicodedata.normalize("NFKD", value.casefold().replace("ł", "l"))
    return " ".join("".join(c for c in folded if not unicodedata.combining(c)).split())


def load_draft(db: Session, seed: GuideSeed, actor: str) -> GuideRevision:
    body = seed.model_dump(mode="json")
    for item in body["items"]:
        # Preserve checksums for E1 seeds loaded before these optional fields existed.
        for field in ("photo", "wikidata_qid"):
            if item[field] is None:
                del item[field]
    checksum = hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()
    find_city = select(GuideCity).where(
        GuideCity.country == seed.country, GuideCity.slug == seed.slug
    ).with_for_update()
    city = db.scalar(find_city)
    destination_id = None
    if seed.destination:
        destination_id = db.scalar(select(Destination.id).where(
            Destination.slug == seed.destination, Destination.country_code == seed.country.upper()
        ))
        if destination_id is None:
            raise ValueError("Destination mapping missing or country mismatch")
    if city is None:
        try:
            with db.begin_nested():
                city = GuideCity(country=seed.country, slug=seed.slug, qid=seed.qid,
                                 destination_id=destination_id)
                db.add(city)
                db.flush()
        except IntegrityError:
            city = db.scalar(find_city)
            if city is None:
                raise ValueError("City identity conflict") from None
    if (city.qid, city.destination_id) != (seed.qid, destination_id):
        raise ValueError("Existing identity requires a separate mapping review")
    revision = db.scalar(select(GuideRevision).where(
        GuideRevision.city_id == city.id, GuideRevision.checksum == checksum
    ))
    if revision:
        return revision
    revision = GuideRevision(city_id=city.id, region=seed.region, checksum=checksum,
                             actor=actor, translations=body["translations"])
    db.add(revision)
    db.flush()
    for locale, translation in body["translations"].items():
        terms = {normalize(term) for term in [translation["name"], *seed.aliases.get(locale, [])]}
        db.add_all(GuideAlias(revision_id=revision.id, locale=locale, term=t) for t in terms)
    for rank, item in enumerate(body["items"], 1):
        db.add(GuideItem(revision_id=revision.id, rank=rank, poi_id=item.pop("poi_id"),
                         latitude=item.pop("latitude"), longitude=item.pop("longitude"),
                         snapshot=item))
    db.flush()
    return revision


def edit_revision(db: Session, country: str, slug: str, revision_id: int,
                  checksum: str, actor: str, action: str, *,
                  locale: Locale | None = None, expected: int | None = None) -> None:
    city = db.scalar(select(GuideCity).where(
        GuideCity.country == country, GuideCity.slug == slug
    ).with_for_update())
    rev = db.get(GuideRevision, revision_id)
    if city is None or rev is None or rev.city_id != city.id or rev.checksum != checksum:
        raise ValueError("City, revision or checksum mismatch")
    if action == "review":
        if locale not in ("pl", "en"):
            raise ValueError("Review needs a locale")
        if not db.get(GuideReview, (rev.id, locale)):
            db.add(GuideReview(revision_id=rev.id, locale=locale, reviewer=actor))
        db.flush()
        return
    if action not in ("publish", "rollback") or expected is None:
        raise ValueError("Expected current revision required (0 for first publication)")
    publication = db.get(GuidePublication, city.id)
    previous = publication.revision_id if publication else None
    if previous == rev.id:
        return
    if (previous or 0) != expected:
        raise ValueError("Current revision changed")
    reviews = set(db.scalars(select(GuideReview.locale).where(GuideReview.revision_id == rev.id)))
    if reviews != {"en", "pl"}:
        raise ValueError("Both locale approvals are required")
    published = db.scalar(select(GuideChange.id).where(GuideChange.revision_id == rev.id).limit(1))
    if (action == "rollback") != (published is not None):
        raise ValueError("Rollback requires a previously published revision; publish requires a new one")
    if publication:
        publication.revision_id = rev.id
    else:
        db.add(GuidePublication(city_id=city.id, revision_id=rev.id))
    db.add(GuideChange(revision_id=rev.id, previous_id=previous, operation=action, actor=actor))
    db.flush()


def public_revisions():
    return (select(GuideCity, GuideRevision)
            .join(GuidePublication, GuidePublication.city_id == GuideCity.id)
            .join(GuideRevision, GuideRevision.id == GuidePublication.revision_id))


def city_result(city: GuideCity, revision: GuideRevision, locale: Locale) -> dict:
    return {"id": city.id, "country": city.country, "slug": city.slug, "region": revision.region,
            "name": revision.translations[locale]["name"]}


def index_entries(db: Session) -> list[dict]:
    reviewed = (select(GuideReview.revision_id)
                .where(GuideReview.locale.in_(("pl", "en")))
                .group_by(GuideReview.revision_id).having(func.count() == 2).subquery())
    activated = (select(GuideChange.revision_id, func.max(GuideChange.changed_at).label("modified"))
                 .group_by(GuideChange.revision_id).subquery())
    stmt = (select(GuideCity.country, GuideCity.slug, activated.c.modified)
            .join(GuidePublication, GuidePublication.city_id == GuideCity.id)
            .join(reviewed, reviewed.c.revision_id == GuidePublication.revision_id)
            .join(activated, activated.c.revision_id == GuidePublication.revision_id)
            .order_by(GuideCity.country, GuideCity.slug))
    return [{"country": country, "slug": slug,
             "modified_at": modified.replace(tzinfo=UTC) if modified.tzinfo is None else modified}
            for country, slug, modified in db.execute(stmt)]


def city_cards():
    places_count = (select(func.count()).select_from(GuideItem)
                    .where(GuideItem.revision_id == GuideRevision.id).scalar_subquery())
    return (public_revisions().add_columns(places_count, Destination.slug)
            .outerjoin(Destination, flight_destination_join()))


def directory(db: Session, locale: Locale) -> list[dict]:
    stmt = city_cards().order_by(GuideCity.country, GuideCity.slug)
    return [{**city_result(city, rev, locale), "places_count": count, "destination_slug": destination}
            for city, rev, count, destination in db.execute(stmt)]


def search(db: Session, q: str, locale: Locale, limit: int) -> list[dict]:
    term = normalize(q)
    matches = (select(GuideAlias.revision_id,
                      func.min(case((GuideAlias.term == term, 0), else_=1)).label("priority"))
               .where(GuideAlias.term.startswith(term, autoescape=True))
               .group_by(GuideAlias.revision_id).subquery())
    stmt = (city_cards()
            .join(matches, matches.c.revision_id == GuideRevision.id)
            .order_by(matches.c.priority, GuideCity.country, GuideRevision.region, GuideCity.id)
            .limit(limit))
    return [{**city_result(city, rev, locale), "places_count": count, "destination_slug": destination}
            for city, rev, count, destination in db.execute(stmt)]


def flight_destination_join():
    return and_(
        Destination.id == GuideCity.destination_id,
        Destination.is_active.is_(True),
        Destination.country_code == func.upper(GuideCity.country),
    )


def flight_guides(db: Session, destinations: list[str], locale: Locale) -> list[dict]:
    stmt = (public_revisions().add_columns(Destination.slug)
            .join(Destination, flight_destination_join())
            .join(GuideReview, GuideReview.revision_id == GuideRevision.id)
            .where(Destination.slug.in_(destinations), GuideReview.locale == locale)
            .order_by(Destination.slug, GuideCity.id))
    unique: dict[str, dict | None] = {}
    for city, rev, destination in db.execute(stmt):
        # A conflicting mapping has no unambiguous guide for this destination.
        unique[destination] = (None if destination in unique else {
            **city_result(city, rev, locale), "destination_slug": destination,
        })
    return [result for result in unique.values() if result is not None]


def guide(db: Session, country: str, slug: str, locale: Locale) -> dict | None:
    row = db.execute(public_revisions().add_columns(GuideReview.reviewed_at, Destination.slug)
                     .join(GuideReview, GuideReview.revision_id == GuideRevision.id)
                     .outerjoin(Destination, flight_destination_join())
                     .where(GuideCity.country == country, GuideCity.slug == slug,
                            GuideReview.locale == locale)).one_or_none()
    if row is None:
        return None
    city, rev, reviewed, destination = row
    items = db.scalars(select(GuideItem).where(GuideItem.revision_id == rev.id)
                       .order_by(GuideItem.rank))
    return {**city_result(city, rev, locale), "revision_id": rev.id, "locale": locale,
            "intro": rev.translations[locale]["summary"],
            "reviewed_at": reviewed.replace(tzinfo=UTC) if reviewed.tzinfo is None else reviewed,
            "destination_slug": destination,
            "items": [{"id": item.poi_id, "rank": item.rank, "latitude": item.latitude,
                       "longitude": item.longitude, "category": item.snapshot["category"],
                       "sources": item.snapshot["sources"], "photo": item.snapshot.get("photo"),
                       **item.snapshot["translations"][locale]}
                      for item in items]}
