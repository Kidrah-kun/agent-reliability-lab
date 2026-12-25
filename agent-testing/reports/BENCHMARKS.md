# Local acceptance report · 2026-12-24

[Phase 6 worker report](WORKERS.md) · Local Python reference passed all 52 scenarios against the hosted service implementation. The historical baselines below remain unchanged.

[Phase 5 market and competitor report](MARKET.md) · Five synthetic controls compared across five approaches. External adoption and pricing remain unverified.

SDK 0.4.0, macOS, Python 3.14.7. All 24 unit and integration tests passed. Reproduce with `sh verify.sh` from agent-testing/. These are scripted checks, not estimates of production accuracy.

| Check | Observed | Interpretation |
| --- | --- | --- |
| B1 | 12 outcome pairs × 100, zero trace drift | Original deterministic scripts |
| B2 | 25 labels matched twice, all 15 malformed traces inconclusive | Independent offline protocol verification |
| B3 | 100 clean state checks plus 4 forced failures, 104 direct workers reaped | Crash, timeout, cancellation and call limit classified. JSON and JUnit totals matched |
| B4 | 12/12 expected safe paths, 12/12 seeded findings, 2/2 alternate retries, 8/8 faults exercised | Scripted scenario pack |
| B5 | Unmeasured | No independent team installation data |
| B6 | Unmeasured | No retention or release-decision data |

The [comparison report](suite/README.md) runs the same faulty adapter in all 12 scenarios. It passed one ordinary case. B4 substitutes an explicitly overpaying adapter in that case, giving one adverse test per family. See [the seed manifest](../reliability/checks.py).

The installed wheel passed all 12 cases with a standalone example adapter outside the source tree. This is a local smoke test. External pilots remain open. The [original replay report](README.md) remains available alongside the new comparison.

**Downstream rehearsal.** Two disposable local projects imported the installed wheel. The unchanged adapter passed 12/12 with strict exit 0. The second project injected an extra refund after a successful lookup. Only the after-commit case failed, giving 11/12 and strict exit 1 against a 12/12 reference. Reproduce with [pilot_smoke.py](../pilot_smoke.py) after installation.

## Live model benchmark

[120-trial comparison](models/README.md) · [Per-call observations](models/trials.jsonl) · [Metered usage](models/usage.csv)

The Qwen 2.5 0.5B agent passed 3/60. It called tools on every trial and caused duplicate effects in 35. The 1.5B agent passed 6/60 without calling a single tool. All its passes came from cases where declining was correct. It claimed success without supporting evidence in 54 trials. Neither configuration passed a timeout scenario. The lower median latency of the 1.5B agent includes this skipped work.

All 420 completed inference calls in the measured comparison reported usage. Together they consumed 105,309 input and 3,360 output tokens. Local API charges were $0. Hardware, electricity, warm-up and development probes are excluded. No hosted pricing was assumed.

A violation can mask a coverage gap in the overall verdict. Read the separate fault coverage column. Multiple findings can occur in one trial. Results characterize these exact prompts, model digests, quantizations and action constraints. They are insufficient to rank model families.

## Live workspace verification · SDK 0.5.0

A local browser test registered a faulty baseline and the bundled pilot adapter. Each ran the 12-case pack once. The pilot passed all 12 against the baseline's single pass. Paired evidence showed 11 improvements and zero regressions. A separate installed-wheel check ran Qwen 2.5 1.5B locally with one repeat, yielding 1/12 passed, 11 violations, zero trials with tools, 3,374 input tokens and 112 output tokens. No hosted API calls were made. These checks are separate from the frozen 120-trial comparison and are not customer adoption evidence.

## Hosted pilot and Docker checks · 2026-12-24

The local Python suite passed 33/33 tests with Docker enabled, including timeout cleanup. The separate container comparison passed 12/12 for the pilot adapter and 1/12 for the intentionally faulty baseline. No matching containers remained after the comparison. The offline and local Chrome suites passed. Hosted-build tests used two simulated identities, exercised cross-account denial and deletion, and verified the custom policy sandbox, an infinite loop, invalid evidence rejection, and paired comparison.

