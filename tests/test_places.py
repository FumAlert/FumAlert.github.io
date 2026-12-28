"""Locality collector tests. All detections here are invented and never leave a temporary folder."""
import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from pipeline import collect_places as places

NOW = datetime(2026, 12, 22, 8, 0, tzinfo=timezone.utc)
VILLAGE = {"addresstype": "village", "name": "Chișcădaga", "lat": "45.9565", "lon": "22.8793",
           "display_name": "Chișcădaga, Șoimuș, Hunedoara, 337457, România",
           "address": {"county": "Hunedoara", "country_code": "ro"}}


class Places(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.fires, self.folder = Path(temporary.name) / "fires", Path(temporary.name) / "places"
        self.fires.mkdir()
        self.asked = []

    def run_with(self, answer=VILLAGE, **detections):
        features = [{"geometry": {"coordinates": [22.9, 45.9]}, "properties": {"id": k, "acquired_at": v}}
                    for k, v in detections.items()]
        (self.fires / "2026-12.geojson").write_text(json.dumps({"features": features}))

        def fetch(lat, lon):
            self.asked.append((lat, lon))
            if isinstance(answer, Exception):
                raise answer
            return answer
        return places.run(self.fires, self.folder, fetch, pause=0, now=NOW)

    def stored(self):
        return json.loads((self.folder / "2026-12.json").read_text())["places"]

    def test_reads_the_locality_and_its_commune(self):
        self.assertEqual(places.read(VILLAGE), {"name": "Chișcădaga", "commune": "Șoimuș", "county": "Hunedoara",
                                                "lat": 45.9565, "lon": 22.8793})
        town = {**VILLAGE, "addresstype": "town", "name": "Fieni", "display_name": "Fieni, Dâmbovița, 135100, România",
                "address": {"county": "Dâmbovița", "country_code": "ro"}}
        self.assertIsNone(places.read(town)["commune"])

    def test_ignores_what_is_not_a_locality_in_romania(self):
        self.assertIsNone(places.read({"error": "Unable to geocode"}))
        self.assertIsNone(places.read({**VILLAGE, "addresstype": "county"}))
        self.assertIsNone(places.read({**VILLAGE, "address": {"country_code": "bg"}}))
        with self.assertRaises(places.PlaceError):
            places.read({"addresstype": "village", "name": "X"})

    def test_asks_once_and_only_for_the_last_week(self):
        recent = {"a": "2026-12-21T10:00:00Z", "old": "2026-12-01T10:00:00Z"}
        self.assertTrue(self.run_with(**recent))
        self.assertEqual(list(self.stored()), ["a"])
        self.run_with(**recent)
        self.assertEqual(len(self.asked), 1)

    def test_a_failure_keeps_the_stored_localities(self):
        self.run_with(a="2026-12-21T10:00:00Z")
        self.assertFalse(self.run_with(places.PlaceError("HTTP 629"), a="2026-12-21T10:00:00Z", b="2026-12-21T11:00:00Z"))
        self.assertEqual(list(self.stored()), ["a"])


if __name__ == "__main__":
    unittest.main()
