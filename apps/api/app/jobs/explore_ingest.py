"""Record each applied editorial import without touching the publication pointer."""
from datetime import UTC, datetime
from time import monotonic
from typing import Any
from uuid import uuid4

from sqlalchemy import update

from app.db.session import SessionLocal
from app.models.job import JobRun, JobStatus
from app.providers.explore_wikimedia import SourceError, Wikimedia
from app.schemas.explore import GuideSeed
from app.services.explore import load_draft
from app.services.explore_import import RANKING_VERSION, input_hash, prepare_draft
from app.services.jobs import pipeline_lock

EXPLORE_IMPORT_LOCK = 486_720_914


def import_draft(seed: GuideSeed, actor: str, action: str, provider: Wikimedia | None,
                 *, ranked: bool, apply: bool) -> dict[str, Any]:
    if not apply:
        return _import_draft(seed, actor, action, provider, ranked=ranked, apply=False)
    with pipeline_lock(SessionLocal, key=EXPLORE_IMPORT_LOCK) as acquired:
        if not acquired:
            raise ValueError("An Explore import is already running")
        with SessionLocal.begin() as db:
            db.execute(update(JobRun).where(
                JobRun.job_type.in_(("explore_import", "explore_refresh")),
                JobRun.status == JobStatus.RUNNING,
            ).values(status=JobStatus.INTERRUPTED, finished_at=datetime.now(UTC),
                     error="IMPORT_INTERRUPTED"))
        return _import_draft(seed, actor, action, provider, ranked=ranked, apply=True)


def _import_draft(seed: GuideSeed, actor: str, action: str, provider: Wikimedia | None,
                  *, ranked: bool, apply: bool) -> dict[str, Any]:
    identity = {"city": f"{seed.country}/{seed.slug}", "input_hash": input_hash(seed),
                "ranking": RANKING_VERSION, "stage": "validate", "cost": 0}
    started = monotonic()
    run_id = str(uuid4()) if apply else None
    journal_id = None
    if run_id:
        with SessionLocal.begin() as db:
            new_run = JobRun(run_id=run_id, job_type=f"explore_{action}",
                             status=JobStatus.RUNNING, result_json=identity)
            db.add(new_run)
            db.flush()
            journal_id = new_run.id
    stage = "validate"
    try:
        draft, report = prepare_draft(seed, provider, ranked=ranked)
        stage = "save_draft"
        with SessionLocal() as db:
            revision = load_draft(db, draft, actor)
            result = {"applied": apply, "run_id": run_id, "revision": revision.id,
                      "checksum": revision.checksum, **report}
            if journal_id is not None:
                journal = db.get(JobRun, journal_id)
                assert journal is not None
                journal.status = JobStatus.SUCCEEDED
                journal.finished_at = datetime.now(UTC)
                journal.duration_ms = round((monotonic() - started) * 1000)
                journal.result_json = {**identity, **result, "stage": "draft_saved"}
                db.commit()
            return result
    except BaseException as exc:
        if journal_id is not None:
            with SessionLocal.begin() as db:
                journal = db.get(JobRun, journal_id)
                assert journal is not None
                if isinstance(exc, Exception):
                    journal.status = JobStatus.FAILED
                    journal.error = ("SOURCE_UNAVAILABLE" if isinstance(exc, SourceError)
                                     else "INVALID_DRAFT" if isinstance(exc, ValueError)
                                     else "IMPORT_FAILED")
                else:
                    journal.status = JobStatus.INTERRUPTED
                    journal.error = "IMPORT_INTERRUPTED"
                journal.finished_at = datetime.now(UTC)
                journal.duration_ms = round((monotonic() - started) * 1000)
                journal.result_json = {**identity, "stage": stage,
                                       "requests": provider.requests if provider else 0}
        raise
