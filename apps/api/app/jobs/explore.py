"""Manage local guide revisions. All commands roll back unless --apply is given."""
import argparse
import json
from pathlib import Path

import httpx

from app.db.session import SessionLocal
from app.jobs.explore_ingest import import_draft
from app.providers.explore_wikimedia import Wikimedia
from app.schemas.explore import GuideSeed
from app.services.explore import edit_revision, load_draft
from app.services.explore_import import Enrichment, apply_enrichment, prepare_draft

INGEST_ACTIONS = ("import", "refresh", "qa-report")
INPUT_ACTIONS = ("validate", "load-draft", *INGEST_ACTIONS, "discover")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for action in (*INPUT_ACTIONS, "commons-photo", "review", "publish", "rollback"):
        sub = commands.add_parser(action)
        if action in INPUT_ACTIONS:
            sub.add_argument("file", type=Path)
        elif action == "commons-photo":
            sub.add_argument("title")
        else:
            sub.add_argument("country")
            sub.add_argument("slug")
            sub.add_argument("revision", type=int)
            sub.add_argument("--checksum", required=True)
            if action == "review":
                sub.add_argument("--locale", choices=["pl", "en"], required=True)
            else:
                sub.add_argument("--expected", type=int, required=True)
        if action in INGEST_ACTIONS:
            sub.add_argument("--wikimedia-cache", type=Path)
            sub.add_argument("--enrichment", type=Path)
            sub.add_argument("--rank", action="store_true")
        if action in ("discover", "commons-photo"):
            sub.add_argument("--wikimedia-cache", type=Path, required=True)
        if action == "discover":
            sub.add_argument("--limit", type=int, default=50)
        if action not in ("validate", "qa-report", "discover", "commons-photo"):
            sub.add_argument("--actor", required=True)
            sub.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    try:
        seed = GuideSeed.model_validate_json(args.file.read_bytes()) if hasattr(args, "file") else None
        if args.action == "validate":
            print("Valid guide draft")
            return
        if args.action in (*INGEST_ACTIONS, "discover", "commons-photo"):
            ingest_command(args, seed)
            return
        actor = args.actor.strip()
        if not 1 <= len(actor) <= 100:
            raise ValueError("Actor must be 1–100 characters")
        with SessionLocal() as db:
            if seed is not None:
                revision = load_draft(db, seed, actor)
                result = {"revision": revision.id, "checksum": revision.checksum}
            else:
                edit_revision(db, args.country, args.slug, args.revision, args.checksum, actor,
                              args.action, locale=getattr(args, "locale", None),
                              expected=getattr(args, "expected", None))
                result = {"revision": args.revision}
            if args.apply:
                db.commit()
            else:
                db.rollback()
            print(json.dumps({"applied": args.apply, **result}))
    except (ValueError, OSError) as exc:
        parser.exit(2, f"{exc}\n")


def ingest_command(args: argparse.Namespace, seed: GuideSeed | None) -> None:
    with httpx.Client() as client:
        provider = Wikimedia(client, args.wikimedia_cache) if args.wikimedia_cache else None
        if args.action == "commons-photo":
            assert provider is not None
            result = provider.photo(args.title)
        elif args.action == "discover":
            assert provider is not None and seed is not None
            result = {"city": f"{seed.country}/{seed.slug}",
                      "candidates": provider.discover(seed.bounds, args.limit)}
        else:
            assert seed is not None
            if args.enrichment:
                seed = apply_enrichment(seed, Enrichment.model_validate_json(
                    args.enrichment.read_bytes()
                ))
            if args.action == "qa-report":
                _, result = prepare_draft(seed, provider, ranked=args.rank)
            else:
                actor = args.actor.strip()
                if not 1 <= len(actor) <= 100:
                    raise ValueError("Actor must be 1–100 characters")
                result = import_draft(seed, actor, args.action, provider,
                                      ranked=args.rank, apply=args.apply)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
