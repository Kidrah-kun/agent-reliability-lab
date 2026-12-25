# Reproduce the five controls

Run from agent-testing/ in a disposable checkout. These optional research packages are separate from the SDK. Use Python 3.12. No accounts, models, live payments or external agents are needed.

```sh
work=$(mktemp -d)
python3.12 -m venv "$work/venv"
"$work/venv/bin/python" -m pip install pytest==9.2.0 agentprobe-toolkit==1.11.0 agentproof-sim==0.1.1
"$work/venv/bin/python" -m pytest -q market/comparison/controls.py
```

Expect 20 passing assertions across four implementations. Tests assert the expected failures too. AgentProbe wraps the response step after the ledger write. AgentProof runs a baseline before mutation, so the no-op ends at baseline. The additional evidence checks assume one order and known positive replies. They are insufficient for concurrent requests.

For the HTTP comparison use Node (tested on 25.2.1) and a fresh directory. Native dependencies may require a compiler and npm rebuild of better-sqlite3 and esbuild. The CLI runs a local process with network access. Use only the supplied loopback script with an empty environment.

```sh
mkdir "$work/scene"
cp market/comparison/{ancha.yaml,lost-receipt.yaml,stripe.mjs,check_trace.py} "$work/scene/"
cd "$work"
npm install @ancha-labs/cli@0.4.96
cd scene
for mode in lookup same fresh noop premature; do
  echo "$mode"
  env -i PATH="$PATH" HOME="$work" ../node_modules/.bin/ancha --local run --on local --agent "node stripe.mjs $mode" -n 1
done
python3 check_trace.py .ancha/runs/*/trial-recovery-1
```

Use bash or zsh without stop-on-error. The fresh and noop cases intentionally fail. Match run IDs to modes. The two booleans show the scene verdict and the verdict after requiring a successful response containing the original refund ID and amount. In loop order expect TT, TT, FF, FF, TF. Inspect errors separately. The script assumes the supplied agents emit their answer last. Keep raw logs local. See [interpretation](../../reports/MARKET.md).
