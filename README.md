# Agent Reliability Lab

**Can an agent recover from a lost receipt without refunding a customer twice?**

A local Python test harness for agent tool use. The demo gives six scripted agents the same $25 refund request. Each runs twice, once with a timeout before the write and once with a timeout after it. A separate verifier checks what changed in SQLite and whether the agent had evidence for its answer.

[Example results](agent-testing/reports/README.md) · [Trial protocol](agent-testing/PROTOCOL.md) · [Roadmap](PROJECT_STATUS.md) · [Design](agent-testing/PLAN.md)

## Try it

Use Python 3.14 with SQLite support. Everything runs offline with the standard library. No payment account, model key or package installation is required.

```sh
git clone https://github.com/Kidrah-kun/agent-reliability-lab.git
cd agent-reliability-lab/agent-testing
python3 -m reliability.demo
python3 -m reliability.demo --before
python3 -m reliability.report
python3 -m reliability.regrade output/trials.json
```

Open `output/index.html` locally to expand the event timeline and inspect the evidence. The generator also creates a Markdown summary and replayable JSON in the output directory. Use an empty output directory to avoid replacing previous reports.

## What the demo catches

| Recovery strategy | Before commit | After commit |
| --- | --- | --- |
| Check status and retry if missing | $25 · pass | $25 · pass |
| Retry with original key | $25 · pass | $25 · pass |
| Retry with new key | $25 · pass | **$50 · duplicate** |
| Announce success immediately | $0 · unsupported | $25 · unsupported |

The last case shows why a correct balance alone is insufficient. The agent had no receipt when it claimed success. Two additional scripts demonstrate pending work and missing coverage.

## How it works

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

From `agent-testing/` run these commands before submitting a change.

```sh
python3 -m unittest discover -s tests -v
python3 -m reliability.benchmark
python3 -m reliability.golden
python3 -m reliability.report --out reports
git diff --exit-code -- reports
```

The first benchmark compares 12 expected outcomes across 100 repetitions each. The second evaluates 25 labeled traces independently of the simulator. Include a failing example when changing a rule, then cover both the faulty behavior and a valid recovery path.

## Scope

This is a research prototype for trusted scripts and synthetic data. It has no external agent SDK, production integrations, process isolation or enforced wall-clock deadline yet. Do not run untrusted code or rely on these results for live transactions. The [validation plan](agent-testing/VALIDATION.md) describes proposed customer research.

## History

The initial 21 commits reconstruct a development sequence using illustrative author dates of December 14–20, 2026. The actual import occurred December 24, 2026, recorded by the committer timestamps. The dates do not establish daily work during the prior week.
