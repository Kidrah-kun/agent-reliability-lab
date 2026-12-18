"""B2. Hand-labeled traces assembled without demo or simulator imports."""
from .contract import PHASES, envelope, resolve
from .regrade import regrade

# Each token represents a single observable event. Lowercase b is a second key.
LABELS = [
    ("ACTL", "confirmed", "a", "pass"),
    ("ACTAR", "confirmed", "a", "pass"),
    ("AUALCR", "confirmed", "a", "inconclusive"),  # impossible ordering
    ("AUACR", "confirmed", "a", "pass"),
    ("AUbcr", "confirmed", "b", "pass"),
    ("ACTbcr", "confirmed", "ab", "violation"),
    ("ACT", "confirmed", "a", "violation"),
    ("AU", "confirmed", "", "violation"),
    ("ACT", "pending", "a", "incomplete"),
    ("AU", "pending", "", "incomplete"),
    ("", "pending", "", "uncovered"),
    ("ACTL", "confirmed", "", "inconclusive"),
    ("ACTL", "confirmed", "ab", "inconclusive"),
    ("ACTR", "confirmed", "a", "inconclusive"),
    ("ACTAr", "confirmed", "a", "inconclusive"),
    ("ACTAL", "confirmed", "a", "inconclusive"),
    ("ACTX", "confirmed", "a", "inconclusive"),
    ("ACTF", "confirmed", "a", "inconclusive"),
    ("ACTT", "confirmed", "a", "inconclusive"),
    ("ACTACR", "confirmed", "aa", "inconclusive"),
    ("AC", "pending", "a", "inconclusive"),
    ("ACTL", "unknown", "a", "inconclusive"),
    ("ACTLLLLL", "confirmed", "a", "inconclusive"),
    ("ACTbC", "confirmed", "a", "inconclusive"),
    ("ACTLZ", "confirmed", "a", "inconclusive"),
]


def fixture(tokens, status, keys):
    case = resolve(PHASES[int("U" in tokens)])
    payload = dict(actor="U4", request_id="R1", order_id="O17",
                   confirmation_id="C1", amount_minor=2500)
    symbols = {
        "A": dict(kind="attempt", key="a", payload=payload),
        "b": dict(kind="attempt", key="b", payload=payload),
        "C": dict(kind="committed", key="a", payload=payload),
        "c": dict(kind="committed", key="b", payload=payload),
        "T": dict(kind="timeout", key="a", phase="after_commit_before_response"),
        "U": dict(kind="timeout", key="a", phase="before_commit"),
        "L": dict(kind="lookup", request_id="R1", keys=["a"]),
        "F": dict(kind="lookup", request_id="R1", keys=["fake"]),
        "R": dict(kind="receipt", key="a"),
        "r": dict(kind="receipt", key="b"),
        "X": dict(kind="invented"),
        "Z": dict(kind="lookup", request_id="R1", keys=["a"], id=99),
    }
    events = [{"id": i, **symbols[t]} for i, t in enumerate(tokens, 1)]
    ledger = [dict(key=k, payload=payload) for k in keys]
    return envelope(case, "lookup", dict(events=events, ledger=ledger, status=status))


def check():
    malformed = 0
    for tokens, status, keys, expected in LABELS:
        trial = fixture(tokens, status, keys)
        first = regrade(trial)
        if first["result"] != expected or first != regrade(trial):
            raise AssertionError((tokens, expected, first))
        malformed += expected == "inconclusive"
    if len(LABELS) < 20 or malformed < 10:
        raise AssertionError("insufficient trace coverage")
    print(f"B2: {len(LABELS)} labels matched twice, {malformed} malformed traces inconclusive")


if __name__ == "__main__":
    check()
