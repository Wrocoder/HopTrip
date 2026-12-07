from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from pydantic import Field
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.session import get_db
from app.schemas.explore import CitySearchResult, FlightGuideResult, GuideResult, IndexEntry, Locale
from app.services import explore


def enabled():
    if not get_settings().explore_enabled:
        raise HTTPException(404)


router = APIRouter(prefix="/api/v1/explore", tags=["explore"], dependencies=[Depends(enabled)])
DestinationSlug = Annotated[str, Field(
    max_length=160, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
)]


@router.get("/index", response_model=list[IndexEntry])
def index(db: Session = Depends(get_db)):
    try:
        return explore.index_entries(db)
    except OperationalError as error:
        raise HTTPException(503, "Explore temporarily unavailable") from error


@router.get("/flight-guides", response_model=list[FlightGuideResult])
def flight_guides(destination: Annotated[list[DestinationSlug], Query(min_length=1, max_length=20)],
                  locale: Locale = "pl", db: Session = Depends(get_db)):
    try:
        return explore.flight_guides(db, destination, locale)
    except OperationalError as error:
        raise HTTPException(503, "Explore temporarily unavailable") from error


@router.get("/cities", response_model=list[CitySearchResult])
def cities(locale: Locale = "pl", q: str = Query("", max_length=100),
           limit: int = Query(8, ge=1, le=20), db: Session = Depends(get_db)):
    try:
        return explore.search(db, q, locale, limit)
    except OperationalError as error:
        raise HTTPException(503, "Explore temporarily unavailable") from error


@router.get("/directory", response_model=list[CitySearchResult])
def directory(locale: Locale = "pl", db: Session = Depends(get_db)):
    try:
        return explore.directory(db, locale)
    except OperationalError as error:
        raise HTTPException(503, "Explore temporarily unavailable") from error


@router.get("/cities/{country}/{slug}", response_model=GuideResult)
def city(country: str = Path(pattern=r"^[a-z]{2}$"),
         slug: str = Path(max_length=100, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$"),
         locale: Locale = "pl", db: Session = Depends(get_db)):
    try:
        result = explore.guide(db, country, slug, locale)
    except OperationalError as error:
        raise HTTPException(503, "Explore temporarily unavailable") from error
    if result is None:
        raise HTTPException(404)
    return result
