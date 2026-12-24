import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import service from "../dist/server/index.js";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("hosted/drizzle/0000_lab.sql", "utf8"));
const env = {
  DB: {
    prepare(q) {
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
  console.log(
    "Hosted checks passed: sign-in boundary, private records, cross-account denial, action replay, isolated custom policy, timeout, comparison and cancellation",
  );
} finally {
  await b.close();
  server.close();
  db.close();
}
