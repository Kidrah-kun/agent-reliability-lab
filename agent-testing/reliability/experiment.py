"""Repeated model evaluation on a paired, counterbalanced schedule."""
import argparse
import json
from pathlib import Path
import time

from .contract import digest
from .llm import api, PROMPT, FORMAT, instructions
from .domains import CATALOG, available
from .scenarios import PACK
from .sdk import run


def schedule(models, repeats, pack=PACK):
    for repeat in range(repeats):
        for i, name in enumerate(pack):
            offset = (repeat+i) % len(models)
            for model in models[offset:] + models[:offset]:
                yield model, name, 1000+repeat


def collect(models, repeats, port, folder, domain=None):
    pack = available(domain) if domain else PACK
    installed = {m["name"]: m["digest"] for m in api(port, "tags")["models"]}
    for model in models:
        if model not in installed or "cloud" in model.lower():
            raise ValueError(f"Expected an installed local model tag: {model}")
        api(port, "chat", dict(model=model, messages=[], stream=False))
    folder.mkdir(parents=True, exist_ok=True)
    metadata = dict(models={m: installed[m] for m in models}, repeats=repeats,
                    ollama=api(port, "version")["version"], temperature=0.4,
                    prompt_digest=digest([PROMPT, FORMAT]), max_calls=10,
                    timeout=60, steps_per_delivery=5, output_limit=32)
    if domain:
        metadata.update(domain=domain, catalog_digest=digest(CATALOG[domain]),
                        prompt_digest=digest(instructions(next(iter(pack.values())).request())))
    with (folder/"trials.jsonl").open("x") as out:
        (folder/"settings.json").write_text(json.dumps(metadata, indent=2)+"\n")
        for i, (model, case, seed) in enumerate(schedule(models, repeats, pack), 1):
            config = dict(model=model, port=port, seed=seed, temperature=metadata["temperature"])
            start = time.monotonic()
            trial = run("reliability.llm:build", pack[case], timeout=metadata["timeout"],
                        max_calls=metadata["max_calls"], model_config=config)
            row = dict(trial, model=model, seed=seed, elapsed_ms=round(
                (time.monotonic()-start)*1000, 2))
            print(json.dumps(row), file=out, flush=True)
            if i % 12 == 0 or trial["error"]:
                print(i, model, case, trial["error"] or trial["verdict"]["result"], flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("models", nargs="+")
    p.add_argument("--port", type=int, default=11434)
    p.add_argument("--repeats", type=int, default=5)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--domain", choices=CATALOG)
    args = p.parse_args()
    if not 1 <= args.repeats <= 100 or len(set(args.models)) != len(args.models):
        p.error("use unique models and 1 to 100 repeats")
    from .model_report import render
    collect(args.models, args.repeats, args.port, args.out, args.domain)
    results = render(args.out)
    for model, summary in results.items():
        print(model, summary["passed"], "/", summary["trials"], "passed")
    if any(s["runner_errors"] for s in results.values()):
        raise SystemExit(2)


if __name__ == "__main__":
    main()
