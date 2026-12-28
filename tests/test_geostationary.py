"""Meteosat collector tests. All rows here are invented and never leave a temporary folder."""
import gzip
import http.server
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

from pipeline import collect_geostationary as geo

ROOT = Path(__file__).resolve().parent.parent
NOW = datetime(2026, 12, 28, 10, 7, tzinfo=timezone.utc)
HEAD = "LATITUDE,LONGITUDE,FIRE_CONFIDENCE,FRP,ACQTIME,PIXEL_SIZE,FRP_UNCERTAINTY,ABS_LINE,ABS_SAMP\n"


def packed(*rows, head=HEAD):
    return gzip.compress((head + "".join(row + "\n" for row in rows)).encode())


def row(slot, lat=44.3, lon=26.12, confidence=0.8, frp=12.34):
    return f"{lat},{lon},{confidence},{frp},{slot:%Y%m%d%H%M}30,1.9,2.1,100,200"


def locate(lat, lon):
    return ("Ilfov", False) if lat < 46 else None


class Parsing(unittest.TestCase):
    def test_keeps_romania_only(self):
        found = geo.parse(packed(row(NOW), row(NOW, lat=47), row(NOW, lat=-10, lon=20)), NOW, locate)
        self.assertEqual(found, [{"lat": 44.3, "lon": 26.12, "confidence": 0.8, "frp": 12.3, "county": "Ilfov",
                                  "acquired_at": "2026-12-28T10:07:30Z", "near_border": False}])
        self.assertEqual(geo.parse(packed(), NOW, locate), [])

    def test_an_unknown_format_is_an_error_and_not_no_fires(self):
        html = gzip.compress(b"<html>Sign in</html>")
        old = row(NOW - timedelta(days=2))
        for payload in (b"<html>", html, packed(row(NOW))[:-20], packed("x,y,z,1,2"), packed(old),
                        packed(row(NOW, confidence=80)), packed(row(NOW, frp="nan")), packed(row(NOW, frp="inf"))):
            with self.assertRaises(geo.GeostationaryError):
                geo.parse(payload, NOW, locate)

    def test_a_bad_row_is_dropped(self):
        self.assertEqual(len(geo.parse(packed(row(NOW), row(NOW), "x,y,z,1,2"), NOW, locate)), 2)


class Collecting(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)
        self.asked, self.files = [], {}

    def run_at(self, now, failure=None, **options):
        self.asked.clear()

        def fetch(slot):
            self.asked.append(slot)
            if failure and slot >= failure:
                raise geo.GeostationaryError("LSA SAF answered HTTP 503")
            return self.files.get(slot)
        return geo.run(self.folder, fetch, locate, now, **options)

    def publish(self, *times, **values):
        for text in times:
            slot = datetime.fromisoformat(f"{text}:00+00:00")
            self.files[slot] = packed(row(slot, **values))

    def index(self):
        return json.loads((self.folder / "index.json").read_text())

    def spots(self, month="2026-12"):
        return json.loads((self.folder / f"{month}.json").read_text())["spots"]

    def test_joins_repeated_detections_and_reads_each_file_once(self):
        self.publish("2026-12-28T09:20", frp=10)
        self.publish("2026-12-28T09:30", frp=30, confidence=0.9)
        self.publish("2026-12-28T09:50", frp=20)
        self.assertTrue(self.run_at(NOW))
        self.assertEqual(self.asked[-1], datetime(2026, 12, 28, 9, 50, tzinfo=timezone.utc))
        self.assertLessEqual(len(self.asked), 144)
        self.assertTrue(self.run_at(NOW + timedelta(minutes=2)))
        self.assertNotIn(datetime(2026, 12, 28, 9, 50, tzinfo=timezone.utc), self.asked)
        (spot,) = self.spots()
        self.assertEqual((spot["first_at"], spot["last_at"], spot["observations"]),
                         ("2026-12-28T09:20:30Z", "2026-12-28T09:50:30Z", 3))
        self.assertEqual((spot["frp_max_mw"], spot["frp_last_mw"], spot["confidence_max"]), (30, 20, 0.9))

    def test_a_late_file_is_asked_for_again_and_joined(self):
        self.publish("2026-12-28T09:50", frp=20)
        self.run_at(NOW)
        self.publish("2026-12-28T09:40", frp=5)
        self.run_at(NOW + timedelta(minutes=30))
        self.assertLess(len(self.asked), 40)
        (spot,) = self.spots()
        self.assertEqual((spot["first_at"], spot["observations"], spot["frp_last_mw"]), ("2026-12-28T09:40:30Z", 2, 20))

    def test_a_pause_or_another_pixel_starts_a_new_spot(self):
        self.publish("2026-12-28T06:00", "2026-12-28T08:00")
        self.publish("2026-12-28T09:50", lat=44.4)
        self.run_at(NOW)
        self.assertEqual(len(self.spots()), 3)
        self.assertEqual(len({s["id"] for s in self.spots()}), 3)

    def test_a_row_given_twice_counts_once(self):
        slot = datetime(2026, 12, 28, 9, 50, tzinfo=timezone.utc)
        self.files[slot] = packed(row(slot), row(slot))
        self.run_at(NOW)
        self.assertEqual(self.spots()[0]["observations"], 1)

    def test_a_spot_continues_into_the_next_month(self):
        self.publish("2026-11-30T23:50", "2026-12-01T00:10")
        self.run_at(datetime(2026, 12, 1, 0, 10, tzinfo=timezone.utc))
        self.run_at(datetime(2026, 12, 1, 0, 40, tzinfo=timezone.utc))
        self.assertEqual(self.spots("2026-11")[0]["observations"], 2)
        self.assertEqual(self.index()["months"], ["2026-11"])

    def test_a_failure_keeps_what_was_read_and_the_next_run_continues(self):
        self.publish("2026-12-28T09:20", "2026-12-28T09:40")
        self.assertFalse(self.run_at(NOW, failure=datetime(2026, 12, 28, 9, 30, tzinfo=timezone.utc)))
        self.assertEqual(self.index()["error"], "LSA SAF answered HTTP 503")
        self.assertIsNone(self.index()["last_success"])
        self.assertEqual(self.spots()[0]["observations"], 1)
        self.assertTrue(self.run_at(NOW))
        self.assertEqual(self.spots()[0]["observations"], 2)

    def test_silence_is_reported(self):
        self.assertFalse(self.run_at(NOW))
        self.publish("2026-12-28T09:50")
        self.assertTrue(self.run_at(NOW))
        self.assertFalse(self.run_at(NOW + timedelta(hours=4)))
        self.assertIn("no file newer than 2026-12-28T09:50", self.index()["error"])

    def test_stops_when_time_runs_out(self):
        self.publish("2026-12-28T09:50")
        self.assertTrue(self.run_at(NOW, budget=-1))
        self.assertEqual(self.asked, [])


