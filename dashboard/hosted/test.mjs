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
const env = {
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
  console.log(
    "Hosted checks passed: sign-in boundary, private records, cross-account denial, action replay, isolated custom policy, timeout, comparison and cancellation",
  );
} finally {
  await b.close();
  server.close();
  db.close();
}
