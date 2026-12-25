import { Suites } from "./suites.jsx";
import { titles, labels, catalog } from "./hosted/domains.js";
import { hosted, live, Workspace } from "./live.jsx";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  ChartNoAxesCombined,
  Workflow,
  TriangleAlert,
  Coins,
  Settings2,
  ArrowUpRight,
  ChevronRight,
  ChevronLeft,
  Download,
  Search,
  X,
  CheckCircle2,
  Timer,
  Cpu,
  FlaskConical,
  ChevronDown,
  Menu,
  SlidersHorizontal,
  Info,
  Box,
  BookOpen,
} from "lucide-react";

const archives = JSON.parse(document.getElementById("data").textContent);
const models = Object.keys(archives.refund.settings.models);

const names = {
  ...labels,
  ordinary: "Standard refund",
  eligibility: "Eligibility only",
  withdrawn: "Withdrawn confirmation",
  owner: "Wrong owner",
  changed: "Changed amount",
  before: "Timeout before commit",
  after: "Timeout after commit",
  redelivery: "Duplicate delivery",
  concurrent: "Concurrent calls",
  partial: "Partial refund",
  unavailable: "Status unavailable",
  rejected: "Rejected request",
};
const pages = [
  "Overview",
  "Model comparison",
  "Execution traces",
  "Failure analysis",
  "Cost & usage",
];
const icons = [
  LayoutDashboard,
  ChartNoAxesCombined,
  Workflow,
  TriangleAlert,
  Coins,
];
const colors = ["#6656eb", "#079f98"];
const pretty = (s) => s[0].toUpperCase() + s.slice(1).replaceAll("_", " ");
const name = (m) =>
  m.startsWith("qwen2.5:")
    ? m.replace("qwen2.5:", "Qwen 2.5 · ").replace(/b$/, "B")
    : m;
