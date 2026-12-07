from datetime import date, datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator

Locale = Literal["pl", "en"]
Slug = Annotated[str, Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=100)]
Name = Annotated[str, Field(min_length=1, max_length=100)]
QID = Annotated[str, Field(pattern=r"^Q[1-9][0-9]{0,29}$")]
PHOTO_LICENSES = {
    f"CC {kind.upper()} {version}": f"https://creativecommons.org/licenses/{kind}/{version}/"
    for kind in ("by", "by-sa") for version in ("3.0", "4.0")
}


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Copy(Record):
    name: Name
    summary: str = Field(min_length=1, max_length=1500)


class Translations(Record):
    pl: Copy
    en: Copy


class Source(Record):
    label: Name
    url: HttpUrl
    checked_on: date

    @model_validator(mode="after")
    def safe_link(self):
        if self.url.scheme != "https" or self.url.username or self.url.password:
            raise ValueError("Expected an HTTPS source without credentials")
        return self


class Photo(Record):
    source: HttpUrl
    asset: Slug
    author: str = Field(min_length=1, max_length=250)
    license: str
    license_url: HttpUrl
    width: int = Field(ge=1, le=1200)
    height: int = Field(ge=1, le=1200)
    changed: Literal["unmodified"]

    @model_validator(mode="after")
    def verified_credit(self):
        source = urlsplit(str(self.source))
        if (source.scheme != "https" or source.netloc != "commons.wikimedia.org"
                or not source.path.startswith("/wiki/File:") or source.query or source.fragment
                or str(self.license_url) != PHOTO_LICENSES.get(self.license)):
            raise ValueError("Unsupported Commons source or license")
        return self


class Place(Record):
    poi_id: Slug
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    category: Literal["architecture", "square", "fountain", "museum", "park", "monument"]
    translations: Translations
    sources: list[Source] = Field(min_length=1, max_length=8)
    wikidata_qid: QID | None = None
    photo: Photo | None = None


class GuideSeed(Record):
    version: Literal[1]
    country: str = Field(pattern=r"^[a-z]{2}$")
    slug: Slug
    region: Name
    qid: QID | None = None
    destination: Slug | None = None
    translations: Translations
    aliases: dict[Locale, list[Name]]
    # Editorial scope, ordered south/west/north/east.
    bounds: tuple[float, float, float, float]
    items: list[Place] = Field(min_length=5, max_length=10)

    @model_validator(mode="after")
    def validate_scope(self):
        south, west, north, east = self.bounds
        if not (-90 <= south < north <= 90 and -180 <= west < east <= 180):
            raise ValueError("Invalid editorial bounds")
        if len({p.poi_id for p in self.items}) != len(self.items):
            raise ValueError("Duplicate place")
        ids = [p.wikidata_qid for p in self.items if p.wikidata_qid]
        if len(set(ids)) != len(ids):
            raise ValueError("Duplicate Wikidata place")
        if any(not (south <= p.latitude <= north and west <= p.longitude <= east)
               for p in self.items):
            raise ValueError("Place outside reviewed scope")
        return self


class CityResult(Record):
    id: int
    country: str
    slug: Slug
    region: str
    name: str


class CitySearchResult(CityResult):
    places_count: int = Field(ge=0)
    destination_slug: Slug | None = None


class FlightGuideResult(CityResult):
    destination_slug: str


class IndexEntry(Record):
    country: str = Field(pattern=r"^[a-z]{2}$")
    slug: Slug
    modified_at: datetime


class PlaceResult(Copy):
    id: Slug
    rank: int
    latitude: float
    longitude: float
    category: str
    sources: list[Source]
    photo: Photo | None = None


class GuideResult(CityResult):
    revision_id: int
    locale: Locale
    intro: str
    reviewed_at: datetime
    destination_slug: str | None = None
    items: list[PlaceResult]
