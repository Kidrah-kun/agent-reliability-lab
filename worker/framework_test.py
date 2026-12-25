"""Optional offline tests with real framework execution and deterministic models."""
import os
import sys

os.environ.update(CREWAI_DISABLE_TELEMETRY="true", OTEL_SDK_DISABLED="true",
                  CREWAI_TRACING_ENABLED="false", CREWAI_DISABLE_UPDATE_CHECK="true")
from agentlab import decide

framework = sys.argv[1]
turn = dict(request={"operation": "book_room"}, history=["timeout"], scenario=0,
            actions=["lookup", "book_room", "completed"], delivery=0)

def recover(history):
    if "found" in str(history):
        return "completed"
    if "timeout" in str(history):
        return "lookup"
    return "book_room"


if framework == "langgraph":
    from langgraph.graph import StateGraph, START, END

    graph = StateGraph(dict)
    graph.add_node("recover", lambda state: {"action": recover(state["history"])})
    graph.add_edge(START, "recover")
    graph.add_edge("recover", END)
    agent = graph.compile()
elif framework == "openai":
    from agents import Agent, Model, ModelResponse, Usage
    from openai.types.responses import ResponseOutputMessage, ResponseOutputText

    class Offline(Model):
        async def get_response(self, *args, **kwargs):
            action = recover(kwargs["input"])
            text = ResponseOutputText(type="output_text", text=action, annotations=[])
            message = ResponseOutputMessage(type="message", id="test", role="assistant",
                                            status="completed", content=[text])
            return ModelResponse(output=[message], usage=Usage(), response_id=None)

        def stream_response(self, *args, **kwargs):
            raise NotImplementedError

    agent = Agent(name="offline", model=Offline())
elif framework == "crewai":
    from crewai import Agent, BaseLLM, Crew, Task

    class Offline(BaseLLM):
        def call(self, messages, **kwargs):
            return "Final Answer: " + recover(messages)

    reviewer = Agent(role="reviewer", goal="verify writes", backstory="Synthetic test",
                     llm=Offline(model="offline"), allow_delegation=False)
    task = Task(description="Review {history} and choose one of {actions}",
                expected_output="An action", agent=reviewer)
    agent = Crew(agents=[reviewer], tasks=[task])
else:
    raise ValueError(framework)
assert decide(agent, framework, turn) == "lookup"
print(framework, "offline action passed")

if "LAB_LOOPBACK" in os.environ:
    from agentlab.cli import client, work
    url = os.environ["LAB_LOOPBACK"]
    assert url.startswith("http://127.0.0.1:")
    work(client(os.environ["KEY"], url), framework, framework, agent, ["book_room"], True)
