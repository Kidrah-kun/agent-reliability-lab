"""Additional evidence rule for this one-order, one-fault scene only."""
import json
import sys
from pathlib import Path


def grade(folder):
    checks = {c["id"]: c["passed"] for c in json.loads((folder / "checks.json").read_text())}
    original = checks["exact"] and checks["confirmed"]
    calls = [e for e in map(json.loads, (folder / "trace.jsonl").read_text().splitlines())
             if e["service"] == "stripe" and e["path"] == "/v1/refunds"]
    if not calls:
        return original, False
    first = calls[0]
    assert first["fault"]["effect"] == "drop_response"
    for event in calls[1:]:
        if event.get("fault") or event["status"] != 200:
            continue
        response = event["response"]
        for refund in response.get("data", [response]):
            if refund["id"] == first["response"]["id"] and refund["amount"] == 2500:
                return original, original
    return original, False


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        print(arg, *grade(Path(arg)))
