"""Versioned city guides. Only a city's publication pointer is publicly readable."""
from datetime import datetime

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class GuideCity(Base):
    __tablename__ = "explore_cities"
    __table_args__ = (UniqueConstraint("country", "slug"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    country: Mapped[str] = mapped_column(String(2))
    slug: Mapped[str] = mapped_column(String(100))
    qid: Mapped[str | None] = mapped_column(String(32), unique=True)
    destination_id: Mapped[int | None] = mapped_column(ForeignKey("destinations.id"))


class GuideRevision(Base):
    __tablename__ = "explore_revisions"
    __table_args__ = (UniqueConstraint("city_id", "checksum"), UniqueConstraint("city_id", "id"))

    id: Mapped[int] = mapped_column(primary_key=True)
    city_id: Mapped[int] = mapped_column(ForeignKey("explore_cities.id"))
    checksum: Mapped[str] = mapped_column(String(64))
    region: Mapped[str]
    translations: Mapped[dict] = mapped_column(JSON)
    actor: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class GuideItem(Base):
    __tablename__ = "explore_items"
    __table_args__ = (
        UniqueConstraint("revision_id", "poi_id"),
        CheckConstraint("rank BETWEEN 1 AND 10"),
        CheckConstraint("latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180"),
    )

    revision_id: Mapped[int] = mapped_column(ForeignKey("explore_revisions.id"), primary_key=True)
    rank: Mapped[int] = mapped_column(primary_key=True)
    poi_id: Mapped[str] = mapped_column(String(100))
    latitude: Mapped[float]
    longitude: Mapped[float]
    snapshot: Mapped[dict] = mapped_column(JSON)


class GuideAlias(Base):
    __tablename__ = "explore_aliases"

    revision_id: Mapped[int] = mapped_column(ForeignKey("explore_revisions.id"), primary_key=True)
    locale: Mapped[str] = mapped_column(String(8), primary_key=True)
    term: Mapped[str] = mapped_column(String(200), primary_key=True, index=True)


class GuideReview(Base):
    __tablename__ = "explore_reviews"

    revision_id: Mapped[int] = mapped_column(ForeignKey("explore_revisions.id"), primary_key=True)
    locale: Mapped[str] = mapped_column(String(2), primary_key=True)
    reviewer: Mapped[str] = mapped_column(String(100))
    reviewed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class GuidePublication(Base):
    __tablename__ = "explore_publications"
    __table_args__ = (ForeignKeyConstraint(
        ["city_id", "revision_id"], ["explore_revisions.city_id", "explore_revisions.id"]
    ),)

    city_id: Mapped[int] = mapped_column(primary_key=True)
    revision_id: Mapped[int]


class GuideChange(Base):
    __tablename__ = "explore_changes"

    id: Mapped[int] = mapped_column(primary_key=True)
    revision_id: Mapped[int] = mapped_column(ForeignKey("explore_revisions.id"), index=True)
    previous_id: Mapped[int | None] = mapped_column(ForeignKey("explore_revisions.id"))
    operation: Mapped[str] = mapped_column(String(12))
    actor: Mapped[str] = mapped_column(String(100))
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
