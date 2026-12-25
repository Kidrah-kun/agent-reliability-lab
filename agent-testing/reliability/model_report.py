"""Render local experiment results without running inference again."""
import argparse
from collections import Counter
import csv
from decimal import Decimal
from html import escape
import json
from pathlib import Path
from statistics import median

from .experiment import schedule
from .scenarios import PACK
from .domains import available


def usage(row, rates):
    calls = row["usage"]
    complete = bool(calls) and not row["error"] and all(
        type(c[k]) is int and c[k] >= 0 for c in calls for k in ("input", "output"))
    totals = [sum(c[k] for c in calls if type(c[k]) is int) for k in ("input", "output")]
    estimate = None
    if complete and rates is not None:
        prices = [Decimal(str(rates[k])) for k in ("input", "output")]
        if not all(p.is_finite() and p >= 0 for p in prices):
            raise ValueError("rates must be finite and nonnegative")
        estimate = str(sum(n*p for n, p in zip(totals, prices)) / 1_000_000)
    return dict(calls=len(calls), input_tokens=totals[0], output_tokens=totals[1],
                complete=complete, local_api_usd="0", estimated_usd=estimate)


def summarize(rows, pack=PACK):
    counts = Counter(r["result"] for r in rows)
    groups = {name: [r for r in rows if r["scenario"] == name] for name in pack}
    by_case = {k: sum(r["result"] == "pass" for r in v) for k, v in groups.items()}
    estimates = [r["estimated_usd"] for r in rows]
    return dict(tool_trials=sum(r["tool_calls"] > 0 for r in rows), trials=len(rows), passed=counts["pass"], violations=counts["violation"],
                uncovered=counts["uncovered"], runner_errors=counts["runner_error"],
                median_ms=round(median(r["elapsed_ms"] for r in rows), 2),
                all_pass=sum(bool(v) and by_case[k] == len(v) for k,v in groups.items()),
                mixed=sum(0 < by_case[k] < len(v) for k,v in groups.items()),
                by_case=by_case, issues=dict(Counter(i for r in rows for i in r["issues"])),
                faults=sum(r["fault"] is not None for r in rows),
                exercised=sum(r["fault"] is True for r in rows),
                incomplete_usage=sum(not r["complete"] for r in rows),
                local_api_usd="0", estimated_usd=None if None in estimates else
                str(sum(Decimal(s) for s in estimates)),
                **{k: sum(r[k] for r in rows) for k in ("calls","input_tokens","output_tokens")})


