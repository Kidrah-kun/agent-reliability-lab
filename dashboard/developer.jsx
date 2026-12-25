import React, { useEffect, useState } from "react";
import { KeyRound, Share2, Clock, BookOpen, Copy, Check } from "lucide-react";

const when = (t) => new Date(t * 1000).toLocaleString();
function Secret({ title, value, close }) {
  const [result, set] = useState("");
  return (
    <div className="reveal">
      <strong>{title}</strong>
      <input
        aria-label={title}
        type="text"
        readOnly
        value={value}
        onFocus={(e) => e.target.select()}
      />
      <button
        className="link"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set("Copied");
          } catch {
            set("Select the text to copy");
          }
        }}
      >
        <Copy />
        {result || "Copy"}
      </button>
      <button className="link" onClick={close}>
        Done
      </button>
    </div>
  );
}
export function RunTools({ run, api }) {
  const [link, show] = useState(""),
    [message, note] = useState(""),
    [period, choose] = useState("86400"),
    [busy, wait] = useState(false);
  async function create(path) {
    wait(true);
    note("");
    try {
      const res = await api("/" + path, {
        run: run.id,
        period: Number(period),
      });
      if (res.path) show(new URL(res.path, location.origin).href);
      else
        note(
          "Scheduled. First due " +
            when(res.next_at) +
            ". Manage it in Developer tools.",
        );
    } catch (e) {
      note(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <details className="developer">
      <summary>Share or schedule this run</summary>
      <p>
        Anyone with the link can see scenario names, pass counts and findings
        for seven days. Agent names, code, traces and custom titles stay
        private. A new link replaces the previous one. Revoke links in Developer
        tools.
      </p>
      <button className="link" disabled={busy} onClick={() => create("shares")}>
        <Share2 />
        Create public link
      </button>
      {link && (
        <Secret title="Report link" value={link} close={() => show("")} />
      )}
      {run.target !== "Custom JavaScript" ? (
        <>
          <p>
            Repeat this agent and benchmark without an open tab. The scheduler
            checks hourly. Missed intervals are combined into one run.
          </p>
          <div className="devRow">
            <select
              aria-label="Frequency"
              value={period}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="86400">Daily</option>
              <option value="604800">Weekly</option>
            </select>
            <button
              disabled={busy}
              className="link"
              onClick={() => create("schedules")}
            >
              <Clock />
              Schedule benchmark
            </button>
          </div>
        </>
      ) : (
        <p>
          Custom JavaScript requires an open sandbox tab. Scheduling supports
          built-in policies.
        </p>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
export function Developer({ api }) {
  const [list, update] = useState(null),
    [secret, reveal] = useState(""),
    [message, note] = useState(""),
    [busy, wait] = useState(false);
  async function refresh(path, data) {
    wait(true);
    note("");
    try {
      if (path) {
        const res = await api(path, data);
        if (res.key) reveal(res.key);
      }
      update(await api("/access"));
    } catch (e) {
      note(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  function remove(group, row) {
    const action = group === "schedules" ? "Stop" : "Revoke";
    return (
      <button
        className="remove"
        disabled={busy}
        onClick={() => {
          if (
            confirm(
              action +
                " this " +
                { keys: "key", shares: "link", schedules: "schedule" }[group] +
                "?",
            )
          )
            refresh("/" + group + "/" + row.id + "/delete", {});
        }}
      >
        {action}
      </button>
    );
  }
  return (
    <article className="developer">
      <header>
        <h2>Developer tools</h2>
        <a href="/docs" target="_blank" rel="noreferrer">
          <BookOpen />
          Public API docs
        </a>
      </header>
      <p role="alert">{message}</p>
      <h3>
        <KeyRound /> API keys
      </h3>
      <p>
        Read keys inspect your agents and results. Run keys also start built-in
        benchmarks. Up to five active keys, valid for 90 days.
      </p>
      <form
        className="devRow"
        onSubmit={(e) => {
          e.preventDefault();
          refresh("/keys", Object.fromEntries(new FormData(e.target)));
        }}
      >
        <input
          name="label"
          placeholder="CI key name"
          aria-label="Key name"
          maxLength={48}
          required
        />
        <select name="scope" aria-label="Key scope">
          <option value="read">Read</option>
          <option value="run">Read and run</option>
        </select>
        <button className="primary" disabled={busy || !!secret}>
          Create key
        </button>
      </form>
      {secret && (
        <Secret
          title="Save this key now. It is shown once."
          value={secret}
          close={() => reveal("")}
        />
      )}
      {list?.keys.map((k) => (
        <div className="devItem" key={k.id}>
          <span>
            {k.label} · {k.scope} · {k.prefix}…
            <small>Expires {when(k.expires)}</small>
            {k.scope === "worker" && <small>Revoking removes connected workers and their history.</small>}
          </span>
          {remove("keys", k)}
        </div>
      ))}
      <h3>
        <Clock /> Benchmark schedules
      </h3>
      {!list?.schedules.length && (
        <p>
          Inspect a completed built-in run to repeat it daily or weekly. Up to
          five schedules. Leave space in your 100-run history.
        </p>
      )}
      {list?.schedules.map((s) => (
        <div className="devItem" key={s.id}>
          <span>
            {s.name} · {s.title} · {s.period === 86400 ? "Daily" : "Weekly"}
            <small>
              Next due {when(s.next_at)} · {s.outcome}
            </small>
          </span>
          {remove("schedules", s)}
        </div>
      ))}
      <h3>
        <Share2 /> Shared reports
      </h3>
      {!list?.shares.length && (
        <p>Open a completed run to create a summary link.</p>
      )}
      {list?.shares.map((s) => (
        <div className="devItem" key={s.id}>
          <span>
            Run #{s.run}
            <small>Expires {when(s.expires)}</small>
          </span>
          {remove("shares", s)}
        </div>
      ))}
    </article>
  );
}
export function Guide({ index, hosted }) {
  const completed = index.runs.filter((r) => r.state === "completed");
  return (
    <details className="developer" open={!index.agents.length}>
      <summary>Quick start · Compare two policies</summary>
      <ol>
        {[
          [
            "Select Refunds and register a faulty baseline.",
            index.agents.length > 0,
          ],
          [
            "Run the benchmark once and inspect the timeout after commit.",
            completed.length > 0,
          ],
          [
            "Register the reference policy and repeat with the same settings. Inspect the new run and choose the baseline under Compare with.",
            completed.some((a) =>
              completed.some(
                (b) =>
                  a.agent !== b.agent &&
                  a.suite === b.suite &&
                  a.repeats === b.repeats,
              ),
            ),
          ],
        ].map(([text, done]) => (
          <li key={text}>
            {done && <Check />}
            {text}
          </li>
        ))}
      </ol>
      <p>
        {hosted
          ? "Use Faulty baseline and Reference policy. Keep this tab open during interactive runs."
          : "Use reliability.agents:unsafe and reliability.agents:reference."}{" "}
        The reference should pass all twelve cases. All tools use synthetic
        data.
      </p>
    </details>
  );
}