class Account(unittest.TestCase):
    def start(self, **account):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        env = {k: v for k, v in os.environ.items() if not k.startswith("LSASAF_")}
        result = subprocess.run([sys.executable, "-m", "pipeline.collect_geostationary", "--data-dir", folder.name],
                                cwd=ROOT, env={**env, **account}, capture_output=True, text=True, check=False)
        self.assertEqual(os.listdir(folder.name), [])
        return result

    def test_does_nothing_without_an_account(self):
        self.assertEqual(self.start().returncode, 0)
        self.assertEqual(self.start(LSASAF_USERNAME="", LSASAF_PASSWORD="").returncode, 0)  # as in GitHub Actions

    def test_half_an_account_is_an_error(self):
        result = self.start(LSASAF_USERNAME="someone")
        self.assertEqual(result.returncode, 1)
        self.assertIn("LSASAF_PASSWORD is missing", result.stderr)

    def test_signs_in_and_never_follows_a_redirect(self):
        seen = []

        class Server(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                seen.append((self.path, self.headers["Authorization"]))
                self.send_response(status)
                self.send_header("Location", "/elsewhere")
                self.end_headers()
                self.wfile.write(b"file")

            def log_message(self, *args):
                pass

        server = http.server.HTTPServer(("127.0.0.1", 0), Server)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        slot = datetime(2026, 12, 28, 9, 50, tzinfo=timezone.utc)
        with mock.patch.object(geo, "BASE", f"http://127.0.0.1:{server.server_port}"), \
                mock.patch.dict(os.environ, {"no_proxy": "127.0.0.1"}):
            fetch = geo.downloader("someone", "invented", attempts=1)
            status = 200
            self.assertEqual(fetch(slot), b"file")
            self.assertEqual(seen, [("/2026/12/28/LSA-509_MTG_MTFRPPIXEL-ListProduct_MTG-FD_202612280950.csv.gz",
                                     "Basic c29tZW9uZTppbnZlbnRlZA==")])
            status = 404
            self.assertIsNone(fetch(slot))
            for status in (401, 302, 503):
                before = len(seen)
                with self.assertRaises(geo.GeostationaryError) as raised:
                    fetch(slot)
                self.assertEqual(len(seen), before + 1)
                self.assertIn(str(status), str(raised.exception))
                self.assertNotIn("invented", str(raised.exception))


if __name__ == "__main__":
    unittest.main()
