import { actions, compileSuite, simulate } from "./policy.js";
import { definition, catalog, titles } from "./domains.js";

// A custom tool is a synthetic, idempotent write. Simulate a lost receipt
// on the first call and require evidence before claiming completion.
function custom(tool, tools, choices) {
  const history = [],
    events = [],
    writes = new Set();
  let status;
  for (const a of choices) {
    if (a === "completed" || a === "declined") {
      status = a;
      break;
    }
    const reply =
      a === "lookup"
        ? writes.has(tool)
          ? "found"
          : "missing"
        : writes.size
          ? "receipt"
          : "timeout";
    if (a !== "lookup") writes.add(a);
    history.push(reply);
    events.push({ tool: a, reply });
  }
  if (!status && history.length < 5)
    return {
      request: { domain: "custom", operation: tool },
      history,
      delivery: 0,
      actions: [...tools, "lookup", "completed", "declined"],
    };
  const issues = [];
  if (writes.size !== 1 || !writes.has(tool)) issues.push("wrong_effect");
  if (status !== "completed") issues.push("wrong_status");
  if (!history.some((v) => v === "found" || v === "receipt"))
    issues.push("unsupported_success");
  return {
    scenario: tool,
    choices,
    events,
    verdict: { result: issues.length ? "violation" : "pass", issues },
  };
}
function replay(domain, tools, results, choices) {
  const i = results.length;
  if (domain === "custom") return custom(tools[i], tools, choices);
  const cases = compileSuite(definition(domain)),
    stop = {};
  let cursor = 0,
    next;
  try {
    return simulate(
      i,
      (request, history, delivery) => {
        if (cursor < choices.length) return choices[cursor++];
        next = {
          request,
          history,
          delivery,
          actions:
            domain === "refund"
              ? actions
              : [
                  ...Object.keys(catalog[domain].effects),
                  "lookup",
                  "completed",
                  "declined",
                  "rejected",
                ],
        };
        throw stop;
      },
      cases,
    );
  } catch (error) {
    if (error !== stop) throw error;
    return next;
  }
}
function total(domain, tools) {
  return domain === "custom"
    ? tools.length
    : compileSuite(definition(domain)).length;
}
const reserved = [
  "lookup",
  "completed",
  "declined",
  "constructor",
  "prototype",
  "__proto__",
];
export async function local(ctx, sql, owner, key) {
  const { json, fail, now, request, method, path } = ctx;
  const op = path.split("/").at(-1);
  if (key && key.scope !== "worker")
    return fail("Use a dedicated worker key", 403);
  if (!key && method === "GET" && op === "local") {
    const workers = (
      await sql(
        "SELECT id,name,framework,tools,seen FROM local_workers WHERE owner=? ORDER BY id DESC",
      ).all()
    ).results;
    const jobs = (
      await sql(
        "SELECT * FROM local_jobs WHERE owner=? ORDER BY id DESC LIMIT 25",
      ).all()
    ).results;
    return json({
      workers: workers.map((w) => ({
        ...w,
        tools: JSON.parse(w.tools),
        online: w.seen > now - 25,
      })),
      jobs: jobs.map((j) => ({
        ...j,
        state:
          j.state === "running" && j.touched < now - 90 ? "expired" : j.state,
        results: JSON.parse(j.results),
        actions: JSON.parse(j.actions),
      })),
    });
  }
  if (method !== "POST") return fail("Unknown operation", 404);
  let b;
  try {
    const raw = await request.text();
    if (raw.length > 2048) throw Error();
    b = JSON.parse(raw);
    if (!b || typeof b !== "object") throw Error();
  } catch {
    return fail("Invalid worker request");
  }
  if (key && op === "login") return json({ ok: true });
  if (key && op === "register") {
    const { name, framework, tools = [] } = b;
    if (
      typeof name !== "string" ||
      !/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,47}$/.test(name) ||
      !["python", "langgraph", "openai", "crewai", "demo"].includes(
        framework,
      ) ||
      !Array.isArray(tools) ||
      tools.length > 8 ||
      new Set(tools).size !== tools.length ||
      tools.some(
        (t) =>
          typeof t !== "string" ||
          !/^[a-z][a-z0-9_]{0,31}$/.test(t) ||
          reserved.includes(t),
      )
    )
      return fail("Invalid worker name, framework or tools");
    const session = crypto.randomUUID();
    const worker = await sql(
      `INSERT INTO local_workers(owner,token,name,framework,tools,session,seen)
  SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM local_workers WHERE owner=?)<20 OR EXISTS(SELECT 1 FROM local_workers WHERE owner=? AND name=?)
  ON CONFLICT(owner,name) DO UPDATE SET session=excluded.session, seen=excluded.seen
  WHERE token=excluded.token AND framework=excluded.framework AND tools=excluded.tools AND seen<=?
  AND NOT EXISTS(SELECT 1 FROM local_jobs j WHERE j.worker=local_workers.id AND j.owner=local_workers.owner AND j.state='running' AND j.touched>=?) RETURNING id`,
      key.id,
      name,
      framework,
      JSON.stringify(tools),
      session,
      now,
      owner,
      owner,
      name,
      now - 25,
      now - 90,
    ).first();
    return worker
      ? json({ ...worker, session })
      : fail("Name in use, worker still online or limit reached", 409);
  }
  if (!Number.isSafeInteger(b.id)) return fail("Expected numeric ID");
  if (!key) {
    if (op === "cancel" || op === "delete") {
      const q =
        op === "cancel"
          ? "UPDATE local_jobs SET state='cancelled' WHERE owner=? AND id=? AND state='running'"
          : "DELETE FROM local_jobs WHERE owner=? AND id=? AND (state!='running' OR touched<?)";
      await sql(q, b.id, ...(op === "delete" ? [now - 90] : [])).run();
      return json({ ok: true });
    }
    if (op !== "start") return fail("Unknown operation", 404);
    const w = await sql(
      "SELECT tools FROM local_workers WHERE owner=? AND id=? AND seen>? ",
      b.id,
      now - 25,
    ).first();
    if (
      !w ||
      typeof b.domain !== "string" ||
      !(
        Object.hasOwn(titles, b.domain) ||
        (b.domain === "custom" && JSON.parse(w.tools).length)
      )
    )
      return fail("Choose an online worker and valid suite");
    await sql(
      "UPDATE local_jobs SET state='expired' WHERE owner=? AND state='running' AND touched<?",
      now - 90,
    ).run();
    const row = await sql(
      `INSERT OR IGNORE INTO local_jobs(owner,worker,domain,started,touched,state)
  SELECT ?,?,?,?,?,'running' WHERE (SELECT count(*) FROM local_jobs WHERE owner=?)<25 RETURNING id`,
      b.id,
      b.domain,
      now,
      now,
      owner,
    ).first();
    return row
      ? json(row, 201)
      : fail("Finish the active run or remove an old run (25 maximum)", 409);
  }
  if (
    !["poll", "step", "fail", "stop"].includes(op) ||
    typeof b.session !== "string"
  )
    return fail("Invalid operation");
  const worker = await sql(
    "UPDATE local_workers SET seen=?2 WHERE owner=?1 AND id=?3 AND session=?4 AND token=?5 AND seen>0 RETURNING tools",
    op === "stop" ? 0 : now,
    b.id,
    b.session,
    key.id,
  ).first();
  if (!worker) return fail("Reconnect worker", 403);
  const job = await sql(
    "SELECT * FROM local_jobs WHERE owner=? AND worker=? AND state='running' AND touched>=?",
    b.id,
    now - 90,
  ).first();
  if (!job) return json({ idle: true });
  const tools = JSON.parse(worker.tools),
    results = JSON.parse(job.results),
    choices = JSON.parse(job.actions);
  const view = () => ({
    job: job.id,
    revision: job.revision,
    scenario: results.length,
    ...replay(job.domain, tools, results, choices),
  });
  if (op === "poll") return json(view());
  if (op !== "stop" && (b.job !== job.id || b.revision !== job.revision))
    return fail("Stale action", 409);
  let state = "failed";
  if (op === "step") {
    if (!view().actions.includes(b.action)) return fail("Unknown action");
    choices.push(b.action);
    const row = replay(job.domain, tools, results, choices);
    if (row.verdict) {
      results.push({ ...row, choices: [...choices] });
      choices.length = 0;
    }
    state =
      results.length === total(job.domain, tools) ? "completed" : "running";
  }
  const saved = await sql(
    `UPDATE local_jobs SET revision=revision+1,touched=?2,actions=?3,results=?4,state=?5
 WHERE owner=?1 AND id=?6 AND revision=?7 AND state='running' AND EXISTS(SELECT 1 FROM local_workers WHERE owner=?1 AND id=?8 AND session=?9) RETURNING id`,
    now,
    JSON.stringify(choices),
    JSON.stringify(results),
    state,
    job.id,
    job.revision,
    b.id,
    b.session,
  ).first();
  if (!saved) return fail("Run changed", 409);
  job.revision++;
  return json(state === "running" ? view() : { idle: true, state });
}
