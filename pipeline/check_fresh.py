"""Fail when no satellite data has been collected for a day.

    python3 -m pipeline.check_fresh
"""
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

INDEX = Path(__file__).resolve().parent.parent / "data" / "fires" / "index.json"
MAX_AGE = timedelta(hours=24)


def newest_success(index):
    times = [s["last_success"] for s in index["sources"].values() if s.get("last_success")]
    return datetime.fromisoformat(max(times)) if times else None


def is_fresh(index, now):
    newest = newest_success(index)
    return newest is not None and now - newest <= MAX_AGE


def main():
    index = json.loads(INDEX.read_text(encoding="utf-8"))
    print(f"Last successful collection: {newest_success(index)}")
    for name, source in index["sources"].items():
        if source.get("error"):
            print(f"{name}: {source['error']}")
    if is_fresh(index, datetime.now(timezone.utc)):
        return 0
    print("No satellite data for more than 24 hours. Check the 'Update and publish' runs.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
