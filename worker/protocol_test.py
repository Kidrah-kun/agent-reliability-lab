"""Run the dashboard simulator against a local Python policy on loopback."""
import os
from agentlab import example
from agentlab.cli import client

url = os.environ["URL"]
assert url.startswith("http://127.0.0.1:")
post = client(os.environ["KEY"], url)
identity = post("register", name="Regression", framework="python", tools=[])
print(identity["id"], flush=True)
for line in iter(input, "stop"):
    turn = post("poll", **identity)
    assert not turn.get("idle")
    while not turn.get("idle"):
        action = example(turn) if line == "reference" else "declined"
        turn = post("step", **identity, job=turn["job"], revision=turn["revision"], action=action)
    print(turn["state"], flush=True)
post("stop", **identity)
