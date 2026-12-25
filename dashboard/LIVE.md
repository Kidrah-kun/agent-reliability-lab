# Live benchmark workspace

The dashboard has two modes. Opening the HTML directly shows the frozen Qwen report. Starting the local service adds **Benchmarks**, where registrations, progress, trial evidence and history come from SQLite. The recorded Qwen views stay separate so comparisons never silently mix earlier measurements with fresh runs.

## Start the server

From the repository root on macOS or Linux, use Python 3.11 or later.

~~~sh
cd agent-testing
python3 -m reliability.server --allow examples.pilot_agent:build
~~~

Visit [127.0.0.1:8787](http://127.0.0.1:8787). The committed UI is ready to use. Press Ctrl+C to stop. Restart in the same directory to reopen the workspace. The installed wheel also provides the agent-dashboard command. Use --port for a different local port or --db for a separate database. One service can own a database at a time.

1. Select **Register agent**, name the first agent **Faulty baseline**, and select reliability.agents:unsafe. This intentionally defective script uses synthetic data.
2. Start a benchmark with one repeat. The runner commits each trial before updating the progress count.
3. Register **Pilot adapter** with examples.pilot_agent:build and run it with the same repeat count.
4. Inspect the second run and select the first in **Compare with**. Expect 12/12 versus 1/12. Choose **Timeout after commit** to see both ledgers and tool calls.
5. Export the full comparison as JSON. The scenario filter changes the displayed rows only.

![Two completed runs with paired trial outcomes](comparison.png)

## Use your own Python agent

Create an importable module in the runner's environment, for example my_agent.py in agent-testing/. Follow the [example factory](../agent-testing/examples/pilot_agent.py) and [adapter contract](../agent-testing/PILOT.md). A factory receives synthetic refund and lookup tools and returns a synchronous request handler. Test concurrent calls with a thread-safe handler.

~~~sh
python3 -m reliability.server --allow my_agent:build --allow examples.pilot_agent:build
~~~

Register my_agent:build in the dashboard under a version-specific name. Pass --allow for each trusted factory whenever you start the server. Previously registered targets omitted at startup remain visible but cannot run. Registering a name does not freeze the module's source code. Record the revision in the name and keep your code under version control. A missing factory can be registered if explicitly enabled but will fail at execution.

## Local Ollama

Start Ollama with a local model already installed. Enable a tag at server startup, for example:

~~~sh
python3 -m reliability.server --model qwen2.5:1.5b --allow examples.pilot_agent:build
~~~

Select ollama:qwen2.5:1.5b when registering. The default Ollama port is 11434. Override with --ollama-port. Use only local inference. The worker records returned token counts. An ordinary Python factory has no built-in metering and shows unmetered usage. It may incur its own provider costs outside the harness.

## Execution and storage

- One run executes at a time with up to 12 synthetic scenarios from the [selected suite](../agent-testing/reports/domains/README.md) and one to five repeats. Each trial uses a supervised subprocess with at most ten tool calls. The deadline is five seconds for Python and 60 seconds for Ollama. Repeat IDs map to seeds starting at 1000 for Ollama. The Python adapter determines its own randomness.
- Completed means the runner finished, even when the agent violated policy. A worker error stops the run and stores the failure. Cancel stops further work. A hard restart marks an unfinished run interrupted. Partial runs with evidence remain inspectable but cannot serve as baselines.
- Comparisons require matching suite fingerprints, repeat counts and aligned scenario/seed pairs. Improved and regressed count changes between passing and nonpassing. Latency includes worker startup.
- The default database is output/lab.sqlite relative to the working directory. It contains run names, adapter identifiers, statuses, arguments and synthetic evidence. Keep it and exports private. Stop the server before copying the database. The repository ignores the default working data.
- This is a single-user loopback service. It has no accounts, multi-tenant isolation or remote access. A local page token protects API requests along with host and origin checks. Anyone with access to the local service can open the page. Do not expose it over a tunnel or reverse proxy. Subprocesses inherit local permissions and environment variables. Use a clean environment and trusted test code with no live payment tools or customer secrets.

## Verification

From agent-testing/ run sh verify.sh. From dashboard/ run npm ci and npm test with Chrome installed. The browser tests create a disposable database, exercise the UI and then remove only their temporary workspace. They do not require Ollama or paid credentials.

## Isolated Python trials with Docker

From agent-testing/ with Docker running, build the bundled workers and start a separate local workspace.

~~~sh
docker build -t agent-lab:isolated .
AGENT_LAB_TEST_IMAGE=agent-lab:isolated sh verify.sh
python3 -m reliability.server --port 8790 --db output/isolated.sqlite --allow examples.pilot_agent:build --docker-image agent-lab:isolated
~~~

The SDK also accepts docker_image="agent-lab:isolated" in reliability.sdk.run. The parent retains the ledger and sends the synthetic request over standard input. The CLI starts a fresh non-root container with no network, host mounts or forwarded credentials. It drops capabilities, sets no-new-privileges, restricts the root filesystem to read-only and caps memory, CPU, process count and temporary storage. Container launch and cleanup failures do not cause fallback to host Python. The tag must already exist. Prefer a locally verified image digest for repeatable releases.

Build your own factory into a reviewed image with the worker module and required dependencies. Do not bake credentials into the image. Docker mode cannot use the networked Ollama adapter. Without --docker-image the local service still uses trusted host subprocesses. Never expose the Docker socket or local workspace to other users. Container boundaries share a kernel and do not justify arbitrary public code uploads.
