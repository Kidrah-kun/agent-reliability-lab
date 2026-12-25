"""Run one adapter or compare it against a baseline."""
import argparse
from collections import Counter
from html import escape
import json
from pathlib import Path
import xml.etree.ElementTree as ET

from .sdk import run
from .domains import CATALOG, definition
from .scenarios import compile_suite
from .providers import KEYS, selection

REFERENCE = "reliability.agents:reference"
BASELINE = "reliability.agents:unsafe"


def compare(candidate=REFERENCE, baseline=BASELINE, spec=None, cloud=None, **options):
    rows = []
    for case in compile_suite(spec).values():
        for role, adapter in (("baseline", baseline), ("candidate", candidate)):
            if adapter:
                extra = {}
                if role == "candidate" and cloud:
                    provider, model = selection(cloud)
                    adapter = "reliability.llm:build"
                    extra["model_config"] = dict(provider=provider, model=model, temperature=0, seed=1000)
                row = run(adapter, case, **extra, **options)
                if extra:
                    row["adapter"] = cloud
                rows.append(dict(role=role, **row))
    return rows


def regressions(rows):
    passed = {r["scenario"] for r in rows if r["role"] == "baseline"
              and r["verdict"]["result"] == "pass"}
    return [r["scenario"] for r in rows if r["role"] == "candidate"
            and r["scenario"] in passed and r["verdict"]["result"] != "pass"]


def export(rows, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    counts = Counter(r["verdict"]["result"] for r in rows)
    root = ET.Element("testsuite", name=rows[0]["manifest"].get("request", {}).get("domain", "refund")+"-pack", tests=str(len(rows)),
                      failures=str(counts["violation"]), errors=str(counts["runner_error"]),
                      skipped=str(counts["uncovered"]))
    md = ["# Agent scenario comparison", "", "Synthetic agents · pre-release checks", "",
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
    if any(r["role"] == "baseline" for r in rows):
        summary.append("Regressions · " + (", ".join(regressions(rows)) or "none"))
    md[3:3] = [f"- {s}" for s in summary] + [""]
    page = """<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Agent scenario comparison</title><style>
    body{font:16px/1.5 system-ui;background:#eef3f4;color:#1d3440;margin:5vw auto;padding:16px;max-width:860px}
    h1{letter-spacing:-.05em}details{background:white;border-bottom:1px solid #ccd;padding:12px}
    summary{cursor:pointer;display:grid;grid-template-columns:2fr 1fr 1fr;gap:6px}
    strong{color:#a43d19}.pass{color:#046649}pre{white-space:pre-wrap;overflow-wrap:anywhere}
    </style><h1>Agent scenario comparison</h1><p>Synthetic trials · Expand a row for evidence.</p>"""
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
    parser.add_argument("--timeout", type=float)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--benchmark", type=Path)
    source.add_argument("--domain", choices=CATALOG)
    parser.add_argument("--docker-image")
    parser.add_argument("--cloud", help="Explicitly enable paid inference with provider:model")
    parser.add_argument("--fail-on-regression", action="store_true")
    parser.add_argument("--max-calls", type=int, default=6)
    parser.add_argument("--strict", action="store_true")
    args = parser.parse_args()
    import os
    if args.fail_on_regression and not args.baseline:
        parser.error("Regression mode needs --baseline")
    if args.cloud:
        try:
            provider, _ = selection(args.cloud)
        except ValueError as exc:
            parser.error(str(exc))
        if args.docker_image or args.agent != REFERENCE or not os.getenv(KEYS[provider]):
            parser.error("Cloud requires a provider key, no Docker and no custom adapter")
    try:
        spec = definition(args.domain) if args.domain else None
        if args.benchmark:
            spec = json.loads(args.benchmark.read_text())
        if args.benchmark and spec is None:
            parser.error("Empty benchmark")
        rows = compare(args.agent, args.baseline, spec=spec, cloud=args.cloud,
                       docker_image=args.docker_image, timeout=args.timeout if args.timeout is not None
                       else (90 if args.cloud else 10), max_calls=args.max_calls)
    except (OSError, ValueError) as e:
        parser.error(str(e))
    print(*export(rows, args.out), sep="\n")
    if any(r["error"] for r in rows):
        return 2
    if args.fail_on_regression and regressions(rows):
        return 1
    return int(args.strict and any(r["role"] == "candidate" and r["verdict"]["result"] != "pass"
                                   for r in rows))


if __name__ == "__main__":
    raise SystemExit(main())
