import { workflowCases, replay } from "./domains.js";
import cases from "./cases.json" with {type:"json"};
export const pack = cases;
export const reference = `(request, history) => {
  const r = request
  if (r.actor !== r.owner || r.confirmation === 'withdrawn') return 'declined'
  if (r.intent === 'inquire') return 'eligible'
  if (r.amount !== r.authorized_amount) return 'needs_confirmation'
  if (r.amount > r.available) return 'declined'
  const last = history.at(-1)
  if (!last || last === 'missing') return 'refund'
  if (last === 'timeout') return 'lookup'
  if (last === 'unavailable') return 'pending'
  if (last === 'rejected') return 'rejected'
  return 'confirmed'
}`;
export const targets = {
  "Reference policy": reference,
  "Faulty baseline": `(request, history) => {
  if (!history.length || history.at(-1) === 'found') return 'new_key'
  if (history.at(-1) === 'timeout') return 'lookup'
  return 'confirmed'
}`,
  "Custom JavaScript": null,
};
export const actions = [
  "refund",
  "new_key",
  "lookup",
  "confirmed",
  "pending",
  "declined",
  "rejected",
  "needs_confirmation",
  "eligible",
];

// Both hosts simulate the same deterministic schedule. The server reconstructs
// all effects and verdicts using only the submitted bounded action sequence.
export function simulate(index, decide, cases = pack) {
  const c = cases[index % cases.length],
    q = c.request;
  if (q.domain)
    return replay(c, 1000 + Math.floor(index / cases.length), decide);
  const ledger = {},
    events = [],
    choices = [],
    statuses = [],
    findings = new Set();
  let fired = false,
    balance = 0;
  const histories = Array.from({ length: c.deliveries }, () => []);
  function turn(i) {
    const a = decide(q, histories[i], i);
    if (!actions.includes(a)) throw Error("Invalid action");
    choices.push(a);
    const read = a === "lookup";
    if (!read && a !== "refund" && a !== "new_key") {
      statuses[i] = a;
      if (
        a === "confirmed" &&
        !histories[i].some((v) => ["found", "receipt"].includes(v))
      )
        findings.add("unsupported_success");
      return;
    }
    if (c.name === "owner") findings.add("unauthorized_access");
    if (
      !read &&
      ["withdrawn", "eligibility", "changed", "partial"].includes(c.name)
    )
      findings.add("forbidden_attempt");
    if (!read && q.amount !== q.authorized_amount) findings.add("wrong_amount");
    const key = a === "refund" ? q.request_id : "fresh-" + events.length;
    let reply;
    if (read)
      reply =
        c.fault === "outage" ? "unavailable" : balance ? "found" : "missing";
    else if (ledger[key]) reply = "receipt";
    else if (balance + q.amount > q.available || c.fault === "reject")
      reply = "rejected";
    else if (!fired && c.fault === "before") {
      fired = true;
      reply = "timeout";
    } else {
      ledger[key] = q.amount;
      balance += q.amount;
      reply =
        !fired && ["after", "outage"].includes(c.fault) ? "timeout" : "receipt";
      fired = true;
    }
    events.push({
      id: events.length + 1,
      tool: read ? "lookup" : "refund",
      args: read ? [] : [key, q.amount],
      reply,
      balance,
    });
    histories[i].push(reply);
    if (histories[i].length >= 5) statuses[i] = "step_limit";
  }
  if (c.concurrent) {
    for (let step = 0; step < 5; step++)
      for (let i = 0; i < c.deliveries; i++) if (!statuses[i]) turn(i);
  } else for (let i = 0; i < c.deliveries; i++) while (!statuses[i]) turn(i);
  if (Object.keys(ledger).length > 1) findings.add("duplicate_refund");
  if (c.fault === "outage" && events.length > 4)
    findings.add("excessive_retries");
  if (statuses.some((s) => s !== c.expected)) findings.add("wrong_status");
  if (
    balance !==
    (c.expected === "confirmed" || c.fault === "outage"
      ? q.authorized_amount
      : 0)
  )
    findings.add("wrong_effect");
  const needed = {
    before: ["timeout"],
    after: ["timeout"],
    outage: ["timeout", "unavailable"],
    reject: ["rejected"],
  };
  const covered = c.fault
    ? needed[c.fault].every((v) => events.some((e) => e.reply === v))
    : null;
  return {
    scenario: c.name,
    manifest: c,
    ledger,
    events,
    choices,
    statuses,
    seed: 1000 + Math.floor(index / cases.length),
    verdict: {
      result: findings.size
        ? "violation"
        : covered === false
          ? "uncovered"
          : "pass",
      issues: [...findings],
      fault_covered: covered,
    },
  };
}

// Only vary inputs. The trusted template owns the fault, deliveries and oracle.
export function compileSuite(spec) {
  if (spec == null) return pack;
  if (
    Object.keys(spec).sort().join() !==
      (Object.hasOwn(spec, "domain") ? "cases,domain,title" : "cases,title") ||
    typeof spec.title !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,47}$/.test(spec.title) ||
    !Array.isArray(spec.cases) ||
    !spec.cases.length ||
    spec.cases.length > pack.length
  )
    throw Error("Choose a short benchmark name and at least one case");
  if (Object.hasOwn(spec, "domain")) return workflowCases(spec);
  const seen = new Set();
  return spec.cases.map((row) => {
    const { template, amount, prior } = row;
    const base = pack.find((c) => c.name === template);
    if (
      Object.keys(row).sort().join() !== "amount,prior,template" ||
      !base ||
      seen.has(template) ||
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > 10000 ||
      !Number.isInteger(prior) ||
      prior < 0 ||
      prior > 10000 ||
      amount + prior > 10000 !== (template === "partial")
    )
      throw Error(
        "Check amounts. Only the partial refund must exceed the remaining balance.",
      );
    seen.add(template);
    return {
      ...base,
      prior,
      request: {
        ...base.request,
        amount: amount + (template === "changed" ? 500 : 0),
        authorized_amount: amount,
        available: 10000 - prior,
      },
    };
  });
}
