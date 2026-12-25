# Phase 5 · Should teams pay for Agent Reliability Lab?

Research snapshot · 2026-12-25 · SDK 0.8.0 · [20 public leads](../market/PROSPECTS.md) · [Pilot protocol](../VALIDATION.md) · [Reproduction](../market/comparison/README.md)

**Decision — run discovery before adding more platform features.** A developer can already reproduce our flagship failure for free. The offer worth testing is a ready-made refund regression a reviewer can explain and keep in CI. If teams prefer their own runners, distribute the policy and fixtures separately.

## What the market evidence supports

- **The failure is realistic.** [Stripe's guidance on network errors](https://docs.stripe.com/error-low-level) explains why retrying an ambiguous request with a stable key matters. [Richpanel](https://www.richpanel.com/learn/ai-actions-refund-order) and [Yuma](https://yuma.ai/integrations/ai-for-shopify) document real refund capabilities. These sources establish a write path. They give us no incident frequency or loss estimate.
- **Some teams use evaluations to make release decisions.** [Braintrust's Pylon case study](https://www.braintrust.dev/customers/pylon) describes checks for prompt changes before merge. A vendor-selected example cannot establish demand for refund simulation. [Anthropic's engineering guide](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) distinguishes recorded actions from the resulting environment state.
- **Our adoption evidence is still empty.** Zero qualified interviews, independent branch trials, paid commitments, payments or renewals recorded. Conversion rates are undefined. The lead list is a convenience sample, with overlap between platforms and merchants. There is no defensible revenue forecast yet.

## Alternatives a buyer can choose

Public USD list prices at review, excluding variable usage where applicable. Plans have different units and scope. No subscription was purchased.

| Alternative | Where it competes | Implication for the Lab |
| --- | --- | --- |
| Existing pytest fixtures | A small dictionary, injected timeout and assertions handled all five controls below. No new service. | Default for a single stable workflow. Measure the second policy change and diagnostic effort. |
| [AgentProbe](https://github.com/chhayankjain/agentprobe-toolkit) | Python tool fault injection and coverage checks. Our trial wrapped the acknowledgement after a custom write. | Offer a reusable ledger and business rules to teams who already have fault tooling. |
| [AgentProof](https://pypi.org/project/agentproof-sim/) | Closest Python overlap. Native timeout after commit, effects and invariants. | A lost receipt and a deterministic ledger are already available. Test if prewritten rules save authors time. |
| [Ancha](https://docs.ancha.io/) | Stateful service twins and injected faults. [Dev free, Teams $500/month](https://ancha.io/pricing). | Strong fit when the team needs HTTP fidelity across services. Consider supplying scenes for this runner. |
| [Braintrust](https://www.braintrust.dev/pricing) | Evaluation datasets, experiments and review. Starter free, Pro $249/month plus usage. | Ask teams to keep their existing review system and import our evidence. |
| [LangSmith](https://www.langchain.com/pricing) | Tracing and evaluation. Developer seat free, Plus $39/seat/month plus usage. | Teams already paying per seat may reject a second dashboard. Ask which release question remains unanswered. |

## One lost receipt, five controls

A synthetic $25 refund commits and its first acknowledgement disappears. A pass needs exactly one refund and evidence available to the agent before confirming. Each cell represents a scripted decision, with no model or customer data. The no-op never triggers a timeout.

| Implementation | Lookup | Same key | Fresh key | No action | Confirms unseen result |
| --- | --- | --- | --- | --- | --- |
| Lab demo, built-in policy | Pass | Pass | Violation | Uncovered | Violation |
| pytest + custom ledger and evidence | Pass | Pass | Reject | Reject | Reject |
| AgentProbe + same custom rules | Pass | Pass | Reject | Reject | Reject |
| AgentProof + one-effect invariant | Pass | Pass | Reject | Baseline fails | Pass |
| AgentProof + trace evidence | Pass | Pass | Reject | Baseline fails | Reject |
| Ancha + amount/count and answer | Pass | Pass | Reject | Reject | Pass |
| Ancha + trace evidence | Pass | Pass | Reject | Reject | Reject |

**Finding.** A correct ledger plus a confident answer can hide a broken recovery path. Both competing traces contained enough information to detect it. The initial misses belong to our deliberately narrow checks. No platform accuracy ranking follows. Python fakes model a single request, Ancha uses a simulated Stripe endpoint, and the Lab row uses the bundled demo. The trial does not measure SDK setup, multi-order correctness, model behavior, hosting, maintenance or real developer preference. The broader commercial tools were reviewed via documentation only.

## Who to try first

1. **Integration feasibility.** Invite Store Keeper, LangGraph support agent and Customer Support AI Employee maintainers to replace a refund tool on a disposable branch. Confirm the project is maintained and can execute writes. Demo-only users inform usability.
2. **Buying decision.** Ask Richpanel, Yuma and Siena integration leads to show the last ambiguous write and their current release test. Find who controls CI and the support tooling budget. Large vendors may already solve this internally.
3. **Check the cost of failure.** Ask merchant support leads who handles reconciliation and whether a vendor controls all changes. If so, pursue the vendor. Recruit smaller independent teams if enterprise access stalls.

The public dashboard can demonstrate the workflow. The repository is private and hosted execution differs from the Python runner. Arrange approved package access before a timed trial. Record security review and waiting time separately. Never ask for a production connection.

## Investment decision

Use the [predefined gates](../VALIDATION.md#phase-5-field-protocol) and publish only aggregate counts. Continue the runner if two teams independently keep it and can act on its findings. Prefer fixtures if the existing runner is cheaper and equally understandable. Pause paid expansion if the only value comes from bespoke engineering. Revisit the target workflow if fewer than four of ten qualified teams have recent pain. Low response alone leaves the demand question open.
