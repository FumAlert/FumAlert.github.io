"""Tests for the data branch and the freshness check, in a temporary git repository."""
import os
import shutil
import subprocess
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from pipeline.check_fresh import is_fresh

SCRIPT = Path(__file__).resolve().parent.parent / "pipeline" / "data_branch.sh"
NOW = datetime(2026, 12, 22, 8, 0, tzinfo=timezone.utc)


@unittest.skipUnless(shutil.which("git") and shutil.which("bash"), "needs git and bash")
class DataBranch(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.top = Path(folder.name)
        self.env = {**os.environ, "GIT_CONFIG_GLOBAL": os.devnull}
        self.remote = self.top / "remote.git"
        self.git("init", "-q", "--bare", str(self.remote), cwd=self.top)
        self.work = self.top / "work"
        (self.work / "pipeline").mkdir(parents=True)
        shutil.copy(SCRIPT, self.work / "pipeline")
        self.fires = self.work / "data" / "fires"
        self.write("from main")
        self.git("init", "-q", "-b", "main")
        self.git("add", ".")
        self.git("-c", "user.name=t", "-c", "user.email=t@example.org", "commit", "-qm", "start")
        self.git("remote", "add", "origin", str(self.remote))
        self.git("push", "-q", "origin", "main")

    def write(self, text):
        self.fires.mkdir(parents=True, exist_ok=True)
        (self.fires / "index.json").write_text(text)

    def git(self, *args, cwd=None):
        return subprocess.run(["git", *args], cwd=cwd or self.work, env=self.env, check=True,
                              capture_output=True, text=True).stdout.strip()

    def script(self, action):
        return subprocess.run(["bash", "pipeline/data_branch.sh", action], cwd=self.work, env=self.env,
                              capture_output=True, text=True)

    def test_first_run_keeps_the_data_on_main(self):
        self.assertEqual(self.script("restore").returncode, 0)
        self.assertEqual((self.fires / "index.json").read_text(), "from main")

    def test_saved_data_comes_back_and_main_is_untouched(self):
        for text in ("first", "second"):
            self.write(text)
            result = self.script("save")
            self.assertEqual(result.returncode, 0, result.stderr)
        self.write("from main")
        (self.fires / "2020-01.geojson").write_text("only on main")
        self.assertEqual(self.script("restore").returncode, 0)
        self.assertEqual((self.fires / "index.json").read_text(), "second")
        self.assertFalse((self.fires / "2020-01.geojson").exists())
        self.assertEqual(self.git("rev-list", "--count", "fire-data", cwd=self.remote), "1")
        self.assertEqual(self.git("rev-list", "--count", "main", cwd=self.remote), "1")
        self.assertEqual(self.git("ls-tree", "-r", "--name-only", "fire-data", cwd=self.remote),
                         "data/fires/index.json")

    def test_air_data_is_saved_and_survives_a_branch_without_it(self):
        air = self.work / "data" / "air" / "history"
        self.assertEqual(self.script("save").returncode, 0)  # an older branch: fires only
        air.mkdir(parents=True)
        (air / "RO1.json").write_text("from main")
        self.assertEqual(self.script("restore").returncode, 0)
        self.assertEqual((air / "RO1.json").read_text(), "from main")
        self.assertEqual(self.script("save").returncode, 0)
        (air / "RO1.json").write_text("changed")
        self.assertEqual(self.script("restore").returncode, 0)
        self.assertEqual((air / "RO1.json").read_text(), "from main")

    def test_unreachable_remote_stops_the_run(self):
        self.git("remote", "set-url", "origin", str(self.top / "missing.git"))
        for action in ("restore", "save"):
            self.assertNotEqual(self.script(action).returncode, 0)
        self.assertEqual((self.fires / "index.json").read_text(), "from main")


class Freshness(unittest.TestCase):
    def test_one_recent_source_is_enough(self):
        index = {"sources": {"A": {"last_success": "2026-12-20T08:00:00Z"},
                             "B": {"last_success": "2026-12-22T07:00:00Z"}}}
        self.assertTrue(is_fresh(index, NOW))

    def test_old_or_missing_data_is_reported(self):
        self.assertFalse(is_fresh({"sources": {"A": {"last_success": "2026-12-20T08:00:00Z"}}}, NOW))
        self.assertFalse(is_fresh({"sources": {"A": {"last_success": None}}}, NOW))


if __name__ == "__main__":
    unittest.main()