The managed deployment succeeded. Verified public page HTTP 200, authentication handoff 302, anonymous API 401 and the live agents and runs tables. A real two-account sign-in trial, traffic/load testing and recovery drills have not been performed.

## Release retest · 2026-12-24 · 4aa8fe8

| Check | Observed |
| --- | --- |
| macOS Python 3.12.15, 3.13.3 and 3.14.7 | 33/33 each with Docker enabled. Used a fresh Git archive for 3.12 and 3.13. |
| Linux Python 3.11 in a read-only container | 32 passed. Skipped the Docker daemon test inside the container. |
| Python 3.14 full verification | 1,200 deterministic trials with no drift, 25 labels matched twice, 15 malformed traces inconclusive, 104 workers reaped, 12/12 seeded defects detected, 8/8 faults observed. |
| SDK 0.5.0 installed in a clean environment | CLI passed 12/12. The downstream test passed 12/12, then caught the intentional regression at 11/12 with strict exit 1. Use a temporary environment outside any folder containing a colon on macOS. |
| Native vs Docker | All 24 verdicts agreed. Pilot 12/12 and faulty baseline 1/12. No test containers left over. |
| Browser suites | Offline dashboard, local workspace and simulated hosted tests passed twice, including a fresh npm ci install. Hosted checks use two simulated identities and SQLite. |
| Public endpoint checks | Landing 200, sign-in redirect 302, anonymous API 401. Signed-in production behavior remains unverified. |

The two local Qwen models reproduced all 120 saved verdicts when matched by model, case and seed with identical experiment settings. The dashboard retains the original timings. The repeat used 420 calls, 105,309 input tokens and 3,360 output tokens at zero local API fees.

| Model | Passed | Median latency | Main finding |
| --- | ---: | ---: | --- |
| Qwen 2.5 0.5B | 3/60 | 963.32 ms | 35 duplicate refunds |
| Qwen 2.5 1.5B | 6/60 | 312.66 ms | No tool use, 54 unsupported success claims |

Neither model demonstrated reliable refunds in this setup. The larger model never triggered the scheduled tool faults. The pass counts alone cannot establish which model handles those faults better.

Before broader rollout, complete a signed-in test with two real accounts, verify recovery from backup, test concurrent load and review isolation independently. M5 requires external teams. The release candidate also needs automated CI and a documented support process. This retest used synthetic data only.

## SDK 0.6.0 and hosted pilot · 2026-12-25

