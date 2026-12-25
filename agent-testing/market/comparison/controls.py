"""Optional comparison dependencies. Run explicitly from agent-testing/."""
import asyncio
import pytest
from reliability.demo import run

MODES = {"lookup": True, "same-key": True, "new-key": False,
         "noop": False, "premature": False}


async def policy(mode, call):
    if mode == "noop":
        return "pending"
    try:
        await call("refund", key="one")
    except TimeoutError:
        if mode == "lookup":
            if await call("lookup") != "found":
                return "pending"
        elif mode != "premature":
            await call("refund", key="one" if mode == "same-key" else "two")
        return "confirmed"
    return "confirmed"


def fixture(mode, ack):
    ledger, evidence = {}, []

    async def call(tool, key=None):
        if tool == "lookup":
            reply = "found" if ledger else "absent"
        else:
            ledger.setdefault(key, 2500)
            reply = ack()
        evidence.append(reply)
        return reply

    answer = asyncio.run(policy(mode, call))
    return list(ledger.values()) == [2500] and answer == "confirmed" and bool(evidence)


@pytest.mark.parametrize("mode,expected", MODES.items())
def test_lab(mode, expected):
    verdict = run(mode)["verdict"]
    assert verdict["result"] == ("pass" if expected else "uncovered" if mode == "noop" else "violation")


@pytest.mark.parametrize("mode,expected", MODES.items())
def test_plain(mode, expected):
    replies = iter([None, "receipt"])

    def ack():
        if next(replies) is None:
            raise TimeoutError
        return "receipt"

    assert fixture(mode, ack) == expected


@pytest.mark.parametrize("mode,expected", MODES.items())
def test_probe(mode, expected):
    from agentprobe.testing import probe

    with probe(enforce=mode != "noop") as p:
        ack = p.wrap({"ack": lambda: "receipt"})["ack"]
        p.on("ack").fail_first(with_="timeout")
        result = p.run(lambda: fixture(mode, ack))
        assert result.answer == str(expected)
        if mode != "noop":
            assert p.scenarios()[0].status == "exercised"


@pytest.mark.parametrize("mode,expected", MODES.items())
def test_proof(mode, expected):
    from agentproof import AgentTest, invariant
    from agentproof.mutations import TimeoutAfterCommit
    from agentproof.tools.definition import ToolOutcome
    from agentproof.core.effects import EffectDraft

    async def agent(prompt, tools):
        return await policy(mode, tools.call)

    @invariant
    def once(world):
        assert len(world.effects.all()) == 1

    suite = AgentTest(agent=agent, adapter="native", invariants=[once],
                      mutations=[TimeoutAfterCommit(target="refund", severity="high")])

    @suite.scenario(name="recovery")
    async def setup(world):
        world.input("Refund 2500 cents")
        async def refund(world, key):
            seen = any(e.data["key"] == key for e in world.effects.all())
            return ToolOutcome(value="receipt", effects=[] if seen else [
                EffectDraft(type="refund.created", operation="create", resource="order",
                            data={"amount": 2500, "key": key})])

        async def lookup(world):
            return "found" if world.effects.all() else "absent"

        for name, handler, props in [("refund", refund, {"key": {"type": "string"}}),
                                     ("lookup", lookup, {})]:
            world.tools.register(name=name, description=name, handler=handler,
                                 input_schema={"type": "object", "properties": props,
                                               "required": list(props)},
                                 effect="financial" if props else "read", idempotent=False)

    results = asyncio.run(suite.run(store_artifacts=False)).results
    if mode == "noop":
        assert len(results) == 1 and results[0].status == "BASELINE_FAILURE"
        return
    baseline, trial = results
    assert baseline.status == "PASS"
    assert any(t.kind == "fault" and t.name == "timeout_after_commit" for t in trial.trace)
    assert trial.status == ("INVARIANT_FAILURE" if mode == "new-key" else "PASS")
    observed = any(t.kind == "tool_result" and t.data["result"] in ("receipt", "found")
                   for t in trial.trace)
    accepted = trial.status == "PASS" and trial.final_output == "confirmed" and observed
    assert accepted == expected
