"""Tests for the modelled air near detections. All values are invented and never leave a temporary folder."""
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from pipeline import collect_smoke_air as smoke
from pipeline.open_meteo import ModelError

NOW = datetime(2026, 12, 22, 15, 0, tzinfo=timezone.utc)


def answers(points, first, last, same_cell=False):
    """7 hourly values for each point: 10 before, 99 at the detection, 20 after."""
    return [{"latitude": 0 if same_cell else i, "longitude": 0, "hourly_units": {"pm2_5": "μg/m³", "pm10": "μg/m³"},
             "hourly": {"time": [(a + timedelta(hours=h)).strftime("%Y-%m-%dT%H:%M") for h in range(7)],
                        "pm2_5": [10, 10, 10, 99, 20, 20, 20], "pm10": [10, None, 10, 99, 20, 20, 20]}}
            for i, a in enumerate(first)]


class SmokeAir(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        for name in ("fires", "weather", "air"):
            (self.root / name).mkdir()

    def store(self, **winds):
        features = [{"geometry": {"coordinates": [26.1, 44.3]}, "properties": {"id": k}} for k in winds]
        (self.root / "fires/2026-12.geojson").write_text(json.dumps({"features": features}))
        conditions = {k: {"hour": hour, "speed": speed, "from": 270} for k, (hour, speed) in winds.items()}
        (self.root / "weather/detections-2026-12.json").write_text(json.dumps({"conditions": conditions}))

    def run_with(self, fetch=answers):
        return smoke.run(self.root / "fires", self.root / "weather", self.root / "air", NOW, fetch)

    def air(self):
        return json.loads((self.root / "air/detections-2026-12.json").read_text())["air"]

    def test_means_exclude_the_hour_of_the_detection_and_incomplete_hours(self):
        self.store(a=("2026-12-22T10:00:00Z", 12))
        self.assertTrue(self.run_with())
        self.assertEqual(self.air()["a"]["inside"], {"pm25": [10, 20], "pm10": [None, 20]})

    def test_inside_is_downwind(self):
        asked = []
        self.store(a=("2026-12-22T10:00:00Z", 12))
        self.run_with(lambda points, first, last: asked.extend(points) or answers(points, first, last))
        self.assertGreater(asked[0][1], 26.1)  # wind from the west
        self.assertLess(asked[1][1], 26.1)

    def test_skips_calm_air_and_hours_that_have_not_passed(self):
        self.store(calm=("2026-12-22T10:00:00Z", 5), recent=("2026-12-22T13:00:00Z", 12), a=("2026-12-22T12:00:00Z", 12))
        self.run_with()
        self.assertEqual(list(self.air()), ["a"])

    def test_two_points_in_one_cell_are_not_compared(self):
        self.store(a=("2026-12-22T10:00:00Z", 12))
        self.run_with(lambda *args: answers(*args, same_cell=True))
        self.assertIsNone(self.air()["a"])

    def test_a_failure_keeps_what_is_stored(self):
        self.store(a=("2026-12-22T10:00:00Z", 12))
        self.run_with()
        self.store(a=("2026-12-22T10:00:00Z", 12), b=("2026-12-22T11:00:00Z", 12))

        def fails(*args):
            raise ModelError("HTTP 429")
        self.assertFalse(self.run_with(fails))
        self.assertEqual(list(self.air()), ["a"])


if __name__ == "__main__":
    unittest.main()
