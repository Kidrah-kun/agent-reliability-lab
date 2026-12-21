"""Exercise the installed SDK from disposable downstream projects, without network."""
from pathlib import Path
import json
import subprocess
import sys
from tempfile import TemporaryDirectory


def check(name, source, baseline, expected):
    with TemporaryDirectory(prefix="lab-consumer-") as folder:
        path = Path(folder)
        (path / "consumer.py").write_text(source)
        command = [sys.executable, "-m", "reliability.suite", "--agent", "consumer:build",
                   "--out", "results", "--strict"]
        if baseline:
            command += ["--baseline", baseline]
        trial = subprocess.run(command, cwd=path, capture_output=True, text=True)
        if trial.returncode != expected:
            raise RuntimeError(trial.stderr or trial.stdout)
        rows = json.loads((path / "results/suite.json").read_text())
        candidate = [r for r in rows if r["role"] == "candidate"]
        failed = {r["scenario"] for r in candidate if r["verdict"]["result"] != "pass"}
        if len(candidate) != 12 or failed != ({"after"} if expected else set()):
            raise AssertionError(failed)
        if baseline and len(rows) != 24:
            raise AssertionError("missing baseline")
        print(name, trial.stdout.strip(), "strict exit", trial.returncode)


if __name__ == "__main__":
    sample = (Path(__file__).parent / "examples/pilot_agent.py").read_text()
    check("Standalone", sample, None, 0)
    # Introduce a regression on an already committed write with a lost receipt.
    broken = sample.replace('if observed == "found":', 'if observed == "found":\n'
                            '                tools.refund("fresh-key", request["amount"])')
    check("Regression", broken, "reliability.agents:reference", 1)
