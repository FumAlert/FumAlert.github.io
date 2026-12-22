"""NASA FIRMS access: URLs, download, CSV parsing and normalisation.

Two official routes are supported:
  * "api"    the Area API. Needs a free MAP_KEY. Romania only, any past date.
  * "public" the regional 7-day CSV files FIRMS publishes. No key needed.
"""
import csv
import hashlib
import io
import math
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

BASE = "https://firms.modaps.eosdis.nasa.gov"
ROMANIA_BBOX = (20.2, 43.6, 29.8, 48.3)  # west, south, east, north
API_MAX_DAYS = 5  # documented DAY_RANGE limit of the Area API
USER_AGENT = "FumAlert/1.0 (environmental monitoring; static site data collector)"

# One entry per instrument/platform stream. `last_day` marks a platform that no
# longer produces data, so it is only queried for older dates.
SOURCES = {
    "VIIRS_NOAA20": {"sensor": "VIIRS", "label": "VIIRS on NOAA-20", "resolution_m": 375,
                     "public": "noaa-20-viirs-c2/csv/J1_VIIRS_C2_Europe_7d.csv"},
    "VIIRS_NOAA21": {"sensor": "VIIRS", "label": "VIIRS on NOAA-21", "resolution_m": 375,
                     "public": "noaa-21-viirs-c2/csv/J2_VIIRS_C2_Europe_7d.csv"},
    "VIIRS_SNPP": {"sensor": "VIIRS", "label": "VIIRS on Suomi NPP", "resolution_m": 375,
                   "last_day": "2026-11-02"},
    "MODIS": {"sensor": "MODIS", "label": "MODIS on Aqua (and Terra until 1 Dec 2026)",
              "resolution_m": 1000, "public": "modis-c6.1/csv/MODIS_C6_1_Europe_7d.csv"},
}

SATELLITES = {"N": "Suomi NPP", "1": "NOAA-20", "N20": "NOAA-20", "2": "NOAA-21",
              "N21": "NOAA-21", "T": "Terra", "TERRA": "Terra", "A": "Aqua", "AQUA": "Aqua"}
VIIRS_CONFIDENCE = {"l": "low", "low": "low", "n": "nominal", "nominal": "nominal",
                    "h": "high", "high": "high"}


class FirmsError(RuntimeError):
    """A readable failure. Messages never contain the request URL, which holds the key."""


def public_url(source):
    return f"{BASE}/data/active_fire/{SOURCES[source]['public']}"


def api_url(key, dataset, start, days):
    area = ",".join(str(v) for v in ROMANIA_BBOX)
    return f"{BASE}/api/area/csv/{key}/{dataset}/{area}/{days}/{start.isoformat()}"


def availability_url(key):
    return f"{BASE}/api/data_availability/csv/{key}/all"


def download(url, attempts=3, timeout=60):
    """GET a text resource with retries for temporary failures."""
    for attempt in range(1, attempts + 1):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as error:
            message, retry = f"FIRMS answered HTTP {error.code}", error.code == 429 or error.code >= 500
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            reason = getattr(error, "reason", error)
            message, retry = f"FIRMS could not be reached ({type(reason).__name__})", True
        if not retry or attempt == attempts:
            raise FirmsError(message)
        time.sleep(3 * attempt)


def parse_availability(text):
    """Return {dataset: (first_date, last_date)} from the data_availability CSV."""
    result = {}
    for row in csv.DictReader(io.StringIO(text)):
        try:
            result[row["data_id"]] = (datetime.strptime(row["min_date"], "%Y-%m-%d").date(),
                                      datetime.strptime(row["max_date"], "%Y-%m-%d").date())
        except (KeyError, TypeError, ValueError):
            continue
    if not result:
        raise FirmsError("FIRMS returned no availability table (check the MAP_KEY)")
    return result


def _number(value, low=-math.inf, high=math.inf):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) and low <= number <= high else None


def _confidence(sensor, raw):
    """Return (class, percent). MODIS publishes 0-100, VIIRS publishes three classes."""
    raw = (raw or "").strip().lower()
    if sensor == "VIIRS":
        return VIIRS_CONFIDENCE.get(raw, "unknown"), None
    percent = _number(raw, 0, 100)
    if percent is None:
        return "unknown", None
    return ("low" if percent < 30 else "nominal" if percent < 80 else "high"), int(percent)


def _processing(version):
    version = (version or "").upper()
    for suffix in ("URT", "NRT", "RT"):
        if version.endswith(suffix):
            return suffix
    return "SP" if version else "unknown"


def normalize_row(row, sensor, retrieved_at):
    """Turn one FIRMS CSV row into a GeoJSON feature, or None when it is unusable.

    Position, time and satellite are required. A missing FRP or brightness stays
    null: it is never replaced by a made-up value.
    """
    lat = _number(row.get("latitude"), -90, 90)
    lon = _number(row.get("longitude"), -180, 180)
    satellite = SATELLITES.get((row.get("satellite") or "").strip().upper())
    try:
        clock = (row.get("acq_time") or "").strip().replace(":", "")
        if not clock:
            return None
        acquired = datetime.strptime(f"{row['acq_date'].strip()} {clock.zfill(4)}", "%Y-%m-%d %H%M")
    except (KeyError, AttributeError, ValueError):
        return None
    if lat is None or lon is None or satellite is None:
        return None
    acquired = acquired.replace(tzinfo=timezone.utc)
    if acquired > retrieved_at + timedelta(minutes=10):
        return None  # an observation cannot come from the future
    stamp = acquired.strftime("%Y-%m-%dT%H:%M:%SZ")
    confidence, percent = _confidence(sensor, row.get("confidence"))
    identity = f"{satellite}|{lat:.5f}|{lon:.5f}|{stamp}"
    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
        "properties": {
            "id": hashlib.sha1(identity.encode()).hexdigest()[:12],
            "acquired_at": stamp,
            "retrieved_at": retrieved_at.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "sensor": sensor,
            "satellite": satellite,
            "confidence": confidence,
            "confidence_pct": percent,
            "frp_mw": _number(row.get("frp"), 0),
            "brightness_k": _number(row.get("bright_ti4") or row.get("brightness"), 1),
            "scan_km": _number(row.get("scan"), 0),
            "track_km": _number(row.get("track"), 0),
            "daynight": {"D": "day", "N": "night"}.get((row.get("daynight") or "").strip().upper()),
            "version": (row.get("version") or "").strip() or None,
            "processing": _processing((row.get("version") or "").strip()),
        },
    }


def parse_csv(text, sensor, locator, retrieved_at):
    """Parse a FIRMS CSV.

    Returns (features in Romania, number of rejected rows, newest observation in the
    whole file). The last value shows how fresh the feed is even when Romania is quiet.
    """
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    if not {"latitude", "longitude", "acq_date", "acq_time"} <= set(reader.fieldnames or []):
        # FIRMS reports a bad key or an outage as plain text instead of CSV.
        raise FirmsError("FIRMS did not return fire data (invalid MAP_KEY or service problem)")
    west, south, east, north = ROMANIA_BBOX
    features, rejected, newest = {}, 0, None
    for row in reader:
        feature = normalize_row(row, sensor, retrieved_at)
        if feature is None:
            rejected += 1
            continue
        newest = max(newest or "", feature["properties"]["acquired_at"])
        lon, lat = feature["geometry"]["coordinates"]
        if not (west <= lon <= east and south <= lat <= north):
            continue
        place = locator.locate(lat, lon)
        if place is None:
            continue
        feature["properties"]["county"], feature["properties"]["near_border"] = place
        features[feature["properties"]["id"]] = feature
    return list(features.values()), rejected, newest
