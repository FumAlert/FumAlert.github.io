"""Wind collector tests. All values here are invented and never leave a temporary folder."""
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from pipeline import collect_weather as weather
from pipeline.open_meteo import ModelError

NOW = datetime(2026, 12, 22, 8, 40, tzinfo=timezone.utc)


class Somewhere:
    def locate(self, lat, lon):
        return ("Ilfov", False) if lat == 44.4 and lon < 21 else None


def answers(points, first, last, **changes):
    """Imitates the API: hourly values from `first` to `last` for each point."""
    first, last = (h * len(points) if len(h) == 1 else h for h in (first, last))
    result = []
    for a, b in zip(first, last):
        times = [a + timedelta(hours=h) for h in range(int((b - a).total_seconds() // 3600) + 1)]
        values = {"speed": 12.4, "from": 200, "gust": 21, "temperature": -3.2, "humidity": 80, **changes}
        result.append({"hourly_units": {v[0]: v[1] for v in weather.VARIABLES.values()},
                       "hourly": {"time": [t.strftime("%Y-%m-%dT%H:%M") for t in times],
                                  **{v[0]: [values[k]] * len(times) for k, v in weather.VARIABLES.items()}}})
    return result


def fails(points, first, last):
    raise ModelError("Open-Meteo answered HTTP 429")


class Weather(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.fires, self.folder = Path(temporary.name) / "fires", Path(temporary.name) / "weather"
        self.fires.mkdir()
        self.folder.mkdir()

    def store(self, **detections):
        features = [{"geometry": {"coordinates": [26.1, 44.3]}, "properties": {"id": k, "acquired_at": v}}
                    for k, v in detections.items()]
        (self.fires / "2026-12.geojson").write_text(json.dumps({"features": features}))

    def conditions(self):
        return json.loads((self.folder / "detections-2026-12.json").read_text())["conditions"]

    def test_each_detection_gets_the_nearest_hour_once(self):
        calls = []

        def fetch(points, first, last):
            calls.append((points, first))
            return answers(points, first, last)
        self.store(a="2026-12-22T00:49:00Z", b="2026-12-21T11:10:00Z")
        self.assertTrue(weather.collect_detections(self.fires, self.folder, NOW, fetch))
        self.assertEqual(self.conditions()["a"], {"hour": "2026-12-22T01:00:00Z", "speed": 12, "from": 200,
                                                  "gust": 21, "temperature": -3, "humidity": 80})
        self.assertEqual(self.conditions()["b"]["hour"], "2026-12-21T11:00:00Z")
        self.assertEqual(calls[0][0], [(44.3, 26.1)] * 2)  # latitude first
        weather.collect_detections(self.fires, self.folder, NOW, fetch)
        self.assertEqual(len(calls), 1)

    def test_withdrawn_old_and_unknown(self):
        self.store(a="2026-12-22T00:49:00Z")
        weather.collect_detections(self.fires, self.folder, NOW, answers)
        self.store(b="2026-12-22T00:49:00Z")
        self.assertFalse(weather.collect_detections(self.fires, self.folder, NOW, fails))
        self.assertEqual(self.conditions(), {})
        weather.collect_detections(self.fires, self.folder, NOW, lambda *a: answers(*a, speed=None))
        self.assertEqual(self.conditions(), {})  # a missing value is not stored as wind
        self.assertTrue(weather.collect_detections(self.fires, self.folder, NOW + timedelta(days=100), fails))

    def test_grid_keeps_the_last_values_after_a_failure(self):
        self.assertTrue(weather.run(self.folder, self.fires, Somewhere(), NOW, answers))
        stored = json.loads((self.folder / "wind.json").read_text())
        self.assertEqual(stored["evidence"], "modelled")
        self.assertEqual((len(stored["hours"]), stored["hours"][24]), (49, "2026-12-22T08:00:00Z"))
        self.assertEqual(stored["values"]["from"][0][24], 200)
        self.assertTrue(weather.run(self.folder, self.fires, Somewhere(), NOW + timedelta(hours=2), fails))  # not due
        self.assertFalse(weather.run(self.folder, self.fires, Somewhere(), NOW + timedelta(hours=4), fails))
        after = json.loads((self.folder / "wind.json").read_text())
        self.assertEqual((after["values"], after["ok"]), (stored["values"], False))

    def test_changed_answers_are_refused(self):
        hours = [NOW.replace(minute=0)]
        good = answers([(44.3, 26.1)], hours, hours)
        wrong = json.loads(json.dumps(good))
        wrong[0]["hourly_units"]["wind_speed_10m"] = "m/s"
        for bad in ([], wrong, [{"hourly": {}}], answers([(44.3, 26.1)], hours, hours, speed=-5)):
            with self.assertRaises(ModelError):
                weather.build([(44.3, 26.1)], bad, hours)


if __name__ == "__main__":
    unittest.main()
