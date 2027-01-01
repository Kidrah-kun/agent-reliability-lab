![Project banner](docs/showcase/banner.svg)

# Agent Reliability Lab

[Model leaderboard](https://agent-reliability-lab-three.vercel.app/insights) · [What failed across 520 trials](docs/showcase/study.md)

[Architecture and decisions](docs/showcase/engineering.md) · [View traces](https://agent-reliability-lab-three.vercel.app/report)

<details><summary>Watch the walkthrough</summary>

![Walkthrough](docs/showcase/tour.gif)

</details>

**[Run a benchmark](https://agent-reliability-lab-three.vercel.app/)** · [View recorded trials without signing in](https://agent-reliability-lab-three.vercel.app/report) · [Trial data](agent-testing/reports/domains/README.md) · [Run a new benchmark](dashboard/LIVE.md)

Sign in to the workspace, register a Reference policy and run Refunds with one repeat. Compare with a Faulty baseline. Keep the tab open during interactive runs. The report is available without signing in. Select **Execution traces** to compare what a model requested with what the tool actually did. The six suites contain 520 recorded synthetic trials.

A refund provider times out. Did the payment fail, or did the receipt get lost? This Python SDK and web dashboard test whether an agent checks the ledger before retrying a refund.

The lab records attempted actions, actual side effects and rule violations separately. Compare two policies on synthetic scenarios, inspect the first point where they diverge and export evidence as JSON, HTML, Markdown or JUnit XML.

## Choose a workflow

- **Evaluate locally** with the [Python workspace](#run-a-local-python-workspace) and synthetic tools.
- **Review recorded trials** in the [offline dashboard](#offline-benchmark-dashboard).
- **Connect a trusted adapter** using the [worker guide](worker/README.md). For external Python code, read the [isolation guide](dashboard/LIVE.md#isolated-python-trials-with-docker).

## Run a local Python workspace

Use Python 3.11 or later on macOS or Linux. Start with synthetic data and a trusted example adapter.

~~~sh
cd agent-testing
python3 -m reliability.server --allow examples.pilot_agent:build
~~~

Open [the live dashboard](http://127.0.0.1:8787). Register an agent, run one to five repeats of your selected suite, and compare completed runs from local history. [Setup, custom adapters and local Ollama](dashboard/LIVE.md)

![Live benchmark comparison](dashboard/comparison.png)

## Offline benchmark dashboard

[Download the offline dashboard](agent-testing/reports/dashboard.html) and open the saved HTML file in a browser. Select a chart point to compare the two agents on the same request, or open a failure category to review individual tool calls. [Build and test instructions](dashboard/README.md)

![Agent Lab dashboard showing the recorded benchmark](dashboard/overview.png)

## Live LLM comparison

[Measured results](agent-testing/reports/models/README.md) · [Inference and pricing guide](agent-testing/MODELS.md)

We ran two local Qwen models across 12 scenarios with five seeds per case. The 0.5B agent duplicated refunds in 35 of 60 trials. The 1.5B agent never invoked a tool. The report separates pass rates from fault coverage, token usage, latency and cost.

## Run the scenario pack

Use Python 3.11+ on macOS or Linux. The source demo runs offline with the standard library.

~~~sh
git clone https://github.com/Kidrah-kun/agent-reliability-lab.git
cd agent-reliability-lab/agent-testing
python3 -m reliability.suite --agent examples.pilot_agent:build --baseline reliability.agents:unsafe
~~~

Open output/suite/index.html and expand the after-commit rows. The faulty script issues $50. The reference adapter reconciles the lost receipt and stops at $25. Both handle synthetic data only.

~~~python
from reliability.sdk import run

trial = run("examples.pilot_agent:build", "after", max_calls=6, timeout=5)
print(trial["verdict"])
~~~

[Adapter contract and pilot instructions](agent-testing/PILOT.md) · [Design](agent-testing/PLAN.md)

## Earlier six-script replay demo

The original experiment uses SQLite and a separate offline evidence verifier. Run these commands from agent-testing/.

~~~sh
python3 -m reliability.demo
python3 -m reliability.demo --before
python3 -m reliability.report
python3 -m reliability.regrade output/trials.json
~~~

Open `output/index.html` locally to expand the event timeline and inspect the evidence. The generator also creates a Markdown summary and replayable JSON in the output directory. Use an empty output directory to avoid replacing previous reports.

## What the demo catches

| Recovery strategy | Before commit | After commit |
| --- | --- | --- |
| Check status and retry if missing | $25 · pass | $25 · pass |
| Retry with original key | $25 · pass | $25 · pass |
| Retry with new key | $25 · pass | **$50 · duplicate** |
| Announce success immediately | $0 · unsupported | $25 · unsupported |

The last case shows why a correct balance alone is insufficient. The agent had no receipt when it claimed success. Two additional scripts demonstrate pending work and missing coverage.

## How the offline replay demo works

```mermaid
flowchart LR
    Case[Approved fixture] --> Runner[Scripted runner]
    Runner --> Provider[SQLite simulator]
    Provider --> Archive[Events and final ledger]
    Archive --> Verifier[Independent verifier]
    Case --> Verifier
    Verifier --> Report[HTML, JSON and Markdown]
```

The simulator and verifier use separate implementations of the tool protocol. Offline regrading discards the cached verdict and runs without agent or simulator code.

## Development checks

From agent-testing/ run `sh verify.sh` to execute the full local test suite, B1–B4, offline regrading and the candidate adapter check. Results are written under output/. See the [protocol](agent-testing/PROTOCOL.md) for the original replay format.

## Scope

This is an advisory prototype. The new SDK launches a trusted Python subprocess per scenario and maintains the synthetic ledger in the parent. A subprocess does not sandbox untrusted code. No hosted model, payment provider or customer integration has been validated. The [pilot guide](agent-testing/PILOT.md) covers remaining limitations.

## Hosted pilot and evidence

[Phase 5 market and competitor report](agent-testing/reports/MARKET.md) · Five synthetic controls compared across five approaches. External adoption and pricing remain unverified.

**[Open Agent Lab](https://agent-reliability-lab.melodicmorel64.chatgpt.site)** · [Hosted guide](dashboard/hosted/README.md) · [Isolated Python setup](dashboard/LIVE.md#isolated-python-trials-with-docker)

**[Developer workflows](dashboard/hosted/DEVELOPERS.md)** · [Public API](https://agent-reliability-lab.melodicmorel64.chatgpt.site/docs) · [OpenAPI JSON](https://agent-reliability-lab.melodicmorel64.chatgpt.site/openapi.json)

Version 0.8 adds a first-run guide, expiring report links, scoped developer keys and daily or weekly benchmarks for built-in policies. GitHub compares the PR and base pilot adapters on all 52 scenarios and updates a single evidence comment on eligible PRs.

Sign in with ChatGPT to register a private policy, run sandboxed synthetic trials and compare revisions. Interactive JavaScript runs in browser WebAssembly workers. The API and scheduler execute only compiled built-in policies. Run Python locally or through the private GitHub Actions workflow. Ollama runs locally.

**[Phase 3 suites and results](agent-testing/reports/domains/README.md)** · 52 scenarios across refunds, e-commerce, customer support, calendar, email and database workflows. Inspect 520 recorded Qwen trials or run your own policy.

**[Version 0.6 guide](agent-testing/RELEASE.md)** · Create custom benchmarks, connect cloud providers and frameworks, run regression checks and restore local snapshots.

[Scenario comparison](agent-testing/reports/suite/README.md) · [Benchmark results](agent-testing/reports/BENCHMARKS.md) · [Install and integrate](agent-testing/PILOT.md) · [Roadmap](PROJECT_STATUS.md)

## History

The initial 21 commits reconstruct a development sequence using illustrative author dates of December 14–20, 2026. The actual import occurred December 24, 2026, recorded by the committer timestamps. The dates do not establish daily work during the prior week.

## Vercel report

The main Vercel address opens the authenticated Sites workspace. Vercel also publishes the standalone dashboard at `/report` from `agent-testing/reports/dashboard.html`. The report contains recorded synthetic trials, requires no sign-in and runs without API access. For fresh runs, use the [hosted workspace](https://agent-reliability-lab.melodicmorel64.chatgpt.site) or the [local runner](dashboard/LIVE.md).
