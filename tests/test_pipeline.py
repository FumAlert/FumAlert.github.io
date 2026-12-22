"""Pipeline tests. All detections here are invented and never leave a temporary folder."""
import json
import tempfile
import unittest
from datetime import date, datetime, timezone
from pathlib import Path

from pipeline import collect_fires, firms
from pipeline.geo import CountyLocator, haversine_km, point_in_geometry
from pipeline.store import merge_detections, merge_intervals

NOW = datetime(2026, 12, 22, 8, 0, tzinfo=timezone.utc)


def square(name, west, south, east, north, hole=None):
    rings = [[[west, south], [east, south], [east, north], [west, north], [west, south]]]
    if hole:
        w, s, e, n = hole
        rings.append([[w, s], [e, s], [e, n], [w, n], [w, s]])
    return {"type": "Feature", "properties": {"name": name},
            "geometry": {"type": "Polygon", "coordinates": rings}}


COUNTIES = {"features": [square("Ilfov", 25.8, 44.2, 26.4, 44.8, hole=(26.0, 44.35, 26.2, 44.5)),
                         square("București", 26.0, 44.35, 26.2, 44.5)]}
LOCATOR = CountyLocator(COUNTIES)
VIIRS = "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight\n"
MODIS = "latitude,longitude,brightness,scan,track,acq_date,acq_time,satellite,confidence,version,bright_t31,frp,daynight\n"


def viirs(lat=44.3005, lon=26.1213, day="2026-12-21", time="34", sat="N20", conf="nominal",
          version="2.0NRT", frp="2.41"):
    return f"{lat},{lon},331.2,0.39,0.36,{day},{time},{sat},{conf},{version},280.1,{frp},N\n"


def parse(rows, header=VIIRS, sensor="VIIRS"):
    return firms.parse_csv(header + rows, sensor, LOCATOR, NOW)[:2]


class Parsing(unittest.TestCase):
    def test_viirs_row(self):
        (feature,), rejected = parse(viirs())
        p = feature["properties"]
        self.assertEqual(rejected, 0)
        self.assertEqual(feature["geometry"]["coordinates"], [26.1213, 44.3005])
        self.assertEqual(p["acquired_at"], "2026-12-21T00:34:00Z")
        self.assertEqual((p["satellite"], p["confidence"], p["frp_mw"], p["daynight"], p["processing"]),
                         ("NOAA-20", "nominal", 2.41, "night", "NRT"))
        self.assertEqual((p["county"], p["near_border"]), ("Ilfov", False))

    def test_modis_confidence_classes(self):
        rows = "".join(f"44.3,26.{i}1,310,1,1,2026-12-21,1105,Aqua,{c},6.1NRT,290,9.1,D\n"
                       for i, c in enumerate((12, 30, 80)))
        features, _ = parse(rows, MODIS, "MODIS")
        self.assertEqual([f["properties"]["confidence"] for f in features], ["low", "nominal", "high"])
        self.assertEqual(features[2]["properties"]["confidence_pct"], 80)

    def test_missing_frp_stays_missing(self):
        for value in ("", "nan", "-1", "n/a"):
            (feature,), _ = parse(viirs(frp=value))
            self.assertIsNone(feature["properties"]["frp_mw"])

    def test_bad_rows_are_rejected(self):
        rows = (viirs(lat="") + viirs(lat=200) + viirs(time="2561") + viirs(time="") + viirs(day="soon")
                + viirs(sat="??") + viirs(day="2026-12-25"))
        features, rejected = parse(rows)
        self.assertEqual((features, rejected), ([], 7))

    def test_duplicates_collapse(self):
        self.assertEqual(len(parse(viirs() + viirs())[0]), 1)

    def test_error_text_is_not_treated_as_an_empty_result(self):
        for text in ("Invalid MAP_KEY.", "", "<html>maintenance</html>"):
            with self.assertRaises(firms.FirmsError):
                firms.parse_csv(text, "VIIRS", LOCATOR, NOW)

    def test_newest_observation_counts_rows_outside_romania(self):
        text = VIIRS + viirs() + viirs(lat=52.5, lon=13.4, day="2026-12-22", time="0310")
        self.assertEqual(firms.parse_csv(text, "VIIRS", LOCATOR, NOW)[2], "2026-12-22T03:10:00Z")

    def test_header_only_is_a_valid_empty_result(self):
        self.assertEqual(parse(""), ([], 0))


class Geography(unittest.TestCase):
    def test_hole_belongs_to_the_inner_county(self):
        self.assertEqual(LOCATOR.locate(44.43, 26.10), ("București", False))
        self.assertFalse(point_in_geometry(44.43, 26.10, COUNTIES["features"][0]["geometry"]))

    def test_border_tolerance(self):
        self.assertEqual(LOCATOR.locate(44.195, 26.1), ("Ilfov", True))   # about 0.55 km outside
        self.assertIsNone(LOCATOR.locate(44.18, 26.1))                    # about 2.2 km outside

    def test_foreign_detections_are_dropped(self):
        self.assertEqual(parse(viirs(lat=43.7, lon=25.0) + viirs(lat=52.5, lon=13.4))[0], [])

    def test_distance(self):
        self.assertAlmostEqual(haversine_km(44.4268, 26.1025, 45.6427, 25.5887), 141.2, delta=1.5)

    def test_real_counties(self):
        path = Path(__file__).parent.parent / "data/reference/counties.geojson"
        locator = CountyLocator(json.loads(path.read_text(encoding="utf-8")))
        self.assertEqual(len(locator.items), 42)
        for county, lat, lon in (("Ilfov", 44.3005, 26.1213), ("Ilfov", 44.2606, 26.1697),
                                 ("Ilfov", 44.55, 26.07), ("București", 44.43, 26.10),
                                 ("Cluj", 46.77, 23.59), ("Constanța", 44.18, 28.63)):
            self.assertEqual(locator.locate(lat, lon), (county, False))
        for lat, lon in ((43.85, 25.97), (47.50, 19.04), (47.01, 28.86)):  # Ruse, Budapest, Chișinău
            self.assertIsNone(locator.locate(lat, lon))


