"""Air quality collector tests. All values here are invented and never leave a temporary folder."""
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from pipeline import collect_measurements as measured
from pipeline import collect_model as model

NOW = datetime(2026, 12, 22, 8, 30, tzinfo=timezone.utc)


def row(**changes):
    return {"Samplingpoint": "RO/SPO-RO0246A_06001_101", "Pollutant": 6001, "End": datetime(2026, 12, 22, 9, 0),
            "Value": 12.34, "Unit": "ug.m-3", "AggType": "hour", "Validity": 1, **changes}


class Measurements(unittest.TestCase):
    def folder(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        return Path(folder.name)

    def test_time_is_converted_to_utc(self):
        rows, rejected = measured.parse_rows([row()], NOW)
        self.assertEqual(rows, {"RO0246A": {"pm25": {datetime(2026, 12, 22, 8, 0, tzinfo=timezone.utc): 12.3}}})
        self.assertEqual(rejected, 0)

    def test_bad_rows_are_rejected(self):
        bad = [row(Validity=-1), row(Value=-9900), row(Value=None), row(Unit="mg.m-3"), row(Pollutant=9),
               row(AggType="day"), row(End=datetime(2026, 12, 23, 9, 0)), row(End=None), {}]
        self.assertEqual(measured.parse_rows(bad, NOW), ({}, len(bad)))

    def test_run_keeps_old_data_when_the_feed_is_empty_or_fails(self):
        folder = self.folder()

        def first(notation, start, end):
            return [row(), row(End=datetime(2026, 12, 22, 7, 0), Value=5)] if notation == "PM2.5" else []

        def fails(notation, start, end):
            raise measured.AirError("The EEA answered HTTP 503")

        self.assertTrue(measured.run(folder, NOW, first))
        history = json.loads((folder / "history" / "RO0246A.json").read_text())
        self.assertEqual(history["values"]["pm25"][-3:], [5, None, 12.3])
        self.assertEqual(len(history["values"]["pm25"]), 30 * 24)
        self.assertTrue(measured.run(folder, NOW + timedelta(days=20), lambda *a: []))
        self.assertFalse(measured.run(folder, NOW + timedelta(days=21), fails))
        index = json.loads((folder / "stations.json").read_text())
        self.assertEqual(index["latest"]["RO0246A"]["pm25"], [12.3, "2026-12-22T08:00:00Z"])
        self.assertEqual(index["newest_observation"], "2026-12-22T08:00:00Z")
        self.assertFalse(index["ok"])
        self.assertIn("HTTP 503", index["error"])
        self.assertEqual(index["evidence"], "measured")

    def test_no_request_within_the_hour(self):
        folder, calls = self.folder(), []
        for minutes in (0, 15, 60):
            measured.run(folder, NOW + timedelta(minutes=minutes), lambda *a: calls.append(a) or [])
        self.assertEqual(len(calls), 2 * len(measured.POLLUTANTS))


class Everywhere:
    def locate(self, lat, lon):
        return ("Ilfov", False) if lat == 44.2 and lon < 21 else None


def answer(value=10.04, unit="μg/m³"):
    start = datetime(2026, 12, 21)
    times = [(start + timedelta(hours=h)).strftime("%Y-%m-%dT%H:%M") for h in range(96)]
    return {"hourly_units": {v: unit for v in model.VARIABLES.values()},
            "hourly": {"time": times, **{v: [value] * 96 for v in model.VARIABLES.values()}}}


class Model(unittest.TestCase):
    def test_hours_units_and_label(self):
        with tempfile.TemporaryDirectory() as folder:
            self.assertTrue(model.run(folder, Everywhere(), NOW, lambda points: [answer(250) for _ in points]))
            stored = json.loads((Path(folder) / "model.json").read_text())
            self.assertEqual(stored["evidence"], "modelled")
            self.assertEqual(stored["hours"][24], "2026-12-22T08:00:00Z")
            self.assertEqual(stored["values"]["co"][0][24], 0.25)  # mg/m³
            self.assertEqual(len(stored["points"]), len(stored["values"]["pm25"]))

            def fails(points):
                raise model.ModelError("Open-Meteo answered HTTP 429")
            self.assertTrue(model.run(folder, Everywhere(), NOW + timedelta(hours=5), fails))  # not due yet
            self.assertFalse(model.run(folder, Everywhere(), NOW + timedelta(hours=7), fails))
            after = json.loads((Path(folder) / "model.json").read_text())
            self.assertEqual(after["values"], stored["values"])
            self.assertEqual(after["last_success"], stored["last_success"])
            self.assertFalse(after["ok"])

    def test_changed_answers_are_refused(self):
        for bad in ([], [answer(unit="ppb")], [{"hourly": {}}], [answer(None)], [answer(-5)]):
            with self.assertRaises(model.ModelError):
                model.build([(44.2, 26.1)], bad, NOW)


if __name__ == "__main__":
    unittest.main()
