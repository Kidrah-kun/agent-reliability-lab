"""Bridge a trusted runnable, compiled graph or Crew to the action loop."""
import json
from .llm import build, PROMPT, ACTIONS


def adapt(tools, agent, *, crew=False):
    def invoke(payload):
        inputs = json.loads(payload["messages"][1]["content"])
        inputs.update(instructions=PROMPT, actions=ACTIONS.copy())
        if crew:
            result = agent.kickoff(inputs=inputs).raw
        else:
            result = agent.invoke(inputs)
            if hasattr(result, "content"):
                result = result.content
        if isinstance(result, dict):
            result = json.dumps({"action": result["action"]})
        return {"message": {"content": result}}
    return build(tools, dict(model="framework", seed=0, temperature=0), lambda _: None, invoke)
