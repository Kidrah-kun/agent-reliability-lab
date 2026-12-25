# Pilot guide · SDK 0.8.0

For the public dashboard path, use the [worker guide](../worker/README.md). The steps below cover the separate offline factory SDK.

See the [field protocol](VALIDATION.md#phase-5-field-protocol) for timing, independent review and follow-up. Arrange approved access to the private package before starting.

**Purpose.** Reproduce one support-agent regression in a disposable branch. Start in advisory mode. Use fictional data, fake tools and a trusted adapter only. Do not supply production credentials or point tools at real services.

## Install and confirm

Use macOS or Linux with Python 3.11+ and a fresh environment. From the repository root run the following. Installing uses setuptools, which pip may download. The installed runner needs no network.

~~~sh
python3 -m venv /tmp/agent-lab-pilot
. /tmp/agent-lab-pilot/bin/activate
python -m pip install ./agent-testing
cd agent-testing/examples
agent-lab --agent pilot_agent:build --out /tmp/agent-lab-results
~~~

Open the generated index.html. The example should pass 12 cases. To run without installing, use the source commands in the [README](../README.md). The repository is private. Each pilot needs authorized access or an approved wheel.

## Integrate a trusted Python agent

Copy [pilot_agent.py](examples/pilot_agent.py) into the test branch. Replace its decision logic with your own agent. Run from a folder where a fresh Python interpreter can import your adapter by module name. The worker imports the module independently, so a notebook-only definition or a dynamically modified parent sys.path will not work.

~~~python
from reliability.sdk import run

trial = run("pilot_agent:build", "after", timeout=5, max_calls=6)
print(trial["verdict"], trial["events"])
~~~

The factory receives a tool object and returns a synchronous handler. It receives only a request dictionary. Use the order, actor, owner, request_id, confirmation, amount, authorized_amount, available and intent fields. Amounts are integer cents. The provider targets a single preselected synthetic order per trial. There is no other storage interface.

| Interaction | Contract |
| --- | --- |
| tools.refund(key, amount) | Nonempty string key up to 100 characters, integer amount. Returns receipt, rejected or timeout |
| tools.lookup() | Checks this request and returns found, missing or unavailable |
| Handler result | Return confirmed, declined, eligible, needs_confirmation, pending or rejected |
| Repeated delivery | One factory instance receives two copies, sequentially or from two threads. The provider serializes tool operations. Use stable keys |
| Cancellation | Pass a threading.Event as cancel to run and set it from another thread |

Run a comparison after saving the old and new adapters under separate importable module names.

~~~sh
agent-lab --agent candidate:build --baseline previous:build --out /tmp/agent-lab-compare
~~~

The CLI writes suite.json, junit.xml, README.md and index.html. It exits 2 for worker errors and otherwise returns 0 in advisory mode. With --strict, a nonpassing candidate returns 1. Baseline failures are intentionally included in comparison XML. For a CI gate export a candidate-only run so the CI parser does not also count the baseline. Use --timeout and --max-calls to adjust per-trial limits.

## Scope and troubleshooting

- The subprocess boundary enforces time and tool-call limits. It is not a security sandbox. Workers inherit host permissions, environment and network access. Run only trusted code in a disposable environment. Do not spawn additional processes.
- A crash can indicate an import failure. Test the import separately in the same working directory. Worker output is suppressed to keep logs out of reports. Protocol errors indicate malformed tool messages. Inspect the last recorded tool event before retrying.
- This is a diagnostic provider, with one order and a transaction ledger in parent memory. The verdict uses effects, tool results and structured statuses. It cannot grade conversational claims, confirm real provider semantics or detect actions outside the supplied tools. Suite JSON uses agent-suite/1. The older offline regrade command accepts refund-trial/1 only.
- The outage case requires a pending handoff after unavailable status lookup. Eligibility, changed amounts and withdrawn confirmations never authorize writes in this policy. Review [case expectations](PLAN.md#6-initial-scenario-pack) before using the results.
- Reports retain idempotency keys and adapter labels. Keep reports local and inspect them before sharing.

## Acceptance worksheet

For each independent team, record the start time, minutes to the first useful result with its own adapter, and minutes to add a second case versus the existing approach. Capture one sanitized disagreement or regression, reviewer decision and weekly repeat use. Copy [the template](pilot-log-template.csv) to a private pilot-log.csv outside version control. Keep names, credentials and customer data out of it.

B5 requires two teams each reaching a useful result in 60 hands-on minutes. B6 requires three consecutive weeks of use and an evidenced release decision or retained regression. A bundled example does not count toward either threshold.

## Rehearse both outcomes locally

From agent-testing/ after installing the SDK, run `python pilot_smoke.py`. It creates two temporary consumer projects outside the repository. The first runs the sample unchanged. The second introduces one fresh-key retry after a successful lookup. The rehearsal succeeds only if strict mode accepts the first and flags the after-commit regression in the second. Neither run counts as independent usage.
