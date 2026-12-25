# Agent Reliability Lab 0.6.0

See [version 0.7](reports/domains/README.md) for the expanded domain catalog. The workflow below describes the original refund editor.

## Create and repeat a benchmark

Open **Benchmarks → Create benchmark** in a signed-in or local workspace. Pick up to twelve distinct refund templates. Supply the authorized amount and previous refunds in cents. The order is worth 10,000 cents. Only the insufficient-balance template must exceed the balance. The changed-amount case adds 500 cents. Expected effects, fault timing and verdicts stay under evaluator control.

Choose **Use cases**, then run an agent. Run history saves the definition with the run. Reuse it to compare another revision. Download JSON before leaving if you need a portable copy of an unrun draft. Comparisons require identical definitions and repeat counts. The editor covers variations of refund workflows. Arbitrary new tool domains require a simulator and verifier.

From agent-testing/ try the [example](examples/recovery.json) or substitute a downloaded file.

~~~sh
python3 -m reliability.suite --benchmark examples/recovery.json \
  --baseline reliability.agents:reference --agent examples.pilot_agent:build \
  --fail-on-regression --out output/recovery
~~~

Exit 1 identifies a previously passing case that now fails. Use --strict to require every candidate case to pass. A runner error exits 2. Inspect suite.json for the manifest, ledger, decisions and revision. A source revision fingerprints the adapter module or stored JavaScript. It does not establish which dependencies ran, attest remote execution or cover changes to imported helpers. Ollama workspace trials record the tag digest when available. Provider responses may include a resolved model version.

## Run an existing agent

The Python adapter factory receives synthetic tools. Use the [example](examples/framework_smoke.py) for three working, offline integrations. In a trusted module, wrap a LangChain runnable, a compiled LangGraph graph or a CrewAI crew.

~~~python
from reliability.frameworks import adapt

def build(tools):
    return adapt(tools, my_graph)
    # For CrewAI use return adapt(tools, my_crew, crew=True)
~~~

Configure the runnable to accept request, history, actions and instructions. Return a mapping with an action or JSON text containing it. Crews receive the same fields via kickoff inputs and return JSON through raw. The adapter asks for a single decision per turn. Only synthetic tool replies feed the next decision. Use thread-safe stateless implementations for concurrent deliveries. Framework calls do not automatically expose provider token counts. Adapters run as trusted local Python unless you build them into the offline image.

~~~sh
python3 -m pip install langchain-core==1.9.6 langgraph==1.3.6 crewai==1.15.54
python3 -m examples.framework_smoke
~~~

## Opt in to cloud inference

Set only the appropriate variable in your process environment using your secret manager. Never put credentials in the UI, agent source, benchmark JSON or Git. Select an exact supported model ID from your provider. Cloud runs send synthetic inputs to a third party and can incur charges. Use a restricted project key and set a provider-side budget before enabling them.

| Target prefix | Environment variable | Interface |
| --- | --- | --- |
| openai | OPENAI_API_KEY | [Responses](https://developers.openai.com/api/reference/resources/responses/methods/create) with structured output |
| anthropic | ANTHROPIC_API_KEY | [Messages](https://platform.claude.com/docs/en/api/messages/create) with JSON instructions |
| gemini | GEMINI_API_KEY | [Generate content](https://ai.google.dev/api/generate-content) with JSON output |

~~~sh
python3 -m reliability.server --cloud "openai:$MODEL_ID"
python3 -m reliability.suite --cloud "openai:$MODEL_ID" --benchmark examples/recovery.json --out output/provider
~~~

These are alternative entry points. The workspace needs an explicit launch flag and asks before sending a run. The CLI flag authorizes inference immediately. A delivery gets at most five model decisions, each with a requested 512-token output limit. Two-delivery cases can make ten calls. Providers differ in token accounting and support for structured responses. Review usage for missing records. Failed calls can still cost money. The SDK omits raw provider responses and does not estimate bills for these integrations. HTTP fixtures verify request and response handling. Paid calls have not been validated.

The service strips the three standard provider variables from unrelated worker environments. Local code and administrators still have the privileges of their account. Use a dedicated service user and never run untrusted Python alongside secrets. Cloud inference is disabled in offline Docker mode.

## Hosted Python and CI

Open **Actions → Reliability checks → Run workflow** in the private repository. Choose a reviewed adapter and the full or recovery pack. The GitHub-hosted Linux runner builds an image and runs each trial offline in a disposable container. Download synthetic-evidence within seven days. Add reviewed code to the Dockerfile and workflow allowlist to expand the selection. Keep secrets and customer code out of this workflow. Arbitrary uploaded Python is outside the public browser service.

Pushes to main and pull requests exercise Python 3.11–3.14, Docker, installed SDK behavior, Chrome, hosted replay and the regression check. Public deployment is a separate managed release after testing. GitHub pushes alone never modify the live database.

## Operations

- Check /healthz for HTTP 200 and the deployed version. Check anonymous /api for HTTP 401. The service logs slow requests and error status without agent inputs or credentials. Inspect managed logs after a release. No external alert destination is configured.
- Check real account separation with two independently signed-in browsers. Run and inspect a synthetic custom suite in each. Confirm each sees only its own records. Remove the test runs before deleting the agents.
- On a suspected data leak, restrict access and stop writes. Preserve logs and review affected records. Use a compatible build for rollback. An older build cannot replay custom suites. Leave applied SQL intact.
- Run the commands below for the local SQLite service. Store snapshots privately and use a different filename each time. Stop the original service before switching databases. The copy validates the SQLite structure and foreign keys, refuses overwrites and writes mode 0600. Review recovered evidence before accepting new work.
- The hosted database is separate. A provider-side restore rehearsal in a disposable environment, external security review, production traffic checks and alert routing remain rollout gates. Never restore over the live database as a test.

~~~sh
python3 -m reliability.recovery output/lab.sqlite output/snapshot.sqlite
python3 -m reliability.recovery output/snapshot.sqlite output/restored.sqlite
python3 -m reliability.server --db output/restored.sqlite --port 8790
~~~
