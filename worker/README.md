# Run a local agent from Agent Lab

The hosted workspace selects a synthetic suite. Your computer runs a trusted Python policy and sends action names to the simulator over outbound HTTPS. No inbound port, repository upload or tunnel is needed. The service stores worker names, framework, custom tool names and simulation results. The server independently replays actions. It cannot attest which code produced them.

## First run

1. Sign in at [Agent Lab](https://agent-reliability-lab.melodicmorel64.chatgpt.site). Open **Benchmarks → Local agents** and create a worker key. A normal Run or Read key will not work.
2. From a Python 3.11+ environment on Linux, WSL or macOS, install the separate connector wheel. PyPI registration is unnecessary.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install https://agent-reliability-lab.melodicmorel64.chatgpt.site/sdk/agentlab_worker-0.9.0-py3-none-any.whl
agentlab login
agentlab worker start --once
```

3. Paste the key only into the hidden login prompt. In the browser select **Local demo → Refunds → Run locally**. The built-in policy should pass 12 cases. Expand **Execution trace** and inspect the lost receipt, lookup and confirmation. The one-shot worker exits after the run.

## Connect a trusted policy

Create a test-only entry point in your project. For example, save this intentionally incomplete policy in support.py.

```python
def choose(turn):
    h = turn["history"]
    if not h:
        return "refund"
    if h[-1] == "timeout":
        return "lookup"
    return "confirmed" if h[-1] in ("found", "receipt") else "pending"
```

```sh
agentlab worker start --name Support --agent support:choose
```

Run Refunds and inspect unauthorized actions. Stop with Ctrl+C, revise the code, restart with the same key/name/framework/tools and rerun. Compare each verdict with the preceding completed run. Keep your production systems disconnected. Stop also ends a currently running job.

The worker imports the specified object locally. The dashboard cannot supply a module name, executable, Python source or URL. A turn contains the synthetic request, prior tool replies in history, zero-based delivery and scenario indices, and allowed actions. Return one action string or a dictionary with an action field. State in the agent object can persist across turns. Reset memory as needed. Each turn has a 60-second alarm on the Python main thread. This is cooperative and does not isolate untrusted code. Dashboard cancellation stops accepting results and cannot interrupt an in-flight provider call.

| CLI framework | Object in your module | Contract |
| --- | --- | --- |
| python | Synchronous callable | Accept the turn dictionary |
| langgraph | Compiled graph | invoke(turn) returns an action or state with an action field |
| openai | OpenAI Agents SDK Agent | Runner.run_sync receives JSON, max three turns with SDK tracing disabled |
| crewai | Crew | kickoff receives the turn as inputs, final raw output contains the action |

Install the framework and your project dependencies in the same environment. Example commands for objects exported by your own policies.py follow.

```sh
agentlab worker start --name Graph --agent policies:graph --framework langgraph
agentlab worker start --name Triage --agent policies:agent --framework openai
agentlab worker start --name Team --agent policies:crew --framework crewai
```

A graph must accept the supplied state. Give a model instructions to choose only one allowed action, with no explanation. Remove live tools and third-party tracing before running. Local inference or a deterministic model works offline apart from dashboard communication. External inference can incur charges and send data to your provider. The connector does not report model costs.

Programmatic registration uses the same main-thread connection.

```python
from agentlab import AgentLab
from support import choose

lab = AgentLab()
lab.register(name="Support", agent=choose, framework="python")
lab.start(once=True)
```

## Custom synthetic tools

```sh
agentlab worker start --name Booking --tools book_room,send_notice
```

Select **Custom tools**. The demo handles both. Add --agent module:object to test your own code. Each declared name generates a separate case. The first write commits but returns timeout. A lookup can return found, and repeating the same tool yields a receipt. Finish with completed only after evidence. A wrong operation or an unsupported success fails. Tools are idempotent named writes, limited to eight unique lowercase identifiers of up to 32 characters beginning with a letter. Arbitrary schemas and executable user simulators are outside this contract.

## Operations

- Login saves a mode-0600 key at ~/.agentlab/key. For automation supply AGENTLAB_KEY from a secret manager. Use a dedicated key per machine. Trusted local code can access local secrets. Never use a production workspace.
- Worker credentials expire after 90 days. Logout via agentlab logout removes the local file only. Revoking the key in Developer tools also deletes its linked workers and history. Expired keys can be purged when a new key is created.
- Five active keys, 20 registrations, 25 local jobs, one active local job per account. Delete old runs to make space. Worker transport is capped at 240 requests per account per minute. Idle workers poll every four seconds. Open dashboards poll every 1.1 seconds while active. The worker looks offline after 25 seconds without contact and a job expires after 90 seconds without progress. Long model calls may temporarily appear offline.
- After a disconnect wait for the active job to expire before reconnecting with the same name. Use a different name if you change frameworks or the tool list. A 403 can mean a revoked session or incorrect key scope. A 409 can mean an active job, stale action or name conflict. Wait until the next minute after a 429.
- Local runs have their own history. Background scheduling, share links, PR comments and cost tracking on other report types do not apply to this queue.
