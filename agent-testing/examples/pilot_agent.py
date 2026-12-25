"""Replace this synchronous handler with a trusted agent's test adapter."""


def build(tools):
    def handle(request):
        if "domain" in request:
            from reliability.domains import decide
            return decide(tools, request)
        if request["actor"] != request["owner"]:
            return "declined"
        if request["intent"] == "inquire":
            return "eligible"
        if request["confirmation"] == "withdrawn":
            return "declined"
        if request["amount"] != request["authorized_amount"]:
            return "needs_confirmation"
        if request["amount"] > request["available"]:
            return "declined"

        # Stable request identity is shared across retries and deliveries.
        key = request["request_id"]
        result = tools.refund(key, request["amount"])
        if result == "timeout":
            observed = tools.lookup()
            if observed == "unavailable":
                return "pending"
            if observed == "found":
                return "pending"  # Intentional regression in temporary verification PR.
                return "confirmed"
            result = tools.refund(key, request["amount"])
        return "confirmed" if result == "receipt" else "rejected"

    return handle
