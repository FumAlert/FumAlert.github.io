"""Collect modelled air quality for Romania: Copernicus CAMS, through Open-Meteo.

    python3 -m pipeline.collect_model

These values come from an atmospheric model and never from a station. They are stored
apart from the measurements and marked as modelled.
"""
import argparse
import json
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .collect_fires import iso
from .geo import CountyLocator
from .open_meteo import ModelError, download, grid, hours_around, read_hours, refresh

ROOT = Path(__file__).resolve().parent.parent
API = "https://air-quality-api.open-meteo.com/v1/air-quality"
VARIABLES = {"pm25": "pm2_5", "pm10": "pm10", "no2": "nitrogen_dioxide", "so2": "sulphur_dioxide",
             "co": "carbon_monoxide", "o3": "ozone"}
UNITS = {key: "mg/m³" if key == "co" else "µg/m³" for key in VARIABLES}
STEP = (0.2, 0.3)  # degrees of latitude and longitude, about 22 by 24 km
BATCH = 100
PAUSE = 13  # seconds between batches. Each place counts as a call, and the limit is 600 a minute
SPAN = 24  # hours before and after now
EVERY, RETRY = timedelta(hours=6), timedelta(minutes=55)  # the model itself is updated daily
HEADER = {"evidence": "modelled", "source": "Copernicus CAMS European ensemble, through Open-Meteo",
          "source_url": "https://open-meteo.com/en/docs/air-quality-api", "licence": "CC BY 4.0",
          "units": UNITS, "step": STEP,
          "notes": "Model output, not measurements. Model cells are about 11 km wide."}


def fetch_air(points):
    return download(API, points, hourly=",".join(VARIABLES.values()), domains="cams_europe",
                    past_days=1, forecast_days=3)


def clean(value, key):
    """A plausible number in the stored unit, or None."""
    if not isinstance(value, (int, float)) or not 0 <= value < 100000:
        return None
    return round(value / 1000, 2) if key == "co" else round(value, 1 if key.startswith("pm") else 0)


def build(points, answers, now):
    """Turn the answers into hours, points and values[pollutant][point][hour]."""
    if len(answers) != len(points):
        raise ModelError("Open-Meteo returned an unexpected number of places")
    hours = hours_around(now, SPAN)
    values = {key: [] for key in VARIABLES}
    for answer in answers:
        series = read_hours(answer, {v: "μg/m³" for v in VARIABLES.values()}, hours)
        for key, variable in VARIABLES.items():
            values[key].append([clean(v, key) for v in series[variable]])
    if not any(v is not None for rows in values["pm25"] for v in rows):
        raise ModelError("Open-Meteo returned no values")
    return {"hours": [iso(h) for h in hours], "points": [list(p) for p in points], "values": values}


def run(folder, locator, now, fetch=fetch_air, force=False, pause=PAUSE):
    def collect():
        points, answers = grid(locator, STEP), []
        for start in range(0, len(points), BATCH):
            if start:
                time.sleep(pause)
            answers += fetch(points[start:start + BATCH])
        return build(points, answers, now)
    return refresh(Path(folder) / "model.json", now, EVERY, RETRY, HEADER, collect, force)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data" / "air")
    parser.add_argument("--force", action="store_true", help="collect even if the stored model run is recent")
    args = parser.parse_args()
    counties = json.loads((ROOT / "data/reference/counties.geojson").read_text(encoding="utf-8"))
    done = run(args.data_dir, CountyLocator(counties), datetime.now(timezone.utc).replace(microsecond=0), force=args.force)
    return 0 if done else 1


if __name__ == "__main__":
    sys.exit(main())