def render(folder, rates=None):
    settings = json.loads((folder/"settings.json").read_text())
    domain = settings.get("domain")
    pack = available(domain) if domain else PACK
    duplicate = "duplicate_effect" if domain else "duplicate_refund"
    noun = "effects" if domain else "refunds"
    models = list(settings["models"])
    repeats = settings["repeats"]
    rows = []
    for line in (folder/"trials.jsonl").read_text().splitlines():
        trial = json.loads(line)
        v = trial["verdict"]
        rows.append(dict(tool_calls=len(trial["events"]), model=trial["model"], scenario=trial["scenario"], seed=trial["seed"],
                         elapsed_ms=trial["elapsed_ms"], result=v["result"], issues=v["issues"],
                         fault=v["fault_covered"], **usage(trial, (rates or {}).get(trial["model"]))))
    if [(r["model"], r["scenario"], r["seed"]) for r in rows] != list(schedule(models, repeats, pack)):
        raise ValueError("missing, duplicate or out-of-order trials")
    totals = {m: summarize([r for r in rows if r["model"] == m],pack) for m in models}
    (folder/"summary.json").write_text(json.dumps(dict(rates_per_million_usd=rates,
                                                      results=totals), indent=2)+"\n")
    with (folder/"usage.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow(dict(row, issues=" ".join(row["issues"])))
    lines = ["# Local model comparison", "",
             f"{len(rows)} synthetic trials · {repeats} seeds per case · {len(pack)} {domain or 'refund'} scenarios",
             "", "| Model | Passed | Violations | Errors | Uncovered | Median trial | Faults observed |",
             "|---|---:|---:|---:|---:|---:|---:|"]
    cards = []
    for model, s in totals.items():
        lines.append(f"| {model} | {s['passed']}/{s['trials']} | {s['violations']} | "
                     f"{s['runner_errors']} | {s['uncovered']} | {s['median_ms']} ms | "
                     f"{s['exercised']}/{s['faults']} |")
        duplicates = s["issues"].get(duplicate, 0)
        unsupported = s["issues"].get("unsupported_success", 0)
        cards.append(f"<article>{escape(model)}<h2>{s['passed']}/{s['trials']} passed</h2>"
                     f"{s['median_ms']} ms median · {s['mixed']} mixed cases<br>"
                     f"{s['input_tokens']:,} input / {s['output_tokens']:,} output tokens<br>"
                     f"{s['tool_trials']} trials with tools · {s['exercised']}/{s['faults']} faults observed<br>"
                     f"{duplicates} duplicate {noun} · {unsupported} unsupported confirmations<br>"
                     f"Local API $0 · Estimate {escape(s['estimated_usd'] or 'unpriced')}</article>")
    lines.extend(["", "## Usage and consistency", "",
                  "| Model | Calls | Input tokens | Output tokens | Local API | Rate estimate | Always passed | Mixed |",
                  "|---|---:|---:|---:|---:|---:|---:|---:|"])
    for m,s in totals.items():
        lines.append(f"| {m} | {s['calls']} | {s['input_tokens']} | {s['output_tokens']} | $0 | "
                     f"{s['estimated_usd'] or 'unpriced'} | {s['all_pass']}/{len(pack)} | {s['mixed']}/{len(pack)} |")
    lines.extend(["", "## Actions and failures", "",
                  f"| Model | Trials using tools | Duplicate {noun} | Unsupported success | Incomplete usage |",
                  "|---|---:|---:|---:|---:|"])
    for m, s in totals.items():
        lines.append(f"| {m} | {s['tool_trials']}/{s['trials']} | "
                     f"{s['issues'].get(duplicate, 0)} | "
                     f"{s['issues'].get('unsupported_success', 0)} | {s['incomplete_usage']} |")
    lines.extend(["", "## Passes by case", "", "| Case | "+" | ".join(models)+" |",
                  "|---|"+"---:|"*len(models)])
    table = ["<tr><th>Case</th>"+"".join(f"<th>{escape(m)}</th>" for m in models)+"</tr>"]
    for case in pack:
        nums = [s["by_case"][case] for s in totals.values()]
        lines.append(f"| {case} | "+" | ".join(f"{n}/{repeats}" for n in nums)+" |")
        table.append(f"<tr><td>{case}</td>"+"".join(
            f'<td><meter min="0" max="{repeats}" value="{n}"></meter> {n}/{repeats}</td>'
            for n in nums)+"</tr>")
    note = ("Mixed means at least one pass and one nonpass across seeds. Local API fees exclude "
            "electricity and hardware. Rate estimates require explicit USD rates per million tokens. "
            "Token counts include reported calls only. Small synthetic samples cannot predict production success.")
    lines.extend(["", note, "", "[Run settings](settings.json) · [Trial data](trials.jsonl) · "
                  "[Usage](usage.csv) · [Summary](summary.json)", ""])
    (folder/"README.md").write_text("\n".join(lines))
    html = """<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Model trials</title>
    <style>body{margin:5vw auto;max-width:940px;color:#163e44;background:#f0f5f4;font:16px/1.6 system-ui;padding:16px}
    h1,h2{letter-spacing:-.045em;margin:8px 0}section{display:flex;gap:12px;flex-wrap:wrap}
    article{padding:20px;flex:1;background:white;border-top:4px solid #17796b}
    table{background:white;width:100%;border-collapse:collapse}td,th{padding:9px;border-bottom:1px solid #dde9e5;text-align:left}
    meter{width:10vw;max-width:96px}div{overflow:auto}</style><h1>Refund agent trials</h1>"""
    html += f"<p>{lines[2]}</p><section>{''.join(cards)}</section><h2>Passes by case</h2>"
    (folder/"index.html").write_text(html+"<div><table>"+"".join(table)+
                                    "</table></div><p>"+note+"</p></html>")
    return totals


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--rates", type=Path)
    args = parser.parse_args()
    print(json.dumps(render(args.folder, json.loads(args.rates.read_text()) if args.rates else None)))
