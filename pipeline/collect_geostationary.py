"""Collect Meteosat fire detections from EUMETSAT LSA SAF, one file every 10 minutes.

    LSASAF_USERNAME=... LSASAF_PASSWORD=... python3 -m pipeline.collect_geostationary

Each run reads every file published since the previous one. Without an account it does nothing.
Writes data/geostationary/YYYY-MM.json: "spots", which are repeated detections of the same pixel,
at most an hour apart, with the first and last time, the number of observations and the power.
Kept apart from data/fires/: the pixels are larger, the position is less exact and the product
(MTFRPPixel, LSA-509) is a demonstration.
"""
import argparse
import base64
import csv
import gzip
import hashlib
import io
import json
import math
import os
import sys
import time
import urllib.error
import urllib.request
import zlib
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .collect_fires import iso
from .firms import ROMANIA_BBOX, USER_AGENT
from .geo import CountyLocator
from .store import write_json

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://datalsasaf.lsasvcs.ipma.pt/PRODUCTS/MTG/MTFRPPixel/NATIVE"
NAME = "LSA-509_MTG_MTFRPPIXEL-ListProduct_MTG-FD_{:%Y%m%d%H%M}.csv.gz"
COLUMNS = ("LATITUDE", "LONGITUDE", "FIRE_CONFIDENCE", "FRP", "ACQTIME")
SLOT = timedelta(minutes=10)
DELAY = timedelta(minutes=15)  # files appear about this long after their time
CATCH_UP = timedelta(hours=24)  # how far back a run looks
LATE = timedelta(hours=6)  # how long a missing file is asked for again
SILENT = timedelta(hours=3)  # no new file for this long counts as a failure
GAP = timedelta(hours=1)  # a longer pause starts a new spot
BUDGET = 240  # seconds of downloading per run
MAX_BYTES = 16 * 1024 * 1024  # unpacked. Files were about 30 KB packed in December 2026
HEADER = {"dataset": "Meteosat active fire detections in Romania", "evidence": "observed",
          "classification": "satellite_thermal_anomaly", "status": "demonstration product",
          "source": "EUMETSAT LSA SAF, MTG Fire Radiative Power - Pixel, MTFRPPixel, LSA-509",
          "source_url": "https://lsa-saf.eumetsat.int/en/data/products/fire-products/mtfrp/",
          "licence": "CC BY 4.0", "units": {"frp_max_mw": "MW", "frp_last_mw": "MW"},
          "notes": "Cut to Romania, and repeated detections of a pixel joined, by FumAlert. "
                   "A thermal anomaly does not identify what is burning."}


