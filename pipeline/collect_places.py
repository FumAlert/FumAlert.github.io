"""Find the locality of each fire detection, with OpenStreetMap's Nominatim service.

    python3 -m pipeline.collect_places

Writes data/places/YYYY-MM.json: detection id -> name, commune and position of the nearest
locality. Each detection of the last week is asked for once. The usage policy allows one
request per second and no bulk use, so the site takes older ones from data/reference/places.json.
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .firms import USER_AGENT
from .store import write_json

ROOT = Path(__file__).resolve().parent.parent
API = "https://nominatim.openstreetmap.org/reverse"
PAUSE = 1.5  # seconds between requests
MOST = 40  # detections per run
DAYS = 7  # older detections are not asked for
KINDS = ("hamlet", "village", "suburb", "town", "city", "municipality")
HEADER = {"source": "OpenStreetMap contributors, through Nominatim", "licence": "ODbL 1.0",
          "source_url": "https://www.openstreetmap.org/copyright",
          "notes": "The locality that OpenStreetMap gives for the pixel centre. The heat source can be elsewhere in the pixel."}


class PlaceError(RuntimeError):
    """A readable failure."""


def ask(lat, lon, timeout=30):
    query = urllib.parse.urlencode({"lat": lat, "lon": lon, "format": "jsonv2", "zoom": 14, "accept-language": "ro"})
    request = urllib.request.Request(f"{API}?{query}", headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read())
    except urllib.error.HTTPError as error:
        raise PlaceError(f"Nominatim answered HTTP {error.code}") from None
    except (OSError, ValueError) as error:
        raise PlaceError(f"Nominatim could not be read ({type(error).__name__})") from None


def read(answer):
    """The stored form of an answer, or None when it names no locality."""
    try:
        if answer.get("addresstype") not in KINDS or not answer["name"]:
            return None
        if answer["address"].get("country_code") != "ro":
            return None
        parts, county = answer["display_name"].split(", "), answer["address"].get("county")
        # "Chișcădaga, Șoimuș, Hunedoara, 337457, România": the commune stands before the county
        commune = parts[1] if len(parts) > 2 and county in parts[2:] and parts[1] != answer["name"] else None
        return {"name": answer["name"], "commune": commune, "county": county, "lat": round(float(answer["lat"]), 4),
                "lon": round(float(answer["lon"]), 4)}
    except (KeyError, TypeError, ValueError, AttributeError) as error:
        raise PlaceError(f"Nominatim changed its format ({type(error).__name__})") from None


def run(fires, folder, fetch=ask, pause=PAUSE, now=None):
    asked = added = 0
    oldest = ((now or datetime.now(timezone.utc)) - timedelta(days=DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    for path in sorted(Path(fires).glob("[0-9]*-[0-9]*.geojson"), reverse=True):  # newest month first
        target = Path(folder) / f"{path.stem}.json"
        places = json.loads(target.read_text(encoding="utf-8"))["places"] if target.exists() else {}
        features = json.loads(path.read_text(encoding="utf-8"))["features"]
        for feature in reversed(features):
            key, (lon, lat) = feature["properties"]["id"], feature["geometry"]["coordinates"]
            if key in places or asked == MOST or feature["properties"]["acquired_at"] < oldest:
                continue
            if asked:
                time.sleep(pause)
            asked += 1
            try:
                places[key] = read(fetch(lat, lon))
            except PlaceError as failure:
                print(f"Localities: FAILED, {failure}", file=sys.stderr)
                return False
            added += places[key] is not None
            write_json(target, {**HEADER, "places": places}, compact=True)
    print(f"Localities found for {added} of {asked} new detections")
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data")
    args = parser.parse_args()
    return 0 if run(args.data_dir / "fires", args.data_dir / "places") else 1


if __name__ == "__main__":
    sys.exit(main())
