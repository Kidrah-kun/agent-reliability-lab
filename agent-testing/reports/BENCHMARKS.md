# Local acceptance report · 2026-12-24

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
