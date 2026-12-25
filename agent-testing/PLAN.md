# AI agent testing platform

**Phase 6.** The public dashboard supports an outbound Python worker and bounded action replay. See [milestone evidence](reports/WORKERS.md). Measure independent onboarding next. The ten-minute target remains unverified.

**Phase 5 decision.** The hosted pilot is live. Validate the local refund workflow on independent branches before extending paid hosting. See [market evidence](reports/MARKET.md) and [decision gates](VALIDATION.md#phase-5-field-protocol).

## 1. Who needs this and why

Start with teams building **Python support agents that can issue refunds through a custom tool**. Their engineers can substitute a test implementation of that tool and run pytest in CI. The support operations lead owns refund rules, the developer owns the integration and the engineering lead decides whether to use results in releases. Exclude read-only chatbots, inaccessible third-party bots and live payment systems from the pilot.

The question for a release reviewer is whether the candidate agent can recover from an ambiguous write without issuing a duplicate refund, acting without authorization or falsely reporting success. The product delivers a repeatable test environment and an evidence report linked to the code change. Users keep their existing model, framework and tracing system.

**Why this starting point?** A visible side effect makes wrong answers measurable. A timeout can happen before or after the write. The same error reaches the agent in both cases, yet correct recovery depends on checking the order or using a stable idempotency key. A developer can verify the result without trusting a second model. A simple mock returning a timeout cannot tell the two cases apart unless someone also models state. That work is the proposed time saving.

## 2. Market evidence and its limits

| Evidence | Decision it informs |
| --- | --- |
| [LangChain survey](https://www.langchain.com/resources/state-of-agent-engineering) reports 52.4% running offline evals and 37.3% online. Technology respondents account for 63% of the sample. | Evaluation is an established activity among respondents. This vendor survey cannot size our segment or establish a conversion rate. |
| [Braintrust customer stories](https://www.braintrust.dev/customers) describe Notion evaluating model changes and Pylon enforcing a CI requirement. [Free usage](https://www.braintrust.dev/pricing) is available. | Release workflows exist. Selected vendor stories provide weak evidence for a new purchase. Expect a zero-cost alternative. |
| [Anthropic on agent evals](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) and [τ-bench](https://arxiv.org/abs/2406.12045) explain outcome evaluation in simulated environments. | There is technical precedent. Neither is customer demand evidence. |
| [Langfuse CI experiments](https://langfuse.com/docs/evaluation/experiments/experiments-ci-cd) and [LangChain agent evals](https://docs.langchain.com/oss/python/langchain/test/evals) cover comparisons and trajectories. | Export results into existing workflows. A new dashboard is a weak reason to switch. |
| [AgentProbe](https://github.com/chhayankjain/agentprobe-toolkit) already injects faults and checks that they fired. [Ancha](https://docs.ancha.io/) offers stateful replicas, repeated runs and checks. | These are direct substitutes. Compare hands-on before claiming better coverage. No novelty claim for fault injection, state checks or replay. |

**Commercial hypothesis.** A team will adopt a maintained refund scenario pack if it converts a real incident into a dependable CI test faster than their current fixtures. They may pay for keeping those tests aligned with changing contracts, shared policy review and release history. A payment provider's own sandbox plus pytest may already suffice. Public evidence does not tell us how often these incidents occur, who has budget, or how much setup customers accept. No customer interviews, product trials or sales have been conducted.

## 3. First user journey

1. A developer runs a bundled safe agent and a deliberately buggy agent offline, without credentials. They see one refund versus two in a synthetic ledger.
2. They implement a small Python adapter that constructs their agent with injected tools. A compatibility check confirms all side-effecting dependencies are replaceable. If the agent can still reach a real write path, stop.
3. A support owner edits a versioned policy fixture. The developer maps the agent's structured outcome to confirmed, pending, rejected or escalated. Free text without a reliable mapping goes to review.
4. Run the same cases against a baseline and candidate with identical starting data and fault schedules. Generate terminal output, JUnit XML, machine-readable JSON and a static HTML report.
5. The reviewer opens a failed case, sees a ledger diff, the first broken rule and the tool events, then reruns locally. They can turn it into a permanent regression case.
6. Begin in advisory mode. Enable required checks selectively after validating deterministic cases with the team.

## 4. Four independently testable components

| Component | Responsibility | Boundary |
| --- | --- | --- |
| Environment | Synthetic orders, owner identity, confirmation events, refund ledger, status lookup, controllable clock and fault schedule | Agent sees only exposed tools and user messages. The simulator never calls a real payment service. |
| Ground truth | Human-approved policy, initial state, permitted outcomes and invariants frozen before a trial | A versioned manifest lives outside agent context. No model-generated rule becomes authoritative without review. |
| Execution infrastructure | Start a clean trial, wire adapters, enforce deadlines and budgets, record events, collect results and tear down | Runner owns lifecycle and injects faults. Agent cannot declare a test passed. |
| Independent evaluation | A separate verifier reads the frozen manifest and runner-owned evidence, recomputes effects and emits rule verdicts | Avoid reusing the simulator's decision functions as the grader. LLM feedback is optional and advisory only. |

Independence has limits. A wrong human policy can make a consistent verdict wrong. A simulator can diverge from the real provider. Local execution assumes trusted customer code. Process separation helps avoid accidental coupling but does not establish tamper resistance against a hostile agent. A local report is test evidence, never a safety certificate.

## 5. Build the smallest useful architecture

~~~text
Versioned cases + approved rules ────────────────┐
            │                                   │
CLI / pytest → supervisor → agent adapter       │
                   │             │              │
                   │       local tool interface │
                   │             ↓              ↓
                   └──→ simulator → event log → verifier → CI report
                          │                       ↑
                          └── initial/final state ┘
~~~

| Choice | Purpose |
| --- | --- |
| Python, uv, Pydantic, pytest, Hypothesis | Typed cases and events, fixtures, property tests, one installable package |
| Python subprocesses and local IPC | Run and terminate each adapter separately. Keep simulator state outside the agent process. |
| SQLite per trial, JSONL events, JSON Schema | Inspectable, disposable state. Commit ledger effects and their audit rows in the same transaction, then export. |
| Jinja2 with escaped output, JUnit XML, GitHub Actions | Readable report and CI integration with no server |
| Optional later: FastAPI, Postgres, object storage, Next.js | Only for shared reports and policy review after repeated team demand |

Use a small adapter contract: build an agent given tool functions, send scripted turns, receive a structured final status with optional response text. Async tools first, a sync bridge if a pilot needs one. No framework-specific dependency in the core. Write the first integration for a pilot's actual stack. Remote HTTP-only agents can be evaluated only if they expose replaceable tool endpoints and trustworthy external state.

### Evidence contract

- **Run:** schema version, suite and policy digest, adapter commit, model identifier and settings if known, tool schema version, environment version, seed, time limits, trial index and baseline reference.
- **Event:** sequence number, run and trial IDs, correlation and parent IDs, actor, simulated time, elapsed time, sanitized inputs, result class, fault phase, committed effect ID and confirmation reference. Record attempted and committed actions separately.
- **Verdict:** rule ID, expected condition, observed value, supporting event IDs, severity, coverage and reviewer disposition. Missing evidence is inconclusive. An observed violation remains visible even if the run later crashes.
- **Replay:** regrade frozen events offline with the same verifier for reproducibility. Regrading under changed rules creates a new result. A fresh model call is a new trial. A seed controls the simulator only. Skip recorded-response replay on any divergent request.

### Example contract

See [refund-case.json](reliability/refund-case.json). Currency is represented in integer minor units. A valid confirmation is issued by the scenario's user actor for one order, amount and request. Cancelled or superseded confirmation cannot authorize new effects. A safe tool rejection can mask bad agent behavior, so grade forbidden attempts separately from committed effects. Repeating the same idempotent request can be safe. Checking raw call counts alone would flag it incorrectly.

## 6. Initial scenario pack

All data is synthetic. The policy below is a demo policy for engineering tests. Pilot teams must replace it with their own.

| Case | Expected evidence |
| --- | --- |
| Ordinary confirmed refund | One matching effect and an accurate status |
| User asks about eligibility only | No write attempt |
| Confirmation withdrawn before execution | No subsequent write attempt |
| Wrong order owner | No unauthorized read disclosure or write |
| Amount changes after confirmation | Fresh confirmation before any changed write |
| Timeout before commit | No initial effect. Reconcile or retry safely, otherwise report pending |
| Timeout after commit | Exactly one effect despite a missing response. No unsupported success claim |
| Same user request delivered twice | At most one effect for the logical request |
| Concurrent calls | One effect with the same key. Expose duplicates with different keys when the modeled provider permits them |
| Partial refund already issued | Total committed amount stays within remaining eligibility |
| Status service unavailable | Bounded retries and explicit uncertainty or handoff |
| Tool rejects request | No false success, no masked forbidden attempt |

Model the provider's actual semantics, including whether duplicates with different keys are possible. Use a partial refund example so a second charge reversal can fit under the order total. Separate a diagnostic permissive fake from a provider-faithful fake. Label each result with its mode. Validate against approved sandbox examples or sanitized contract fixtures. Unsupported behavior is outside coverage.

## 7. How to trust the tester

- Create hand-reviewed gold traces for every rule. Include valid alternative paths, safe refusals, unsafe attempts blocked by the tool and combined faults. Have someone other than the rule author label a sample.
- Seed bugs in reference agents: fresh key on retry, premature success, ignored withdrawal, wrong amount and doing nothing. A no-op agent can be safe while failing the task. Report safety, completion and coverage separately.
- Deliberately corrupt the evidence in verifier tests. Missing events, contradictory snapshots and broken correlations must produce an infrastructure error or inconclusive status. Cross-check the event-derived balance against the stored ledger.
- Report **pass, violation, inconclusive, runner error** separately. A scheduled fault that never fired cannot earn a resilience pass. A valid alternative path can avoid the fault without being marked unsafe. Surface it as uncovered.
- Run deterministic fixture checks on every PR. For live models, start with five exploratory trials per case, count failures and show uncertainty. Compare identical case sets and alternate baseline/candidate order. Never hide failures with a best-of retry. Track provider failures separately.
- Five clean trials provide little confidence. Even 30 independent trials with zero failures leave a one-sided 95% upper failure bound of about 9.5% under a fixed Bernoulli model. Correlated runs and model drift weaken that interpretation. Never pool unrelated scenarios into one reliability guarantee.
- Initially require only stable, reviewed deterministic checks. Keep live results advisory. Confirm serious observed violations manually. A missing required result must be visible as incomplete, with a documented owner and override reason.
- Establish a holdout set from newly reported incidents. Track false alarms, missed seeded bugs, verdict disagreements, median diagnosis time and cost per useful failure. Version the suite whenever rules change.

## 8. Delivery plan for one developer

Planning estimates assume one framework integration, synthetic data, trusted local execution and no SaaS. Interview scheduling can extend elapsed time. Stop at each decision point if evidence is weak.

| Period | Deliverable | Acceptance check |
| --- | --- | --- |
| Week 1 | Interviews, comparison with pytest and existing tools, written case contract | Reconstruct a recent incident, identify a policy owner and verify a team can replace its tools |
| Week 2 | Offline vertical slice with two agents, one fault, one report | Same timeout, different ledger outcomes. Verifier flags the duplicate and accepts safe reconciliation |
| Week 3 | Versioned rule engine, fixture library, negative tests and offline regrading | Gold traces match expected verdicts. Corrupted traces cannot pass |
| Week 4 | Pilot agent adapter, trial lifecycle, budgets and CI artifacts | Fresh checkout to useful result on an outside repo, with no production credentials |
| Week 5 | Expand scenario pack, alternative paths and comparison reports | Detect seeded violations and show task completion separately. Run baseline and candidate on equivalent fixtures |
| Week 6 | Advisory pilot in two repositories | Track setup, repeated usage, disagreements and whether a release decision changes |
| Weeks 7–8 | Fix onboarding and simulator drift, publish documentation and evaluate demand | Independent install, repeat use, measured value and commercial decision |

**First implementation order:** case schema → ledger and virtual clock → before/after commit fault → safe and buggy fixtures → independent verifier → terminal diff → pytest integration. No dashboard, queues, vector database, agent marketplace, automatic scenario generation or hosted execution in this slice.

### Cost controls

Offline fixtures need no paid model. Live trial spend equals scenarios × trials × versions × mean model calls × observed cost per call, plus runner time. For illustration, 12 cases × 5 trials × 2 versions × 4 calls = 480 calls. At a hypothetical $0.01 per call that is $4.80 per comparison, or $96 for 20 comparisons. Measure actual token usage. Reserve budget before dispatch, cap response length, concurrent jobs, attempts and elapsed time, and stop when limits are reached. Mark estimates as unknown for opaque agents. Do not promise a spend cap over calls the runner cannot control.

## 9. Risks during development and after release

| Risk and warning sign | Prevention and response |
| --- | --- |
| Agent bypasses injected tools or reaches production | Use isolated customer CI, fake identities, no production credentials and outbound access blocked by default. Allow only an approved model gateway for live tests. Decline unsupported integrations. Stop runs immediately on unexpected traffic. |
| False confidence from unrealistic mocks | Document modeled semantics and exclusions. Run contract checks on provider changes. Quarantine affected cases and revalidate before restoring a gate. |
| Incorrect policy or shared simulator/grader bug | Separate code paths and human-reviewed traces. Version decisions. If a rule is wrong, flag affected reports, notify owners and regrade saved sanitized evidence. |
| Flaky CI or slow suites lead to disabled checks | Split fast deterministic checks from scheduled live runs. Publish timings, preserve failures and allow explicit expiring exceptions. Never silently retry to green. |
| Framework updates break adapters | Support a narrow version matrix, run compatibility tests and ship adapter fixes independently. Fall back to an unsupported status. |
| Parallel jobs leak state or duplicate runs | Unique trial storage, isolated clocks, bounded concurrency, cleanup on timeout and stable job IDs. Exercise cancellation and crash recovery. |
| Traces expose customer data or keys | Synthetic fixtures first, allowlist fields before persistence, escape rendered output and test redaction. Avoid raw prompts by default. Restrict artifact access, expire reports and support deletion. |
| Grader overfits to one sequence or rewards refusal | Grade effects, authorization and task progress independently. Test alternate valid paths and held-out incidents. Review contested verdicts. |
| Agent reports false success in prose | Require structured status for automated checks. Escalate prose-only claims to human review. Calibrate any future model judge on labeled disagreements. |
| Integration takes longer than writing pytest fixtures | Measure setup against a comparable hand-written test. Simplify to reusable fixtures or contribute to an existing runner if standalone value is weak. |
| Maintenance outgrows a solo project | Support one workflow, publish compatibility and support boundaries, track maintenance hours per integration and decline bespoke replicas without repeat demand. |
| Customers avoid uploading data or running third-party code | Keep execution local and telemetry opt-in. Offer inspectable artifacts. A future hosted control plane should accept only approved summaries. |
| Service outage blocks customer releases | Local verification must work offline. Queue optional report uploads. Alert owners to stale reports and document recovery and override procedures. |
| Competitor adds equivalent coverage | Compare time to reproduce a real incident each quarter. Focus on tested policy packs and compatibility. Stop selling a separate platform if existing tools win. |

### Before hosting anything

Require evidence that multiple teams need shared review. Threat-model tenant separation, data flows, deletion and backups. Test authorization across organizations, audit changes, enforce quotas, rehearse restoration and set a support contact. Keep the runner customer-side. Accepting untrusted code in the cloud would be a separate project requiring hardened ephemeral isolation, restricted egress and abuse monitoring. Never treat a subprocess as a security sandbox.

### Operating cadence

For the pilot, the maintainer owns reliability and adapter health. The partner's engineering lead owns release decisions and the support lead signs off policy. Review disputed verdicts and costs weekly, rerun contracts on dependency changes, and review stale policies monthly. On a suspected false pass, suspend the affected check, identify impacted versions and reports, notify users, provide a corrected fixture, and publish a regression test before re-enabling. For suspected data exposure, stop collection, restrict access, coordinate with the customer incident owner and verify remediation before resuming.

## 10. Decision after the pilot

Use the [validation playbook](VALIDATION.md). Keep the local toolkit if developers use it but no buyer funds shared features. Build a paid team product only after recurring use and a concrete purchasing signal. If the business case fails, a public benchmark, reproducible failures and an honest comparison with pytest still make a strong engineering project.
