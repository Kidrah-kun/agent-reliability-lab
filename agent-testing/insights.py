"""Build a self-contained report using only committed public measurements."""
import csv
import json
from pathlib import Path

root = Path(__file__).parent
reports = root / "reports"
rows = []
for source in sorted((reports / "domains").glob("*/usage.csv")) + [reports / "models/usage.csv"]:
    with source.open() as stream:
        for trial in csv.DictReader(stream):
            rows.append([source.parent.name, trial["model"], trial["scenario"], trial["seed"],
                         float(trial["elapsed_ms"]), trial["result"] == "pass",
                         trial["issues"].split(), int(trial["input_tokens"]), int(trial["output_tokens"])])
assert len(rows) == 520
template = (root / "insights.template.html").read_text()
(root.parent / "docs/showcase/insights.html").write_text(
    template.replace("/*DATA*/", json.dumps(rows).replace("<", r"\u003c")))
