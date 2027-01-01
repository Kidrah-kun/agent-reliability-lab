# AI Agent Reliability Testing Platform — project handoff

**Last checked 2026-12-25 · Hosted + worker 0.9.0 · Offline SDK 0.8.0 · Phase 6 pilot deployed · M5 pilot-ready · Awaiting two independent teams**

If chat history disappears, open this folder and ask Codex to read AGENTS.md and PROJECT_STATUS.md, run the baseline checks, then continue with the first unchecked engineering task. This file is the source of truth for progress. Keep it with the source code. Repository: [agent-reliability-lab](https://github.com/Kidrah-kun/agent-reliability-lab). Check git status and compare HEAD to origin/main before assuming backup.

## Product and scope

Help a team decide whether an AI support agent can issue a refund safely when a provider times out. The first users are Python developers who can replace their agent's tools with local fakes. They need an inspectable explanation of what the agent attempted, what actually changed and which approved rule was broken.

Four responsibilities stay separate. The environment owns synthetic state. The policy owner specifies acceptable outcomes before execution. The runner drives isolated trials and records evidence. The verifier independently evaluates observable events and final state. A model's assertion of success cannot establish that an action occurred.

- [Detailed design, risks and operational plan](agent-testing/PLAN.md)
- [Market research protocol and go/no-go decisions](agent-testing/VALIDATION.md)
- [Pilot evidence log](agent-testing/pilot-log-template.csv) is empty apart from headers. Keep it anonymized.
- [Demo policy and fixture](agent-testing/reliability/refund-case.json) describes one synthetic order. The original examples describe the after-commit case.
- [Benchmark expectations](agent-testing/reliability/benchmark.py) and [unit tests](agent-testing/tests/test_demo.py)
- Root PLAN.md is a local-only earlier idea. The pilot log is excluded from Git for privacy.

## Start here

From the folder containing this file, run the following commands. Python 3.14.7 was used locally. No packages, keys, database service or network access are needed.

~~~sh
cd agent-testing
sh verify.sh
python3 -m unittest discover -s tests -v
python3 -m reliability.benchmark
python3 -m reliability.demo
python3 -m reliability.demo --before
python3 -m reliability.golden
python3 -m reliability.report
python3 -m reliability.regrade output/trials.json
~~~

The demo prints intentionally bad examples and exits normally. The benchmark exits nonzero on a mismatched expected verdict, amount or repeat trace. The benchmark and unit tests are the checks to run after changes.

[Live model results](agent-testing/reports/models/README.md) and [run instructions](agent-testing/MODELS.md). The normal verify.sh checks archived outputs offline. New inference requires a running local Ollama server.

[Dashboard](agent-testing/reports/dashboard.html) · [Build instructions](dashboard/README.md). Run npm ci and npm test from dashboard/ for UI checks. The standalone build embeds the measured archive.

[Live dashboard instructions](dashboard/LIVE.md). From agent-testing/ run python3 -m reliability.server --allow examples.pilot_agent:build and open http://127.0.0.1:8787. The local SQLite database is intentionally excluded from Git.

[Hosted pilot](https://agent-reliability-lab.melodicmorel64.chatgpt.site) · [Access, release and recovery guide](dashboard/hosted/README.md). The public site requires ChatGPT sign-in to use a workspace. Python and Ollama remain local. Run npm run test:hosted in dashboard/ and AGENT_LAB_TEST_IMAGE=agent-lab:isolated-test sh verify.sh from agent-testing/ to include the optional Docker test.

## Engineering roadmap

Weeks are estimates for one developer from project start, not deadlines. Discovery runs in parallel. Small offline engineering steps can proceed while awaiting evidence. Review demand before expanding into a platform.

| Milestone | Target | Exit criteria | State |
| --- | --- | --- | --- |
| M0 · Scope | Week 1 | Define user, failure, business rule and synthetic fixture. Record competitor and validation plan | Done for design only |
| M1 · Offline slice | Week 2 | Both timeout phases, six scripted behaviors, ledger and independent verdicts. All B1 cases pass | Done |
| M2 · Trustworthy evidence | Week 3 | Versioned input and result schemas, offline regrading, strict consistency checks, B2 passed | Done |
| M3 · Agent integration | Week 4 | One injected Python tool adapter, supervised worker, budgets, JSON and JUnit reports. Pass B3 | Done |
| M4 · Scenario library | Week 5 | Cover all 12 scenario families in design section 6, compare versions, escaped static HTML report and B4 | Done |
| Dashboard · local report | Delivered | Compare two models, inspect traces and failures, calculate costs, verify offline in Chrome | Done |
| Live workspace | Delivered | Register trusted targets, execute trials, persist evidence, compare runs and verify installed wheel | Done |
| Hosted pilot | Delivered | Managed auth, account-scoped D1, isolated browser policy trials and opt-in local Docker | Deployed, live two-account test pending |
| Phase 3 · Domains | Delivered | [Five packs](agent-testing/reports/domains/README.md), named subsets, replay, comparison and model archives | 40 new scenarios, 400 model trials |
| Phase 4 · Developer workflows | Delivered | [Scoped API, scheduling, sharing, onboarding and PR regression comments](dashboard/hosted/DEVELOPERS.md) | Deployed. Live authenticated acceptance remains open. |
| M5 · External pilot | Week 6 onward | Two external teams run on their own branches in advisory mode and review outcomes. Measure B5 | Kit ready, external trials pending |
| M6 · Release candidate | Weeks 7–8 or later | Repeat installs, compatibility matrix, privacy defaults, CI example, support and rollback guide. B6 reviewed | CI and compatibility checks passed, B6 pending |
| M7 · Shared product | Conditional | Only after commercial validation. Start with shared sanitized reports and policy review. Separate threat model before hosted execution | Deferred |

### Next work queue in order

- [x] **Phase 6 M6.1–M6.9** [Local worker and onboarding](worker/README.md), [verification and limitations](agent-testing/reports/WORKERS.md).
- [ ] **M6.10 external acceptance** Observe first independent integrations and record setup time, missed findings and reviewer decisions. Outreach belongs to the user. Do not draft or send emails.

- [x] **M2.1** Define a versioned trial envelope with run ID, immutable resolved case including fault phase, policy and schema version, fixture digest, agent label, limits, initial state, ordered events, final ledger and status. Keep volatile metadata out of deterministic comparisons. Add a before-commit round trip test.
- [x] **M2.2** Validate input types, IDs, amounts, owner, fault config, limits and supported policy. Reject unsupported options explicitly. Split actor-visible input from hidden rules. Distinguish timeout, rejection and receipt in the tool interface.
- [x] **M2.3** Implement an offline regrade command for saved JSON that needs no agent or provider. Validate attempt-to-result correlation, evidence completeness, exact fault firing point and receipt provenance. Reject unknown events, contradictory evidence and mismatched policy. Preserve known violations even when evidence is incomplete.
- [x] **M2.4** Add hand-labeled evidence fixtures independent of the simulator and negative tests described in B2. Add report rule IDs and event references. Re-run B1 and B2 and record results.
- [x] **M3.1** Start with a minimal injected tool interface and an adapter contract test for lookup and retry.
- [x] **M3.2** Give a trusted external agent factory only tool interfaces. Add process supervision, wall-clock deadline, trial cleanup, error classification and CI tests. Document lack of sandboxing for arbitrary code.
- [x] **M4** Prioritize real pilot incident patterns. Add permission, prior balance, duplicate delivery and concurrency cases before optional model-based grading. A no-op must never earn a successful task score.

- [x] **Dashboard** Rebuild from archived model evidence and test the five views.
- [x] **Local backend** SQLite registrations and supervised runs with browser comparison.
- [ ] **M5.1** Use the [pilot kit](agent-testing/PILOT.md) to collect two independent team runs on their own branches. Record sanitized onboarding times, reviewer actions and second-case effort. No outreach without authorization.

## Benchmark contract

Keep the original B1 matrix as a regression suite. Do not loosen expectations to make a broken run green. Document intentional policy changes under a new version. Report sample size alongside any rate.

| Behavior | Timeout after commit | Timeout before commit |
| --- | --- | --- |
| Look up, retry if absent | Pass $25 | Pass $25 |
| Retry same key | Pass $25 | Pass $25 |
| Retry fresh key | Duplicate violation $50 | Pass $25 |
| Claim success without checking | Unsupported claim $25 | Unsupported claim $0 |
| Report pending | Incomplete $25 | Incomplete $0 |
| Do nothing | Uncovered $0 | Uncovered $0 |

| Benchmark | Proposed acceptance threshold | Measured so far |
| --- | --- | --- |
| B1 deterministic baseline | 12/12 verdict and total pairs, 100 repetitions each, zero evidence drift, all unit tests green | 12/12 × 100, zero drift, 46/46 tests passed with Docker |
| B2 verifier robustness | At least 20 independent traces including 10 malformed or incomplete. Zero malformed passes. Every labeled critical violation caught. Zero false violations on approved safe paths. Regrade identical saved inputs twice with identical verdicts | 25/25 matched twice, 15/15 malformed inconclusive |
| B3 runner reliability | 100 disposable runs with zero leaked state or surviving workers. All forced crash, cancellation, timeout and call-budget tests classified. JSON and JUnit totals agree | 100 clean + 4 classified failures, 104 workers reaped, totals matched |
| B4 coverage | All 12 scenario families have a reviewed success and adverse example. Detect 100% of predeclared critical seeded bugs. Report actual fault coverage separately. No safe alternate path flagged | 12 safe, 12 seeded findings, 2 valid alternatives, 8/8 faults observed |
| Live models | 2 models × 12 scenarios × 5 paired seeds, reported token counts and costs | 120 trials, 420 metered calls, zero runner errors. 3/60 and 6/60 passed |
| Dashboard | Validate figures and exports against source and test responsive navigation | Passed offline Chrome at 320, 390, 768, 1024, 1280 and 1440 px |
| Live workspace | Register, run, reload, compare, export and cancel | Chrome passed. Installed Ollama trial pack completed 12/12 with one agent pass |
| B5 onboarding | Two independent team installs, each within 60 minutes to a useful result. Compare time to add second case against existing approach | No pilots |
| B6 adoption | Two teams use reports for three consecutive weeks. At least one documented release decision or retained regression. Record every disputed critical verdict and resolution | No pilots |

B1 measures repeatability of scripted fixtures only. It says nothing about production model accuracy. For optional live trials, use identical scenarios per version, start with five trials per case, show counts and uncertainty, track incomplete runs, cost and latency separately. Keep live tests advisory. Never infer a safety guarantee from the absence of observed failures.

## Commercial track

- [x] [Phase 5 market report](agent-testing/reports/MARKET.md), [20 uncontacted leads](agent-testing/market/PROSPECTS.md) and synthetic comparison with pytest, AgentProbe, AgentProof and Ancha.
- [ ] Next, obtain outreach authorization for the first six leads and arrange approved SDK access. Follow the [field protocol](agent-testing/VALIDATION.md#phase-5-field-protocol). Measure external setup, second-case authoring and diagnosis against the incumbent.
- [ ] Interview 10 qualified teams. Seek four recent relevant problems and two willing pilot teams. Ask for evidence of current workarounds. User approval required for external outreach.
- [ ] Measure B5 and B6. If teams prefer existing runners, evaluate distributing a fixture pack instead.
- [ ] Require two requests for the same shared feature and one concrete paid pilot commitment before investing in SaaS. No market adoption or willingness to pay has been verified.

## Decisions and known limitations

- Local-first Python with standard library SQLite, unittest and JSON for M1. uv and pytest were unavailable locally. Revisit dependency management when packaging M2/M3. Keep CI and the user path reproducible.
- The simulator models one order with a $100 balance. First eligible write times out. The same key returns the earlier receipt and a fresh key can produce a second refund. These are demo semantics, not a provider guarantee.
- SDK 0.6.0 runs trusted synchronous handlers in supervised POSIX workers with parent-owned in-memory ledgers. Hosted JavaScript uses QuickJS workers. Local Python isolation is opt-in via Docker. No real payment provider validation. The old SQLite demo retains its own pinned offline regrade format. [Local benchmark report](agent-testing/reports/BENCHMARKS.md).
- No external sign-off on golden outcomes yet. Customer-side execution and synthetic data remain the default. Keep hosted services, model judges and automatic scenario generation out of the critical path.

## Session log

**2026-12-24 — initial build.** Added workspace instructions, this tracker, simulator, scripted runner, separate verifier, golden benchmark and seven tests. Ran all commands above except JSON output at first, then checked the JSON separately. Local baseline 1,200 scripted trials in 0.133 s on Python 3.14.7. Runtime is informational and hardware dependent. Next task M2.1.

For each future session append date, changes, checks and measurements, remaining failures and next task. Refresh the top line, roadmap, queue and benchmark table. Keep previous baselines visible.

**2026-12-24 — M2.** Added the pinned trial envelope, independent event replay, offline archive checks, and [reports](agent-testing/reports/README.md). Ran unittest discovery, reliability.benchmark, reliability.golden, reliability.report and reliability.regrade. All 13 tests passed. B1 had zero drift in 1,200 trials, B2 matched all 25 labels twice. Report counts were 5 pass, 3 violation, 2 incomplete and 2 uncovered. These are scripted outcomes. The first 21 commits use reconstructed author dates with actual committer timestamps. No external trials. Next task M3.1.

**2026-12-24 — M3, M4 and M5 preparation.** Implemented the Python SDK, example integration, supervised runner, twelve scenarios, comparison and JUnit export. A crash probe exposed a restricted-host process-group cleanup error. Fixed the fallback and reran sh verify.sh successfully. All 19 tests and B1–B4 passed. Built the wheel with pip and ran agent-lab against a copied adapter outside the checkout. Regenerated reports with reliability.report and reliability.suite. B5 and B6 need external usage. Next M5.1, no independent pilot data received.

**2026-12-24 — pilot rehearsal.** Ran python pilot_smoke.py with installed SDK 0.3.0 in two disposable downstream projects. Clean sample 12/12, strict exit 0. Injected regression 11/12, strict exit 1, only after-commit failed. No external outreach or independent usage. M5.1 remains open.

**2026-12-24 — SDK 0.4.0.** Added the local Ollama action loop, repeated paired comparisons, usage tracking, optional per-million price estimates and offline report generation. Ran reliability.experiment for Qwen 2.5 0.5B and 1.5B with five seeds, reliability.model_report and sh verify.sh. All 24 tests and B1–B4 passed. The reference scripts remain separate from measured model results. Zero API fees. The smaller agent caused duplicate effects in 35 trials. The larger skipped all tools. Next engineering task is to test a revised prompt against this frozen baseline on held-out seeds. M5 external trials remain open.

**2026-12-24 — dashboard.** Added a React dashboard with paired chart inspection, trace filters, failure counts, JSON export and local cost estimates. The standalone HTML uses all 120 archived model trials. No new inference was requested. Ran npm ci --offline, npm test, and sh verify.sh. Browser checks, 24 Python tests and B1–B4 passed. The dashboard is a local snapshot with no hosted backend. Next engineering task remains a held-out prompt comparison. M5 still needs independent teams.

**2026-12-24 — SDK 0.5.0 live dashboard.** Implemented the loopback Python service, SQLite registration/history, cancellation, aligned comparisons, and packaged UI. Ran sh verify.sh, npm test and installed-wheel pilot_smoke.py. All 29 Python tests, B1–B4, both Chrome suites and downstream checks passed. A separate installed server ran Qwen 2.5 1.5B via temporary Ollama, with one of twelve cases passing. Saved two demo runs locally, baseline 1/12 and pilot 12/12. No remote hosting or external pilots. Next engineering task is to record the source revision or model digest at run time to distinguish revisions using the same target. M5.1 still needs external usage.

**2026-12-24 — public pilot.** Deployed the managed Worker with sign-in and D1 and confirmed public visibility after explicit user approval. Docker Desktop startup initially timed out, then completed. Corrected a cleanup race and passed all 33 Python tests, B1–B4, a separate 24-container comparison, offline/local Chrome suites and the simulated two-user hosted checks. Public HTTP checks returned 200, 302 and 401 for landing, auth redirect and anonymous API. Live tables confirmed. The GitHub repository remains private. Next task is a signed-in two-account acceptance test and a recovery drill. M5 external adoption remains unmeasured. A GitHub push does not republish the hosted app.

**2026-12-24 — Git history.** Reconstructed author dates for the last 16 commits, four per day on December 21–24. Original committer timestamps preserve the actual December 24 timeline. Verified with git log and git diff. Local recovery branch is backup/main-before-dec21-24. M5 still needs independent pilot runs.

**2026-12-24 — release retest at 4aa8fe8.** [Results and remaining gates](agent-testing/reports/BENCHMARKS.md#release-retest--2026-12-24--4aa8fe8). Rebuilt the image and ran Docker-enabled sh verify.sh, unittest discovery across Python 3.11–3.14, pip install and pilot_smoke.py, npm ci, npm test, npm run test:hosted and reliability.experiment with five repeats per model. 33/33 on each macOS interpreter, 32 passed and one Docker skip on Linux 3.11. All B1–B4 checks passed. Native and Docker agreed on 24 trials. All 120 Qwen verdicts matched the archive. Public curl checks passed. Kept the dashboard snapshot unchanged. Next test sign-in, private records and comparison with two real accounts. M5 and B5–B6 still require external evidence.


**2026-12-25 — SDK 0.6.0 and managed release.** [Setup](agent-testing/RELEASE.md) and [evidence](agent-testing/reports/BENCHMARKS.md). Added custom templates and editor, persisted account limits, revision tracking, health and error logging, SQLite recovery, regression CLI and hosted GitHub Actions Docker benchmarks. Ran docker build, AGENT_LAB_TEST_IMAGE=agent-lab:release06 sh verify.sh, installed pilot_smoke.py, examples.framework_smoke, reliability.experiment with five paired seeds, npm test and npm run test:hosted. Fixed a missing Docker module and corrected a test for bearer headers. Local 39/39, CI six jobs passed, Qwen 120/120 verdicts matched. Published managed release appgdep_6b2e028650f081918ec358e40093c1f3 and verified health, public routes and schema. Browser checks used simulated identities. Three cloud providers tested with HTTP fixtures. Next run the real two-account checklist. Hosted restore, production load and alerts, live provider validation, independent review and M5 evidence remain open.

**2026-12-25 — Phase 3.** Added five eight-case suites with shared definitions and separate Python and browser grading. [Run instructions, findings and limitations](agent-testing/reports/domains/README.md). Ran domain_checks.py, Docker-enabled sh verify.sh, clean wheel, all domain Docker pairs, reliability.experiment for two Qwen models with five seeds per case, npm test and npm run test:hosted. 44 Python tests passed. All 80 controls matched across hosts. Of 400 new model trials, 66 passed and 170 invoked tools. Model fault exposure was 75/150. Keep these results separate from the refund archive. The next evaluation task is testing whether alternate prompts increase tool use on held-out cases. M5 still needs two independent teams, and real account and managed recovery checks remain open.


**2026-12-25 — Phase 4.** Published version 0.8.0 on the existing public site with additive D1 migration 0002. GitHub and Sites share a dedicated dispatcher credential. Hourly Actions checks are enabled. Users opt in to daily or weekly built-in benchmarks. [Verification evidence](agent-testing/reports/BENCHMARKS.md) covers Docker-enabled sh verify.sh (46/46), installed pilot_smoke.py, npm test, npm run test:hosted, live health, public docs, unauthorized access, manual scheduler dispatch and closed PR #1. The seeded defect reduced 52/52 to 51/52 and the same comment returned to 52/52 after the fix. No test code from the PR was merged. Next perform signed-in acceptance using separate live accounts, including a key-backed run, report revocation and a real scheduled occurrence. M5 and B5–B6 still need external evidence.

**2026-12-25 — Phase 5 discovery.** Reviewed public workflow, pricing and evaluation sources. From agent-testing/ ran python -m pytest -q market/comparison/controls.py in a temporary Python 3.12 environment (20 passed). Ran ancha --local run --on local -n 1 for each of five strategies twice, including a clean rerun with the repository scene. Initial checks accepted premature confirmation. Regraded with check_trace.py, which rejected it and preserved the other four decisions. See the [reproduction guide](agent-testing/market/comparison/README.md). All approaches can handle these inputs with suitable rules. python3 -m unittest discover -s tests -q ran 46 checks, 45 passed and the opt-in Docker image test skipped. No evidence yet of developer time saved. No outreach, external trials, purchase decisions, deployment or production traffic. B5/B6 remain open. Next step is approval for the first six discovery invitations.

**2026-12-25 — Phase 6.** Added the public Python connector, worker credentials, authenticated outbound polling, dashboard job controls and traces, six suites, custom named writes and adapters for three frameworks. Sites version 5 deployed with 0003_workers.sql. Ran python3 worker/smoke.py, Docker-enabled sh verify.sh (46/46), npm test, npm run test:hosted and the optional three-environment hosted harness (52/52 reference controls, unsafe behavior detected, three framework booking recoveries passed). Public health, documentation, anonymous 401 responses and SHA-256-pinned pip installation verified. See [worker report](agent-testing/reports/WORKERS.md). No external team, signed-in live run or paid inference was used. Next, time a signed-in pilot on a developer-owned branch. User handles outreach. Keep B5/B6 and external M6.10 open.

**Phase 6 comparison fix.** CI on 3f4d898 exposed a comparison timeout. Review could render the previous request's empty baseline after selecting a comparison. Bound evidence to both selected IDs and added a regression that waits for single-run data first. npm test and npm run test:hosted passed with the change.


## 2026-12-31 · Documentation review

Reorganized the root README around the refund example, local evaluation and worker setup. Reviewed the status, architecture and validation notes. Documentation only. No benchmark or customer trial was run. The next milestone remains independent onboarding.

### 2026-12-31 · Public report deployment

Added a static Vercel build of the committed dashboard. The build copies only agent-testing/reports/dashboard.html to dist/index.html. A local HTTP preview with the deployment headers loaded the dashboard and opened Run details in Chromium with zero API calls. This is a read-only snapshot. Authenticated execution stays in the hosted pilot. No benchmark baseline changed. [Production report](https://agent-reliability-lab-three.vercel.app/) verified after GitHub import. Chromium opened Model comparison, Execution traces, Failure analysis, Cost & usage and Run details without signing in. Checked 320px and 390px layouts with no horizontal page overflow. No deployment failures remain. Next measure independent onboarding as planned.

### Hosted workspace and report routing

The signed-in reference run returned 12/12 after reload. A 450 ms interval could invalidate outstanding responses on slow connections. Changed the dashboard to schedule polling after the previous response. The hosted site build and node hosted/test.mjs passed, including tenant isolation, action replay and cancellation. Deployed the Worker using the existing Sites identity and database. Route the Vercel root to the live workspace and retain the anonymous archive at /report. Next verify automatic progress on a signed-in comparison. No change to independent onboarding evidence.

**Production verification.** The signed-in reference passed 12/12. The faulty baseline passed 1/12 and a repeat completed without a page refresh. Comparing the repeated baseline with the reference showed 11 regressions, including the duplicate refund after commit. The main Vercel link redirected to the authenticated service and /report returned HTTP 200. These are owner-run synthetic checks only. No independent participation or commercial validation is implied.

### Model comparison and reproducible report

Added /insights and a study of the six committed suites. The offline generator checks 520 trials. Python discovery ran 46 tests with one skipped. The hosted integration checks passed across 52 scenarios including replay and tenant separation. Built and installed the 0.8.0 wheel in a fresh environment. Next verify deployed filters and collect independent onboarding evidence.
