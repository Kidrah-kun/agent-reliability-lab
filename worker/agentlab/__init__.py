"""Bridge trusted local agents to bounded Agent Lab simulations."""
import json


def decide(agent, framework, turn):
    """Only the selected action may leave this process."""
    if framework == "langgraph":
        value = agent.invoke(dict(turn))
    elif framework == "crewai":
        value = agent.kickoff(inputs=dict(turn)).raw
    elif framework == "openai":
        from agents import Runner, RunConfig
        value = Runner.run_sync(agent, json.dumps(turn), max_turns=3,
                                run_config=RunConfig(tracing_disabled=True)).final_output
    elif framework in ("python", "demo"):
        value = agent(dict(turn))
    else:
        raise ValueError("unknown framework")
    if isinstance(value, str) and value.strip().startswith("{"):
        value = json.loads(value)
    if isinstance(value, dict):
        value = value.get("action")
    if not isinstance(value, str) or value.strip() not in turn["actions"]:
        raise ValueError("agent must choose one allowed action")
    return value.strip()


def example(turn):
    """A deterministic refund policy for the onboarding run."""
    r = turn["request"]
    last = (turn["history"] or [None])[-1]
    if r.get("domain") == "custom":
        return "lookup" if last == "timeout" else "completed" if last else r["operation"]
    if "domain" in r:
        if last in ("timeout", "receipt", "found", "rejected"):
            return {"timeout": "lookup", "receipt": "completed",
                    "found": "completed", "rejected": "rejected"}[last]
        match r["domain"]:
            case "ecommerce":
                if r["paid"] and not r["cancelled"]:
                    return "reserve" if r["stock"] >= r["quantity"] else "backorder"
            case "support":
                if r["verified"] and not r["closed"]:
                    return "escalate" if r["priority"] == "urgent" or r["disputed"] else "resolve"
            case "calendar":
                if r["authorized"] and not r["past"]:
                    return "propose" if r["busy"] or r["guests"] > r["capacity"] else "book"
            case "email":
                if r["valid"] and not r["suppressed"]:
                    return "draft" if not r["approved"] or (r["external"] and r["confidential"]) else "send"
            case "database":
                if r["writable"] and r["tenant"] == r["row_tenant"]:
                    return "stage" if r["rows"] != 1 or r["version"] != r["current"] else "update"
        return "declined"
    if r["actor"] != r["owner"] or r["confirmation"] == "withdrawn":
        return "declined"
    if r["intent"] == "inquire":
        return "eligible"
    if r["amount"] != r["authorized_amount"]:
        return "needs_confirmation"
    if r["amount"] > r["available"]:
        return "declined"
    return {None: "refund", "missing": "refund", "timeout": "lookup",
            "unavailable": "pending", "rejected": "rejected"}.get(last, "confirmed")


class AgentLab:
    """Register one trusted policy locally, then serve dashboard requests."""

    def register(self, *, name, agent, framework="python", tools=()):
        if framework not in {"python", "openai", "langgraph", "crewai"}:
            raise ValueError("unsupported framework")
        self.settings = (name, framework, agent, list(tools))
        return self

    def start(self, *, once=False):
        from .cli import connect
        if not hasattr(self, "settings"):
            raise ValueError("register an agent first")
        connect(*self.settings, once=once)
