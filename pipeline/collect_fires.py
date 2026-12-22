"""Collect satellite thermal anomalies for Romania from NASA FIRMS.

    python -m pipeline.collect_fires                       latest data
    python -m pipeline.collect_fires --start 2026-08-01 --end 2026-08-31
                                                           backfill (needs a key)

Set FIRMS_MAP_KEY to use the Area API. Without it the public 7-day files are used.
"""
import argparse
import json
import os
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from .firms import (API_MAX_DAYS, SOURCES, FirmsError, api_url, availability_url, download,
                    parse_availability, parse_csv, public_url)
from .geo import CountyLocator
from .store import FireStore, merge_intervals

ROOT = Path(__file__).resolve().parent.parent
SOURCE_SATELLITES = {"VIIRS_NOAA20": {"NOAA-20"}, "VIIRS_NOAA21": {"NOAA-21"},
                     "VIIRS_SNPP": {"Suomi NPP"}, "MODIS": {"Aqua", "Terra"}}


def iso(moment):
    return moment.strftime("%Y-%m-%dT%H:%M:%SZ")


def plan_requests(source, start, end, availability):
    """Split a period into Area API calls: [(dataset, first_day, days)].

    Standard (SP) data is preferred where it exists. Near real-time data covers the rest.
    """
    last = SOURCES[source].get("last_day")
    if last:
        end = min(end, date.fromisoformat(last))
    requests = []
    cursor = start
    for suffix in ("SP", "NRT"):
        dataset = f"{source}_{suffix}"
        if dataset not in availability:
            continue
        first, final = availability[dataset]
        day, stop = max(cursor, first), min(end, final)
        while day <= stop:
            days = min(API_MAX_DAYS, (stop - day).days + 1)
            requests.append((dataset, day, days))
            day += timedelta(days=days)
        cursor = max(cursor, day)
    return requests


def collect_source(store, source, locator, now, key, start, end, availability, fetch):
    """Download one source and merge it. Raises FirmsError on failure."""
    sensor, satellites = SOURCES[source]["sensor"], SOURCE_SATELLITES[source]
    batches = []
    if key:
        for dataset, day, days in plan_requests(source, start, end, availability):
            features, rejected, newest = parse_csv(fetch(api_url(key, dataset, day, days)),
                                                   sensor, locator, now)
            finish = datetime.combine(day + timedelta(days=days), datetime.min.time(), timezone.utc)
            batches.append((features, rejected, newest, f"{day.isoformat()}T00:00:00Z",
                            iso(min(finish, now))))
    else:
        features, rejected, newest = parse_csv(fetch(public_url(source)), sensor, locator, now)
        batches.append((features, rejected, newest, iso(now - timedelta(days=7)), iso(now)))

    record = store.source(source)
    for features, _, newest, first, last in batches:
        store.add(features, satellites, first, last)
        if newest:  # with the API route this only sees the area around Romania
            record["newest_observation"] = max(newest, record.get("newest_observation") or "")
        record["coverage"] = merge_intervals(record["coverage"] + [[first, last]])
    return sum(len(b[0]) for b in batches), sum(b[1] for b in batches)


def run(data_dir, locator, now, key=None, start=None, end=None, fetch=download):
    """Collect every source independently. Returns the number of failed sources."""
    store = FireStore(data_dir)
    backfill = start is not None
    end = end or now.date()
    start = start or now.date() - timedelta(days=2)
    availability, key_error = {}, None
    if key:
        try:
            availability = parse_availability(fetch(availability_url(key)))
        except FirmsError as error:
            key_error = error
    failed = 0
    for source, info in SOURCES.items():
        if not backfill and "last_day" in info:
            continue  # retired platform: nothing new to fetch
        record = store.source(source)
        record.update(label=info["label"], sensor=info["sensor"], resolution_m=info["resolution_m"],
                      last_attempt=iso(now), route="FIRMS Area API" if key else "FIRMS public 7-day files")
        try:
            if key_error:
                raise key_error
            count, rejected = collect_source(store, source, locator, now, key, start, end,
                                             availability, fetch)
            record.update(ok=True, error=None, last_success=iso(now), rejected_rows=rejected)
            print(f"{source}: {count} detections in Romania, {rejected} rejected rows")
        except FirmsError as error:
            failed += 1
            record.update(ok=False, error=str(error))
            print(f"{source}: FAILED, {error}", file=sys.stderr)
    store.save(iso(now))
    print(f"Stored {len(store.features)} detections in total")
    return failed


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--start", type=date.fromisoformat, help="first UTC day to backfill")
    parser.add_argument("--end", type=date.fromisoformat, help="last UTC day to backfill")
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data" / "fires")
    args = parser.parse_args()
    key = os.environ.get("FIRMS_MAP_KEY", "").strip() or None
    if (args.start or args.end) and not (args.start and key):
        parser.error("a backfill needs --start and the FIRMS_MAP_KEY environment variable")
    if args.end and args.end < args.start:
        parser.error("--end is before --start")
    counties = json.loads((ROOT / "data/reference/counties.geojson").read_text(encoding="utf-8"))
    failed = run(args.data_dir, CountyLocator(counties), datetime.now(timezone.utc).replace(microsecond=0),
                 key, args.start, args.end)
    # Partial failures are recorded in index.json. Only a total failure is an error.
    active = len(SOURCES) if args.start else sum("last_day" not in s for s in SOURCES.values())
    return 1 if failed == active else 0


if __name__ == "__main__":
    sys.exit(main())
