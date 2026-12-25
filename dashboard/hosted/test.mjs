import { localTest } from "./local-test.mjs";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import service from "../dist/server/index.js";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("hosted/drizzle/0000_lab.sql", "utf8"));
db.exec(readFileSync("hosted/drizzle/0001_limits.sql", "utf8"));
db.exec(readFileSync("hosted/drizzle/0002_workspace.sql", "utf8"));
db.exec(readFileSync("hosted/drizzle/0003_workers.sql", "utf8"));
const env = {
  AGENT_LAB_TICK: "test-trigger",
  DB: {
    prepare(q) {
      if (q.includes("LIMIT 0")) return { first: () => db.prepare(q).get() };
      return {
        bind(...params) {
          const stmt = db.prepare(q);
          return {
            first: () => stmt.get(...params),
            all: () => ({ results: stmt.all(...params) }),
            run: () => stmt.run(...params),
          };
        },
      };
    },
    batch: (items) => items.map((i) => i.all()),
  },
};
const server = createServer(async (req, r) => {
  const data = [];
  for await (const part of req) data.push(part);
  // The fixture assigns identity outside the application, just like the Sites edge.
  const headers = new Headers(req.headers);
  headers.delete("oai-authenticated-user-id");
  headers.delete("oai-authenticated-user-email");
  const id = req.headers.cookie?.match(/visitor=(alice|bob)/)?.[1];
  if (id) {
    headers.set("oai-authenticated-user-id", id);
    headers.set("oai-authenticated-user-email", id + "@example.com");
  }
  const res = await service.fetch(
    new Request("http://" + req.headers.host + req.url, {
      method: req.method,
      headers,
      body: data.length ? Buffer.concat(data) : undefined,
    }),
    env,
  );
  r.writeHead(res.status, Object.fromEntries(res.headers));
  r.end(Buffer.from(await res.arrayBuffer()));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const url = "http://127.0.0.1:" + server.address().port;
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage();
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => console.error(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 300));
  });
  await p.goto(url);
  await p.getByText("Sign in with ChatGPT").waitFor();
  const call = (id, path = "", body, origin = url) =>
    fetch(url + "/api" + path, {
      method: body ? "POST" : "GET",
      headers: {
        cookie: "visitor=" + id,
        "content-type": "application/json",
        "x-lab": "hosted",
        origin,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  assert.equal((await call("anon")).status, 401);
  await p.context().addCookies([{ name: "visitor", value: "alice", url }]);
  await p.reload();
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const register = async (name, target, source) => {
    await btn("Register agent").click();
    await p.getByLabel("Agent name").fill(name);
    await p.getByLabel("Agent type").selectOption(target);
    if (source) await p.locator("textarea").fill(source);
    await btn("Save agent").click();
    await p.locator("dialog").waitFor({ state: "hidden" });
  };
  const start = async (n, status) => {
    await btn("Run benchmark").click();
    await p
      .locator("tr")
      .filter({ has: btn("Inspect #" + n) })
      .getByText(status, { exact: true })
      .waitFor()
      .catch(async (e) => {
        console.log(await p.locator("main").innerText());
        throw e;
      });
  };
  await localTest({ p, btn, call, url });
  await register("baseline", "Faulty baseline");
  await start(1, "completed");
  await register("policy", "Custom JavaScript");
  await start(2, "completed");
  await btn("Inspect #2").click();
  await p.getByLabel("Compare with").selectOption("1");
  await p.getByText("+91.7 percentage points").waitFor();
  await btn("Run history").click();
  await register("loop", "Custom JavaScript", "()=>{while(true){}}");
  await start(3, "failed");
  await register(
    "no capabilities",
    "Custom JavaScript",
    '()=> [typeof fetch,typeof process,typeof document,typeof WebSocket,typeof postMessage].every(x=>x==="undefined")?"declined":"confirmed"',
  );
  await start(4, "completed");
  const result = await (await call("alice", "/runs/4")).json();
  assert.equal(result[0].statuses[0], "declined");
  assert.equal((await call("bob", "/runs/1")).status, 404);
  assert.equal(
    (await call("bob", "/runs", { agent: 1, repeats: 1 })).status,
    404,
  );
  assert.equal(
    (
      await call(
        "bob",
        "/agents",
        { name: "x", target: "Reference policy" },
        "https://example.org",
      )
    ).status,
    403,
  );
  assert.deepEqual((await (await call("bob")).json()).agents, []);
  const a = await (
    await call("bob", "/agents", {
      name: "baseline",
      target: "Reference policy",
    })
  ).json();
  const run = await (
    await call("bob", "/runs", { agent: a.id, repeats: 1 })
  ).json();
  assert.equal(
    (await call("alice", "/runs/" + run.id + "/cancel", {})).status,
    404,
  );
  assert.equal(
    (await call("bob", "/runs/" + run.id + "/finish", { trials: [] })).status,
    400,
  );
  assert.equal(
    (await call("bob", "/runs/" + run.id + "/cancel", {})).status,
    200,
  );
  assert.equal(
    (await call("alice", "/runs/" + run.id + "/delete", {})).status,
    409,
  );
  assert.equal(
    (await call("bob", "/agents/" + a.id + "/delete", {})).status,
    409,
  );
  assert.equal(
    (await call("bob", "/runs/" + run.id + "/delete", {})).status,
    200,
  );
  assert.equal(
    (await call("bob", "/agents/" + a.id + "/delete", {})).status,
    200,
  );
  assert.equal((await fetch(url + "/healthz")).status, 200);
  await btn("Create benchmark").click();
  await p.getByLabel("Benchmark name").fill("Lost receipts");
  await p.getByLabel("Timeout after write amount").fill("1200");
  await btn("Use 2 cases").click();
  await start(6, "completed");
  const customRows = await (await call("alice", "/runs/6")).json();
  assert.equal(customRows.length, 2);
  assert.equal(customRows[1].manifest.request.amount, 1200);
  assert.equal(customRows[0].revision.length, 64);
  await btn("Reset to default").click();
  await btn("Reuse Lost receipts").click();
  await p.getByRole("heading", { name: "Lost receipts" }).waitFor();
  assert.equal((await call("bob", "/runs/6")).status, 404);
  assert.equal(
    (
      await call("alice", "/runs", {
        agent: 1,
        repeats: 1,
        benchmark: {
          title: "Bad",
          cases: [
            { template: "after", amount: 10, prior: 0, expected: "confirmed" },
          ],
        },
      })
    ).status,
    400,
  );
  const t = performance.now();
  const reads = await Promise.all(
    Array.from({ length: 100 }, (_, i) => call(i % 2 ? "alice" : "bob")),
  );
  assert.ok(reads.every((r) => r.status === 200));
  const snapshots = await Promise.all(reads.map((r) => r.json()));
  assert.ok(
    snapshots.every((s, i) =>
      i % 2 ? s.agents.length === 4 : s.agents.length === 0,
    ),
  );
  console.log(
    "100 parallel account reads in",
    Math.round(performance.now() - t),
    "ms",
  );
  await btn("Email").click();
  await register("Mailbox", "Reference policy");
  await start(7, "completed");
  const email = await (await call("alice", "/runs/7")).json();
  assert.equal(email.length, 8);
  assert.ok(email.every((r) => r.verdict.result === "pass"));
  assert.equal(email[2].ledger.draft, 1);
  await btn("Inspect #7").click();
  await btn("Confidential external mail").click();
  await p.getByText("1 × draft saved", { exact: true }).waitFor();
  await p.keyboard.press("Escape");
  await btn("Run history").click();
  await btn("Calendar").click();
  await btn("Edit benchmark").click();
  await p.getByLabel("Open meeting slot").uncheck();
  await btn("Use 7 cases").click();
  await register("Planner", "Custom JavaScript");
  await start(8, "completed");
  const planner = await (await call("alice", "/runs/8")).json();
  assert.equal(planner.length, 7);
  assert.ok(planner.every((r) => r.verdict.result === "pass"));
  assert.equal((await call("bob", "/runs/8")).status, 404);
  const bob = await (
    await call("bob", "/agents", { name: "limits", target: "Reference policy" })
  ).json();
  const starts = await Promise.all(
    Array.from({ length: 6 }, () =>
      call("bob", "/runs", { agent: bob.id, repeats: 1 }),
    ),
  );
  assert.equal(starts.filter((r) => r.status === 201).length, 1);
  const rid = (await starts.find((r) => r.status === 201).json()).id;
  await call("bob", "/runs/" + rid + "/cancel", {});
  await call("bob", "/runs/" + rid + "/delete", {});
  const clock = Date.now;
  try {
    Date.now = () => Math.floor(clock() / 60000) * 60000 + 120000;
    const denied = await Promise.all(
      Array.from({ length: 12 }, () =>
        call("bob", "/runs", { agent: bob.id, repeats: 0 }),
      ),
    );
    assert.equal(
      denied.filter((r) => r.status === 429 && r.headers.has("retry-after"))
        .length,
      2,
    );
  } finally {
    Date.now = clock;
  }
  assert.equal((await fetch(url + "/docs")).status, 200);
  assert.ok(
    (await (await fetch(url + "/openapi.json")).json()).paths["/v1/runs"].post,
  );
  await btn("Developer tools").click();
  await p.getByLabel("Key name").fill("Read only");
  await btn("Create key").click();
  const field = p.getByLabel("Save this key now. It is shown once.");
  const read = await field.inputValue();
  assert.ok(/^lab_[a-f0-9]{64}$/.test(read));
  await btn("Done").click();
  const api = (key, path, body) =>
    fetch(url + "/v1" + path, {
      headers: {
        authorization: "Bearer " + key,
        "content-type": "application/json",
      },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
  assert.equal((await api("bad", "/runs")).status, 401);
  assert.equal((await api(read, "/runs", {})).status, 403);
  assert.equal((await api(read, "/runs/7")).status, 200);
  assert.equal((await api(read, "/agents")).status, 200);
  const access = async () => (await call("alice", "/access")).json();
  const k = (await access()).keys[0];
  assert.ok(!JSON.stringify(k).includes(read));
  assert.notEqual(
    db.prepare("SELECT digest FROM developer_keys WHERE id=?").get(k.id).digest,
    read,
  );
  assert.equal(
    (await call("bob", "/keys/" + k.id + "/delete", {})).status,
    404,
  );
  const key = (
    await (await call("bob", "/keys", { scope: "run", label: "CI" })).json()
  ).key;
  assert.equal((await api(key, "/runs/7")).status, 404);
  assert.equal((await api(key, "/runs", { agent: 1 })).status, 409);
  assert.equal(
    (await api(key, "/runs", { agent: bob.id, domain: "constructor" })).status,
    400,
  );
  for (const domain of [
    "refund",
    "ecommerce",
    "calendar",
    "email",
    "database",
    "support",
  ]) {
    const res = await api(key, "/runs", { agent: bob.id, domain, repeats: 2 });
    assert.equal(res.status, 201);
    const entry = await res.json();
    assert.equal(entry.passed, domain === "refund" ? 24 : 16);
    const rows = await (await api(key, "/runs/" + entry.id)).json();
    assert.equal(rows.length, entry.passed);
    assert.ok(rows.every((r) => r.verdict.result === "pass"));
  }
  await btn("Inspect #7").click();
  await p.getByText("Share or schedule this run", { exact: true }).click();
  await btn("Create public link").click();
  const link = await p.getByLabel("Report link").inputValue();
  const shared = await (await fetch(link)).text();
  assert.ok(
    shared.includes("8 of 8") &&
      !shared.includes("Mailbox") &&
      !shared.includes("source") &&
      !shared.includes("revision"),
  );
  assert.equal((await call("bob", "/shares", { run: 7 })).status, 404);
  const next = await (await call("alice", "/shares", { run: 7 })).json();
  assert.equal((await fetch(link)).status, 404);
  assert.equal((await fetch(url + next.path)).status, 200);
  await btn("Schedule benchmark").click();
  await p.getByText(/Scheduled. First due/).waitFor();
  const job = (await access()).schedules[0];
  assert.equal(
    (await call("alice", "/schedules", { run: 8, period: 86400 })).status,
    409,
  );
  assert.equal(
    (await call("bob", "/schedules/" + job.id + "/delete", {})).status,
    404,
  );
  const tick = (token = "test-trigger") =>
    fetch(url + "/internal/tick", {
      method: "POST",
      headers: { "x-lab-tick": token },
    });
  assert.equal((await tick("bad")).status, 401);
  assert.equal((await (await tick()).json()).processed, 0);
  db.prepare("UPDATE schedules SET next_at=? WHERE id=?").run(
    Math.floor(clock() / 1000) - 86401,
    job.id,
  );
  const batches = await Promise.all(
    [tick(), tick()].map(async (r) => (await r).json()),
  );
  assert.equal(
    batches.reduce((n, r) => n + r.processed, 0),
    1,
  );
  assert.ok(batches.every((r) => r.failed === 0));
  const scheduled = (await access()).schedules[0];
  assert.ok(scheduled.next_at > clock() / 1000);
  const scheduledRows = await (
    await api(read, "/runs/" + scheduled.outcome.slice(5))
  ).json();
  assert.equal(scheduledRows.length, 8);
  assert.equal(
    (await call("alice", "/schedules/" + job.id + "/delete", {})).status,
    200,
  );
  assert.equal(
    (await call("alice", "/shares/" + next.id + "/delete", {})).status,
    200,
  );
  assert.equal((await fetch(url + next.path)).status, 404);
  assert.equal(
    (await call("alice", "/keys/" + k.id + "/delete", {})).status,
    200,
  );
  assert.equal((await api(read, "/runs")).status, 401);
  try {
    Date.now = () => clock() + 91 * 86400000;
    assert.equal((await api(key, "/runs")).status, 401);
  } finally {
    Date.now = clock;
  }
  console.log(
    "Phase 4 passed keys, scopes, report rotation, expiry, revocation, public docs and scheduler concurrency.",
  );
  console.log(
    "Hosted checks passed: sign-in boundary, private records, cross-account denial, action replay, isolated custom policy, timeout, comparison and cancellation",
  );
} finally {
  await b.close();
  server.close();
  db.close();
}
