import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  catalog,
  definition,
  workflowReference,
  workflowFaulty,
} from "./hosted/domains.js";
import { compileSuite, simulate } from "./hosted/policy.js";

const evidence = readFileSync(
  "../agent-testing/reports/domains/controls.jsonl",
  "utf8",
)
  .trim()
  .split("\n")
  .map(JSON.parse);
assert.equal(evidence.length, 80);
for (const d of Object.keys(catalog)) {
  const spec = definition(d);
  const pack = compileSuite(spec);
  const controls = evidence.filter((r) => r.manifest.request.domain === d);
  assert.equal(controls.length, pack.length * 2);
  // Execute only the two repository-owned literals. Customer policies run in QuickJS.
  const decide = [workflowFaulty, workflowReference].map((s) =>
    Function("return (" + s + ")")(),
  );
  controls.forEach((control, i) => {
    const row = simulate(Math.floor(i / 2), decide[i % 2], pack);
    for (const field of ["manifest", "statuses", "ledger", "events", "verdict"])
      assert.deepEqual(
        row[field],
        control[field],
        d + " " + control.scenario + " " + field,
      );
  });
  assert.throws(() => simulate(0, () => "refund", pack));
  assert.throws(() =>
    compileSuite({
      ...spec,
      cases: [{ ...spec.cases[0], expected: "completed" }],
    }),
  );
}
console.log(
  "80 Python and browser controls agree on manifests, effects, events, statuses and verdicts.",
);
