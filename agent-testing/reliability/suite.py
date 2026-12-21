"""Run one adapter or compare it against a baseline."""
import argparse
from collections import Counter
from html import escape
import json
from pathlib import Path
import xml.etree.ElementTree as ET

from .sdk import run
from .scenarios import PACK

REFERENCE = "reliability.agents:reference"
BASELINE = "reliability.agents:unsafe"


def compare(candidate=REFERENCE, baseline=BASELINE, **options):
    rows = []
    for name in PACK:
        for role, adapter in (("baseline", baseline), ("candidate", candidate)):
            if adapter:
                rows.append(dict(role=role, **run(adapter, name, **options)))
    return rows


def export(rows, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    counts = Counter(r["verdict"]["result"] for r in rows)
    root = ET.Element("testsuite", name="refund-pack", tests=str(len(rows)),
                      failures=str(counts["violation"]), errors=str(counts["runner_error"]),
                      skipped=str(counts["uncovered"]))
    md = ["# Refund scenario comparison", "", "Synthetic agents · pre-release checks", "",
          "| Scenario | Agent | Verdict | Findings |", "|---|---|---|---|"]
    html = []
    for row in rows:
        label = row["scenario"]
        role = row["role"]
        verdict = row["verdict"]
        result = verdict["result"]
        reason = row["error"] or ", ".join(verdict["issues"]) or "—"
        case = ET.SubElement(root, "testcase", classname=role, name=label)
        if result != "pass":
            tag = {"runner_error": "error", "uncovered": "skipped", "violation": "failure"}[result]
            ET.SubElement(case, tag, message=reason)
        md.append(f"| {label} | {role} | {result} | {reason} |")
        trace = escape(json.dumps(row, indent=2))
        html.append(f'<details><summary><b>{escape(label)}</b><span>{escape(role)}</span>'
                    f'<strong class="{result}">{result}</strong></summary>'
                    f'<p>{escape(reason)}</p><pre>{trace}</pre></details>')
    summary = []
    for role in ("baseline", "candidate"):
        subset = [r for r in rows if r["role"] == role]
        if not subset:
            continue
        faults = [r["verdict"]["fault_covered"] for r in subset if r["manifest"]["fault"]]
        passed = sum(r["verdict"]["result"] == "pass" for r in subset)
        summary.append(f'{role} ({subset[0]["adapter"]}) · {passed}/{len(subset)} passed · '
                       f'{sum(faults)}/{len(faults)} scheduled faults observed')
    md[3:3] = [f"- {s}" for s in summary] + [""]
    page = """<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Refund scenario comparison</title><style>
    body{font:16px/1.5 system-ui;background:#eef3f4;color:#1d3440;margin:5vw auto;padding:16px;max-width:860px}
    h1{letter-spacing:-.05em}details{background:white;border-bottom:1px solid #ccd;padding:12px}
    summary{cursor:pointer;display:grid;grid-template-columns:2fr 1fr 1fr;gap:6px}
    strong{color:#a43d19}.pass{color:#046649}pre{white-space:pre-wrap;overflow-wrap:anywhere}
    </style><h1>Refund scenario comparison</h1><p>Synthetic trials · Expand a row for evidence.</p>"""
    page += "".join(f"<p>{escape(s)}</p>" for s in summary)
    (folder / "index.html").write_text(page+"".join(html)+"</html>", encoding="utf-8")
    (folder / "README.md").write_text("\n".join(md)+"\n", encoding="utf-8")
    (folder / "suite.json").write_text(json.dumps(rows, indent=2)+"\n")
    ET.ElementTree(root).write(folder / "junit.xml", encoding="utf-8", xml_declaration=True)
    return summary


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--agent", default=REFERENCE)
    parser.add_argument("--baseline")
    parser.add_argument("--out", default="output/suite")
    parser.add_argument("--timeout", type=float, default=5)
    parser.add_argument("--max-calls", type=int, default=6)
    parser.add_argument("--strict", action="store_true")
    args = parser.parse_args()
    rows = compare(args.agent, args.baseline, timeout=args.timeout, max_calls=args.max_calls)
    print(*export(rows, args.out), sep="\n")
    if any(r["error"] for r in rows):
        return 2
    return int(args.strict and any(r["role"] == "candidate" and r["verdict"]["result"] != "pass"
                                   for r in rows))


if __name__ == "__main__":
    raise SystemExit(main())
