#!/usr/bin/env bash
# Populate the isolated, loopback-only reviewer environment with drafts.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose -p hoptrip-explore-preview \
  -f docker-compose.rehearsal.yml -f docker-compose.explore-preview.yml \
  exec -T api /usr/local/bin/python - <<'PY'
import json
from pathlib import Path

from sqlalchemy.engine import make_url

from app.config import get_settings
from app.db.session import SessionLocal
from app.jobs.explore_ingest import import_draft
from app.schemas.explore import GuideSeed
from app.services.destinations import CATALOG, sync_destinations

settings = get_settings()
if not settings.explore_enabled or make_url(settings.database_url).database != "hoptrip_test":
    raise SystemExit("Explore preview seeding requires the isolated test database")

paths = sorted(Path("app/data/explore").glob("*/*.json"))
if not paths:
    raise SystemExit("No Explore drafts found")
seeds = [GuideSeed.model_validate_json(path.read_bytes()) for path in paths]
slugs = {seed.destination for seed in seeds if seed.destination}
rows = [
    row for row in json.loads(CATALOG.read_text(encoding="utf-8-sig"))["destinations"]
    if row["slug"] in slugs
]
if {row["slug"] for row in rows} != slugs:
    raise SystemExit("Preview catalog is missing an Explore destination")
with SessionLocal.begin() as db:
    sync_destinations(db, rows=rows)

for seed in seeds:
    result = import_draft(seed, "preview-seed", "import", None, ranked=False, apply=True)
    print(json.dumps({key: result[key] for key in ("city", "revision", "checksum")}))
PY
