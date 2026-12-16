"""Pinned local demo contract. Digests identify content, not authorship."""
import hashlib
import json
from pathlib import Path

FIXTURE = Path(__file__).resolve().parents[1] / "refund-case.json"
PHASES = ("after_commit_before_response", "before_commit")
MODES = ("lookup", "same-key", "new-key", "premature", "pending", "noop")
SCHEMA = "refund-trial/1"


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def digest(value):
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def resolve(phase):
    if phase not in PHASES:
        raise ValueError("unsupported timeout phase")
    case = json.loads(FIXTURE.read_text())
    if digest(case) != 'fea2c7dd7984ad00b6ccae17055ececa96bb7c5b0e5b025624b7acc1941e1afa':
        raise ValueError("fixture changed without a contract revision")
    case["fault"]["phase"] = phase
    return case


def validate(case):
    if canonical(case) != canonical(resolve(case["fault"]["phase"])):
        raise ValueError("unsupported case or policy")


def envelope(case, mode, evidence):
    validate(case)
    if mode not in MODES:
        raise ValueError("unknown script")
    body = dict(schema=SCHEMA, mode=mode, phase=case["fault"]["phase"],
                case=case, case_digest=digest(case), evidence=evidence)
    # Content address keeps deterministic trials comparable across reruns.
    return json.loads(canonical(dict(body, run_id=digest(body))))
