"""Static JSON storage: one GeoJSON file per UTC month plus index.json."""
import json
import os
from pathlib import Path

ATTRIBUTION = ("NASA FIRMS. We acknowledge the use of data from NASA's Fire Information for "
               "Resource Management System (FIRMS), part of NASA's Earth Science Data and "
               "Information System (ESDIS).")
METADATA = {
    "dataset": "Satellite thermal anomalies in Romania",
    "evidence": "observed",
    "classification": "satellite_thermal_anomaly",
    "source": "NASA FIRMS",
    "source_url": "https://firms.modaps.eosdis.nasa.gov/",
    "attribution": ATTRIBUTION,
    "units": {"frp_mw": "MW", "brightness_k": "K", "scan_km": "km", "track_km": "km"},
    "notes": "Coordinates are pixel centres, not exact fire positions. A thermal anomaly "
             "does not identify what is burning.",
}


def write_json(path, value, compact=False):
    """Write through a temporary file, so a crash never leaves a half-written file."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    options = {"separators": (",", ":")} if compact else {"indent": 1}
    temporary.write_text(json.dumps(value, ensure_ascii=False, **options) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def merge_intervals(intervals):
    """Join overlapping [start, end] ISO timestamps."""
    merged = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged


def merge_detections(existing, new, satellites, start, end):
    """Combine stored detections with a fresh download covering [start, end].

    * The first retrieval time of a known detection is kept.
    * Real-time (RT/URT) records are provisional. Once a new download covers them
      they are dropped unless it still lists them.
    * Standard (SP) data replaces near real-time data of the same satellite and period.
    Near real-time detections are otherwise kept, even if a later file omits them.
    """
    fresh = {f["properties"]["id"]: f for f in new}
    standard = any(f["properties"]["processing"] == "SP" for f in new)
    result = {}
    for feature in existing:
        p = feature["properties"]
        if p["id"] in fresh:
            fresh[p["id"]]["properties"]["retrieved_at"] = p["retrieved_at"]
            continue
        covered = p["satellite"] in satellites and start <= p["acquired_at"] <= end
        if covered and (p["processing"] in ("RT", "URT") or (standard and p["processing"] != "SP")):
            continue
        result[p["id"]] = feature
    result.update(fresh)
    return sorted(result.values(), key=lambda f: (f["properties"]["acquired_at"], f["properties"]["id"]))


class FireStore:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.index_path = self.folder / "index.json"
        self.index = {"sources": {}}
        if self.index_path.exists():
            self.index = json.loads(self.index_path.read_text(encoding="utf-8"))
        self.features = []
        for path in sorted(self.folder.glob("[0-9]*-[0-9]*.geojson")):
            self.features += json.loads(path.read_text(encoding="utf-8"))["features"]

    def add(self, features, satellites, start, end):
        self.features = merge_detections(self.features, features, satellites, start, end)

    def source(self, name):
        return self.index["sources"].setdefault(name, {"coverage": [], "last_success": None})

    def save(self, generated_at):
        months = {}
        for feature in self.features:
            months.setdefault(feature["properties"]["acquired_at"][:7], []).append(feature)
        listing = []
        for month, features in sorted(months.items()):
            name = f"{month}.geojson"
            write_json(self.folder / name, {"type": "FeatureCollection", "metadata": METADATA,
                                            "features": features}, compact=True)
            listing.append({"month": month, "file": name, "count": len(features)})
        for path in self.folder.glob("[0-9]*-[0-9]*.geojson"):
            if path.stem not in months:
                path.unlink()
        self.index = {"generated_at": generated_at, **METADATA, "total": len(self.features),
                      "latest_detection": self.features[-1]["properties"]["acquired_at"]
                      if self.features else None,
                      "months": listing, "sources": self.index["sources"]}
        write_json(self.index_path, self.index)
