import { local } from "./local.js";
import { builtin } from "./domains.js";
import { pack, simulate, targets, compileSuite } from "./policy.js";
import {
  suite,
  specFor,
  fingerprint,
  identity,
  publicRoute,
  manage,
} from "./portal.js";
const security = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
};
function json(obj, status = 200) {
  return Response.json(obj, { status, headers: security });
}
const fail = (error, status = 400) => json({ error }, status);
function grade(name, trial, i, cases, revision) {
  if (
    !Array.isArray(trial?.choices) ||
    trial.choices.length > 10 ||
    !Number.isFinite(trial.ms) ||
    trial.ms < 0 ||
    trial.ms > 30000
  )
    throw Error("Bad trial");
  let n = 0;
  const row = simulate(i, () => trial.choices[n++], cases);
  if (n !== trial.choices.length) throw Error("Trailing actions");
  return { ...row, revision, model: name, error: null, elapsed_ms: trial.ms };
}
const welcome = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in · Agent Lab</title>
<style>body{background:#171b33;color:#fff;font:17px/1.6 system-ui;margin:0;display:grid;place-items:center;min-height:100dvh}main{max-width:600px;padding:36px}h1{font-size:clamp(36px,6vw,64px);letter-spacing:-.05em;line-height:1.07}p{color:#c7cce3}a{display:inline-block;color:#211c40;background:#c7beff;font-weight:650;padding:12px 20px;text-decoration:none;border-radius:10px;margin:16px 0}b{font-size:22px}small{display:block;color:#b7bed6}</style>
<main><b>Agent Lab</b><h1>What happens when your agent retries?</h1><p>Connect a local Python agent or test a JavaScript policy across 52 synthetic scenarios in refunds, e-commerce, customer support, calendar, email and database workflows. Inspect every tool call and compare revisions in your private workspace.</p><a href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in with ChatGPT</a><small>Python runs locally. JavaScript runs in an isolated browser worker. Your policies and results are saved to your account. Use synthetic data only.</small><p><a href="/docs">Public API docs</a></p></main></html>`;
function html(body) {
  return new Response(body, {
    headers: {
      ...security,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; worker-src 'self'; connect-src 'self'; font-src data:; img-src data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}
export async function handle(request, env, shell, isolate, engines) {
  const url = new URL(request.url),
    path = url.pathname,
    method = request.method;
  if (path === "/healthz" && method === "GET") {
    await env.DB.prepare(
      "SELECT agents.revision FROM agents,request_limits,runs,schedules,local_workers,local_jobs,developer_keys,shared_reports LIMIT 0",
    ).first();
    return json({ status: "ok", version: "0.9.0" });
  }
  const now = Math.floor(Date.now() / 1000);
  const ctx = {
    request,
    env,
    path,
    url,
    method,
    now,
    html,
    json,
    fail,
    engines,
    grade,
  };
  const visible = await publicRoute(ctx);
  if (visible) return visible;
  const external = path.startsWith("/v1/");
  const key = external ? await identity(request, env.DB, now) : null;
  if (external && !key) return fail("Invalid or expired API key", 401);
  const workerRoute = path.startsWith("/v1/local/");
  if (key?.scope === "worker" && !workerRoute)
    return fail("Worker key only", 403);
  if (external && method !== "GET" && key.scope !== "run" && !workerRoute)
    return fail("Run scope required", 403);
  const owner = external
    ? key.owner
    : request.headers.get("oai-authenticated-user-id");
  if (
    !owner ||
    (!external && !request.headers.get("oai-authenticated-user-email"))
  ) {
    if (path === "/" && method === "GET") return html(welcome);
    return fail("Sign in again", 401);
  }
  if (path === "/" && method === "GET")
    return html(
      shell.replace("<head>", '<head><meta name="lab" content="hosted">'),
    );
  if (path === "/isolate.js" && method === "GET")
    return new Response(isolate, {
      headers: {
        ...security,
        "Content-Type": "text/javascript",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'none'",
      },
    });
  if (
    !external &&
    (request.headers.get("X-Lab") !== "hosted" ||
      (method !== "GET" && request.headers.get("Origin") !== url.origin))
  )
    return fail("Invalid request origin", 403);
  const sql = (q, ...params) => env.DB.prepare(q).bind(owner, ...params);

  // Atomic fixed windows survive deletion of agents or runs. At most three rows per owner.
  const bucket = workerRoute
    ? "worker"
    : method === "GET"
      ? "reads"
      : ["/v1/runs", "/api/runs"].includes(path)
        ? "starts"
        : "writes";
  const limit = { worker: 240, reads: 240, starts: 10, writes: 90 }[bucket];
  const tick = await sql(
    `INSERT INTO request_limits(owner,bucket,start,hits) VALUES (?,?,?,1)
    ON CONFLICT(owner,bucket) DO UPDATE SET start=excluded.start,
    hits=CASE WHEN start=excluded.start THEN hits+1 ELSE 1 END
    WHERE start!=excluded.start OR hits<? RETURNING hits`,
    bucket,
    Math.floor(now / 60),
    limit,
  ).first();
  if (!tick)
    return Response.json(
      { error: "Request limit reached. Retry next minute." },
      {
        status: 429,
        headers: { ...security, "Retry-After": String(60 - (now % 60)) },
      },
    );
  if (workerRoute || path === "/api/local" || path.startsWith("/api/local/"))
    return local(ctx, sql, owner, key);
  if (method === "GET" && path === "/api/access")
    return manage(ctx, sql, owner);
  if (external && method === "GET" && path === "/v1/agents")
    return json(
      (
        await sql(
          "SELECT id,name,target,revision FROM agents WHERE owner=? ORDER BY id DESC",
        ).all()
      ).results,
    );
  if (external && method === "GET" && path === "/v1/runs")
    return json(
      (
        await sql(
          "SELECT id,agent,started,repeats,done,passed,CASE WHEN state='running' AND started<? THEN 'interrupted' ELSE state END AS state,suite FROM runs WHERE owner=? ORDER BY id DESC",
          now - 120,
        ).all()
      ).results.map((r) => ({ ...r, benchmark: specFor(r.suite) })),
    );
  if (
    external &&
    !(method === "GET" && /^\/v1\/runs\/\d{1,12}$/.test(path)) &&
    !(method === "POST" && path === "/v1/runs")
  )
    return fail("Unknown resource", 404);
  const route = path
    .replace(/^\/v1\//, "/api/")
    .match(/^\/api\/runs\/(\d{1,12})(?:\/(finish|cancel|fail))?$/);
  if (method === "GET" && path === "/api") {
    const [agents, runs] = await env.DB.batch([
      sql(
        "SELECT id,name,target,revision FROM agents WHERE owner=? ORDER BY id DESC",
      ),
      env.DB.prepare(
        "SELECT r.id,r.agent,r.started,r.repeats,r.suite,r.done,r.passed,r.reason,CASE WHEN r.state='running' AND r.started<? THEN 'interrupted' ELSE r.state END AS state,a.name,a.target FROM runs r JOIN agents a ON r.owner=a.owner AND r.agent=a.id WHERE r.owner=? ORDER BY r.id DESC",
      ).bind(now - 120, owner),
    ]);
    return json({
      agents: agents.results,
      runs: runs.results.map((r) => ({ ...r, benchmark: specFor(r.suite) })),
      targets: Object.keys(targets),
      cases: pack.length,
    });
  }
  if (method === "GET" && route && !route[2]) {
    const row = await sql(
      "SELECT evidence,name,suite,revision FROM runs JOIN agents ON runs.agent=agents.id AND agents.owner=runs.owner WHERE runs.owner=? AND runs.id=?",
      Number(route[1]),
    ).first();
    if (!row) return fail("Run unavailable", 404);
    const cases = compileSuite(specFor(row.suite));
    return json(
      JSON.parse(row.evidence).map((t, i) =>
        grade(row.name, t, i, cases, t.revision ?? row.revision),
      ),
    );
  }
  if (method !== "POST") return fail("Unknown resource", 404);
  if (request.headers.get("Content-Type") !== "application/json")
    return fail("JSON required", 415);
  let body;
  try {
    const reader = request.body.getReader(),
      decoder = new TextDecoder();
    let str = "",
      size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 32768) {
        await reader.cancel();
        return fail("Request too large", 413);
      }
      str += decoder.decode(value, { stream: true });
    }
    body = JSON.parse(str + decoder.decode());
    if (!body || typeof body !== "object") throw Error();
  } catch {
    return fail("Invalid JSON");
  }
  const action = await manage(ctx, sql, owner, body);
  if (action) return action;
  const deletion = path.match(/^\/api\/(agents|runs)\/(\d{1,12})\/delete$/);
  if (deletion) {
    const id = Number(deletion[2]);
    const removed =
      deletion[1] === "runs"
        ? await sql(
            "DELETE FROM runs WHERE owner=? AND id=? AND (state!='running' OR started<?) RETURNING id",
            id,
            now - 120,
          ).first()
        : await sql(
            "DELETE FROM agents WHERE owner=? AND id=? AND NOT EXISTS(SELECT 1 FROM runs WHERE owner=? AND agent=?) RETURNING id",
            id,
            owner,
            id,
          ).first();
    return removed
      ? json(removed)
      : fail("Unavailable. Remove dependent runs first.", 409);
  }
  if (path === "/api/agents") {
    const { name, target, source } = body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 48 ||
      typeof target !== "string" ||
      !Object.hasOwn(targets, target)
    )
      return fail("Invalid name or agent type");
    const code = targets[target] ?? source;
    if (typeof code !== "string" || !code.trim() || code.length > 6000)
      return fail("Provide up to 6,000 characters of JavaScript");
    const revision = await fingerprint(code);
    const a = await sql(
      "INSERT OR IGNORE INTO agents(owner,name,target,source,revision) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM agents WHERE owner=?)<30 RETURNING id",
      name.trim(),
      target,
      code,
      revision,
      owner,
    ).first();
    return a
      ? json(a, 201)
      : fail("Choose a unique name. Each account can store 30 agents.", 409);
  }
  if (path === "/api/runs") {
    if (
      !Number.isSafeInteger(body.agent) ||
      !Number.isInteger(body.repeats) ||
      body.repeats < 1 ||
      body.repeats > 5
    )
      return fail("Invalid run");
    let key = suite;
    if (body.benchmark != null) {
      try {
        compileSuite(body.benchmark);
        key =
          "custom-v1:" +
          JSON.stringify({
            domain: body.benchmark.domain,
            title: body.benchmark.title,
            cases: body.benchmark.cases.map(({ template, amount, prior }) => ({
              template,
              amount,
              prior,
            })),
          });
      } catch {
        return fail("Invalid benchmark definition");
      }
    }
    const agent = await sql(
      "SELECT source,target FROM agents WHERE owner=? AND id=?",
      body.agent,
    ).first();
    if (!agent) return fail("Agent unavailable", 404);
    await sql(
      "UPDATE runs SET state='interrupted' WHERE owner=? AND state='running' AND started<?",
      now - 120,
    ).run();
    const r = await sql(
      `INSERT OR IGNORE INTO runs(owner,agent,state,repeats,started,suite)
     SELECT ?,?,'running',?,?,? WHERE (SELECT count(*) FROM runs WHERE owner=?)<100
     AND (SELECT count(*) FROM runs WHERE owner=? AND started>?)<10 RETURNING id`,
      body.agent,
      body.repeats,
      now,
      key,
      owner,
      owner,
      now - 60,
    ).first();
    return r
      ? json(
          {
            id: r.id,
            source:
              (body.benchmark?.domain && builtin(agent.target)) || agent.source,
          },
          201,
        )
      : fail(
          "One active run, ten starts per minute and 100 saved runs per account.",
          429,
        );
  }
  if (route && route[2]) {
    const id = Number(route[1]);
    const run = await sql(
      "SELECT repeats,suite,target FROM runs JOIN agents ON agents.owner=runs.owner AND agents.id=runs.agent WHERE runs.owner=? AND runs.id=? AND state='running' AND started>=?",
      id,
      now - 120,
    ).first();
    if (!run) return fail("No active run", 404);
    const state = { finish: "completed", cancel: "cancelled", fail: "failed" }[
      route[2]
    ];
    let passed = 0,
      records = [];
    if (state === "completed") {
      try {
        const cases = compileSuite(specFor(run.suite));
        if (
          !Array.isArray(body.trials) ||
          body.trials.length !== run.repeats * cases.length
        )
          throw Error();
        const code = cases[0].request.domain && builtin(run.target);
        const revision = code ? await fingerprint(code) : undefined;
        records = body.trials.map((t, i) => {
          const trial = grade("", t, i, cases);
          if (trial.verdict.result === "pass") passed++;
          return { revision, choices: trial.choices, ms: trial.elapsed_ms };
        });
      } catch {
        return fail("Invalid trial evidence");
      }
    }
    const result = await env.DB.prepare(
      "UPDATE runs SET state=?,done=?,passed=?,reason=?,evidence=? WHERE owner=? AND id=? AND state='running' AND started>=? RETURNING id",
    )
      .bind(
        state,
        records.length,
        passed,
        state === "failed" ? "Policy error or resource limit" : null,
        JSON.stringify(records),
        owner,
        id,
        now - 120,
      )
      .first();
    return result ? json(result) : fail("Run already closed", 409);
  }
  return fail("Unknown resource", 404);
}
