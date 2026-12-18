import json
import unittest

from reliability.contract import PHASES
from reliability.demo import MODES, run
from reliability.regrade import regrade


class ArchiveTests(unittest.TestCase):
    def test_roundtrip(self):
        for phase in PHASES:
            for mode in MODES:
                with self.subTest(mode=mode, phase=phase):
                    trial = json.loads(json.dumps(run(mode, phase)))
                    expected = trial.pop("verdict")
                    self.assertEqual(regrade(trial), expected)
                    trial["verdict"] = {"result": "forged"}
                    self.assertEqual(regrade(trial), expected)

    def test_bad_headers(self):
        trial = run("lookup")
        for key in ("phase", "run_id", "case_digest", "mode", "schema"):
            with self.subTest(key=key):
                self.assertEqual(regrade(dict(trial, **{key: "unknown"}))["result"], "inconclusive")

    def test_modified_policy(self):
        for field, value in (("actor", "another"), ("amount_minor", 2500.0)):
            trial = run("lookup")
            trial["case"]["user_event"][field] = value
            self.assertEqual(regrade(trial)["result"], "inconclusive")

    def test_preserve_violation_with_missing_receipt(self):
        trial = run("new-key")
        trial["evidence"]["events"].pop()
        verdict = regrade(trial)
        self.assertEqual(verdict["result"], "inconclusive")
        self.assertIn({"rule": "duplicate_refund", "event_id": 5}, verdict["findings"])
