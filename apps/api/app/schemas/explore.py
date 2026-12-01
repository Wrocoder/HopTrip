from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator

Locale = Literal["pl", "en"]
Slug = Annotated[str, Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=100)]
Name = Annotated[str, Field(min_length=1, max_length=100)]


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


class Place(Record):
    poi_id: Slug
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    category: Literal["architecture", "square", "fountain", "museum", "park", "monument"]
    translations: Translations
    sources: list[Source] = Field(min_length=1, max_length=8)


class GuideSeed(Record):
    version: Literal[1]
    country: str = Field(pattern=r"^[a-z]{2}$")
    slug: Slug
    region: Name
    qid: str | None = Field(default=None, pattern=r"^Q[1-9][0-9]{0,29}$")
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


class PlaceResult(Copy):
    id: Slug
    rank: int
    latitude: float
    longitude: float
    category: str
    sources: list[Source]


class GuideResult(CityResult):
    revision_id: int
    locale: Locale
    intro: str
    reviewed_at: datetime
    items: list[PlaceResult]
