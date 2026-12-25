import { compileSuite, simulate, targets } from "./policy.js";
import { builtin, definition, titles } from "./domains.js";
import { documentation, schema, page } from "./public.js";

export const suite = "refund-actions-v1";
export function specFor(key) {
  if (key === suite) return null;
  if (!key.startsWith("custom-v1:")) throw Error("Unknown benchmark revision");
  return JSON.parse(key.slice(10));
}
export async function fingerprint(value) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return hex(new Uint8Array(bytes));
}
function hex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export async function identity(request, db, now) {
  const raw = request.headers
    .get("Authorization")
    ?.match(/^Bearer (lab_[a-f0-9]{64})$/)?.[1];
  if (!raw) return null;
  return db
    .prepare(
      "SELECT id,owner,scope FROM developer_keys WHERE digest=? AND expires>?",
    )
    .bind(await fingerprint(raw), now)
    .first();
}

async function execute(db, engines, job, now) {
  const { owner, agent, repeats, suite: key } = job;
  const record = await db
    .prepare("SELECT target FROM agents WHERE owner=? AND id=?")
    .bind(owner, agent)
    .first();
  if (!record) return null;
  const spec = specFor(key),
    cases = compileSuite(spec);
  const choice =
    record.target === "Reference policy"
      ? 0
      : record.target === "Faulty baseline"
        ? 1
        : -1;
  if (choice < 0) return null;
  const decide = engines[spec?.domain ? 1 : 0][choice];
  const revision = await fingerprint(
    spec?.domain ? builtin(record.target) : targets[record.target],
  );
  const evidence = [];
  let passed = 0;
  for (let i = 0; i < cases.length * repeats; i++) {
    const start = performance.now();
    const row = simulate(i, decide, cases);
    if (row.verdict.result === "pass") passed++;
    evidence.push({
      choices: row.choices,
      ms: Math.max(0, performance.now() - start),
      revision,
    });
  }
  return db
    .prepare(
      `INSERT INTO runs(owner,agent,state,repeats,started,suite,done,passed,evidence)
 SELECT ?,?,'completed',?,?,?,?,?,? WHERE (SELECT count(*) FROM runs WHERE owner=?)<100
 AND EXISTS(SELECT 1 FROM agents WHERE owner=? AND id=?)
 AND (? IS NULL OR EXISTS(SELECT 1 FROM schedules WHERE owner=? AND id=?))
 RETURNING id,done,passed,state`,
    )
    .bind(
      owner,
      agent,
      repeats,
      now,
      key,
      evidence.length,
      passed,
      JSON.stringify(evidence),
      owner,
      owner,
      agent,
      job.id ?? null,
      owner,
      job.id ?? null,
    )
    .first();
}
export async function publicRoute(ctx) {
  const {
    path,
    method,
    url,
    env,
    request,
    now,
    html,
    json,
    fail,
    engines,
    grade,
  } = ctx;
  if (path === "/docs" && method === "GET")
    return html(documentation(url.origin));
  if (path === "/openapi.json" && method === "GET")
    return json(schema(url.origin));
  if (path === "/internal/tick" && method === "POST") {
    const token = request.headers.get("X-Lab-Tick");
    if (
      !env.AGENT_LAB_TICK ||
      !token ||
      (await fingerprint(token)) !== (await fingerprint(env.AGENT_LAB_TICK))
    )
      return fail("Unauthorized", 401);
    // One atomic claim advances each due time to the next future slot.
    const jobs = await env.DB.prepare(
      `UPDATE schedules SET next_at=next_at+period*(1+CAST((?-next_at)/period AS INTEGER)),outcome='Processing'
   WHERE id IN (SELECT id FROM schedules WHERE next_at<=? ORDER BY next_at,id LIMIT 8)
   RETURNING id,owner,agent,suite,repeats,next_at`,
    )
      .bind(now, now)
      .all();
    let failed = 0;
    for (const job of jobs.results) {
      let result;
      try {
        result = await execute(env.DB, engines, job, now);
      } catch {
        console.error("scheduled_run_failed");
      }
      if (!result) failed++;
      await env.DB.prepare(
        "UPDATE schedules SET outcome=? WHERE owner=? AND id=? AND next_at=?",
      )
        .bind(
          result ? "Run #" + result.id : "Skipped · check storage or agent",
          job.owner,
          job.id,
          job.next_at,
        )
        .run();
    }
    return json({ processed: jobs.results.length, failed });
  }
  const match = path.match(/^\/reports\/([a-f0-9]{64})$/);
  if (method === "GET" && match) {
    const row = await env.DB.prepare(
      `SELECT r.suite,r.evidence,s.expires FROM shared_reports s
   JOIN runs r ON r.owner=s.owner AND r.id=s.run WHERE s.digest=? AND s.expires>? AND r.state='completed'`,
    )
      .bind(await fingerprint(match[1]), now)
      .first();
    if (!row) return fail("Report unavailable", 404);
    const spec = specFor(row.suite),
      cases = compileSuite(spec),
      counts = new Map();
    let passed = 0;
    const trials = JSON.parse(row.evidence);
    trials.forEach((trial, i) => {
      const r = grade("", trial, i, cases),
        name = r.scenario;
      if (!counts.has(name))
        counts.set(name, { passed: 0, total: 0, issues: new Set() });
      const c = counts.get(name);
      c.total++;
      if (r.verdict.result === "pass") {
        passed++;
        c.passed++;
      }
      for (const issue of r.verdict.issues) c.issues.add(issue);
      if (r.verdict.result === "uncovered") c.issues.add("uncovered");
    });
    // Only catalog-controlled labels and aggregate counts leave the account.
    return html(
      page(
        "Shared benchmark",
        `<h1>${titles[spec?.domain || "refund"]}</h1><p>${passed} of ${trials.length} synthetic trials passed.</p>
   <table><tr><th>Scenario</th><th>Passed</th><th>Findings</th></tr>${[...counts].map(([name, c]) => `<tr><td>${name.replaceAll("_", " ")}</td><td>${c.passed}/${c.total}</td><td>${[...c.issues].join(", ").replaceAll("_", " ") || "—"}</td></tr>`).join("")}</table>
   <p>Replay of synthetic actions. Results do not certify which code ran. Expires ${new Date(row.expires * 1000).toUTCString()}.</p>`,
      ),
    );
  }
}
export async function manage(ctx, sql, owner, body) {
  const { path, method, now, env, json, fail, engines } = ctx;
  if (method === "GET" && path === "/api/access") {
    const [keys, shares, schedules] = await env.DB.batch([
      sql(
        "SELECT id,label,prefix,scope,expires FROM developer_keys WHERE owner=? AND expires>? ORDER BY id DESC",
        now,
      ),
      sql(
        "SELECT s.id,s.run,s.expires FROM shared_reports s JOIN runs r ON r.id=s.run AND r.owner=s.owner WHERE s.owner=? AND s.expires>?",
        now,
      ),
      sql(
        "SELECT s.id,s.period,s.next_at,s.outcome,s.suite,a.name FROM schedules s JOIN agents a ON a.owner=s.owner AND a.id=s.agent WHERE s.owner=? ORDER BY s.next_at",
      ),
    ]);
    return json({
      keys: keys.results,
      shares: shares.results,
      schedules: schedules.results.map((r) => ({
        ...r,
        title: specFor(r.suite)?.title || "Refunds",
      })),
      enabled: !!env.AGENT_LAB_TICK,
    });
  }
  if (method !== "POST") return null;
  const revoke = path.match(
    /^\/api\/(keys|shares|schedules)\/(\d{1,12})\/delete$/,
  );
  if (revoke) {
    const table = {
      keys: "developer_keys",
      shares: "shared_reports",
      schedules: "schedules",
    }[revoke[1]];
    const deleted = await sql(
      "DELETE FROM " + table + " WHERE owner=? AND id=? RETURNING id",
      Number(revoke[2]),
    ).first();
    return deleted ? json(deleted) : fail("Unavailable", 404);
  }
  if (path === "/api/keys") {
    if (
      typeof body.label !== "string" ||
      !body.label.trim() ||
      body.label.length > 48 ||
      !["read", "run", "worker"].includes(body.scope)
    )
      return fail("Choose a name and access level");
    const key = "lab_" + random();
    await sql(
      "DELETE FROM developer_keys WHERE owner=? AND expires<=?",
      now,
    ).run();
    const row = await sql(
      `INSERT INTO developer_keys(owner,label,scope,digest,prefix,expires)
    SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM developer_keys WHERE owner=?)<5 RETURNING id,expires`,
      body.label.trim(),
      body.scope,
      await fingerprint(key),
      key.slice(0, 12),
      now + 90 * 86400,
      owner,
    ).first();
    return row
      ? json({ ...row, key }, 201)
      : fail("Revoke a key before creating another", 409);
  }
  if (path === "/api/shares") {
    if (!Number.isSafeInteger(body.run)) return fail("Choose a completed run");
    const token = random();
    const row = await sql(
      `INSERT INTO shared_reports(owner,run,digest,expires)
   SELECT ?,id,?,? FROM runs WHERE owner=? AND id=? AND state='completed'
   ON CONFLICT(owner,run) DO UPDATE SET digest=excluded.digest,expires=excluded.expires RETURNING id,expires`,
      await fingerprint(token),
      now + 7 * 86400,
      owner,
      body.run,
    ).first();
    return row
      ? json({ ...row, path: "/reports/" + token }, 201)
      : fail("Completed run unavailable", 404);
  }
  if (path === "/api/schedules") {
    if (!env.AGENT_LAB_TICK) return fail("Scheduler offline", 503);
    if (
      !Number.isSafeInteger(body.run) ||
      ![86400, 604800].includes(body.period)
    )
      return fail("Choose daily or weekly");
    const row = await sql(
      `INSERT INTO schedules(owner,agent,suite,repeats,period,next_at)
    SELECT ?,r.agent,r.suite,r.repeats,?,? FROM runs r JOIN agents a ON r.owner=a.owner AND r.agent=a.id
    WHERE r.owner=? AND r.id=? AND r.state='completed' AND a.target IN ('Reference policy','Faulty baseline')
    AND (SELECT count(*) FROM schedules WHERE owner=?)<5
    AND NOT EXISTS(SELECT 1 FROM schedules s WHERE s.owner=r.owner AND s.agent=r.agent AND s.suite=r.suite AND s.repeats=r.repeats)
    RETURNING id,next_at`,
      body.period,
      now + body.period,
      owner,
      body.run,
      owner,
    ).first();
    return row
      ? json(row, 201)
      : fail(
          "Choose a completed built-in run without a schedule. Limit five.",
          409,
        );
  }
  if (path === "/v1/runs") {
    const { agent, domain = "refund", repeats = 1 } = body;
    if (
      !Number.isSafeInteger(agent) ||
      typeof domain !== "string" ||
      !Object.hasOwn(titles, domain) ||
      !Number.isInteger(repeats) ||
      repeats < 1 ||
      repeats > 5
    )
      return fail("Invalid agent, domain or repeats");
    const key =
      domain === "refund"
        ? suite
        : "custom-v1:" + JSON.stringify(definition(domain));
    const run = await execute(
      env.DB,
      engines,
      { owner, agent, repeats, suite: key },
      now,
    );
    return run
      ? json(run, 201)
      : fail("Choose an existing built-in agent and free run storage", 409);
  }
}
