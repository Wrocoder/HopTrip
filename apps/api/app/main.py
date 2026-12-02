import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    admin,
    affiliate,
    alerts,
    analytics,
    catalog,
    editor,
    events,
    explore,
    health,
    telegram,
)
from app.config import get_settings
from app.security import SecurityMiddleware

settings = get_settings()
logging.basicConfig(level=settings.log_level)
app = FastAPI(title=settings.app_name, version="0.1.0")
app.add_middleware(
    SecurityMiddleware, rate_limit=settings.public_rate_limit,
    explore_search_limit=settings.explore_search_rate_limit if settings.explore_enabled else None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "X-Admin-Token"],
)
app.include_router(health.router)
app.include_router(alerts.router)
app.include_router(telegram.router)
app.include_router(catalog.router)
app.include_router(events.router)
app.include_router(editor.router)
app.include_router(admin.router)
app.include_router(analytics.router)
app.include_router(affiliate.router)
app.include_router(explore.router)
