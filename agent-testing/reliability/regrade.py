"""Verify saved JSON without importing the simulator."""
import argparse
import json
from pathlib import Path

from .contract import canonical, envelope
from .verifier import grade


def regrade(record):
    try:
        body = {k: v for k, v in record.items() if k != "verdict"}
        case, evidence = body["case"], body["evidence"]
        verdict = grade(case, evidence)
        expected = envelope(case, body["mode"], evidence)
        if canonical(body) != canonical(expected):
            raise ValueError("record fields or digest mismatch")
        return verdict
    except (ValueError, TypeError, AttributeError, KeyError) as exc:
        return dict(result="inconclusive", reason=str(exc),
                    findings=verdict["findings"] if "verdict" in locals() else [])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("file", type=Path)
    args = parser.parse_args()
    try:
        batch = json.loads(args.file.read_text())
        if not isinstance(batch, list) or not batch:
            raise ValueError("expected a nonempty array of trials")
        results = [regrade(record) for record in batch]
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(results, indent=2))
    return 2 if any(r["result"] == "inconclusive" for r in results) else 0


if __name__ == "__main__":
    raise SystemExit(main())
