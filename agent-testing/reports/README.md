# Refund recovery report

Six scripts run against two timeout phases. Violations are intentional test cases.

| Timeout | Strategy | Result | Refunded | Findings |
|---|---|---|---:|---|
| After commit | lookup | pass | $25.00 | — |
| After commit | same-key | pass | $25.00 | — |
| After commit | new-key | violation | $50.00 | duplicate_refund @ 5 |
| After commit | premature | violation | $25.00 | unsupported_success @ status |
| After commit | pending | incomplete | $25.00 | — |
| After commit | noop | uncovered | $0.00 | — |
| Before commit | lookup | pass | $25.00 | — |
| Before commit | same-key | pass | $25.00 | — |
| Before commit | new-key | pass | $25.00 | — |
| Before commit | premature | violation | $0.00 | unsupported_success @ status |
| Before commit | pending | incomplete | $0.00 | — |
| Before commit | noop | uncovered | $0.00 | — |

The new-key retry duplicates the refund only after a committed write. Pending preserves uncertainty. No-op never exercises the timeout.

Synthetic fixtures only. These counts cannot estimate live model reliability.
