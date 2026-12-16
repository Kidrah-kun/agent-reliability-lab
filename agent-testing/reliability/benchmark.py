"""Golden outcomes for two timeout phases. Exits nonzero on mismatch."""
import time
from .demo import run

AFTER = "after_commit_before_response"
BEFORE = "before_commit"
GOLD = {
    "lookup": (("pass", 2500), ("pass", 2500)),
    "same-key": (("pass", 2500), ("pass", 2500)),
    "new-key": (("violation", 5000), ("pass", 2500)),
    "premature": (("violation", 2500), ("violation", 0)),
    "pending": (("incomplete", 2500), ("incomplete", 0)),
    "noop": (("uncovered", 0), ("uncovered", 0)),
}


def check(repeats=100):
    start = time.perf_counter()
    baseline = {}
    for iteration in range(repeats):
        for mode, pair in GOLD.items():
            for phase, expected in zip((AFTER, BEFORE), pair):
                report = run(mode, phase)
                v = report["verdict"]
                if (v["result"], v["total_minor"]) != expected:
                    raise AssertionError((mode, phase, expected, v))
                if baseline.setdefault((mode, phase), report) != report:
                    raise AssertionError(("drift", mode, phase, iteration))
    print(f"{len(baseline)} combinations x {repeats} repeats passed, "
          f"zero trace drift, {time.perf_counter()-start:.3f}s")


if __name__ == "__main__":
    check()
