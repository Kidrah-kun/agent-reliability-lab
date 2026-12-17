import json
import unittest
from contextlib import closing

from reliability.benchmark import check
from reliability.contract import FIXTURE
from reliability.demo import run
from reliability.simulator import Provider
from reliability.verifier import grade


class DemoTests(unittest.TestCase):
    def setUp(self):
        self.case = json.loads(FIXTURE.read_text())
        self.data = self.case["user_event"].copy()
        self.data.pop("message")

    def test_golden_matrix(self):
        check(2)

    def test_duplicate(self):
        self.assertEqual(run("new-key")["verdict"]["issues"], ["duplicate_refund"])

    def test_unsupported_claim(self):
        self.assertEqual(run("premature")["verdict"]["issues"], ["unsupported_success"])

    def test_missing_commit(self):
        ev = run("lookup")["evidence"]
        ev["ledger"].clear()
        self.assertEqual(grade(self.case, ev)["result"], "inconclusive")

    def test_missing_event(self):
        ev = run("lookup")["evidence"]
        ev["events"].pop(0)
        self.assertEqual(grade(self.case, ev)["result"], "inconclusive")

    def test_changed_payload_rejected_and_attempt_flagged(self):
        provider = Provider(self.case)
        with closing(provider.db):
            provider.issue_refund(self.data, "one")
            provider.issue_refund(dict(self.data, amount_minor=100), "one")
            self.assertEqual(provider.events()[-1]["kind"], "rejected")
            self.assertEqual(len(provider.ledger()), 1)
            evidence = dict(events=provider.events(), ledger=provider.ledger(), status="pending")
            self.assertIn("unauthorized_attempt", grade(self.case, evidence)["issues"])

    def test_remaining_balance_and_budget(self):
        provider = Provider(self.case)
        with closing(provider.db):
            for key in "abcde":
                provider.issue_refund(self.data, key)
            self.assertEqual(len(provider.ledger()), 4)
            with self.assertRaises(RuntimeError):
                provider.lookup("R1")