class Merging(unittest.TestCase):
    WINDOW = ({"NOAA-20"}, "2026-12-20T00:00:00Z", "2026-12-22T08:00:00Z")

    def test_first_retrieval_time_is_kept(self):
        old, new = parse(viirs())[0], parse(viirs())[0]
        old[0]["properties"]["retrieved_at"] = "2026-12-21T03:00:00Z"
        merged = merge_detections(old, new, *self.WINDOW)
        self.assertEqual([f["properties"]["retrieved_at"] for f in merged], ["2026-12-21T03:00:00Z"])

    def test_nrt_survives_an_empty_download_but_rt_does_not(self):
        old = parse(viirs() + viirs(lat=44.31, version="2.0RT"))[0]
        merged = merge_detections(old, [], *self.WINDOW)
        self.assertEqual([f["properties"]["processing"] for f in merged], ["NRT"])

    def test_standard_data_replaces_nrt_of_the_same_satellite(self):
        old = parse(viirs() + viirs(sat="N21"))[0]
        new = parse(viirs(lat=44.3006, version="2"))[0]
        merged = merge_detections(old, new, *self.WINDOW)
        self.assertEqual(sorted((f["properties"]["satellite"], f["properties"]["processing"])
                                for f in merged), [("NOAA-20", "SP"), ("NOAA-21", "NRT")])

    def test_intervals(self):
        self.assertEqual(merge_intervals([["c", "d"], ["a", "b"], ["b", "bb"]]), [["a", "bb"], ["c", "d"]])


class Collection(unittest.TestCase):
    def test_request_plan_prefers_standard_data_and_respects_limits(self):
        availability = {"VIIRS_NOAA20_SP": (date(2018, 4, 1), date(2026, 8, 6)),
                        "VIIRS_NOAA20_NRT": (date(2026, 8, 1), date(2026, 12, 22))}
        plan = collect_fires.plan_requests("VIIRS_NOAA20", date(2026, 8, 1), date(2026, 8, 12), availability)
        self.assertEqual(plan, [("VIIRS_NOAA20_SP", date(2026, 8, 1), 5), ("VIIRS_NOAA20_SP", date(2026, 8, 6), 1),
                                ("VIIRS_NOAA20_NRT", date(2026, 8, 7), 5), ("VIIRS_NOAA20_NRT", date(2026, 8, 12), 1)])

    def test_retired_satellite_is_not_queried_after_its_last_day(self):
        availability = {"VIIRS_SNPP_NRT": (date(2026, 6, 1), date(2026, 12, 22))}
        self.assertEqual(collect_fires.plan_requests("VIIRS_SNPP", date(2026, 11, 10), date(2026, 11, 12),
                                                     availability), [])

    def test_one_failing_source_does_not_stop_the_others(self):
        def fetch(url):
            if "noaa-21" in url:
                raise firms.FirmsError("FIRMS answered HTTP 503")
            return MODIS if "modis" in url else VIIRS + viirs()

        with tempfile.TemporaryDirectory() as folder:
            self.assertEqual(collect_fires.run(folder, LOCATOR, NOW, fetch=fetch), 1)
            index = json.loads((Path(folder) / "index.json").read_text())
            self.assertEqual(index["total"], 1)
            self.assertFalse(index["sources"]["VIIRS_NOAA21"]["ok"])
            self.assertTrue(index["sources"]["MODIS"]["ok"])
            self.assertEqual(index["months"], [{"month": "2026-12", "file": "2026-12.geojson", "count": 1}])

            def offline(url):
                raise firms.FirmsError("FIRMS could not be reached")
            collect_fires.run(folder, LOCATOR, NOW, fetch=offline)
            index = json.loads((Path(folder) / "index.json").read_text())
            self.assertEqual(index["total"], 1)  # an outage never deletes data
            self.assertEqual(index["sources"]["MODIS"]["last_success"], "2026-12-22T08:00:00Z")

    def test_the_key_never_reaches_stored_files(self):
        def fetch(url):
            self.assertIn("SECRETKEY", url)
            if "data_availability" in url:
                return "data_id,min_date,max_date\nVIIRS_NOAA20_NRT,2026-08-01,2026-12-22\n"
            return VIIRS + viirs()

        with tempfile.TemporaryDirectory() as folder:
            collect_fires.run(folder, LOCATOR, NOW, key="SECRETKEY", fetch=fetch)
            for path in Path(folder).iterdir():
                self.assertNotIn("SECRETKEY", path.read_text())


if __name__ == "__main__":
    unittest.main()
