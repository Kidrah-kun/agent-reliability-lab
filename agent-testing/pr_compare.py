"""Grade the two PR images against the base branch's frozen scenario pack."""
import os
from pathlib import Path
from reliability.scenarios import PACK
from reliability.domains import CATALOG, available
from reliability.sdk import run


def compare_images(execute=run):
    passed = [0, 0]
    lost, fixed = [], []
    cases = [*PACK.values(), *(c for d in CATALOG for c in available(d).values())]
    for case in cases:
        pair = []
        for i, image in enumerate(("lab:base", "lab:head")):
            trial = execute("examples.pilot_agent:build",case,docker_image=image,timeout=12)
            if trial["error"]:
                raise RuntimeError(f"{image} {case.name}: {trial['error']}")
            success = trial["verdict"]["result"] == "pass"
            passed[i] += success
            pair.append(success)
        if pair == [True, False]:
            lost.append(case.name)
        if pair == [False, True]:
            fixed.append(case.name)
    return dict(total=len(cases), base=passed[0], head=passed[1],
                lost=",".join(lost), fixed=",".join(fixed))


if __name__ == "__main__":
    result = compare_images()
    print(result)
    if os.getenv("GITHUB_OUTPUT"):
        with Path(os.environ["GITHUB_OUTPUT"]).open("a") as stream:
            for key, value in result.items():
                print(f"{key}={value}",file=stream)
    raise SystemExit(int(bool(result["lost"])))
