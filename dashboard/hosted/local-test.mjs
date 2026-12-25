import { createInterface } from "node:readline";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
export async function localTest({ p, btn, call, url }) {
  const filename = "agentlab_worker-0.9.0-py3-none-any.whl";
  const wheel = Buffer.from(
    await (await fetch(url + "/sdk/" + filename)).arrayBuffer(),
  );
  assert.deepEqual(wheel, readFileSync("../worker/" + filename));
  await btn("Local agents +").click();
  await btn("Create worker key").click();
  const secret = p.locator(".local code").filter({ hasText: /^lab_/ });
  await secret.waitFor();
  const key = await secret.textContent();
  await btn("Hide key permanently").click();
  const api = (op, data) =>
    fetch(url + "/v1/" + op, {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      body: JSON.stringify(data),
    });
  assert.equal((await api("runs", {})).status, 403);
  const child = spawn(
    "python3",
    [
      "-c",
      `
from agentlab.cli import work,client
from agentlab import example
import os
work(client(os.environ["KEY"],os.environ["URL"]),"Integration","demo",example,["book_room"],True)`,
    ],
    {
      cwd: "../worker",
      env: { ...process.env, KEY: key, URL: url },
      stdio: ["ignore", "inherit", "inherit"],
    },
  );
  const exit = once(child, "exit");
  try {
    await btn("Run locally").isEnabled();
    await p.waitForFunction(
      () => document.querySelector(".local .primary")?.disabled === false,
      null,
      { timeout: 12000 },
    );
    assert.equal(
      (await (await call("bob", "/local")).json()).workers.length,
      0,
    );
    await btn("Run locally").click();
    await p.getByText("completed · 12/12 passed").waitFor({ timeout: 18000 });
    assert.equal((await exit)[0], 0);
    await p.locator(".localRun summary").click();
    await p
      .locator(".localRun")
      .getByText(/lookup → found/)
      .first()
      .waitFor();
  } finally {
    child.kill();
  }
  const post = (op, b) => api("local/" + op, b);
  const w = await (
    await post("register", {
      name: "Custom",
      framework: "python",
      tools: ["book_room"],
    })
  ).json();
  assert.ok(w.session);
  assert.equal(
    (await call("bob", "/local/start", { id: w.id, domain: "custom" })).status,
    400,
  );
  const start = () =>
    call("alice", "/local/start", { id: w.id, domain: "custom" });
  assert.equal((await start()).status, 201);
  assert.equal((await start()).status, 409);
  let turn = await (await post("poll", w)).json();
  const step = (t, action) =>
    post("step", { ...w, action, job: t.job, revision: t.revision });
  assert.equal((await step(turn, "not_allowed")).status, 400);
  const first = await step(turn, "book_room");
  assert.equal((await step(turn, "book_room")).status, 409);
  turn = await first.json();
  assert.deepEqual(turn.history, ["timeout"]);
  turn = await (await step(turn, "lookup")).json();
  assert.equal(
    (await (await step(turn, "completed")).json()).state,
    "completed",
  );
  const get = async () => await (await call("alice", "/local")).json();
  assert.equal((await get()).jobs[0].results[0].verdict.result, "pass");
  for (const domain of [
    "refund",
    "email",
    "support",
    "database",
    "calendar",
    "ecommerce",
  ]) {
    const req = await call("alice", "/local/start", { id: w.id, domain });
    assert.equal(req.status, 201);
    const job = await req.json();
    turn = await (await post("poll", w)).json();
    assert.ok(turn.actions.includes("declined"));
    await call("alice", "/local/cancel", job);
    assert.ok((await (await step(turn, "declined")).json()).idle);
    await call("alice", "/local/delete", job);
  }
  const runner = spawn("python3", ["protocol_test.py"], {
    cwd: "../worker",
    env: { ...process.env, KEY: key, URL: url },
    stdio: ["pipe", "pipe", "inherit"],
  });
  const done = once(runner, "exit");
  const lines = createInterface({ input: runner.stdout })[
    Symbol.asyncIterator
  ]();
  try {
    const id = Number((await lines.next()).value);
    let count = 0;
    for (const domain of [
      "refund",
      "email",
      "support",
      "database",
      "calendar",
      "ecommerce",
      "refund",
    ]) {
      const unsafe = count === 52;
      const req = await call("alice", "/local/start", { id, domain });
      assert.equal(req.status, 201);
      runner.stdin.write(unsafe ? "unsafe\n" : "reference\n");
      assert.equal((await lines.next()).value, "completed");
      const rows = (await get()).jobs[0].results;
      if (unsafe) assert.ok(rows.some((r) => r.verdict.result === "violation"));
      else {
        assert.ok(
          rows.every((r) => r.verdict.result === "pass"),
          domain,
        );
        count += rows.length;
      }
    }
    assert.equal(count, 52);
    runner.stdin.end("stop\n");
    assert.equal((await done)[0], 0);
    console.log("52/52 Python scenarios passed, unsafe policy detected");
  } finally {
    runner.kill();
  }
  if (process.env.LAB_FRAMEWORK_ENVS) {
    const root = process.env.LAB_FRAMEWORK_ENVS;
    for (const framework of ["langgraph", "openai", "crewai"]) {
      const python =
        root +
        "/" +
        (framework === "openai" ? "openai-agents" : framework) +
        "/bin/python";
      const child = spawn(python, ["framework_test.py", framework], {
        cwd: "../worker",
        env: {
          PATH: process.env.PATH,
          HOME: root,
          LAB_LOOPBACK: url,
          KEY: key,
        },
        stdio: "inherit",
      });
      const exit = once(child, "exit");
      try {
        let registered;
        for (let i = 0; i < 60 && !registered && child.exitCode === null; i++) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          registered = (await get()).workers.find((x) => x.name === framework);
        }
        assert.ok(registered, framework);
        const req = await call("alice", "/local/start", {
          id: registered.id,
          domain: "custom",
        });
        assert.equal(req.status, 201);
        assert.equal((await exit)[0], 0);
        const row = (await get()).jobs[0].results[0];
        assert.equal(row.verdict.result, "pass", framework);
        console.log(framework, "end-to-end booking trial passed");
      } finally {
        child.kill();
      }
    }
  }
  const k = (await (await call("alice", "/access")).json()).keys.find(
    (k) => k.scope === "worker",
  );
  await call("alice", "/keys/" + k.id + "/delete", {});
  assert.equal((await post("poll", w)).status, 401);
  assert.equal((await get()).workers.length, 0);
  await btn("Local agents −").click();
  console.log(
    "Worker browser, Python process, tenant, custom tools, six suites, replay, cancellation and revocation passed",
  );
}
