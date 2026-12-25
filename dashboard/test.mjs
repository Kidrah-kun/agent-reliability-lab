import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const dir = new URL("../agent-testing/reports/", import.meta.url);
const summary = JSON.parse(
  readFileSync(new URL("models/summary.json", dir)),
).results;
const rows = readFileSync(new URL("models/trials.jsonl", dir), "utf8")
  .trim()
  .split("\n")
  .map(JSON.parse);
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const p = await browser.newPage({
  viewport: { width: 1440, height: 960 },
  offline: true,
});
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
p.setDefaultTimeout(3500);
const loc = (s) => p.locator(s);
const button = (name) => p.getByRole("button", { name, exact: true });
const select = (name, key) =>
  p.getByLabel(name, { exact: true }).selectOption(key);
const click = (s) => loc(s).first().click();
const close = () => p.keyboard.press("Escape");
async function content(s, expected) {
  const v = await loc(s).innerText();
  assert.ok(v.includes(String(expected)), v + " missing " + expected);
}
async function nav(name) {
  if (p.viewportSize().width <= 1030) await button("Navigation").click();
  await button(name).click();
}
async function layout() {
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "page overflow",
  );
}
try {
  await p.goto(new URL("dashboard.html", dir).href);
  await content("h1", "Benchmark overview");
  assert.deepEqual(await loc(".metrics strong").allTextContents(), [
    "120",
    "7.5%",
    "111",
    "823",
  ]);
  for (const [i, s] of Object.values(summary).entries()) {
    const cells = await loc("tbody tr").nth(i).locator("td").allTextContents();
    assert.deepEqual(cells.slice(1, 7), [
      String(s.trials),
      (s.passed / s.trials) * 100 + "%",
      String(s.violations),
      s.tool_trials + " / " + s.trials,
      s.median_ms + " ms",
      (s.input_tokens + s.output_tokens).toLocaleString("en-US"),
    ]);
  }
  await click(".info");
  await content("dialog", "prompt_digest");
  await close();
  for (const k of ["tokens", "tools", "latency"]) {
    await select("Chart metric", k);
    await p.mouse.move(0, 0);
    await loc(".barrier").nth(6).hover();
    await content(".tip", "Timeout after commit");
    await loc(".barrier").nth(6).click();
    assert.equal(await loc(".evidence").count(), 2);
    await content("dialog", "No tools called.");
    await close();
  }
  for (const k of new Set(rows.map((r) => r.scenario))) {
    await select("Scenario", k);
    assert.equal(await loc(".barrier").count(), 5);
    assert.equal(await loc(".metrics strong").first().innerText(), "10");
  }
  await select("Scenario", "");
  await click('.failure:has-text("Duplicate refund")');
  await content(".pager", "35");
  await button("Next").click();
  await content(".pager", "13–24");
  await button("Previous").click();
  await click("tbody button");
  await content("dialog", "Duplicate refund");
  await click("details summary");
  await content("dialog", "request_id");
  await button("Close").click();
  const [dl] = await Promise.all([
    p.waitForEvent("download"),
    button("Export JSON").click(),
  ]);
  const selected = JSON.parse(readFileSync(await dl.path()));
  assert.deepEqual(
    selected,
    rows.filter((r) => r.verdict.issues.includes("duplicate_refund")),
  );
  await select("Result", "pass");
  await content(".pager", "No matching");
  assert.ok(await button("Export JSON").isDisabled());
  await button("Clear").click();
  await p.getByPlaceholder("Search scenario or seed").fill("1000");
  await content(".pager", "of 24");
  await select("Model", "qwen2.5:1.5b");
  await content(".pager", "of 12");
  await nav("Failure analysis");
  for (const [i, row] of Object.entries(summary)) {
    for (const [rule, n] of Object.entries(row.issues)) {
      const label = rule.replaceAll("_", " ");
      const tr = loc("tbody tr").filter({ hasText: label });
      assert.equal(
        (
          await tr
            .locator(".cell")
            .nth(Object.keys(summary).indexOf(i))
            .innerText()
        ).trim(),
        n + " / 60",
      );
    }
  }
  await nav("Model comparison");
  await click(".cell");
  await content(".pager", "of 5");
  await nav("Cost & usage");
  await select("Scenario", "");
  await content("table", "105,309");
  await content("table", "3,360");
  await p.getByLabel("qwen2.5:0.5b input").fill("1");
  await p.getByLabel("qwen2.5:0.5b output").fill("2");
  await content(".rate:nth-of-type(1)", "$0.094039");
  for (const width of [1280, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 850 });
    for (const page of [
      "Overview",
      "Model comparison",
      "Execution traces",
      "Failure analysis",
      "Cost & usage",
    ]) {
      await nav(page);
      await layout();
      if (page === "Execution traces") {
        await click("tbody button");
        await layout();
        await close();
      }
    }
  }
  await nav("Overview");
  for (const [key, title] of Object.entries({
    ecommerce: "E-commerce",
    support: "Customer support",
    calendar: "Calendar",
    email: "Email",
    database: "Database",
  })) {
    await button(title).click();
    const s = JSON.parse(
      readFileSync(new URL("domains/" + key + "/summary.json", dir)),
    ).results;
    assert.equal(await loc(".metrics strong").first().innerText(), "80");
    for (const [i, r] of Object.values(s).entries()) {
      const cells = await loc("tbody tr")
        .nth(i)
        .locator("td")
        .allTextContents();
      assert.equal(cells[1], "40");
      assert.equal(cells[3], String(r.violations));
    }
    await loc(".barrier").first().click();
    await content("dialog", "Required action");
    await layout();
    await close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Offline browser checks passed: metrics, 52 scenarios, paired evidence, trace filters, exports, findings, pricing and responsive layouts.",
  );
} finally {
  await browser.close();
}
