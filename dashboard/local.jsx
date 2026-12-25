import React, { useEffect, useState } from "react";
import { Laptop, ArrowRight } from "lucide-react";
import { titles, catalog } from "./hosted/domains.js";
import { pack } from "./hosted/policy.js";

const score = (j) =>
  j.results.filter((r) => r.verdict.result === "pass").length;
export function Local({ api }) {
  const [open, toggle] = useState(false),
    [data, set] = useState({ workers: [], jobs: [] }),
    [error, warn] = useState(""),
    [token, show] = useState(""),
    [worker, choose] = useState(""),
    [domain, suite] = useState("refund"),
    [busy, lock] = useState(false);
  const { workers, jobs } = data;
  const selected =
    workers.find((w) => w.id === +worker) ||
    workers.find((w) => w.online) ||
    workers[0];
  const active = jobs.some((j) => j.state === "running");
  useEffect(() => {
    if (!open) return;
    let alive = true,
      timer;
    async function poll() {
      try {
        const state = await api("/local");
        if (alive) set(state);
      } catch (e) {
        if (alive) warn(e.message);
      } finally {
        if (alive) timer = setTimeout(poll, active ? 1100 : 3500);
      }
    }
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [open, active, api]);
  async function post(path, body) {
    lock(true);
    warn("");
    try {
      const r = await api(path, body);
      if (r.key) show(r.key);
      set(await api("/local"));
    } catch (e) {
      warn(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <section className="developer local">
      <button
        className="link"
        onClick={() => {
          toggle(!open);
          show("");
        }}
        aria-expanded={open}
      >
        <Laptop /> Local agents <span>{open ? "−" : "+"}</span>
      </button>
      {!open && (
        <small>
          Connect Python, LangGraph, CrewAI or OpenAI Agents SDK from your
          machine.
        </small>
      )}
      {open && (
        <>
          <details open={!workers.length}>
            <summary>Connect a worker</summary>
            <div className="localSteps">
              <div>
                <strong>1 · Install</strong>
                <small>Python 3.11+ on macOS, Linux or WSL</small>
                <code>
                  python -m pip install {location.origin}
                  /sdk/agentlab_worker-0.9.0-py3-none-any.whl
                </code>
              </div>
              <div>
                <strong>2 · Sign in locally</strong>
                <small>Paste the key into the hidden terminal prompt.</small>
                <code>agentlab login</code>
                {token ? (
                  <>
                    <code>{token}</code>
                    <button className="link" onClick={() => show("")}>
                      Hide key permanently
                    </button>
                  </>
                ) : (
                  <button
                    disabled={busy}
                    className="link"
                    onClick={() =>
                      post("/keys", { label: "Local worker", scope: "worker" })
                    }
                  >
                    Create worker key
                  </button>
                )}
              </div>
              <div>
                <strong>3 · Start the demo</strong>
                <small>Leave the terminal open. Run Refunds below.</small>
                <code>agentlab worker start --once</code>
                <a href="/docs" target="_blank" rel="noreferrer">
                  Connect your own agent ↗
                </a>
              </div>
            </div>
            <small>
              Use trusted test code with real writes disabled. The worker sends
              its label, framework, tool names and selected actions. Your
              provider may bill model calls. Revoking the key deletes this
              worker and its run history.
            </small>
          </details>
          <div className="localBar">
            <select
              aria-label="Local worker"
              value={selected?.id || ""}
              onChange={(e) => {
                choose(e.target.value);
                suite("refund");
              }}
            >
              {!workers.length && (
                <option value="">Waiting for connection…</option>
              )}
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.online ? "● Online" : "Offline"} · {w.name} · {w.framework}
                </option>
              ))}
            </select>
            <select
              aria-label="Local suite"
              value={domain}
              onChange={(e) => suite(e.target.value)}
            >
              {Object.entries(titles).map(([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
              {!!selected?.tools.length && (
                <option value="custom">Custom tools</option>
              )}
            </select>
            <button
              className="primary"
              disabled={busy || active || !selected?.online}
              onClick={() => post("/local/start", { id: selected.id, domain })}
            >
              Run locally <ArrowRight />
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          {jobs.map((j, i) => {
            const w = workers.find((x) => x.id === j.worker);
            const prior = jobs
              .slice(i + 1)
              .find(
                (x) =>
                  x.domain === j.domain &&
                  x.worker === j.worker &&
                  x.state === "completed",
              );
            const total =
              j.domain === "custom"
                ? w?.tools.length
                : j.domain === "refund"
                  ? pack.length
                  : catalog[j.domain].cases.length;
            return (
              <div className="localRun" key={j.id}>
                <div className="localBar">
                  <strong>
                    #{j.id} · {w?.name} / {titles[j.domain] || "Custom tools"}
                  </strong>
                  <span>
                    {j.state} · {score(j)}/{total} passed
                  </span>
                  {prior && j.state === "completed" && (
                    <span>
                      vs #{prior.id} · {score(j) - score(prior)} net passes
                    </span>
                  )}
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() =>
                      post(
                        j.state === "running"
                          ? "/local/cancel"
                          : "/local/delete",
                        { id: j.id },
                      )
                    }
                  >
                    {j.state === "running"
                      ? "Cancel local run"
                      : "Delete local run"}
                  </button>
                </div>
                {j.state === "running" && (
                  <>
                    <progress max={total} value={j.results.length} />
                    <small>
                      Case {j.results.length + 1} ·{" "}
                      {j.actions.join(" → ") || "Awaiting decision"}
                    </small>
                  </>
                )}
                {j.state === "failed" && (
                  <small>
                    Check the worker terminal for an adapter failure or
                    disconnect.
                  </small>
                )}
                <details>
                  <summary>Execution trace · {j.results.length} cases</summary>
                  {j.results.map((r, k) => (
                    <div key={k}>
                      <b>
                        {r.scenario} · {r.verdict.result}
                      </b>{" "}
                      {prior &&
                        prior.results[k]?.verdict.result !== r.verdict.result &&
                        " (was " + prior.results[k]?.verdict.result + ")"}
                      <small>{r.verdict.issues.join(", ")}</small>
                      <code>
                        {r.choices.join(" → ")}
                        <br />
                        {r.events
                          .map((e) => e.tool + " → " + e.reply)
                          .join(" · ")}
                      </code>
                    </div>
                  ))}
                </details>
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}
