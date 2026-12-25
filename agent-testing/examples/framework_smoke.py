"""Optional integration smoke test with installed frameworks and no model fees."""
import os
os.environ["OTEL_SDK_DISABLED"] = "true"
os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"

from reliability.frameworks import adapt
from reliability.scenarios import PACK, World, evaluate
from langchain_core.runnables import RunnableLambda
from langgraph.graph import StateGraph, START, END
from typing import TypedDict


class State(TypedDict, total=False):
    request: dict
    history: list
    actions: list
    instructions: str
    action: str


def policy(inputs):
    last = inputs["history"][-1][1] if inputs["history"] else None
    return {"action": {None: "refund", "timeout": "lookup", "found": "confirmed"}[last]}


def check(agent, crew=False):
    case = PACK["after"]
    world = World(case)

    class Tools:
        def lookup(self):
            return world.call("lookup", [])

        def refund(self, key, amount):
            return world.call("refund", [key, amount])

    status = adapt(Tools(), agent, crew=crew)(case.request())
    assert evaluate(case, world.events, world.ledger, [status])["result"] == "pass"
    print(type(agent).__name__, "verified", flush=True)


if __name__ == "__main__":
    check(RunnableLambda(policy))
    graph = StateGraph(State)
    graph.add_node("step", policy)
    graph.add_edge(START, "step")
    graph.add_edge("step", END)
    check(graph.compile())
    from crewai import Agent, Task, Crew, BaseLLM

    class OfflineLLM(BaseLLM):
        def call(self, messages, **kwargs):
            text = str(messages)
            action = "confirmed" if "found" in text else "lookup" if "timeout" in text else "refund"
            return 'Final Answer: {"action":"' + action + '"}'

        def supports_function_calling(self):
            return False

    operator = Agent(role="Demo", goal="Return one action", backstory="Synthetic tester",
                     llm=OfflineLLM(model="offline"), allow_delegation=False, max_iter=2)
    task = Task(description="Process {request}. Previous replies {history}.",
                expected_output="JSON action", agent=operator)
    check(Crew(agents=[operator], tasks=[task], cache=False), crew=True)
