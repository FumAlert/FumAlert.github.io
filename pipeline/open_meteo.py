"""What the Open-Meteo collectors share: requests, the map grid, hours and stored state."""
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from .collect_fires import iso
from .firms import USER_AGENT
from .store import write_json


class ModelError(RuntimeError):
    """A readable failure."""


def grid(locator, step):
    """Points inside Romania, `step` = (latitude, longitude) degrees apart."""
    points = []
    for i in range(round(5 / step[0])):
        for j in range(round(9.9 / step[1])):
            lat, lon = round(43.6 + i * step[0], 1), round(20.2 + j * step[1], 1)
            place = locator.locate(lat, lon)
            if place and not place[1]:
                points.append((lat, lon))
    return points


def download(api, points, timeout=60, **parameters):
    """Return one answer per (latitude, longitude) point. Each point counts as a call."""
    query = urllib.parse.urlencode({"latitude": ",".join(str(p[0]) for p in points),
                                    "longitude": ",".join(str(p[1]) for p in points),
                                    "timezone": "UTC", **parameters}, safe=",:")
    request = urllib.request.Request(f"{api}?{query}", headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            answer = json.loads(response.read())
    except urllib.error.HTTPError as error:
        raise ModelError(f"Open-Meteo answered HTTP {error.code}") from None
    except (OSError, ValueError) as error:
        raise ModelError(f"Open-Meteo could not be read ({type(error).__name__})") from None
    return answer if isinstance(answer, list) else [answer]


def read_hours(answer, units, hours):
    """{variable: [value or None for each hour]}. `units` maps each variable to its expected unit."""
    try:
        hourly = answer["hourly"]
        position = {datetime.fromisoformat(t).replace(tzinfo=timezone.utc): i for i, t in enumerate(hourly["time"])}
        if any(answer["hourly_units"][v].replace("µ", "μ") != unit for v, unit in units.items()):
            raise ModelError("Open-Meteo changed its units")
        return {v: [hourly[v][position[h]] if h in position else None for h in hours] for v in units}
    except (KeyError, IndexError, TypeError, ValueError, AttributeError) as error:
        raise ModelError(f"Open-Meteo changed its format ({type(error).__name__})") from None


def hours_around(now, span):
    """Full hours from `span` hours before now to `span` hours after."""
    this_hour = now.replace(minute=0, second=0, microsecond=0)
    return [this_hour + timedelta(hours=h) for h in range(-span, span + 1)]


def refresh(path, now, every, retry, header, collect, force=False):
    """Replace the snapshot at `path` when one is due. A failure keeps the stored values."""
    stored = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    age = {k: now - datetime.fromisoformat(stored[k]) for k in ("last_success", "last_attempt") if stored.get(k)}
    if not force and (age.get("last_success", every) < every or age.get("last_attempt", retry) < retry):
        print(f"{path.name} is up to date")
        return True
    error = None
    try:
        stored.update(collect(), last_success=iso(now))
        print(f"{path.name}: {len(stored['points'])} model points")
    except ModelError as failure:
        error = str(failure)
        print(f"{path.name}: FAILED, {error}", file=sys.stderr)
    kept = {k: stored[k] for k in ("last_success", "hours", "points", "values") if k in stored}
    write_json(path, {**header, **kept, "last_attempt": iso(now), "ok": error is None, "error": error}, compact=True)
    return error is None
