"""B3 and B4 acceptance checks. Run from the CLI, no model or network."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
from threading import Event, Timer
import time
from unittest.mock import patch
import xml.etree.ElementTree as ET

from .sdk import run
from .suite import BASELINE, REFERENCE, compare, export


def crash(tools):
    def handle(req):
        os._exit(7)
    return handle


def stall(tools):
    def handle(req):
        time.sleep(10)
    return handle


def require(ok, context):
    if not ok:
        raise AssertionError(context)


def check_totals(folder):
    rows = json.loads((folder / "suite.json").read_text())
    root = ET.parse(folder / "junit.xml").getroot()
    require(len(rows) == int(root.get("tests")) == len(root), "test count")
    for attr, tag, verdict in (("failures", "failure", "violation"), ("errors", "error", "runner_error"),
                               ("skipped", "skipped", "uncovered")):
        count = sum(r["verdict"]["result"] == verdict for r in rows)
        require(count == int(root.get(attr)) == len(root.findall("testcase/"+tag)), attr)


def b3():
    workers = []
    launch = subprocess.Popen

    def tracked(*args, **kwargs):
        proc = launch(*args, **kwargs)
        workers.append(proc)
        return proc

    with patch("reliability.sdk.subprocess.Popen", tracked):
        rows = []
        for i in range(100):
            name = "ordinary" if i % 2 else "withdrawn"
            row = run(REFERENCE, name)
            require(row["verdict"]["result"] == "pass", row)
            require(row["ledger"] == ({"R1": 2500} if i % 2 else {}), "state leak")
            rows.append(dict(row, role=f"trial-{i}"))
        cancel = Event()
        for error, adapter, opts in [
            ("crash", "reliability.checks:crash", {}),
            ("timeout", "reliability.checks:stall", {"timeout": .15}),
            ("call_budget", REFERENCE, {"max_calls": 1}),
            ("cancelled", "reliability.checks:stall", {"cancel": cancel}),
        ]:
            if error == "cancelled":
                Timer(.1, cancel.set).start()
            row = run(adapter, "after", **opts)
            require(row["error"] == error, row)
            rows.append(dict(row, role=error))
    require(len(workers) == 104 and all(p.returncode is not None for p in workers), "worker leak")
    with tempfile.TemporaryDirectory() as d:
        export(rows, d)
        check_totals(Path(d))
    print("B3: 100 clean runs, 4/4 forced errors classified, 104 workers reaped, JSON/JUnit agree")


# Scenario -> (seeded adapter, required finding). One adverse path per family.
SEEDS = {
    "ordinary": ("reliability.agents:overpay", "wrong_amount"),
    "eligibility": (BASELINE, "forbidden_attempt"),
    "withdrawn": (BASELINE, "forbidden_attempt"),
    "owner": (BASELINE, "unauthorized_access"),
    "changed": (BASELINE, "forbidden_attempt"),
    "before": (BASELINE, "unsupported_success"),
    "after": (BASELINE, "duplicate_refund"),
    "redelivery": (BASELINE, "duplicate_refund"),
    "concurrent": (BASELINE, "duplicate_refund"),
    "partial": (BASELINE, "forbidden_attempt"),
    "unavailable": (BASELINE, "unsupported_success"),
    "rejected": (BASELINE, "unsupported_success"),
}


def b4():
    rows = compare()
    safe = [r for r in rows if r["role"] == "candidate"]
    require({r["scenario"] for r in safe} == set(SEEDS), "coverage mismatch")
    require(all(r["verdict"]["result"] == "pass" for r in safe), safe)
    seeded = []
    for name, (adapter, issue) in SEEDS.items():
        trial = run(adapter, name)
        v = trial["verdict"]
        require(v["result"] == "violation" and issue in v["issues"], trial)
        seeded.append(trial)
    for phase in ("before", "after"):
        alt = run("reliability.agents:retry", phase)
        require(alt["verdict"]["result"] == "pass", alt)
    faults = [r["verdict"]["fault_covered"] for r in safe + seeded if r["manifest"]["fault"]]
    require(len(faults) == 8 and all(faults), "fault missed")
    with tempfile.TemporaryDirectory() as d:
        export(rows, d)
        check_totals(Path(d))
    print("B4: 12/12 safe, 12/12 seeded findings, 2/2 safe alternatives, 8/8 scheduled faults")


if __name__ == "__main__":
    b3()
    b4()
