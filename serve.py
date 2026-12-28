"""Run FumAlert on this computer: python3 serve.py

Opens the site in your browser and collects new data every 15 minutes while it runs. Stop it with Ctrl+C.
"""
import argparse
import json
import subprocess
import sys
import threading
import webbrowser
from datetime import datetime, timedelta, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
INTERVAL = timedelta(minutes=15)
# The other collectors decide themselves whether new data is due.
COLLECTORS = ("collect_fires", "collect_measurements", "collect_model", "collect_weather", "collect_smoke_air", "collect_places",
              "collect_geostationary")


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")  # always show the current files
        super().end_headers()

    def log_message(self, *args):
        pass


def wait_seconds(now):
    """Seconds until the next collection is due."""
    try:
        index = json.loads((ROOT / "data/fires/index.json").read_text(encoding="utf-8"))
        due = datetime.fromisoformat(index["generated_at"]) + INTERVAL
    except (OSError, ValueError, KeyError):
        return 0
    return min(max(0, (due - now).total_seconds()), INTERVAL.total_seconds())


def keep_collecting(stop):
    while not stop.wait(wait_seconds(datetime.now(timezone.utc))):
        print(f"{datetime.now():%H:%M} Collecting data", flush=True)
        before = wait_seconds(datetime.now(timezone.utc))
        for name in COLLECTORS:
            subprocess.run([sys.executable, "-m", f"pipeline.{name}"], cwd=ROOT, check=False)
        # Without a new file (a crash, a full disk) the wait above would be zero.
        if wait_seconds(datetime.now(timezone.utc)) <= before and stop.wait(INTERVAL.total_seconds()):
            return


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--no-browser", action="store_true", help="do not open the browser")
    parser.add_argument("--no-collect", action="store_true", help="only show the data already stored")
    args = parser.parse_args()
    handler = partial(Handler, directory=str(ROOT))
    for port in range(args.port, args.port + 10):
        try:
            server = ThreadingHTTPServer(("127.0.0.1", port), handler)
            break
        except OSError:
            continue
    else:
        sys.exit(f"Ports {args.port} to {args.port + 9} are all in use. Try --port with another number.")
    url = f"http://localhost:{port}/"
    print(f"FumAlert is running at {url}\nStop it with Ctrl+C.", flush=True)
    stop = threading.Event()
    if not args.no_collect:
        threading.Thread(target=keep_collecting, args=(stop,), daemon=True).start()
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        stop.set()


if __name__ == "__main__":
    main()
