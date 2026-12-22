"""Build the reference files in data/reference. Run once; rerun only to refresh them.

    python -m pipeline.build_reference --places path/to/cities.json

* counties.geojson: county boundaries from OpenStreetMap, through Nominatim (ODbL).
  One request per county, spaced to respect the Nominatim usage policy. If the
  service refuses a request, wait a few minutes and run the command again.
* places.json: Romanian settlements from GeoNames (CC BY 4.0), read from the npm
  package "cities.json" (run `npm pack cities.json` and unpack it).
"""
import argparse
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

from .firms import USER_AGENT
from .store import write_json

REFERENCE = Path(__file__).resolve().parent.parent / "data" / "reference"
COUNTIES = [
    "Alba", "Arad", "Argeș", "Bacău", "Bihor", "Bistrița-Năsăud", "Botoșani", "Brașov", "Brăila",
    "Buzău", "Caraș-Severin", "Călărași", "Cluj", "Constanța", "Covasna", "Dâmbovița", "Dolj",
    "Galați", "Giurgiu", "Gorj", "Harghita", "Hunedoara", "Ialomița", "Iași", "Ilfov", "Maramureș",
    "Mehedinți", "Mureș", "Neamț", "Olt", "Prahova", "Satu Mare", "Sălaj", "Sibiu", "Suceava",
    "Teleorman", "Timiș", "Tulcea", "Vaslui", "Vâlcea", "Vrancea", "București"]
# GeoNames first-level codes for Romania.
ADMIN1 = {
    "01": "Alba", "02": "Arad", "03": "Argeș", "04": "Bacău", "05": "Bihor", "06": "Bistrița-Năsăud",
    "07": "Botoșani", "08": "Brăila", "09": "Brașov", "10": "București", "11": "Buzău",
    "12": "Caraș-Severin", "13": "Cluj", "14": "Constanța", "15": "Covasna", "16": "Dâmbovița",
    "17": "Dolj", "18": "Galați", "19": "Gorj", "20": "Harghita", "21": "Hunedoara", "22": "Ialomița",
    "23": "Iași", "25": "Maramureș", "26": "Mehedinți", "27": "Mureș", "28": "Neamț", "29": "Olt",
    "30": "Prahova", "31": "Sălaj", "32": "Satu Mare", "33": "Sibiu", "34": "Suceava",
    "35": "Teleorman", "36": "Timiș", "37": "Tulcea", "38": "Vaslui", "39": "Vâlcea", "40": "Vrancea",
    "41": "Călărași", "42": "Giurgiu", "43": "Ilfov"}


# Misspelled in GeoNames.
CORRECTIONS = {"Onesti": "Onești",
               "Faraoaní": "Faraoani",
               "Pieleștí": "Pielești",
               "Plopii Slăvițeștí": "Plopii-Slăvitești",
               "Șeíca Mare": "Șeica Mare",
               "C.a. Rosetti": "C.A. Rosetti"}


def clean_name(name):
    """Correct Romanian spelling: comma-below letters instead of cedillas, plus known errors."""
    name = name.translate(str.maketrans("şţŞŢ", "șțȘȚ"))
    return CORRECTIONS.get(name, name)


def rounded(value):
    if isinstance(value, float):
        return round(value, 4)
    return [rounded(v) for v in value] if isinstance(value, list) else value


def fetch_county(name):
    query = {"q": name, "featureType": "state", "countrycodes": "ro", "format": "jsonv2", "polygon_geojson": 1,
             "polygon_threshold": 0.0005, "limit": 5}
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(query)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        results = json.load(response)
    for item in results:
        if item.get("osm_type") == "relation" and item["geojson"]["type"].endswith("Polygon"):
            return {"type": "Feature",
                    "properties": {"name": name, "osm_relation": item["osm_id"]},
                    "geometry": {"type": item["geojson"]["type"],
                                 "coordinates": rounded(item["geojson"]["coordinates"])}}
    raise RuntimeError(f"No boundary found for {name}")


def build_places(path):
    cities = json.loads(Path(path).read_text(encoding="utf-8"))
    places = [[clean_name(c["name"]),
               ADMIN1.get(c["admin1"], ""), round(float(c["lat"]), 4), round(float(c["lng"]), 4)]
              for c in cities if c["country"] == "RO"]
    write_json(REFERENCE / "places.json",
               {"source": "GeoNames", "license": "CC BY 4.0", "url": "https://www.geonames.org/",
                "fields": ["name", "county", "lat", "lon"], "places": sorted(places)}, compact=True)
    print(f"places.json: {len(places)} settlements")


def build_counties():
    """Resumable: finished counties are kept in a side file until all 42 are there."""
    partial = REFERENCE / "counties.partial.json"
    done = json.loads(partial.read_text(encoding="utf-8")) if partial.exists() else {}
    for name in COUNTIES:
        if name in done:
            continue
        done[name] = fetch_county(name)
        write_json(partial, done, compact=True)
        print(name, flush=True)
        time.sleep(8)
    write_json(REFERENCE / "counties.geojson",
               {"type": "FeatureCollection",
                "metadata": {"source": "OpenStreetMap contributors", "license": "ODbL 1.0",
                             "url": "https://www.openstreetmap.org/copyright"},
                "features": [done[name] for name in COUNTIES]}, compact=True)
    partial.unlink()
    print(f"counties.geojson: {len(done)} counties")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--places", help="path to cities.json")
    parser.add_argument("--counties", action="store_true", help="refresh the county boundaries")
    options = parser.parse_args()
    if options.places:
        build_places(options.places)
    if options.counties:
        build_counties()
