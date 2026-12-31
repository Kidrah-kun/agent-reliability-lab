import { Local } from "./local.jsx";
import { Guide, Developer, RunTools } from "./developer.jsx";
import { Suites } from "./suites.jsx";
import {
  definition,
  workflowReference,
  catalog,
  titles,
} from "./hosted/domains.js";
import { Editor } from "./benchmark.jsx";
import { reference } from "./hosted/policy.js";
import React, { useState, useEffect, useRef } from "react";
import {
  Play,
  Plus,
  Download,
  ChevronRight,
  FlaskConical,
  Square,
  ArrowLeft,
  Check,
  GitCompareArrows,
} from "lucide-react";

export const live = document.querySelector("meta[name=lab]")?.content;
export const hosted = live === "hosted";
function execute(source, repeats, signal, onProgress, benchmark) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("/isolate.js");
    const finish = (trials, error) => {
      worker.terminate();
      clearTimeout(timer);
      if (error) reject(new Error(error));
      else resolve(trials);
    };
    const timer = setTimeout(() => finish(null, "Execution timed out"), 20000);
    signal.onabort = () => finish(null, "Cancelled");
    worker.onerror = () => finish(null, "Unable to start sandbox");
    worker.onmessage = ({ data }) => {
      if (data.done) onProgress(data.done);
      else finish(data.trials, data.error);
    };
    worker.postMessage({ source, repeats, benchmark });
  });
}
async function api(path = "", body) {
  const res = await fetch("/api" + path, {
    method: body ? "POST" : "GET",
    headers: { "X-Lab": live, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Request failed");
  return data;
}
const label = (r) => "#" + r.id + " · " + r.name;
const pass = (r) => r.verdict.result === "pass";
const count = (a) => a.filter(pass).length;
const rate = (a) => (100 * count(a)) / a.length;
const fmt = (n) => Number(n.toFixed(1));
function Summary({ meta, rows, stats }) {
  const s = stats(rows);
  const metered = rows.every(
    (r) =>
      r.usage?.length &&
      !r.error &&
      r.usage.every((u) => u.input != null && u.output != null),
  );
  return (
    <div className="runSummary">
      <h3>{label(meta)}</h3>
      <p>
        {meta.target} · {meta.benchmark?.title || "Refund reliability"}
      </p>
      {rows[0]?.revision && (
        <small title={rows[0].revision}>
          Source {rows[0].revision.slice(0, 12)}
        </small>
      )}
      {rows[0]?.model_digest && (
        <p title={rows[0].model_digest}>
          Model {rows[0].model_digest.slice(0, 12)}
        </p>
      )}
      {rows[0]?.usage?.[0]?.version && <p>{rows[0].usage[0].version}</p>}
      <strong>{fmt(rate(rows))}%</strong> passed · {s.pass}/{rows.length}
      <div className="outcomes">
        {rows.map((r, i) => (
          <i
            key={i}
            title={r.scenario + " · " + r.verdict.result}
            className={r.verdict.result}
          />
        ))}
      </div>
      <div className="runStats">
        <span>{s.fail} violations</span>
        <span>{fmt(s.median)} ms median</span>
        <span>{s.tools} trials with tools</span>
        <span>
          {metered
            ? s.input.toLocaleString() +
              " in / " +
              s.output.toLocaleString() +
              " out · $0 local API"
            : "Tokens unmetered"}
        </span>
      </div>
    </div>
  );
}
function Review({ run, history, back, ui }) {
  const { names, stats, download, open } = ui;
  const [base, setBase] = useState(""),
    [loaded, save] = useState(null),
    [error, warn] = useState(""),
    [scenario, scope] = useState("");
  const options = history.filter(
    (r) =>
      r.id !== run.id &&
      r.state === "completed" &&
      r.suite === run.suite &&
      r.repeats === run.repeats,
  );
  const data = loaded?.id === run.id && loaded.base === base ? loaded : null;
  const baseline = options.find((o) => o.id === Number(base));
  useEffect(() => {
    let ok = true;
    save(null);
    warn("");
    Promise.all([api("/runs/" + run.id), baseline ? api("/runs/" + base) : []])
      .then(([current, old]) => {
        if (
          base &&
          (current.length !== old.length ||
            current.some(
              (r, i) =>
                r.scenario !== old[i].scenario || r.seed !== old[i].seed,
            ))
        )
          throw Error("Trial order differs. Choose another baseline.");
        if (ok) save({ current, old, id: run.id, base });
      })
      .catch((e) => {
        if (ok) warn(e.message);
      });
    return () => {
      ok = false;
    };
  }, [run.id, base]);
  const diff = data && baseline ? fmt(rate(data.current) - rate(data.old)) : 0;
  return (
    <>
      <div className="heading">
        <h1>Run #{run.id}</h1>
        <button className="link" onClick={back}>
          <ArrowLeft />
          Run history
        </button>
      </div>
      {hosted && run.state === "completed" && <RunTools run={run} api={api} />}
      <article className="review">
        <header>
          <h2>{baseline ? "Run comparison" : "Run results"}</h2>
          {run.state === "completed" && (
            <label>
              Compare with{" "}
              <select
                aria-label="Compare with"
                value={base}
                onChange={(e) => setBase(e.target.value)}
              >
                <option value="">No baseline</option>
                {options.map((r) => (
                  <option key={r.id} value={r.id}>
                    {label(r)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        {run.state !== "completed" ? (
          <p>
            Partial results · {run.state} {run.reason}
          </p>
        ) : (
          <p>Compare completed runs with the same suite and repeat count.</p>
        )}
        {error && <p role="alert">{error}</p>}
        {!data && !error && <p>Loading trials…</p>}
        {data && (
          <>
            <div className="pair">
              {baseline && (
                <Summary meta={baseline} rows={data.old} stats={stats} />
              )}
              <Summary meta={run} rows={data.current} stats={stats} />
            </div>
            {baseline && (
              <div className="delta">
                <GitCompareArrows />
                Pass rate change{" "}
                <b>
                  {diff > 0 ? "+" : ""}
                  {diff} percentage points
                </b>
                <span>
                  {
                    data.current.filter((r, i) => pass(r) && !pass(data.old[i]))
                      .length
                  }{" "}
                  improved ·{" "}
                  {
                    data.current.filter((r, i) => !pass(r) && pass(data.old[i]))
                      .length
                  }{" "}
                  regressed
                </span>
              </div>
            )}
          </>
        )}
      </article>
      {data && (
        <article>
          <header>
            <h2>Trial evidence</h2>
            <select
              aria-label="Filter trials"
              value={scenario}
              onChange={(e) => scope(e.target.value)}
            >
              <option value="">All scenarios</option>
              {Object.entries(names)
                .filter(([k]) => data.current.some((r) => r.scenario === k))
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
            <button
              className="link"
              onClick={() =>
                download({
                  run,
                  trials: data.current,
                  baseline,
                  baselineTrials: data.old,
                })
              }
            >
              <Download />
              Export run
            </button>
          </header>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Scenario</th>
                  <th>Repeat</th>
                  {baseline && <th>Baseline</th>}
                  <th>Run #{run.id}</th>
                  <th>Latency</th>
                  <th>Findings</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.current.map((r, i) => {
                  if (scenario && r.scenario !== scenario) return null;
                  const old = data.old[i];
                  return (
                    <tr
                      key={i}
                      onClick={() =>
                        open([
                          ...(old ? [{ ...old, model: label(baseline) }] : []),
                          { ...r, model: label(run) },
                        ])
                      }
                    >
                      <td>
                        <button>{names[r.scenario]}</button>
                      </td>
                      <td>{r.seed - 999}</td>
                      {old && (
                        <td>
                          <span className={"chip " + old.verdict.result}>
                            {old.verdict.result}
                          </span>
                        </td>
                      )}
                      <td>
                        <span className={"chip " + r.verdict.result}>
                          {r.verdict.result}
                        </span>
                      </td>
                      <td>{fmt(r.elapsed_ms)} ms</td>
                      <td>
                        {r.error ||
                          r.verdict.issues.join(", ").replaceAll("_", " ") ||
                          "—"}
                      </td>
                      <td>
                        <ChevronRight />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>
      )}
    </>
  );
}

export function Workspace({ ui }) {
  const [index, update] = useState(null),
    [chosen, choose] = useState(""),
    [repeats, setRepeats] = useState("1");
  const [form, register] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [view, review] = useState(null);
  const revision = useRef(0);
  const controller = useRef(null);
  const [progress, advance] = useState(0);
  const [spec, setSpec] = useState(null);
  const [tools, showTools] = useState(false);
  const [building, setBuilding] = useState(false);
  const [custom, edit] = useState(false);
  async function refresh() {
    const n = ++revision.current;
    const value = await api();
    if (n === revision.current) update(value);
  }
  const active = index?.runs.find((r) => r.state === "running");
  useEffect(() => {
    // A slow response must finish before the next poll advances the revision.
    let stopped = false;
    let timer;
    async function poll() {
      try {
        await refresh();
      } catch {
        if (!stopped) warn("Connection lost. Reload the dashboard.");
      } finally {
        if (!stopped) timer = setTimeout(poll, active ? 700 : 4000);
      }
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      revision.current++;
    };
  }, [active?.id]);
  async function post(path, body) {
    wait(true);
    warn("");
    try {
      if (hosted && path.endsWith("/cancel")) controller.current?.abort();
      const result = await api(path, body);
      if (hosted && path === "/runs") {
        const ctl = new AbortController();
        controller.current = ctl;
        const prefix = "/runs/" + result.id;
        try {
          advance(0);
          await refresh();
          const trials = await execute(
            result.source,
            body.repeats,
            ctl.signal,
            advance,
            body.benchmark,
          );
          await api(prefix + "/finish", { trials });
        } catch (e) {
          if (!ctl.signal.aborted) {
            await api(prefix + "/fail", {}).catch(() => {});
            warn(e.message);
          }
        } finally {
          controller.current = null;
          advance(0);
        }
      }
      if (path === "/agents") {
        choose(String(result.id));
        register(false);
      }
      await refresh();
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  if (!index) return <p>{error || "Connecting to local runner…"}</p>;
  if (view)
    return (
      <Review
        run={view}
        history={index.runs}
        back={() => review(null)}
        ui={ui}
      />
    );
  const available = index.agents.filter((a) =>
    index.targets.includes(a.target),
  );
  const agent = available.find((a) => a.id === Number(chosen)) || available[0];
  return (
    <>
      <div className="heading">
        <h1>Benchmarks</h1>
        {hosted && (
          <button
            className="link"
            aria-expanded={tools}
            onClick={() => showTools(!tools)}
          >
            {tools ? "Hide developer tools" : "Developer tools"}
          </button>
        )}
        <button
          className="primary"
          onClick={() => {
            edit(false);
            register(true);
            warn("");
          }}
        >
          <Plus />
          Register agent
        </button>
      </div>
      {hosted && <Local api={api} />}
      {tools && <Developer api={api} />}
      <Guide index={index} hosted={hosted} />
      {error && !form && <p role="alert">{error}</p>}
      <Suites
        value={spec?.domain}
        disabled={busy || !!active}
        change={(d) => {
          setBuilding(false);
          setSpec(definition(d));
          warn("");
        }}
      />
      <article className="launch">
        <header>
          <h2>{spec?.title || "Refund reliability"}</h2>
          <span className="muted">
            {spec?.cases.length ?? index.cases} synthetic scenarios
          </span>
          <button
            className="link"
            disabled={busy || !!active}
            onClick={() => setBuilding(!building)}
          >
            {spec ? "Edit benchmark" : "Create benchmark"}
          </button>
          {spec && !building && (
            <>
              <button className="link" onClick={() => setSpec(null)}>
                Reset to default
              </button>
              <a
                className="link"
                download="benchmark.json"
                href={
                  "data:application/json;charset=utf-8," +
                  encodeURIComponent(JSON.stringify(spec, null, 2))
                }
              >
                Download JSON
              </a>
            </>
          )}
        </header>
        {spec?.domain && (
          <p className="muted">
            Tools · {Object.keys(catalog[spec.domain].effects).join(", ")},
            lookup
          </p>
        )}
        {building && (
          <Editor
            value={spec}
            onSave={(next) => {
              setSpec(next);
              setBuilding(false);
            }}
            onClose={() => setBuilding(false)}
          />
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (building || !agent) return;
            if (
              agent.target.startsWith("cloud:") &&
              !confirm(
                "Send synthetic requests to " +
                  agent.target +
                  "? Provider charges may apply.",
              )
            )
              return;
            post("/runs", {
              agent: agent.id,
              repeats: Number(repeats),
              benchmark: spec,
            });
          }}
        >
          <label>
            Agent
            <select
              aria-label="Agent"
              value={agent?.id || ""}
              disabled={!agent || !!active}
              onChange={(e) => choose(e.target.value)}
            >
              {!agent && <option value="">Register an agent first</option>}
              {available.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Repeats per scenario
            <select
              aria-label="Repeats per scenario"
              value={repeats}
              disabled={!!active}
              onChange={(e) => setRepeats(e.target.value)}
            >
              {[1, 2, 3, 4, 5].map((i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            disabled={building || busy || !!active || !agent}
          >
            <Play />
            Run benchmark
          </button>
        </form>
        <p>
          {agent
            ? agent.target +
              " · " +
              (spec?.cases.length ?? index.cases) * repeats +
              " trials"
            : "Register an agent to get started."}
        </p>
        {active && (
          <div className="running" aria-live="polite">
            <span>
              {label(active)} · {hosted ? progress : active.done} /{" "}
              {active.repeats * (active.benchmark?.cases.length ?? index.cases)}
            </span>
            <progress
              value={hosted ? progress : active.done}
              max={
                active.repeats * (active.benchmark?.cases.length ?? index.cases)
              }
            />
            <button
              onClick={() => post("/runs/" + active.id + "/cancel", {})}
              disabled={!hosted && busy}
            >
              <Square />
              Cancel
            </button>
          </div>
        )}
      </article>
      <article>
        <header>
          <h2>Run history</h2>
          <span className="muted">{index.runs.length} runs</span>
        </header>
        {!index.runs.length ? (
          <div className="empty">
            <FlaskConical />
            <h3>No runs yet</h3>
            <p>
              Run an agent twice or test a second version to compare results.
            </p>
          </div>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {["Agent", "Started", "Status", "Passed", "Progress", ""].map(
                    (h) => (
                      <th key={h}>{h}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {index.runs.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b>{label(r)}</b>
                      {r.benchmark && (
                        <div>
                          <button
                            className="link"
                            disabled={!!active || busy}
                            onClick={() => {
                              setBuilding(false);
                              setSpec(r.benchmark);
                              window.scrollTo(0, 0);
                            }}
                          >
                            Reuse {r.benchmark.title}
                          </button>
                        </div>
                      )}
                    </td>
                    <td>{new Date(r.started * 1000).toLocaleString()}</td>
                    <td>
                      <span
                        className={
                          "chip " + (r.state === "completed" ? "pass" : r.state)
                        }
                      >
                        {r.state}
                      </span>{" "}
                      {r.reason}
                    </td>
                    <td>{r.done ? r.passed + " / " + r.done : "—"}</td>
                    <td>
                      {r.done} /{" "}
                      {r.repeats * (r.benchmark?.cases.length ?? index.cases)}
                    </td>
                    <td>
                      <button
                        className="link"
                        disabled={!r.done || r.state === "running"}
                        onClick={() => review(r)}
                      >
                        Inspect #{r.id}
                        <ChevronRight />
                      </button>
                      {hosted && r.state !== "running" && (
                        <button
                          className="remove"
                          onClick={() =>
                            confirm(
                              "Permanently delete this run and its evidence?",
                            ) && post("/runs/" + r.id + "/delete", {})
                          }
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
      <article>
        <header>
          <h2>Registered agents</h2>
          <span className="muted">{index.agents.length} registered</span>
        </header>
        {index.agents.map((a) => (
          <div className="registered" key={a.id}>
            <b>{a.name}</b>
            <code>{a.target}</code>
            {index.targets.includes(a.target) ? <Check /> : "Disabled"}
            {hosted && (
              <button
                className="remove"
                onClick={() =>
                  confirm(
                    "Permanently delete this agent? Delete its runs first.",
                  ) && post("/agents/" + a.id + "/delete", {})
                }
              >
                Delete
              </button>
            )}
          </div>
        ))}
        {hosted ? (
          <p>
            Try the reference policy and faulty baseline, then register a custom
            JavaScript decision function. Keep this tab open during a run.
            Results are private to your account.
          </p>
        ) : (
          <p>
            Enable your own trusted factory at startup with{" "}
            <code>--allow module:factory</code>. Use a new name for each
            version.
          </p>
        )}
      </article>
      {form && (
        <ui.Modal
          title="Register agent"
          close={() => {
            register(false);
            warn("");
          }}
        >
          <form
            className="register"
            onSubmit={(e) => {
              e.preventDefault();
              post("/agents", Object.fromEntries(new FormData(e.target)));
            }}
          >
            <label>
              Agent name
              <input
                required
                name="name"
                maxLength={48}
                placeholder="Agent v1"
                autoFocus
              />
            </label>
            <label>
              {hosted ? "Agent type" : "Local target"}
              <select
                aria-label={hosted ? "Agent type" : "Local target"}
                name="target"
                onChange={(e) => edit(e.target.value === "Custom JavaScript")}
              >
                {index.targets.map((t) => (
                  <option value={t} key={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            {custom && (
              <label>
                Decision function
                <textarea
                  name="source"
                  rows="10"
                  required
                  maxLength={6000}
                  spellCheck={false}
                  defaultValue={spec?.domain ? workflowReference : reference}
                />
              </label>
            )}
            {hosted ? (
              <p>
                {custom
                  ? spec?.domain
                    ? "Return " +
                      Object.keys(catalog[spec.domain].effects).join(", ") +
                      ", lookup, completed, declined or rejected. History contains prior tool replies. "
                    : "Return refund, new_key, lookup, confirmed, pending, declined, rejected, needs_confirmation or eligible. History contains prior tool replies. "
                  : ""}
                Runs in a browser sandbox. Your source and results are saved
                privately. Do not include secrets or customer data.
              </p>
            ) : (
              <p>
                Only targets enabled on this computer are available. Agents run
                with your local permissions.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              Save agent
            </button>
          </form>
        </ui.Modal>
      )}
    </>
  );
}
