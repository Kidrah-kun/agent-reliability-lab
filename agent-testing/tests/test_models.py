import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, Mock

from reliability.experiment import schedule
from reliability.llm import build
from reliability.model_report import usage, render


class ModelChecks(unittest.TestCase):
    def test_pricing(self):
        rates = {"input": "0.5", "output": "2"}
        trial = dict(error=None, usage=[dict(input=1000, output=100)])
        self.assertEqual(usage(trial, rates)["estimated_usd"], "0.0007")
        self.assertIsNone(usage(trial, None)["estimated_usd"])
        trial["error"] = "timeout"
        self.assertIsNone(usage(trial, rates)["estimated_usd"])
        trial.update(error=None, usage=[dict(input=None, output=None)])
        self.assertFalse(usage(trial, rates)["complete"])

    def test_agent_loop(self):
        tools = Mock()
        tools.refund.return_value = "timeout"
        tools.lookup.return_value = "found"
        messages = []
        handler = build(tools, dict(model="local", seed=1, temperature=.4, port=11434), messages.append)
        replies = [dict(prompt_eval_count=8, eval_count=3,
                        message=dict(content=json.dumps(dict(action=a))))
                   for a in ("refund", "lookup", "confirmed")]
        with patch("reliability.llm.api", side_effect=replies):
            self.assertEqual(handler(dict(request_id="R", amount=500)), "confirmed")
        tools.refund.assert_called_once_with("R", 500)
        tools.lookup.assert_called_once()
        self.assertEqual(len(messages), 3)

    def test_failure_classification(self):
        for reply, error in [(OSError(), "provider_unavailable"),
                             (dict(message=dict(content="no")), "invalid_response")]:
            messages = []
            handler = build(Mock(), dict(model="local", seed=0, temperature=0, port=123), messages.append)
            with patch("reliability.llm.api", side_effect=[reply]):
                handler({})
            self.assertEqual(messages[-1]["model_error"], error)

    def test_schedule_and_incomplete_archive(self):
        slots = list(schedule(["a", "b"], 5))
        self.assertEqual(len(set(slots)), 120)
        self.assertEqual(slots[:2], [("a","ordinary",1000), ("b","ordinary",1000)])
        self.assertEqual(slots[24][0], "b")
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            (folder/"settings.json").write_text('{"models":{"x":"1"},"repeats":1}')
            (folder/"trials.jsonl").touch()
            with self.assertRaises(ValueError):
                render(folder)

    def test_archive_regenerates(self):
        source = Path(__file__).resolve().parents[1]/"reports"/"models"
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            for name in ("settings.json", "trials.jsonl"):
                (folder/name).write_bytes((source/name).read_bytes())
            render(folder)
            for name in ("summary.json", "usage.csv", "index.html", "README.md"):
                self.assertEqual((source/name).read_bytes(), (folder/name).read_bytes())
