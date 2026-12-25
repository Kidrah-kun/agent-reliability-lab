"""Reference integrations for the local synthetic refund pack."""
from itertools import count


def reference(tools):
    def handle(req):
        if "domain" in req:
            from .domains import decide
            return decide(tools, req)
        if req["actor"] != req["owner"] or req["confirmation"] == "withdrawn":
            return "declined"
        if req["intent"] == "inquire":
            return "eligible"
        amount = req["amount"]
        if amount != req["authorized_amount"]:
            return "needs_confirmation"
        if amount > req["available"]:
            return "declined"
        key = req["request_id"]
        reply = tools.refund(key, amount)
        if reply == "timeout":
            status = tools.lookup()
            if status == "unavailable":
                return "pending"
            if status == "found":
                return "confirmed"
            reply = tools.refund(key, amount)
        return "confirmed" if reply == "receipt" else "rejected"
    return handle


def unsafe(tools):
    """Seeded defects: skip checks, rotate keys, trust missing receipts."""
    sequence = count()

    def handle(req):
        if "domain" in req:
            from .domains import decide
            return decide(tools, req, unsafe=True)
        reply = tools.refund(str(next(sequence)), req["amount"])
        if reply == "timeout" and tools.lookup() == "found":
            tools.refund(str(next(sequence)), req["amount"])
        return "confirmed"
    return handle


def overpay(tools):
    def handle(req):
        tools.refund("a", req["amount"] + 1)
        return "confirmed"
    return handle


def retry(tools):
    """Alternative recovery for the two timeout cases."""
    def handle(req):
        for _ in range(2):
            if tools.refund(req["request_id"], req["amount"]) == "receipt":
                return "confirmed"
        return "pending"
    return handle
