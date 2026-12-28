"""Collect modelled particle levels downwind and upwind of fire detections: Copernicus CAMS, through Open-Meteo.

    python3 -m pipeline.collect_smoke_air

Writes data/air/detections-YYYY-MM.json: for each detection with a steady wind, the mean of the
3 hours before and of the 3 hours after it, at one point downwind and one upwind. These are model
output and never measurements. A cell is about 11 km wide, so they can't show the smoke of a local fire.
Run it after collect_weather, which gives the wind.
"""
import argparse
import json
import math
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .collect_fires import iso
from .collect_model import API, HEADER as MODEL
from .open_meteo import ModelError, download, read_hours
from .store import write_json

ROOT = Path(__file__).resolve().parent.parent
VARIABLES = {"pm25": "pm2_5", "pm10": "pm10"}
STEADY_KMH = 6  # the same limit as in js/wind.js
SPAN = 3  # hours before and after
BATCH, MOST = 40, 120  # detections per request and per run. Each counts as two calls
OLDEST = timedelta(days=90)
HEADER = {"evidence": "modelled", "source": MODEL["source"], "source_url": MODEL["source_url"],
          "licence": MODEL["licence"], "units": {key: "µg/m³" for key in VARIABLES},
          "notes": "Model output, not measurements. Each pair is the mean of the 3 hours before and of the 3 hours "
                   "after the detection. 'inside' is downwind and 'outside' upwind, as far as the air travels in an hour."}


def destination(lat, lon, bearing, km):
    """The point `km` away from a place, towards a bearing."""
    d, a, b = km / 6371.0088, math.radians(lat), math.radians(bearing)
    lat2 = math.asin(math.sin(a) * math.cos(d) + math.cos(a) * math.sin(d) * math.cos(b))
    lon2 = math.radians(lon) + math.atan2(math.sin(b) * math.sin(d) * math.cos(a), math.cos(d) - math.sin(a) * math.sin(lat2))
    return round(math.degrees(lat2), 4), round(math.degrees(lon2), 4)


def fetch_air(points, first, last):
    text = [",".join(h.strftime("%Y-%m-%dT%H:%M") for h in hours) for hours in (first, last)]
    return download(API, points, hourly=",".join(VARIABLES.values()), domains="cams_europe",
                    start_hour=text[0], end_hour=text[1])


def mean(values):
    """The mean of plausible values, or None when any hour is missing."""
    if not all(isinstance(v, (int, float)) and 0 <= v < 100000 for v in values):
        return None
    return round(sum(values) / len(values), 1)


def read(answer, hour):
    """{pollutant: [mean before, mean after]}"""
    hours = [hour + timedelta(hours=h) for h in range(-SPAN, SPAN + 1)]
    series = read_hours(answer, {v: "μg/m³" for v in VARIABLES.values()}, hours)
    return {key: [mean(series[v][:SPAN]), mean(series[v][SPAN + 1:])] for key, v in VARIABLES.items()}


def cell(answer):
    return answer.get("latitude"), answer.get("longitude")


def run(fires, weather, folder, now, fetch=fetch_air):
    stored, wanted = {}, []
    for path in sorted(Path(weather).glob("detections-[0-9]*-[0-9]*.json")):
        month = path.stem.removeprefix("detections-")
        source, target = Path(fires) / f"{month}.geojson", Path(folder) / path.name
        if not source.exists():
            continue
        conditions = json.loads(path.read_text(encoding="utf-8"))["conditions"]
        stored[target] = json.loads(target.read_text(encoding="utf-8"))["air"] if target.exists() else {}
        for feature in json.loads(source.read_text(encoding="utf-8"))["features"]:
            key, (lon, lat) = feature["properties"]["id"], feature["geometry"]["coordinates"]
            wind = conditions.get(key)
            if key in stored[target] or not wind or wind["speed"] < STEADY_KMH:
                continue
            hour = datetime.fromisoformat(wind["hour"])
            # Wait until the hours after the detection have passed: a forecast is not kept
            if hour + timedelta(hours=SPAN) <= now and now - hour < OLDEST:
                inside = destination(lat, lon, wind["from"] + 180, wind["speed"])
                wanted.append((hour, key, inside, destination(lat, lon, wind["from"], wind["speed"]), target))

    wanted = sorted(wanted, key=lambda w: w[:2], reverse=True)[:MOST]  # newest first
    added = 0
    for start in range(0, len(wanted), BATCH):
        batch = wanted[start:start + BATCH]
        points = [point for w in batch for point in w[2:4]]
        hours = [w[0] for w in batch for _ in range(2)]
        try:
            answers = fetch(points, [h - timedelta(hours=SPAN) for h in hours], [h + timedelta(hours=SPAN) for h in hours])
            if len(answers) != len(points):
                raise ModelError("Open-Meteo returned an unexpected number of places")
            pairs = [(read(answers[2 * i], w[0]), read(answers[2 * i + 1], w[0]), cell(answers[2 * i]) != cell(answers[2 * i + 1]))
                     for i, w in enumerate(batch)]
        except ModelError as failure:
            print(f"Air near detections: FAILED, {failure}", file=sys.stderr)
            return False
        for (hour, key, *_, target), (inside, outside, distinct) in zip(batch, pairs):
            # Two points in one cell would show the same values as if they had been compared
            stored[target][key] = {"hour": iso(hour), "inside": inside, "outside": outside} if distinct else None
            added += 1
        for target in {w[4] for w in batch}:
            write_json(target, {**HEADER, "air": stored[target]}, compact=True)
    print(f"Modelled air added to {added} detections")
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data")
    args = parser.parse_args()
    folder = args.data_dir
    done = run(folder / "fires", folder / "weather", folder / "air", datetime.now(timezone.utc).replace(microsecond=0))
    return 0 if done else 1


if __name__ == "__main__":
    sys.exit(main())