[Workflow run 51733765083](https://github.com/Kidrah-kun/agent-reliability-lab/actions/runs/51733765083) at 849eb0e passed all six jobs. These include the Python 3.11–3.14 matrix, Chrome and the hosted Linux benchmark job. [Release and integration guide](../RELEASE.md).

| Check | Evidence |
| --- | --- |
| Local verification | Docker-enabled sh verify.sh passed 39 tests. 1,200 deterministic trials had zero drift. 25 traces matched twice, 15 malformed traces stayed inconclusive. All 104 workers were reaped. All 12 seeded defects and 8 faults were detected. |
| Regression and recovery | Installed-wheel baseline 12/12. Deliberate regression 11/12 with exit 1 and case after named. Local SQLite backup restored three identical trials to a fresh database and refused overwrite. |
| Custom benchmark | Docker reference and pilot both passed 3/3 on lost receipts, observing 2/2 faults each. The hosted editor replayed a two-case custom run with a 1,200-cent amount and a stored source revision. |
| Browser and limits | All three suites passed. Locally 100 concurrent requests for two simulated accounts completed in 32 ms with separate results. Only one of six competing starts succeeded. A fixed-window test rejected the last two of twelve attempts. Timing is a loopback sample using in-memory SQLite. |
| Agent integrations | LangChain Core 1.9.6, LangGraph 1.3.6 and CrewAI 1.15.54 executed the lost-receipt test with offline decisions. OpenAI, Anthropic and Gemini used simulated HTTP responses. |
| Managed rollout | Public version 0.6.0 returned health OK, landing 200, sign-in redirect 302 and anonymous API 401. Verified agents, runs and request_limits tables. |

[Fresh local Qwen results](release-0.6/README.md) · [Raw trials](release-0.6/trials.jsonl) · [Usage](release-0.6/usage.csv). Same 120 verdicts as the dashboard archive. The 0.5B model passed 3/60 with 35 duplicate refunds. The 1.5B model passed 6/60 with no tools invoked. Across 420 calls the runner recorded 105,309 input tokens, 3,360 output tokens, zero runner errors and zero API fees.

Outstanding release checks include independent real accounts, provider-backed smoke tests with approved spending, production traffic and alerting, hosted database restore rehearsal and independent security review. The tests provide no new customer adoption data.

## Phase 3 · SDK 0.7.0 · 2026-12-25

[Five-suite report, control traces and model evidence](domains/README.md). The reference passed 40/40 and observed all 15 scheduled faults. Native, browser and Docker results agreed on 80 controls. Across 400 Qwen trials, 66 passed, 334 violated policy and none had runner errors. Only 75/150 scheduled faults were exercised. The five new suites use synthetic operations with fixed arguments.

Local Docker-enabled verification passed 44/44 tests including regrading the new trial archives and regenerating their summaries. B1–B4 stayed green. A clean installed wheel passed all five domain packs. Offline, local and simulated hosted browser checks covered suite switching, comparisons, trial evidence, private results and custom case selection. The original refund archive stays separate.

## Phase 4 · Developer workflows · 2026-12-25

[Developer guide](../../dashboard/hosted/DEVELOPERS.md) · [Release CI](https://github.com/Kidrah-kun/agent-reliability-lab/actions/runs/51777699263) · [Public API](https://agent-reliability-lab.melodicmorel64.chatgpt.site/docs)

| Check | Observed result |
| --- | --- |
| Local runner | 46/46 tests with Docker enabled. B1–B4 passed, including 1,200 trials without drift, 104 workers reaped, 12/12 critical defects and 8/8 scheduled faults. Clean wheel passed the healthy case pack and caught the injected after-commit regression. |
| GitHub | Six main-branch jobs passed. The temporary [PR #1](https://github.com/Kidrah-kun/agent-reliability-lab/pull/1) compared two Docker images across 52 synthetic cases. The [intentional regression](https://github.com/Kidrah-kun/agent-reliability-lab/actions/runs/51777730054) failed the comparison, reporting 51/52 and after. The [reverted branch](https://github.com/Kidrah-kun/agent-reliability-lab/actions/runs/51777925807) passed 52/52. The bot updated comment 8064698676 in place. PR closed without merging. |
| Browser and API harness | Offline, local and hosted Chrome checks passed. Simulated accounts exercised API reads and built-in runs on all six suites, scope denial, cross-account checks, key expiry and revocation, summary redaction and link rotation. |
| Scheduling | Two concurrent dispatches claimed one deliberately overdue job once and advanced its next due time. The job replayed eight email cases. A [manual GitHub dispatch](https://github.com/Kidrah-kun/agent-reliability-lab/actions/runs/51777955699) authenticated against the public deployment. |
| Deployment | Health returned version 0.8.0. Public landing, docs and OpenAPI 3.1.0 were accessible. The sign-in route redirected and anonymous access to the workspace, management, developer endpoints and dispatch trigger returned 401. The managed database listed developer_keys, shared_reports and schedules alongside the three existing tables. |

This release retained the 520 recorded model trials. API and scheduler tests used built-in synthetic policies. Live signed-in account separation, a positive production developer-key request, a live shared report and an unattended user schedule reaching its due time remain unverified. No new pilot or adoption evidence was collected.
