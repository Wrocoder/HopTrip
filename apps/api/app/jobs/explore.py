"""Manage local guide revisions. All commands roll back unless --apply is given."""
import argparse
import json
from pathlib import Path

from app.db.session import SessionLocal
from app.schemas.explore import GuideSeed
from app.services.explore import edit_revision, load_draft


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for action in ("validate", "load-draft", "review", "publish", "rollback"):
        sub = commands.add_parser(action)
        if action in ("validate", "load-draft"):
            sub.add_argument("file", type=Path)
        else:
            sub.add_argument("country")
            sub.add_argument("slug")
            sub.add_argument("revision", type=int)
            sub.add_argument("--checksum", required=True)
            if action == "review":
                sub.add_argument("--locale", choices=["pl", "en"], required=True)
            else:
                sub.add_argument("--expected", type=int, required=True)
        if action != "validate":
            sub.add_argument("--actor", required=True)
            sub.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    try:
        seed = GuideSeed.model_validate_json(args.file.read_bytes()) if hasattr(args, "file") else None
        if args.action == "validate":
            print("Valid guide draft")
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


if __name__ == "__main__":
    main()
