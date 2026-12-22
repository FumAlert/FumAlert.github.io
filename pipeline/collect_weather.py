"""Collect modelled wind, temperature and humidity: DWD ICON-EU, through Open-Meteo.

    python3 -m pipeline.collect_weather

Writes the wind over Romania (wind.json) and the conditions at the place and hour of each
stored fire detection (detections-YYYY-MM.json). All of it is model output, not measured.
"""
import argparse
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .collect_fires import iso
from .geo import CountyLocator
from .open_meteo import ModelError, download, grid, hours_around, read_hours, refresh
from .store import write_json

ROOT = Path(__file__).resolve().parent.parent
API = "https://api.open-meteo.com/v1/forecast"
# Stored name: (Open-Meteo variable, unit, lowest and highest plausible value)
VARIABLES = {"speed": ("wind_speed_10m", "km/h", 0, 400), "from": ("wind_direction_10m", "°", 0, 360),
             "gust": ("wind_gusts_10m", "km/h", 0, 500), "temperature": ("temperature_2m", "°C", -60, 60),
             "humidity": ("relative_humidity_2m", "%", 0, 100)}
UNITS = {key: unit for key, (_, unit, _, _) in VARIABLES.items()}
STEP = (0.4, 0.6)  # degrees of latitude and longitude, about 45 by 47 km
SPAN = 24  # hours before and after now
EVERY, RETRY = timedelta(hours=3), timedelta(minutes=10)  # DWD runs the model every 3 hours
BATCH, MOST = 100, 300  # detections per request and per run
OLDEST = timedelta(days=90)  # Open-Meteo keeps 92 days on this address
HEADER = {"evidence": "modelled", "source": "DWD ICON-EU, through Open-Meteo",
          "source_url": "https://open-meteo.com/en/docs/dwd-api", "licence": "CC BY 4.0", "units": UNITS,
          "notes": "Model output, not measurements. Wind at 10 m above ground. 'from' is the direction the "
                   "wind comes from, clockwise from north. 'gust' is the highest of the preceding hour."}


def fetch_weather(points, first, last):
    """`first` and `last` hold one hour for all points or one per point."""
    text = [",".join(h.strftime("%Y-%m-%dT%H:%M") for h in hours) for hours in (first, last)]
    return download(API, points, hourly=",".join(v[0] for v in VARIABLES.values()), models="icon_eu",
                    start_hour=text[0], end_hour=text[1])


def clean(value, key):
    _, _, low, high = VARIABLES[key]
    return round(value) if isinstance(value, (int, float)) and low <= value <= high else None


def read(answer, hours):
    series = read_hours(answer, {v[0]: v[1] for v in VARIABLES.values()}, hours)
    return {key: [clean(v, key) for v in series[variable[0]]] for key, variable in VARIABLES.items()}


def build(points, answers, hours):
    """Hours, points and values[variable][point][hour]."""
    if len(answers) != len(points):
        raise ModelError("Open-Meteo returned an unexpected number of places")
    rows = [read(answer, hours) for answer in answers]
    if not any(v is not None for row in rows for v in row["speed"]):
        raise ModelError("Open-Meteo returned no values")
    return {"hours": [iso(h) for h in hours], "points": [list(p) for p in points],
            "values": {key: [row[key] for row in rows] for key in VARIABLES}}


def nearest_hour(moment):
    return (moment + timedelta(minutes=30)).replace(minute=0, second=0, microsecond=0)


def collect_detections(fires, folder, now, fetch=fetch_weather):
    """Add the conditions of detections that have none yet. Returns False after a failure."""
    stored, wanted = {}, []
    for path in sorted(Path(fires).glob("[0-9]*-[0-9]*.geojson")):
        target = folder / f"detections-{path.stem}.json"
        known = json.loads(target.read_text(encoding="utf-8"))["conditions"] if target.exists() else {}
        kept = stored[target] = {}
        for feature in json.loads(path.read_text(encoding="utf-8"))["features"]:
            p, (lon, lat) = feature["properties"], feature["geometry"]["coordinates"]
            hour = nearest_hour(datetime.fromisoformat(p["acquired_at"]))
            if p["id"] in known:
                kept[p["id"]] = known[p["id"]]
            elif now - hour < OLDEST:
                wanted.append((hour, p["id"], (lat, lon), target))
        if kept != known:  # detections were withdrawn
            write_json(target, {**HEADER, "conditions": kept}, compact=True)

    wanted = sorted(wanted, key=lambda w: w[:2], reverse=True)[:MOST]  # newest first
    added = 0
    for start in range(0, len(wanted), BATCH):
        batch = wanted[start:start + BATCH]
        hours = [w[0] for w in batch]
        try:
            answers = fetch([w[2] for w in batch], hours, hours)
            if len(answers) != len(batch):
                raise ModelError("Open-Meteo returned an unexpected number of places")
            rows = [read(answer, [hour]) for answer, hour in zip(answers, hours)]
        except ModelError as failure:
            print(f"Wind at detections: FAILED, {failure}", file=sys.stderr)
            return False
        for (hour, key, _, target), row in zip(batch, rows):
            values = {name: series[0] for name, series in row.items()}
            if values["speed"] is not None and values["from"] is not None:
                stored[target][key] = {"hour": iso(hour), **values}
                added += 1
        for target in {w[3] for w in batch}:
            write_json(target, {**HEADER, "conditions": stored[target]}, compact=True)
    print(f"Wind added to {added} detections")
    return True


def run(folder, fires, locator, now, fetch=fetch_weather, force=False):
    folder = Path(folder)

    def collect():
        points, hours = grid(locator, STEP), hours_around(now, SPAN)
        answers = []
        for start in range(0, len(points), BATCH):
            answers += fetch(points[start:start + BATCH], [hours[0]], [hours[-1]])
        return build(points, answers, hours)
    # Detections come first: they are few, and the map depends on them more.
    detections = collect_detections(fires, folder, now, fetch)
    return refresh(folder / "wind.json", now, EVERY, RETRY, HEADER, collect, force) and detections


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data" / "weather")
    parser.add_argument("--force", action="store_true", help="collect even if the stored model run is recent")
    args = parser.parse_args()
    counties = json.loads((ROOT / "data/reference/counties.geojson").read_text(encoding="utf-8"))
    done = run(args.data_dir, ROOT / "data" / "fires", CountyLocator(counties),
               datetime.now(timezone.utc).replace(microsecond=0), force=args.force)
    return 0 if done else 1


if __name__ == "__main__":
    sys.exit(main())
