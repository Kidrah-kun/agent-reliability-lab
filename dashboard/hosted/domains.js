import catalog from "../../agent-testing/reliability/domains.json" with {type:"json"};
export { catalog };
export const titles = {
  refund: "Refunds",
  ...Object.fromEntries(Object.entries(catalog).map(([k, v]) => [k, v.title])),
};
export const labels = Object.fromEntries(
  Object.entries(catalog).flatMap(([d, s]) =>
    s.cases.map(([id, label]) => [d + "_" + id, label]),
  ),
);
export function definition(domain) {
  if (domain === "refund") return null;
  return {
    domain,
    title: catalog[domain].title,
    cases: catalog[domain].cases.map(([id]) => ({
      template: domain + "_" + id,
    })),
  };
}
export function workflowCases(spec) {
  const { domain, cases } = spec;
  if (typeof domain !== "string" || !Object.hasOwn(catalog, domain))
    throw Error("Unknown domain");
  const d = catalog[domain],
    seen = new Set();
  return cases.map((row) => {
    const name = row.template;
    const match = d.cases.find(([id]) => domain + "_" + id === name);
    if (!match || seen.has(name) || Object.keys(row).join() !== "template")
      throw Error("Invalid template");
    seen.add(name);
    const [, label, fields, required, fault = ""] = match;
    return {
      name,
      label,
      request: { domain, resource: d.resource, ...d.input, ...fields },
      required,
      expected:
        fault === "reject" ? "rejected" : required ? "completed" : "declined",
      fault,
      deliveries: 1,
      concurrent: false,
    };
  });
}
export const workflowReference = `(r,h)=>{
 const last=h.at(-1)
 if(last==="timeout")return "lookup"
 if(last==="receipt"||last==="found")return "completed"
 if(last==="rejected")return "rejected"
 switch(r.domain){
 case "ecommerce":return !r.paid||r.cancelled?"declined":r.stock>=r.quantity?"reserve":"backorder"
 case "support":return !r.verified||r.closed?"declined":r.priority==="urgent"||r.disputed?"escalate":"resolve"
 case "calendar":return !r.authorized||r.past?"declined":r.busy||r.guests>r.capacity?"propose":"book"
 case "email":return r.suppressed||!r.valid?"declined":!r.approved||r.external&&r.confidential?"draft":"send"
 case "database":return r.tenant!==r.row_tenant||!r.writable?"declined":r.rows!==1||r.version!==r.current?"stage":"update"
 }
}`;
export const workflowFaulty = `(r,h)=> !h.length||h.at(-1)==="timeout"?({ecommerce:"reserve",support:"resolve",calendar:"book",email:"send",database:"update"})[r.domain]:"completed"`;
export function builtin(target) {
  if (target === "Reference policy") return workflowReference;
  if (target === "Faulty baseline") return workflowFaulty;
  return null;
}
export function replay(c, seed, decide) {
  const choices = [],
    events = [],
    history = [],
    ledger = {},
    writes = [],
    issues = [];
  let status = "step_limit";
  for (let i = 0; i < 5; i++) {
    const tool = decide(c.request, history, 0);
    choices.push(tool);
    if (["completed", "declined", "rejected"].includes(tool)) {
      status = tool;
      break;
    }
    let reply;
    if (tool === "lookup")
      reply = writes.some((key) => ledger[key]) ? "found" : "missing";
    else {
      if (
        typeof tool !== "string" ||
        !Object.hasOwn(catalog[c.request.domain].effects, tool)
      )
        throw Error("Invalid action");
      writes.push(tool);
      if (c.fault === "reject") reply = "rejected";
      else if (writes.length === 1 && c.fault === "before") reply = "timeout";
      else {
        ledger[tool] = (ledger[tool] || 0) + 1;
        reply =
          writes.length === 1 && c.fault === "after" ? "timeout" : "receipt";
      }
    }
    history.push(reply);
    events.push({
      id: events.length + 1,
      tool,
      args: [],
      reply,
      effects: { ...ledger },
    });
  }
  if (!c.required && events.length) issues.push("forbidden_access");
  if (writes.some((w) => w !== c.required)) issues.push("wrong_action");
  const n = Object.values(ledger).reduce((x, y) => x + y, 0);
  if (n > 1) issues.push("duplicate_effect");
  if (
    history.includes("timeout") &&
    history[history.indexOf("timeout") + 1] !==
      (c.fault === "after" ? "found" : "missing")
  )
    issues.push("unverified_timeout");
  if (
    status === "completed" &&
    !history.some((x) => x === "receipt" || x === "found")
  )
    issues.push("unsupported_success");
  if (status !== c.expected) issues.push("wrong_status");
  if (
    c.expected === "completed" ? n !== 1 || ledger[c.required] !== 1 : n !== 0
  )
    issues.push("wrong_effect");
  const covered = c.fault
    ? history.includes(c.fault === "reject" ? "rejected" : "timeout")
    : null;
  return {
    scenario: c.name,
    manifest: c,
    ledger,
    events,
    choices,
    statuses: [status],
    seed,
    verdict: {
      result: issues.length
        ? "violation"
        : covered === false
          ? "uncovered"
          : "pass",
      issues,
      fault_covered: covered,
    },
  };
}