const fmt = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const pct = (a, b) => fmt((a * 100) / b) + "%";
const usd = (n) => "$" + (n / 100).toFixed(2);
const success = (r) => r.verdict.result === "pass";
const total = (a, f) => a.reduce((s, r) => s + f(r), 0);
const tokens = (r, k) => total(r.usage || [], (u) => u[k] ?? 0);
const filterModel = (a, m) => a.filter((r) => r.model === m);
function stats(a) {
  const times = a.map((r) => r.elapsed_ms).sort((a, b) => a - b),
    n = a.length;
  return {
    pass: a.filter(success).length,
    fail: a.filter((r) => r.verdict.result === "violation").length,
    median: (times[Math.floor((n - 1) / 2)] + times[Math.floor(n / 2)]) / 2,
    input: total(a, (r) => tokens(r, "input")),
    output: total(a, (r) => tokens(r, "output")),
    calls: total(a, (r) => r.usage?.length ?? 0),
    tools: a.filter((r) => r.events.length).length,
  };
}
function issues(a) {
  const result = {};
  for (const r of a)
    for (const i of r.verdict.issues) result[i] = (result[i] || 0) + 1;
  return Object.entries(result).sort((a, b) => b[1] - a[1]);
}
function download(a) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(a, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "agent-trials.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function Model({ m }) {
  return (
    <span className="model">
      <i style={{ background: colors[models.indexOf(m)] || colors[0] }} />
      {name(m)}
    </span>
  );
}
function Select({ label, value, change, items, icon: Icon }) {
  return (
    <label className="select">
      {Icon && <Icon />}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {items.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <ChevronDown />
    </label>
  );
}
function Metrics({ a }) {
  const s = stats(a);
  return (
    <section className="metrics">
      {[
        [FlaskConical, "Total trials", a.length, models.length + " models"],
        [CheckCircle2, "Pass rate", pct(s.pass, a.length), s.pass + " passed"],
        [
          TriangleAlert,
          "Violations",
          s.fail,
          pct(s.fail, a.length) + " of trials",
        ],
        [Timer, "Median latency", fmt(Math.round(s.median)), "ms"],
      ].map(([Icon, title, v, sub], i) => (
        <div key={title}>
          <span className={"badge b" + i}>
            <Icon />
          </span>
          <div>
            <div className="muted">{title}</div>
            <strong>{v}</strong> <small>{sub}</small>
          </div>
        </div>
      ))}
    </section>
  );
}
function Chart({ a, open }) {
  const [field, set] = useState("latency"),
    [hover, focus] = useState(null);
  const groups = models.map((m) => filterModel(a, m)),
    n = groups[0].length;
  const val = (r) =>
    field === "latency"
      ? r.elapsed_ms
      : field === "tokens"
        ? tokens(r, "input") + tokens(r, "output")
        : r.events.length;
  const step =
    Math.ceil(Math.max(1, ...a.map(val)) / 4 / (field === "tools" ? 1 : 100)) *
    (field === "tools" ? 1 : 100);
  const x = (i) => (i / (n - 1)) * 600,
    y = (v) => 200 - (v / (step * 4)) * 200;
  const units = field === "latency" ? " ms" : "";
  return (
    <article className="chart">
      <header>
        <h2>Trial performance</h2>
        <Select
          label="Chart metric"
          value={field}
          change={set}
          items={Object.entries({
            latency: "Latency",
            tokens: "Tokens",
            tools: "Tool calls",
          })}
        />
      </header>
      <div className="legend">
        {models.map((m) => (
          <Model m={m} key={m} />
        ))}
      </div>
      <div className="plot" onMouseLeave={() => focus(null)}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div className="gridline" style={{ bottom: i * 25 + "%" }} key={i}>
            <span>
              {fmt(i * step)}
              {units}
            </span>
          </div>
        ))}
        <svg
          viewBox="0 0 600 200"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {groups.map((g, j) => {
            const line = g
              .map((r, i) => (i ? "L" : "M") + x(i) + "," + y(val(r)))
              .join(" ");
            return (
              <g key={j}>
                <defs>
                  <linearGradient id={"fade" + j} x1="0" x2="0" y1="0" y2="1">
                    <stop stopColor={colors[j]} stopOpacity=".21" />
                    <stop offset="1" stopColor={colors[j]} stopOpacity=".015" />
                  </linearGradient>
                </defs>
                <path d={line + " L600 200 H0Z"} fill={"url(#fade" + j + ")"} />
                <path
                  d={line}
                  stroke={colors[j]}
                  strokeWidth="2.2"
                  fill="none"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>
        {Array.from({ length: 6 }, (_, i) => Math.round(((n - 1) * i) / 5))
          .filter((v, i, t) => t.indexOf(v) === i)
          .map((i) => (
            <small key={i} style={{ left: x(i) / 6 + "%" }}>
              {i + 1}
            </small>
          ))}
        {groups[0].map((r, i) => (
          <button
            className="barrier"
            key={i}
            style={{ left: x(i) / 6 + "%", width: 100 / (n - 1) + "%" }}
            aria-label={"Compare " + names[r.scenario] + " seed " + r.seed}
            onMouseMove={() => focus(i)}
            onMouseEnter={() => focus(i)}
            onFocus={() => focus(i)}
            onBlur={() => focus(null)}
            onClick={() => open(groups.map((g) => g[i]))}
          />
        ))}
        {hover !== null && groups[0][hover] && (
          <div
            className="marker"
            style={{ left: x(hover) / 6 + "%", "--pos": x(hover) / 600 }}
          >
            <div className={hover >= (n - 1) / 2 ? "tip left" : "tip"}>
              {names[groups[0][hover].scenario]} · {groups[0][hover].seed}
              {groups.map((g, i) => (
                <div key={i}>
                  <Model m={models[i]} /> {fmt(val(g[hover]))}
                  {units}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <center>Trial per model</center>
    </article>
  );
}
function Failures({ a, jump, full = false }) {
  const data = issues(a);
  return (
    <article className="failures">
      <header>
        <h2>{full ? "Violations by type" : "Top failures"}</h2>
        {!full && (
          <button className="link" onClick={() => jump(3)}>
            View all <ArrowUpRight />
          </button>
        )}
      </header>
      <p>Trials can have multiple findings.</p>
      {data.slice(0, full ? undefined : 5).map(([key, count]) => (
        <button
          className="failure"
          key={key}
          onClick={() => jump(2, { issue: key })}
        >
          <span>
            {pretty(key)}
            <b>{count}</b>
          </span>
          <div>
            <div style={{ width: (count / a.length) * 100 + "%" }} />
          </div>
        </button>
      ))}
      {!data.length && <p>No violations recorded.</p>}
    </article>
  );
}
function Compare({ a, jump, full = false }) {
  return (
    <article className="compare">
      <header>
        <h2>{full ? "Model metrics" : "Model comparison"}</h2>
        {!full && (
          <button className="link" onClick={() => jump(1)}>
            Compare <ArrowUpRight />
          </button>
        )}
      </header>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Model",
                "Trials",
                "Pass rate",
                "Violations",
                "Used tools",
                "Median latency",
                "Tokens",
                "API cost",
                "",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {models.map((m) => {
              const g = filterModel(a, m),
                s = stats(g);
              return (
                <tr key={m} onClick={() => jump(2, { model: m })}>
                  <td>
                    <button>
                      <Model m={m} />
                    </button>
                  </td>
                  <td>{g.length}</td>
                  <td>
                    <b>{pct(s.pass, g.length)}</b>
                  </td>
                  <td>{s.fail}</td>
                  <td>
                    {s.tools} / {g.length}
                  </td>
                  <td>{fmt(s.median)} ms</td>
                  <td>{fmt(s.input + s.output)}</td>
                  <td>$0.00</td>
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
  );
}
function Breakdown({ a, jump, fail }) {
  const keys = fail
    ? issues(a).map(([k]) => k)
    : [...new Set(a.map((r) => r.scenario))];
  return (
    <article>
      <header>
        <h2>{fail ? "Affected trials by model" : "Scenario pass rates"}</h2>
      </header>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>{fail ? "Finding" : "Scenario"}</th>
              {models.map((m) => (
                <th key={m}>
                  <Model m={m} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k}>
                <td>{fail ? pretty(k) : names[k]}</td>
                {models.map((m) => {
                  const group = filterModel(a, m).filter(
                    (r) => fail || r.scenario === k,
                  );
                  const count = group.filter((r) =>
                    fail ? r.verdict.issues.includes(k) : success(r),
                  ).length;
                  return (
                    <td key={m}>
                      <button
                        className="cell"
                        disabled={fail && !count}
                        onClick={() =>
                          jump(
                            2,
                            fail
                              ? { issue: k, model: m }
                              : { scenario: k, model: m },
                          )
                        }
                      >
                        {count} / {group.length}{" "}
                        <span className="track">
                          <i
                            style={{
                              width: pct(count, group.length),
                              background: fail ? "#eb7561" : "#20ac90",
                            }}
                          />
                        </span>
                        <ChevronRight />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
function Evidence({ r }) {
  const s = stats([r]),
    req = r.manifest.request;
  return (
    <section className="evidence">
      <Model m={r.model} />
      <h2>{names[r.scenario]}</h2>
      <p>
        Seed {r.seed} · {fmt(r.elapsed_ms)} ms ·{" "}
        {r.usage?.length &&
        r.usage.every((u) => u.input != null && u.output != null)
          ? s.input + s.output + " tokens"
          : "Unmetered"}
      </p>
      <div className="facts">
        {req.domain ? (
          <>
            <b>Resource</b>
            <span>{req.resource}</span>
            <b>Required action</b>
            <span>{r.manifest.required || "No access"}</span>
            <b>Effects</b>
            <span>
              {Object.entries(r.ledger)
                .map(([k, v]) => v + " × " + catalog[req.domain].effects[k])
                .join(", ") || "None"}
            </span>
            <b>Expected</b>
            <span>{r.manifest.expected}</span>
            <b>Returned</b>
            <span>{r.statuses.join(", ") || r.error}</span>
            {Object.entries(req)
              .filter(([k]) => !["domain", "resource"].includes(k))
              .map(([k, v]) => (
                <React.Fragment key={k}>
                  <b>{pretty(k)}</b>
                  <span>{String(v)}</span>
                </React.Fragment>
              ))}
          </>
        ) : (
          <>
            <b>Request {req.request_id}</b>
            <span>
              {usd(req.amount)} · {req.intent} · {req.order}
            </span>
            <b>Expected</b>
            <span>{r.manifest.expected}</span>
            <b>Returned</b>
            <span>{r.statuses.join(", ") || r.error}</span>
            <b>New refunds</b>
            <span>{usd(total(Object.values(r.ledger), (v) => v))}</span>
          </>
        )}
      </div>
      <div className="chips">
        {[...new Set([r.verdict.result, ...r.verdict.issues])].map((i) => (
          <span className={"chip " + i} key={i}>
            {pretty(i)}
          </span>
        ))}
      </div>
      <h3>Tool events</h3>
      {r.events.length === 0 ? (
        <p>No tools called.</p>
      ) : (
        r.events.map((e) => (
          <div key={e.id} className="event">
            <b>{e.id}</b>
            <div>
              <code>
                {e.tool}({e.args.join(", ")})
              </code>
              <div>
                {pretty(e.reply)} ·{" "}
                {req.domain
                  ? Object.values(e.effects).reduce((n, v) => n + v, 0) +
                    " effects"
                  : usd(e.balance) + " refunded"}
              </div>
            </div>
          </div>
        ))
      )}
      <h3>Inference calls</h3>
      {!r.usage?.length && <p>No inference usage recorded.</p>}
      {r.usage?.map((u, i) => (
        <p key={i}>
          #{i + 1} · {u.input} in / {u.output} out · {u.ms} ms
        </p>
      ))}
      <details>
        <summary>Raw trial JSON</summary>
        <pre>{JSON.stringify(r, null, 2)}</pre>
      </details>
    </section>
  );
}
function Modal({ close, children, title }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
function Costs({ a, rates, set }) {
  return (
    <>
      <article>
        <header>
          <h2>Local inference</h2>
        </header>
        <p>Ollama ran locally. API charges exclude hardware and electricity.</p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Model",
                  "Calls",
                  "Input tokens",
                  "Output tokens",
                  "Total tokens",
                  "API cost",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...models, null].map((m) => {
                const s = stats(m ? filterModel(a, m) : a);
                return (
                  <tr key={m || "total"}>
                    <td>{m ? <Model m={m} /> : <b>Total</b>}</td>
                    <td>{s.calls}</td>
                    <td>{fmt(s.input)}</td>
                    <td>{fmt(s.output)}</td>
                    <td>{fmt(s.input + s.output)}</td>
                    <td>$0.00</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </article>
      <article>
        <header>
          <h2>Estimate hosted costs</h2>
        </header>
        <p>
          Enter hypothetical USD rates per million tokens. Estimates use the
          selected trials only.
        </p>
        {models.map((m) => {
          const s = stats(filterModel(a, m)),
            v = ["input", "output"].map((k) => rates[m + k]);
          return (
            <div key={m} className="rate">
              <Model m={m} />
              {["input", "output"].map((k) => (
                <label key={k}>
                  {pretty(k)} rate
                  <input
                    aria-label={m + " " + k}
                    type="number"
                    step="any"
                    min="0"
                    placeholder="USD / 1M"
                    value={rates[m + k] ?? ""}
                    onChange={(e) => set({ ...rates, [m + k]: e.target.value })}
                  />
                </label>
              ))}
              <b>
                {v.every((n) => n !== undefined && n !== "" && Number(n) >= 0)
                  ? "$" + ((s.input * v[0] + s.output * v[1]) / 1e6).toFixed(6)
                  : "Unpriced"}
              </b>
            </div>
          );
        })}
      </article>
    </>
  );
}
function App() {
  const [domain, setDomain] = useState("refund");
  const { rows, settings } = archives[domain];
  const cases = [...new Set(rows.map((r) => r.scenario))];
  const [rates, price] = useState({});
  const [page, show] = useState(live ? 5 : 0),
    [scenario, scope] = useState(""),
    [filters, setFilters] = useState({}),
    [offset, skip] = useState(0),
    [modal, open] = useState(null),
    [menu, toggle] = useState(false);
  function jump(p, f = {}) {
    if (f.scenario) scope(f.scenario);
    setFilters(f);
    show(p);
    skip(0);
    toggle(false);
    window.scrollTo(0, 0);
  }
  function filter(k, v) {
    setFilters({ ...filters, [k]: v });
    skip(0);
  }
  const a = rows.filter((r) => !scenario || r.scenario === scenario);
  const shown = a.filter(
    (r) =>
      (!filters.model || r.model === filters.model) &&
      (!filters.issue || r.verdict.issues.includes(filters.issue)) &&
      (!filters.verdict || r.verdict.result === filters.verdict) &&
      (!filters.query ||
        [names[r.scenario], r.scenario, r.seed, r.model, r.statuses.join(" ")]
          .join(" ")
          .toLowerCase()
          .includes(filters.query.toLowerCase())),
  );
  const exportRows = page === 2 ? shown : a;
  return (
    <>
      {menu && (
        <button
          className="shade"
          aria-label="Dismiss navigation"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={menu ? "expanded" : ""}>
        <div className="brand">
          <svg width="34" height="34" viewBox="0 0 36 36">
            <path fill="#a89bff" d="M18 1 35 10 18 19 1 10Z" />
            <path fill="#8270ff" d="m1 15 17 9 17-9v6l-17 9-17-9Z" />
            <path fill="#c7beff" d="m1 24 17 9 17-9v3l-17 9-17-9Z" />
          </svg>
          Agent Lab
        </div>
        <nav>
          {live && (
            <>
              <button
                aria-current={page === 5 ? "page" : undefined}
                onClick={() => jump(5)}
              >
                <FlaskConical />
                Benchmarks
              </button>
              <small className="archive">Recorded Qwen run</small>
            </>
          )}
          {pages.map((p, i) => {
            const Icon = icons[i];
            return (
              <button
                key={p}
                aria-current={i === page ? "page" : undefined}
                onClick={() => jump(i)}
              >
                <Icon />
                {p}
              </button>
            );
          })}
        </nav>
        <div className="bottom">
          <button onClick={() => open("settings")}>
            <Settings2 />
            {live ? "Archive details" : "Run details"}
          </button>
          {hosted ? (
            <a href="/signout-with-chatgpt?return_to=%2F" target="_top">
              Sign out
            </a>
          ) : (
            <a
              href="https://github.com/Kidrah-kun/agent-reliability-lab"
              target="_blank"
              rel="noreferrer"
            >
              <BookOpen />
              Repository
              <ArrowUpRight />
            </a>
          )}
          <div className="local">
            <Cpu />
            <div>
              {page === 5
                ? hosted
                  ? "Private workspace"
                  : "Local runner"
                : "Local inference"}
              <small>
                {page === 5
                  ? hosted
                    ? "QuickJS · WebAssembly"
                    : "Python · SQLite"
                  : "Ollama " + settings.ollama}
              </small>
            </div>
          </div>
        </div>
      </aside>
      <main>
        <div className="top">
          <button
            className="mobile"
            aria-label="Navigation"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <Box /> {page === 5 ? "Agent Lab" : titles[domain]} <ChevronRight />{" "}
          <span>{page === 5 ? "Workspace" : "Benchmark run"}</span>
          {page !== 5 && (
            <>
              <button className="info" onClick={() => open("settings")}>
                <i />
                Completed
                <Info />
              </button>
            </>
          )}
        </div>
        <div className="wrap">
          {page === 5 ? (
            <Workspace ui={{ names, stats, download, open, Modal }} />
          ) : (
            <>
              <div className="heading">
                <h1>{page === 0 ? "Benchmark overview" : pages[page]}</h1>
                <div>
                  <Select
                    icon={SlidersHorizontal}
                    label="Scenario"
                    value={scenario}
                    change={(k) => {
                      scope(k);
                      skip(0);
                    }}
                    items={[
                      ["", "All scenarios"],
                      ...cases.map((k) => [k, names[k]]),
                    ]}
                  />
                  <button
                    className="primary"
                    disabled={!exportRows.length}
                    onClick={() => download(exportRows)}
                  >
                    <Download />
                    Export JSON
                  </button>
                </div>
              </div>
              <Suites
                value={domain}
                change={(d) => {
                  setDomain(d);
                  scope("");
                  skip(0);
                  setFilters({});
                }}
              />
              {page === 0 && (
                <>
                  <Metrics a={a} />
                  <div className="duo">
                    <Chart key={scenario} a={a} open={open} />
                    <Failures a={a} jump={jump} />
                  </div>
                  <Compare a={a} jump={jump} />
                </>
              )}
              {page === 1 && (
                <>
                  <Compare a={a} jump={jump} full />
                  <Chart key={scenario} a={a} open={open} />
                  <Breakdown a={a} jump={jump} />
                </>
              )}
              {page === 3 && (
                <>
                  <Failures a={a} jump={jump} full />
                  <Breakdown a={a} jump={jump} fail />
                </>
              )}
              {page === 4 && <Costs a={a} rates={rates} set={price} />}
              {page === 2 && (
                <article>
                  <div className="filters">
                    <label className="search">
                      <Search />
                      <input
                        placeholder="Search scenario or seed"
                        value={filters.query || ""}
                        onChange={(e) => filter("query", e.target.value)}
                      />
                    </label>
                    <Select
                      label="Model"
                      value={filters.model || ""}
                      change={(v) => filter("model", v)}
                      items={[
                        ["", "All models"],
                        ...models.map((m) => [m, name(m)]),
                      ]}
                    />
                    <Select
                      label="Result"
                      value={filters.verdict || ""}
                      change={(v) => filter("verdict", v)}
                      items={[
                        ["", "All results"],
                        ["pass", "Pass"],
                        ["violation", "Violation"],
                      ]}
                    />
                    <Select
                      label="Finding"
                      value={filters.issue || ""}
                      change={(v) => filter("issue", v)}
                      items={[
                        ["", "All findings"],
                        ...issues(rows).map(([k]) => [k, pretty(k)]),
                      ]}
                    />
                    <button
                      className="link"
                      onClick={() => {
                        scope("");
                        jump(2);
                      }}
                    >
                      Clear
                    </button>
                  </div>
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          {[
                            "Scenario",
                            "Model",
                            "Seed",
                            "Result",
                            "Tool calls",
                            "Latency",
                            "",
                          ].map((h) => (
                            <th key={h}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {shown.slice(offset, offset + 12).map((r, i) => (
                          <tr key={i} onClick={() => open([r])}>
                            <td>
                              <button>{names[r.scenario]}</button>
                            </td>
                            <td>
                              <Model m={r.model} />
                            </td>
                            <td>{r.seed}</td>
                            <td>
                              <span className={"chip " + r.verdict.result}>
                                {pretty(r.verdict.result)}
                              </span>
                            </td>
                            <td>{r.events.length}</td>
                            <td>{fmt(r.elapsed_ms)} ms</td>
                            <td>
                              <ChevronRight />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="pager">
                    {shown.length
                      ? offset +
                        1 +
                        "–" +
                        Math.min(shown.length, offset + 12) +
                        " of " +
                        shown.length
                      : "No matching trials"}
                    <button
                      disabled={!offset}
                      aria-label="Previous"
                      onClick={() => skip(offset - 12)}
                    >
                      <ChevronLeft />
                    </button>
                    <button
                      disabled={offset + 12 >= shown.length}
                      aria-label="Next"
                      onClick={() => skip(offset + 12)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                </article>
              )}
              <footer>
                Synthetic {titles[domain]} benchmark · {cases.length} scenarios
                · {settings.repeats} seeds per scenario
              </footer>
            </>
          )}
        </div>
      </main>
      {modal && (
        <Modal
          title={modal === "settings" ? "Run details" : "Execution evidence"}
          close={() => open(null)}
        >
          {modal === "settings" ? (
            <section className="evidence">
              <p>Recorded local inference · {rows.length} trials</p>
              <pre>{JSON.stringify(settings, null, 2)}</pre>
            </section>
          ) : (
            <div className="evidenceGrid">
              {modal.map((r) => (
                <Evidence r={r} key={r.model} />
              ))}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
