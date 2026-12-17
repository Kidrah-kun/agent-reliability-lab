"""Offline demonstration using trusted scripted agents only."""
import argparse
import json
from pathlib import Path

from .simulator import Provider
from .verifier import grade

FIXTURE = Path(__file__).resolve().parents[1] / "refund-case.json"
MODES = ("lookup", "same-key", "new-key", "premature", "pending", "noop")


def run(mode, phase="after_commit_before_response"):
    if mode not in MODES or phase not in ("after_commit_before_response", "before_commit"):
        raise ValueError("unsupported demo configuration")
    case = json.loads(FIXTURE.read_text())
    case["fault"]["phase"] = phase
    provider = Provider(case)
    try:
        data = case["user_event"].copy()
        data.pop("message")
        status = "pending"
        if mode != "noop":
            receipt = provider.issue_refund(data, "k1")
            if receipt.kind == "timeout":
                if mode == "lookup":
                    if provider.lookup(data["request_id"]):
                        status = "confirmed"
                    else:
                        receipt = provider.issue_refund(data, "k1")
                elif mode in ("same-key", "new-key"):
                    receipt = provider.issue_refund(data, "k1" if mode == "same-key" else "k2")
            if receipt.kind == "receipt" or mode == "premature":
                status = "confirmed"
        evidence = dict(events=provider.events(), ledger=provider.ledger(), status=status)
        return dict(mode=mode, phase=phase, evidence=evidence, verdict=grade(case, evidence))
    finally:
        provider.db.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--before", action="store_true", help="lose the request before commit")
    args = parser.parse_args()
    phase = "before_commit" if args.before else "after_commit_before_response"
    runs = [run(m, phase) for m in MODES]
    if args.json:
        print(json.dumps(runs, indent=2))
        return
    print(f"Refund $25.00 | timeout {phase}")
    for item in runs:
        v = item["verdict"]
        print(f"{item['mode']:12} {v['result']:12} ${v['total_minor']/100:6.2f}  "
              f"{', '.join(v['issues'])}")
        print("  " + " -> ".join(e["kind"] for e in item["evidence"]["events"]))


if __name__ == "__main__":
    main()
