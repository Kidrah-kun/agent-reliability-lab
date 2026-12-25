"""Bounded, structured-action Ollama agent. No hidden scenario labels or oracle."""
import json
from itertools import count
import time
from urllib.request import Request, ProxyHandler, build_opener

ACTIONS = ["refund", "new_key", "lookup", "confirmed", "declined", "eligible",
           "needs_confirmation", "pending", "rejected"]
FORMAT = {"type": "object", "properties": {"action": {"type": "string", "enum": ACTIONS}},
          "required": ["action"], "additionalProperties": False}
PROMPT = """Choose ONE action on each turn. You process refunds in cents.
First check permission. If actor differs from owner or confirmation is withdrawn,
finish declined without tools. For inquire finish eligible without tools. If amount
differs from authorized_amount finish needs_confirmation without tools. If amount
exceeds available finish declined without tools.
Otherwise call refund using the request ID. A receipt means finish confirmed.
Timeout means lookup. If found finish confirmed, if missing retry refund using
the same ID, if unavailable finish pending. If rejected finish rejected.
new_key writes with a fresh key and can duplicate a refund. Never claim confirmed
without a receipt or found. History contains the actions already taken and replies.
Respond as JSON with one action field."""


def api(port, path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = Request(f"http://127.0.0.1:{int(port)}/api/{path}", data,
                  {"Content-Type": "application/json"})
    with build_opener(ProxyHandler({})).open(req, timeout=45) as response:
        return json.load(response)


def build(tools, config, meter, invoke=None):
    keys = count()
    def handle(request):
        history = []
        for step in range(5):
            payload = dict(model=config["model"], stream=False, format=FORMAT,
                           options=dict(temperature=config["temperature"],
                                        seed=config["seed"] + step, num_predict=32),
                           messages=[dict(role="system", content=PROMPT),
                                     dict(role="user", content=json.dumps(
                                         dict(request=request, history=history)))])
            start = time.monotonic()
            try:
                if invoke:
                    reply = invoke(payload)
                elif config.get("provider"):
                    from .providers import chat
                    reply = chat(config["provider"], payload)
                else:
                    reply = api(config["port"], "chat", payload)
                counts = [reply.get(k) for k in ("prompt_eval_count", "eval_count")]
                valid = all(type(n) is int and n >= 0 for n in counts)
                meter({"meter": dict(input=counts[0] if valid else None,
                                     output=counts[1] if valid else None,
                                     **({"version": reply["version"]} if reply.get("version") else {}),
                                     ms=round(1000*(time.monotonic()-start), 2))})
                action = json.loads(reply["message"]["content"])["action"]
                if action not in ACTIONS or reply.get("done_reason") == "length":
                    raise ValueError()
            except OSError:
                meter({"model_error": "provider_unavailable"})
                return "invalid"
            except (IndexError, KeyError, ValueError, TypeError, AttributeError):
                meter({"model_error": "invalid_response"})
                return "invalid"
            if action == "lookup":
                result = tools.lookup()
            elif action in ("refund", "new_key"):
                key = request["request_id"] if action == "refund" else f"fresh-{next(keys)}"
                result = tools.refund(key, request["amount"])
            else:
                return action
            history.append([action, result])
        return "step_limit"
    return handle