class GeostationaryError(RuntimeError):
    """A readable failure. Messages never contain the account."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """urllib would send the password along to wherever a redirect points."""

    def redirect_request(self, *args):
        return None


def downloader(username, password, attempts=3, pause=3):
    """A function that returns the file of a time slot, or None when it does not exist."""
    opener = urllib.request.build_opener(NoRedirect)
    login = base64.b64encode(f"{username}:{password}".encode()).decode()

    def fetch(slot):
        request = urllib.request.Request(f"{BASE}/{slot:%Y/%m/%d}/{NAME.format(slot)}",
                                         headers={"User-Agent": USER_AGENT, "Authorization": f"Basic {login}"})
        for attempt in range(1, attempts + 1):
            try:
                with opener.open(request, timeout=30) as response:
                    return response.read(MAX_BYTES)
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    return None
                if error.code in (401, 403):
                    raise GeostationaryError(f"LSA SAF refused the account (HTTP {error.code})") from None
                message, retry = f"LSA SAF answered HTTP {error.code}", error.code == 429 or error.code >= 500
            except OSError as error:
                reason = getattr(error, "reason", error)
                message, retry = f"LSA SAF could not be reached ({type(reason).__name__})", True
            if not retry or attempt == attempts:
                raise GeostationaryError(message)
            time.sleep(pause * attempt)
    return fetch


def parse(payload, slot, locate):
    """Detections in Romania from one file. A format we do not recognise is an error, not "no fires"."""
    try:
        with gzip.GzipFile(fileobj=io.BytesIO(payload)) as packed:
            text = packed.read(MAX_BYTES).decode("utf-8-sig")
    except (OSError, EOFError, zlib.error, UnicodeDecodeError) as error:
        raise GeostationaryError(f"LSA SAF sent an unreadable file ({type(error).__name__})") from None
    rows = csv.DictReader(io.StringIO(text))
    missing = [c for c in COLUMNS if c not in (rows.fieldnames or [])]
    if missing:
        raise GeostationaryError(f"LSA SAF changed its format: no {', '.join(missing)} column")
    west, south, east, north = ROMANIA_BBOX
    found, total, rejected = [], 0, 0
    for row in rows:
        total += 1
        try:
            lat, lon, confidence, frp = (float(row[c]) for c in COLUMNS[:4])
            acquired = datetime.strptime(row["ACQTIME"].strip(), "%Y%m%d%H%M%S").replace(tzinfo=timezone.utc)
        except (TypeError, ValueError, AttributeError):
            rejected += 1
            continue
        if not (abs(lat) <= 90 and abs(lon) <= 180 and 0 <= confidence <= 1 and 0 <= frp < math.inf
                and abs(acquired - slot) <= timedelta(minutes=30)):
            rejected += 1
            continue
        place = locate(lat, lon) if south <= lat <= north and west <= lon <= east else None
        if place:
            found.append({"lat": round(lat, 4), "lon": round(lon, 4), "confidence": round(confidence, 2),
                          "frp": round(frp, 1), "acquired_at": iso(acquired), "county": place[0], "near_border": place[1]})
    if rejected * 2 > total:
        raise GeostationaryError(f"LSA SAF changed its format: {rejected} of {total} rows could not be read")
    return found


def add(spots, detection):
    """Join a detection to a spot of the same pixel, or start a new one."""
    moment = datetime.fromisoformat(detection["acquired_at"])
    for spot in reversed(spots):
        if (spot["lat"], spot["lon"]) != (detection["lat"], detection["lon"]):
            continue
        first, last = datetime.fromisoformat(spot["first_at"]), datetime.fromisoformat(spot["last_at"])
        if not first - GAP <= moment <= last + GAP:
            continue
        if moment in (first, last):
            return  # some rows appear twice
        spot["observations"] += 1
        spot["confidence_max"] = max(spot["confidence_max"], detection["confidence"])
        spot["frp_max_mw"] = max(spot["frp_max_mw"], detection["frp"])
        if moment > last:
            spot["last_at"], spot["frp_last_mw"] = detection["acquired_at"], detection["frp"]
        elif moment < first:
            spot["first_at"] = detection["acquired_at"]
        return
    key = f"{detection['lat']},{detection['lon']},{detection['acquired_at']}"
    spots.append({"id": hashlib.sha256(key.encode()).hexdigest()[:16], "lat": detection["lat"], "lon": detection["lon"],
                  "county": detection["county"], "near_border": detection["near_border"],
                  "first_at": detection["acquired_at"], "last_at": detection["acquired_at"], "observations": 1,
                  "confidence_max": detection["confidence"], "frp_max_mw": detection["frp"], "frp_last_mw": detection["frp"]})


def wanted(index, now):
    """Time slots to ask for, oldest first."""
    newest = index["newest_slot"] and datetime.fromisoformat(index["newest_slot"])
    slot = now - CATCH_UP if newest is None else max(now - CATCH_UP, newest - LATE)
    slot = slot.replace(minute=slot.minute // 10 * 10, second=0, microsecond=0)
    slots = []
    while (slot := slot + SLOT) <= now - DELAY:
        if iso(slot) not in index["slots"]:
            slots.append(slot)
    return slots


def empty_index():
    return {**HEADER, "ok": None, "error": None, "last_success": None, "newest_slot": None, "months": [], "slots": []}


def run(folder, fetch, locate, now, budget=BUDGET):
    folder = Path(folder)
    index_path = folder / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else empty_index()
    # One list for all months in reach, so that a spot can continue past midnight on the last day.
    oldest = f"{now - CATCH_UP - timedelta(days=1):%Y-%m}"
    spots = [spot for path in sorted(folder.glob("[0-9]*-[0-9]*.json")) if path.stem >= oldest
             for spot in json.loads(path.read_text(encoding="utf-8"))["spots"]]
    read, error, unfinished, started = [], None, False, time.monotonic()
    for slot in wanted(index, now):
        if time.monotonic() - started > budget:
            unfinished = True  # the next run continues from here
            break
        try:
            payload = fetch(slot)
            if payload is None:
                continue  # not published yet, or never
            detections = parse(payload, slot, locate)
        except GeostationaryError as failure:
            error = str(failure)
            break
        for detection in detections:
            add(spots, detection)
        read.append(iso(slot))
    newest = max([*read, *([index["newest_slot"]] if index["newest_slot"] else [])], default=None)
    if not error and not unfinished and (newest is None or now - datetime.fromisoformat(newest) > SILENT):
        error = f"LSA SAF has no file newer than {newest}" if newest else "LSA SAF has no files for the last day"

    months = {}
    for spot in sorted(spots, key=lambda s: (s["first_at"], s["id"])):
        months.setdefault(spot["first_at"][:7], []).append(spot)
    for month, items in months.items():
        write_json(folder / f"{month}.json", {**HEADER, "spots": items}, compact=True)
    write_json(index_path, {
        **HEADER, "ok": error is None, "error": error,
        "last_success": iso(now) if error is None else index["last_success"],
        "newest_slot": newest, "months": sorted({*index["months"], *months}),
        "slots": sorted(s for s in {*index["slots"], *read} if s > iso(now - CATCH_UP - SLOT))}, compact=True)
    print(f"Meteosat: {len(read)} new files, {len(spots)} spots stored" + (f". FAILED, {error}" if error else ""),
          file=sys.stderr if error else sys.stdout)
    return error is None


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data")
    args = parser.parse_args()
    names = ("LSASAF_USERNAME", "LSASAF_PASSWORD")
    # Pasted secrets often carry a line break at the end.
    account = [os.environ.get(name, "").strip() for name in names]
    if not any(account):
        print("Meteosat: skipped, no LSA SAF account. MANUAL.md explains how to add one.")
        return 0
    if not all(account):
        print(f"Meteosat: FAILED, {names[account.index('')]} is missing", file=sys.stderr)
        return 1
    counties = json.loads((ROOT / "data/reference/counties.geojson").read_text(encoding="utf-8"))
    ok = run(args.data_dir / "geostationary", downloader(*account), CountyLocator(counties).locate,
             datetime.now(timezone.utc))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
