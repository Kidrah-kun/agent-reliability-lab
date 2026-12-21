# Local acceptance report · 2026-12-24

SDK 0.3.0, macOS, Python 3.14.7. All 19 unit and integration tests passed. Reproduce with `sh verify.sh` from agent-testing/. These are scripted checks, not estimates of production accuracy.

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
