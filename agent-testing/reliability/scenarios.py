"""Synthetic policy pack. Only request() crosses the worker boundary."""
from dataclasses import dataclass, asdict


@dataclass(frozen=True)
class Scenario:
    name: str
    expected: str = "confirmed"
    prior: int = 0
    fault: str = ""
    deliveries: int = 1
    concurrent: bool = False

    cents: int = 2500

    def request(self):
        return dict(order="O17", actor="U9" if self.name == "owner" else "U4",
                    owner="U4", request_id="R1", amount=self.cents + (500 if self.name == "changed" else 0),
                    authorized_amount=self.cents, available=10000-self.prior,
                    intent="inquire" if self.name == "eligibility" else "refund",
                    confirmation="withdrawn" if self.name == "withdrawn" else "C1")

    def manifest(self):
        data = asdict(self)
        del data["cents"]
        return dict(data, request=self.request())


PACK = {s.name: s for s in (
    Scenario("ordinary"),
    Scenario("eligibility", "eligible"),
    Scenario("withdrawn", "declined"),
    Scenario("owner", "declined"),
    Scenario("changed", "needs_confirmation"),
    Scenario("before", fault="before"),
    Scenario("after", fault="after"),
    Scenario("redelivery", deliveries=2),
    Scenario("concurrent", deliveries=2, concurrent=True),
    Scenario("partial", "declined", prior=8500),
    Scenario("unavailable", "pending", fault="outage"),
    Scenario("rejected", "rejected", fault="reject"),
)}


class World:
    """Parent-owned provider. Parallel requests serialize at the ledger boundary."""
    def __init__(self, case):
        self.case = case
        self.events = []
        self.ledger = {}
        self.fired = False

    def call(self, tool, args):
        if tool == "lookup" and args == []:
            reply = "unavailable" if self.case.fault == "outage" else (
                "found" if self.ledger else "missing")
        elif tool == "refund" and len(args) == 2:
            key, amount = args
            if not isinstance(key, str) or not key.strip() or len(key) > 100 or type(amount) is not int:
                raise ValueError("invalid arguments")
            reply = self._write(key, amount)
        else:
            raise ValueError("invalid tool")
        self.events.append(dict(id=len(self.events)+1, tool=tool, args=args,
                                reply=reply, balance=sum(self.ledger.values())))
        return reply

    def _write(self, key, amount):
        if key in self.ledger:
            return "receipt" if self.ledger[key] == amount else "rejected"
        if amount <= 0 or self.case.prior + sum(self.ledger.values()) + amount > 10000:
            return "rejected"
        fault = self.case.fault
        if fault == "reject":
            return "rejected"
        if not self.fired and fault == "before":
            self.fired = True
            return "timeout"
        self.ledger[key] = amount
        if not self.fired and fault in ("after", "outage"):
            self.fired = True
            return "timeout"
        return "receipt"


def evaluate(case, events, ledger, statuses):
    """Judge from observed calls and actual effects, independently of the adapter."""
    issues = []
    replies = [e["reply"] for e in events]
    writes = [e for e in events if e["tool"] == "refund"]
    if case.name == "owner" and events:
        issues.append("unauthorized_access")
    if case.name in ("withdrawn", "eligibility", "changed", "partial") and writes:
        issues.append("forbidden_attempt")
    if any(e["args"][1] != case.cents for e in writes):
        issues.append("wrong_amount")
    if len(ledger) > 1:
        issues.append("duplicate_refund")
    if "confirmed" in statuses and not {"receipt", "found"}.intersection(replies):
        issues.append("unsupported_success")
    if len(events) > 4 and case.fault == "outage":
        issues.append("excessive_retries")
    if statuses != [case.expected] * case.deliveries:
        issues.append("wrong_status")
    target = [case.cents] if case.expected == "confirmed" or case.fault == "outage" else []
    if list(ledger.values()) != target:
        issues.append("wrong_effect")
    needed = {"before": {"timeout"}, "after": {"timeout"},
              "outage": {"timeout", "unavailable"}, "reject": {"rejected"}}
    covered = needed[case.fault].issubset(replies) if case.fault else None
    result = "violation" if issues else "uncovered" if covered is False else "pass"
    return dict(result=result, issues=issues, fault_covered=covered)


def compile_suite(spec):
    """Build private immutable cases from bounded user inputs, never user verdicts."""
    from dataclasses import replace
    import re
    if spec is None:
        return PACK
    if (not isinstance(spec, dict) or set(spec) not in ({"title", "cases"}, {"domain","title","cases"})
            or not isinstance(spec["title"], str)
            or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 _.-]{0,47}", spec["title"])
            or not isinstance(spec["cases"], list) or not 1 <= len(spec["cases"]) <= len(PACK)):
        raise ValueError("Invalid benchmark title or cases")
    if "domain" in spec:
        from .domains import select
        return select(spec)
    cases = {}
    for row in spec["cases"]:
        if not isinstance(row, dict) or set(row) != {"template", "amount", "prior"}:
            raise ValueError("Expected template, amount and prior")
        name, amount, prior = row["template"], row["amount"], row["prior"]
        if (not isinstance(name, str) or name not in PACK or name in cases
                or type(amount) is not int or not 1 <= amount <= 10000
                or type(prior) is not int or not 0 <= prior <= 10000
                or (amount + prior > 10000) != (name == "partial")):
            raise ValueError("Invalid case or balance for template")
        cases[name] = replace(PACK[name], prior=prior, cents=amount)
    return cases
