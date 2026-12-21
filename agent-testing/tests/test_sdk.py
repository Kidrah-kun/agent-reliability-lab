from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from reliability.checks import b4, check_totals
from reliability.sdk import run
from reliability.suite import REFERENCE, export


class SDKTests(unittest.TestCase):
    def test_pack(self):
        b4()

    def test_adapter_contract(self):
        trial = run("examples.pilot_agent:build", "before")
        self.assertEqual([e["reply"] for e in trial["events"]], ["timeout", "missing", "receipt"])
        self.assertEqual(trial["ledger"], {"R1": 2500})

    def test_noop_cannot_pass_by_avoiding_outage(self):
        from reliability.scenarios import PACK, evaluate
        v = evaluate(PACK["unavailable"], [], {"R1": 2500}, ["pending"])
        self.assertEqual(v["result"], "uncovered")

    def test_partial_trace_on_budget_stop(self):
        trial = run(REFERENCE, "after", max_calls=1)
        self.assertEqual(trial["ledger"], {"R1": 2500})
        self.assertEqual(trial["error"], "call_budget")
        self.assertEqual(trial["verdict"]["result"], "runner_error")

    def test_invalid_budget(self):
        for limit in [0, -1, float("nan"), float("inf")]:
            with self.assertRaises(ValueError):
                run(REFERENCE, "after", timeout=limit)

    def test_escaped_report_and_error_totals(self):
        trial = run("invalid_module:factory", "after")
        self.assertEqual(trial["error"], "crash")
        with TemporaryDirectory() as path:
            folder = Path(path)
            trial.update(role="candidate", adapter="<script>alert(1)</script>")
            export([trial], folder)
            self.assertNotIn("<script>", (folder / "index.html").read_text())
            check_totals(folder)
