import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { chromium } from "playwright";

const folder = mkdtempSync(join(tmpdir(), "lab-live-"));
const server = spawn(
  "python3",
  [
    "-m",
    "reliability.server",
    "--port",
    "0",
    "--db",
    join(folder, "lab.sqlite"),
    "--allow",
    "examples.pilot_agent:build",
    "--allow",
    "reliability.checks:stall",
  ],
  { cwd: "../agent-testing", stdio: ["ignore", "pipe", "inherit"] },
);
let browser;
try {
  const url = await Promise.race([
    once(server.stdout, "data").then(([chunk]) => String(chunk).trim()),
    once(server, "exit").then(() => {
      throw Error("server exited early");
    }),
  ]);
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || "chrome",
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(7000);
  await p.goto(url);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const label = (name) => p.getByLabel(name, { exact: true });
  const token = await p.locator('meta[name="lab"]').getAttribute("content");
  const post = (data, extra = {}) =>
    p.request.post(url + "/api/agents", {
      headers: { "X-Lab": token, ...extra },
      data,
    });
  assert.equal((await p.request.get(url + "/api")).status(), 403);
  assert.equal(
    (await post({ target: "unapproved:factory", name: "blocked" })).status(),
    400,
  );
  assert.equal(
    (
      await post(
        { name: "wrong", target: "reliability.agents:reference" },
        { Origin: "http://example.invalid" },
      )
    ).status(),
    403,
  );
  const register = async (name, target) => {
    await click("Register agent");
    await label("Agent name").fill(name);
    await label("Local target").selectOption(target);
    await click("Save agent");
    await p.locator("dialog").waitFor({ state: "hidden" });
  };
  const start = async (id) => {
    await click("Run benchmark");
    await button("Inspect #" + id).waitFor();
    await p
      .locator("tr")
      .filter({ has: button("Inspect #" + id) })
      .getByText("completed")
      .waitFor();
  };
  await register("Baseline", "reliability.agents:unsafe");
  await start(1);
  await register("Candidate", "examples.pilot_agent:build");
  await start(2);
  await p.reload();
  await click("Inspect #2");
  // Change baseline after the single-run evidence has already rendered.
  await button("Export run").waitFor();
  await label("Compare with").selectOption("1");
  await p.getByText(" +91.7 percentage points".trim()).waitFor();
  assert.equal(await p.locator("tbody tr").count(), 12);
  await label("Filter trials").selectOption("after");
  await click("Timeout after commit");
  assert.equal(await p.locator(".evidence").count(), 2);
  assert.ok(
    (await p.locator("dialog").innerText()).includes("Duplicate refund"),
  );
  await p.keyboard.press("Escape");
  const [dl] = await Promise.all([
    p.waitForEvent("download"),
    click("Export run"),
  ]);
  const data = JSON.parse(readFileSync(await dl.path()));
  assert.equal(data.trials.length, 12);
  assert.equal(
    data.baselineTrials.filter((t) => t.verdict.result === "pass").length,
    1,
  );
  assert.equal(
    data.trials.filter((t) => t.verdict.result === "pass").length,
    12,
  );
  await p.setViewportSize({ width: 390, height: 844 });
  const fits = async () =>
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await fits();
  await click("Run history");
  await click("Database");
  await start(3);
  await click("Inspect #3");
  await button("Single-row update").waitFor();
  await click("Single-row update");
  await p.getByText("1 × row updated", { exact: true }).waitFor();
  await fits();
  await p.keyboard.press("Escape");
  await click("Run history");
  await register("Slow", "reliability.checks:stall");
  await click("Run benchmark");
  await click("Cancel");
  await p.getByText("cancelled", { exact: true }).waitFor();
  await fits();
  await click("Navigation");
  await click("Overview");
  await p.getByText("Benchmark overview").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Live browser checks passed: access controls, registration, progress, persistence, paired evidence, export, cancellation and mobile layout.",
  );
} finally {
  server.kill("SIGINT");
  if (browser) await browser.close();
  if (server.exitCode === null && server.signalCode === null)
    await once(server, "exit");
  rmSync(folder, { recursive: true, force: true });
}
