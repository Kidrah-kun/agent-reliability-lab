# Phase 6 · Local agent connection

2026-12-25 · Hosted release 0.9.0 · [Live workspace](https://agent-reliability-lab.melodicmorel64.chatgpt.site) · [Install and adapt](../../worker/README.md)

## Measured results

| Milestone | Evidence | Boundary |
| --- | --- | --- |
| M6.1 Distribution | Clean Python 3.12 environment installed the public wheel with an exact hash check. Console entry point started. | Site-hosted wheel, no PyPI release |
| M6.2 Authentication and registration | Private key file permissions and logout tested with a mock login. HTTP tests covered worker-only scope, cross-account denial and revocation. | Dedicated key, one active job per owner |
| M6.3 Dashboard worker | Chrome launched a refund run against a separate Python process. HTTP replay exercised 52/52 passing reference cases, plus an unsafe policy with detected violations. | Synthetic accounts on loopback with the built Worker and SQLite D1 shim |
| M6.4 LangGraph | Compiled graph 1.3.6 completed a custom booking recovery through the worker queue. | Turn dictionary in, action out |
| M6.5 OpenAI Agents SDK | Runner 0.30.0 completed the same booking scenario with an offline Model. | No inference fees or live model quality claims |
| M6.6 CrewAI | CrewAI 1.15.54 completed the booking scenario using a local BaseLLM fixture. | No live tools |
| M6.7 Tool simulation | book_room committed, returned timeout, then lookup found the write and completion passed. Invalid actions and stale submissions rejected. | Up to eight synthetic named writes with a fixed failure pattern |
| M6.8 Progress | Browser observed run completion and inspected the lookup trace. Tested cancellation across six domains. | HTTP polling while open, no token streaming |
| M6.9 Onboarding | Browser created and hid a key, discovered the online worker, started a run and inspected results. | Installation and CLI tested independently. Ten-minute target unmeasured |
| M6.10 End-to-end | All three framework agents ran through the queue using real framework libraries and deterministic decisions. | External agents owned by independent teams remain untested |

The simulator calculates verdicts from actions, independent of the worker's claims. Results remain advisory because an operator controls the worker. The server never executes the Python module. The trusted process has local system permissions. The browser receives no raw prompts, model text, local files or provider keys through this protocol. Avoid production tools and sensitive labels.

## Release checks

- Docker-enabled verify.sh passed 46 tests, 12 × 100 deterministic controls, 25 replay labels, 15 malformed inputs, 100 clean runs and four forced errors. All 104 supervised workers were reaped. Both safe adapters passed 12/12 and the unsafe baseline passed 1/12.
- Dashboard tests covered 80 cross-runtime controls, archived and live views, hosted access, isolated JavaScript, key and schedule regression checks, and the worker protocol.
- Sites version 5 published with migration 0003. Production health returned 0.9.0, public docs included local setup, anonymous GET /api/local and POST /v1/local/login both returned 401. The live wheel SHA-256 was a32c8ca4ce69b2f00aa6fe568ab4f4d409d2df8e0bc7358c12c7fbc26b49a718. No signed-in production run, paid inference, load test or external onboarding was performed.

## Reproduction

Run from the repository root with Python 3.12, Docker, Node 25, Chrome and dashboard dependencies installed.

```sh
python3 worker/smoke.py
(cd agent-testing && docker build -t agent-lab:phase6 . && AGENT_LAB_TEST_IMAGE=agent-lab:phase6 sh verify.sh)
(cd dashboard && npm test && npm run test:hosted)
export LAB_FRAMEWORK_ENVS="$(mktemp -d)"
for pkg in langgraph==1.3.6 openai-agents==0.30.0 crewai==1.15.54; do
  dest="$LAB_FRAMEWORK_ENVS/${pkg%%=*}"
  python3.12 -m venv "$dest"
  "$dest/bin/pip" install "$pkg"
done
(cd dashboard && node hosted/test.mjs)
```

Leave LAB_FRAMEWORK_ENVS unset to run the ordinary CI path. Framework validation is opt-in. For independent acceptance, use the [field protocol](../VALIDATION.md#phase-5-field-protocol) and record first-use time separately from adaptation time.

The first GitHub run exposed a comparison race after loading single-run evidence. The follow-up build only displays results for the selected run and baseline. The regression explicitly waits for the initial export button before choosing the baseline and verifies the 91.7 percentage point difference.
