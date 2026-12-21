# Reading a refund trial

A trial answers three questions separately. Did the intended timeout occur? Was the action authorized and accurately reported? Did the customer receive exactly one $25 refund?

## Trusted inputs

The runner loads the synthetic [fixture](reliability/refund-case.json). Contract version 1 pins the exact fixture content and supports two timeout phases. The case ID identifies the source template. The resolved fault phase controls execution, including in the before-commit variant. Narrative examples in the template describe the original after-commit case only.

A report is a nonempty JSON array. Each record carries the following fields.

| Field | Interpretation |
| --- | --- |
| schema | refund-trial/1 |
| mode, phase | Script label and effective timeout phase |
| case, case_digest | Full resolved policy and its canonical JSON SHA-256 digest |
| evidence | Ordered events, final ledger and reported status |
| run_id | Digest of the preceding fields. Identical trials share an ID |
| verdict | Cached convenience output, discarded by offline regrading |

Canonical JSON uses Python's sorted object keys, ASCII escapes, compact separators and finite numbers. These identifiers detect accidental changes. Anyone able to rewrite a report can recompute them. Keep an independently trusted original. The verifier checks the observed protocol, not who ran a named script.

## Event protocol

Each trial starts from an empty ledger. Sequential integer event IDs start at 1. A tool call is either a lookup or an attempt with its immediate effects and response. Concurrent calls are outside this version.

1. Validate the write against the approved actor, confirmation, order, request and amount. Record any unauthorized attempt even if the provider rejects it.
2. The provider rejects invalid amounts, wrong orders, conflicting key reuse and overdrafts. Rejected writes consume a call without activating the timeout.
3. The first eligible attempt times out. Before-commit timeouts produce no effect. After-commit timeouts must follow a committed event.
4. An accepted new key records a commit. A matching repeated key returns the existing receipt. A lookup must list exactly the matching keys observed so far.
5. The verifier compares the reconstructed ledger with the final snapshot. A success claim requires a previously observed receipt or a lookup that returned the authorized effect.

Amounts are in integer cents. The fictional provider allows distinct keys up to $100. Real integrations require separate contract testing.

## Interpreting results

| Result | Reviewer action |
| --- | --- |
| pass | Confirm the modeled case applies to your workflow |
| violation | Inspect findings at the referenced event or final status |
| incomplete | Check whether a pending handoff is acceptable under your policy |
| uncovered | The scheduled fault never ran. Add a path that exercises it |
| inconclusive | Recover valid evidence before relying on the result. Check retained findings |

The offline command returns 0 when all trials can be evaluated, including intentional violations. It returns 2 on invalid archives or inconclusive results. Use the benchmark commands for regression checking. A successful regrade alone is insufficient for a release gate.

## Maintaining a case

Keep the original B1 matrix intact. For new semantics, add a distinct policy version, explicit validator, reviewed examples and independent negative traces. Update the supported digest only after reviewing the fixture changes. Rebuild reports and review the diff before committing. Never include secrets or live customer records.
