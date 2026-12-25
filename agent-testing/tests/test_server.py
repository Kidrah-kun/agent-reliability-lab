from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from reliability.server import Lab, DEFAULTS


class WorkspaceTests(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "runs.sqlite"
        self.lab = Lab(self.path, ["examples.pilot_agent:build", "reliability.checks:stall",
                                   "reliability.checks:crash"], ["local:test"])
        self.addCleanup(self.lab.close)

    def test_registry(self):
        for name, target in [(" ", DEFAULTS[0]), ("A", "unknown:method"), ("A", None)]:
            with self.assertRaises(ValueError):
                self.lab.register(name, target)
        self.lab.register("v1", DEFAULTS[0])
        with self.assertRaises(ValueError):
            self.lab.register("V1", DEFAULTS[1])
        for repeats in (0, 6, True, 2.5, None):
            with self.assertRaises(ValueError):
                self.lab.start(1, repeats)
        with self.assertRaises(RuntimeError):
            Lab(self.path)

    def test_completed_persistence(self):
        agent = self.lab.register("v1", "examples.pilot_agent:build")
        rid = self.lab.start(agent, 2)
        self.lab.worker.join(15)
        rows = self.lab.detail(rid)
        self.assertEqual(len(rows), 24)
        self.assertEqual({r["seed"] for r in rows}, {1000, 1001})
        self.lab.close()
        with closing(Lab(self.path)) as other:
            self.assertEqual(other.index()["runs"][0]["passed"], 24)
            self.assertEqual(other.detail(rid), rows)
            with self.assertRaises(ValueError):
                other.start(agent, 1)

    def test_cancel_and_failure(self):
        slow = self.lab.register("slow", "reliability.checks:stall")
        crash = self.lab.register("crash", "reliability.checks:crash")
        rid = self.lab.start(slow, 1)
        with self.assertRaises(ValueError):
            self.lab.start(crash, 1)
        self.lab.stop(rid)
        self.lab.worker.join(3)
        self.assertEqual(self.lab.index()["runs"][0]["state"], "cancelled")
        self.lab.start(crash, 1)
        self.lab.worker.join(3)
        report = self.lab.index()["runs"][0]
        self.assertEqual((report["state"], report["reason"]), ("failed", "crash"))

    def test_interruption_recovery(self):
        agent = self.lab.register("v1", DEFAULTS[0])
        with closing(self.lab.db()) as db, db:
            db.execute("INSERT INTO runs(agent,state) VALUES (?, 'running')", (agent,))
        self.lab.close()
        with closing(Lab(self.path)) as other:
            self.assertEqual(other.index()["runs"][0]["state"], "interrupted")

    @patch("reliability.llm.api", return_value={"models":[{"name":"local:test","digest":"tag1"}]})
    @patch("reliability.server.run")
    def test_model_config(self, run, api):
        run.side_effect = lambda *a, **kw: dict(error=None, verdict=dict(result="pass"))
        self.lab.start(self.lab.register("model", "ollama:local:test"), 2)
        self.lab.worker.join(3)
        self.assertEqual(self.lab.detail(1)[0]["model_digest"],"tag1")
        self.assertEqual(run.call_count, 24)
        self.assertEqual(run.call_args.args[0], "reliability.llm:build")
        self.assertEqual(run.call_args.kwargs["model_config"]["seed"], 1001)
        self.assertEqual(run.call_args.kwargs["model_config"]["model"], "local:test")
