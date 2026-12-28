"""Collect hourly air quality measurements for Romania from the European Environment Agency.

    python3 -m pipeline.collect_measurements

These are readings from physical stations, reported by Romania and not yet verified. The
EEA answers in Parquet, so this collector needs one package: pip install pyarrow.
Without it, the stored measurements stay as they are.
"""
import argparse
import io
import json
import sys
import urllib.error
import urllib.request
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .collect_fires import iso
from .firms import USER_AGENT
from .store import write_json

ROOT = Path(__file__).resolve().parent.parent
API = "https://eeadmz1-downloads-api-appservice.azurewebsites.net/ParquetFile/dynamic"
# Codes from the EEA vocabulary http://dd.eionet.europa.eu/vocabulary/aq/pollutant
POLLUTANTS = {6001: ("pm25", "PM2.5", "ug.m-3"), 5: ("pm10", "PM10", "ug.m-3"),
              8: ("no2", "NO2", "ug.m-3"), 1: ("so2", "SO2", "ug.m-3"),
              10: ("co", "CO", "mg.m-3"), 7: ("o3", "O3", "ug.m-3")}
UNITS = {key: "mg/m³" if unit.startswith("mg") else "µg/m³" for key, _, unit in POLLUTANTS.values()}
# Hourly times come in UTC+01. The station list says UTC+02, but the daily ozone cycle
# fits UTC+01 and so does the euroaq package. See MANUAL.md, "Station measurements".
EEA_TIME = timezone(timedelta(hours=1))
KEEP = timedelta(days=30)
REVISED = timedelta(days=3)  # recent hours are asked for again, because they can be corrected
EVERY = timedelta(minutes=55)
HOUR = timedelta(hours=1)


class AirError(RuntimeError):
    """A readable failure."""


def download(notation, start, end, timeout=100):
    """Return the rows for one pollutant as dictionaries."""
    import pyarrow.parquet as parquet
    body = {"countries": ["RO"], "cities": [], "pollutants": [notation], "dataset": 1, "source": "API",
            "dateTimeStart": iso(start), "dateTimeEnd": iso(end), "aggregationType": "hour"}
    request = urllib.request.Request(API, json.dumps(body).encode(),
                                     {"Content-Type": "application/json", "User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            archive = zipfile.ZipFile(io.BytesIO(response.read()))
        rows = []
        for name in archive.namelist():
            rows += parquet.read_table(io.BytesIO(archive.read(name))).to_pylist()
        return rows
    except urllib.error.HTTPError as error:
        raise AirError(f"The EEA answered HTTP {error.code}") from None
    except (OSError, zipfile.BadZipFile, ValueError) as error:
        raise AirError(f"The EEA data could not be read ({type(error).__name__})") from None


def parse_rows(rows, now):
    """Return ({station: {pollutant: {hour end, UTC: value}}}, rejected).

    Validity 1 is valid and 2 is valid but below the detection limit. Negative
    validity marks faults and maintenance, often with a value such as -9900.
    """
    result, rejected = {}, 0
    for row in rows:
        try:
            key, _, unit = POLLUTANTS[row["Pollutant"]]
            value, end = float(row["Value"]), row["End"].replace(tzinfo=EEA_TIME).astimezone(timezone.utc)
            station = row["Samplingpoint"].split("/")[-1].removeprefix("SPO-").split("_")[0]
            good = (row["Validity"] in (1, 2) and row["AggType"] == "hour" and row["Unit"] == unit
                    and 0 <= value < 10000 and end <= now + HOUR)
        except (KeyError, TypeError, ValueError, AttributeError):
            good = False
        if not good:
            rejected += 1
            continue
        result.setdefault(station, {}).setdefault(key, {})[end] = round(value, 2 if key == "co" else 1)
    return result, rejected


def read_history(folder):
    """Load the stored series in the shape that parse_rows returns."""
    result = {}
    for path in sorted(Path(folder).glob("RO*.json")):
        stored = json.loads(path.read_text(encoding="utf-8"))
        first = datetime.fromisoformat(stored["first_hour_end"])
        result[path.stem] = {key: {first + i * HOUR: v for i, v in enumerate(values) if v is not None}
                             for key, values in stored["values"].items()}
    return result


def merge(stored, fresh):
    for station, pollutants in fresh.items():
        for key, values in pollutants.items():
            stored.setdefault(station, {}).setdefault(key, {}).update(values)
    return stored


def newest(history):
    return max((t for p in history.values() for v in p.values() for t in v), default=None)


def save_history(folder, history):
    """Write one file per station and return the latest value of each pollutant."""
    folder, last = Path(folder), newest(history)
    first = last - KEEP + HOUR
    hours = [first + i * HOUR for i in range(int(KEEP / HOUR))]
    latest = {}
    for station, pollutants in sorted(history.items()):
        kept = {k: {t: v for t, v in values.items() if t >= first} for k, values in pollutants.items()}
        kept = {k: kept[k] for k in UNITS if kept.get(k)}
        path = folder / f"{station}.json"
        if not kept:
            path.unlink(missing_ok=True)
            continue
        write_json(path, {"first_hour_end": iso(first), "values": {k: [v.get(t) for t in hours] for k, v in kept.items()}},
                   compact=True)
        latest[station] = {k: [v[max(v)], iso(max(v))] for k, v in kept.items()}
    return latest


def run(folder, now, fetch=download, force=False):
    """Collect every pollutant. Returns False when any of them failed."""
    folder = Path(folder)
    path = folder / "stations.json"
    index = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    if not force and index.get("last_attempt") and now - datetime.fromisoformat(index["last_attempt"]) < EVERY:
        print("Measurements were checked less than an hour ago")
        return True
    history = read_history(folder / "history")
    last = newest(history)
    start = max(last - REVISED, now - KEEP * 2) if last else now - KEEP * 2
    errors, rejected = [], 0
    for _, notation, _ in POLLUTANTS.values():
        try:
            fresh, bad = parse_rows(fetch(notation, start, now + timedelta(days=1)), now)
            merge(history, fresh)
            rejected += bad
        except AirError as error:
            errors.append(f"{notation}: {error}")
            print(f"{notation}: FAILED, {error}", file=sys.stderr)
    index.update(evidence="measured", verified=False, source="European Environment Agency (EEA), data reported by Romania",
                 source_url="https://eeadmz1-downloads-webapp.azurewebsites.net/", units=UNITS,
                 notes="Hourly means. Each time is the end of the hour, UTC.", last_attempt=iso(now),
                 ok=not errors, error="; ".join(errors) or None, rejected_rows=rejected)
    if len(errors) < len(POLLUTANTS):
        index["last_success"] = iso(now)
    if history:
        index["latest"] = save_history(folder / "history", history)
        index["newest_observation"] = iso(newest(history))
    write_json(path, index)
    print(f"{len(index.get('latest', {}))} stations, newest measurement {index.get('newest_observation')}, "
          f"{rejected} rejected rows")
    return not errors


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data" / "air")
    parser.add_argument("--force", action="store_true", help="collect even if the last attempt was under an hour ago")
    args = parser.parse_args()
    try:
        import pyarrow  # noqa: F401
    except ImportError:
        print("Measurements were not updated: this step needs the pyarrow package (pip install pyarrow)")
        return 0
    return 0 if run(args.data_dir, datetime.now(timezone.utc).replace(microsecond=0), force=args.force) else 1


if __name__ == "__main__":
    sys.exit(main())
