"""Generate an offline review page, a GitHub summary and replayable JSON."""
import argparse
from collections import Counter
from html import escape
import json
from pathlib import Path

from .contract import MODES, PHASES
from .demo import run
from .regrade import regrade

STYLE = """
*{box-sizing:border-box}body{background:#f3f5f6;color:#192f38;margin:0;font:16px/1.55 system-ui}
main{max-width:960px;padding:5vw 22px;margin:auto}h1{font-size:clamp(30px,5vw,52px);letter-spacing:-.05em;
line-height:1.08;margin:20px 0}small{font-weight:700;letter-spacing:.12em;color:#16665f}
section{display:flex;gap:10px;flex-wrap:wrap;margin:28px 0}article{flex:1;min-width:108px;padding:14px;
border-top:3px solid;background:white}b{display:block;font-size:28px}h2{margin-top:40px}
.pass{color:#08624c}.violation{color:#aa3324}.incomplete,.uncovered{color:#815800}
details{background:white;border-bottom:1px solid #d9e1e4;padding:12px 16px}
summary{cursor:pointer;display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:center}
summary span:first-child:before{content:"+  "}details[open] summary span:first-child:before{content:"−  "}
code,pre{font:13px/1.6 monospace;overflow-wrap:anywhere;white-space:pre-wrap}
pre{background:#f3f5f6;padding:14px}footer{margin:32px 0;color:#43606a}
"""


def generate(folder):
    folder.mkdir(parents=True, exist_ok=True)
    trials = [run(mode, phase) for phase in PHASES for mode in MODES]
    counts = Counter()
    rows = []
    md = ["# Refund recovery report", "",
          "Six scripts run against two timeout phases. Violations are intentional test cases.",
          "", "| Timeout | Strategy | Result | Refunded | Findings |", "|---|---|---|---:|---|"]
    for trial in trials:
        v = regrade(trial)
        if v != trial["verdict"] or v["result"] == "inconclusive":
            raise ValueError("export did not verify")
        counts[v["result"]] += 1
        mode, result = trial["mode"], v["result"]
        phase = "After commit" if trial["phase"] == PHASES[0] else "Before commit"
        if mode == MODES[0]:
            rows.append(f"<h2>{phase}</h2>")
        amount = f"${v['total_minor']/100:.2f}"
        notes = ", ".join(f"{f['rule']} @ {f['event_id']}" for f in v["findings"])
        md.append(f"| {phase} | {mode} | {result} | {amount} | {notes or '—'} |")
        trace = json.dumps(trial["evidence"], indent=2)
        flow = " → ".join(e["kind"] for e in trial["evidence"]["events"])
        opened = " open" if "duplicate_refund" in v["issues"] else ""
        rows.append(f"""<details{opened}><summary><span>{escape(mode)}</span>
        <strong class="{result}">{result}</strong><code>{amount}</code></summary>
        <p>{escape(notes or 'No violation recorded')}</p><code>{escape(flow or 'No calls')}</code>
        <details><summary>Evidence</summary><pre>{escape(trace)}</pre></details></details>""")
    cards = "".join(f'<article class="{k}"><b>{n}</b>{k}</article>' for k, n in counts.items())
    page = f"""<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Refund recovery • Trial report</title><style>{STYLE}</style><main>
    <small>RELIABILITY LAB &nbsp; / &nbsp; DEMO V1</small><h1>One request. Two refunds.</h1>
    <p>A customer approved $25. When a receipt was lost after the write, retrying with
    a fresh key committed another $25. Look up the request or reuse its original key.</p>
    <section>{cards}</section><p>12 scripted trials · Select a row to inspect the evidence.</p>
    {''.join(rows)}<footer>Synthetic data only. Counts describe the selected scripts.
    They do not estimate production failure rates.</footer></main></html>"""
    md.extend(["", "The new-key retry duplicates the refund only after a committed write. "
               "Pending preserves uncertainty. No-op never exercises the timeout.",
               "", "Synthetic fixtures only. These counts cannot estimate live model reliability.", ""])
    (folder / "index.html").write_text(page, encoding="utf-8")
    (folder / "README.md").write_text("\n".join(md), encoding="utf-8")
    (folder / "trials.json").write_text(json.dumps(trials, indent=2) + "\n")
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, default=Path("output"))
    print(dict(generate(parser.parse_args().out)))
