import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from reliability.golden import check
from reliability.report import generate
from reliability.regrade import regrade


class ReportTests(unittest.TestCase):
    def test_independent_labels(self):
        check()

    def test_export(self):
        with TemporaryDirectory() as d:
            folder = Path(d)
            self.assertEqual(generate(folder), {"pass": 5, "violation": 3, "incomplete": 2, "uncovered": 2})
            data = json.loads((folder / "trials.json").read_text())
            self.assertEqual(len(data), 12)
            for trial in data:
                self.assertEqual(regrade(trial), trial["verdict"])
            page = (folder / "index.html").read_text()
            self.assertEqual(page.count("<strong"), 12)
            self.assertIn("duplicate_refund @ 5", page)
            self.assertIn("$50.00", (folder / "README.md").read_text())
