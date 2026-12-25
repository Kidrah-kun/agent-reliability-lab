import { titles } from "./domains.js";
export function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Agent Lab</title>
 <style>*{box-sizing:border-box}body{font:16px/1.6 system-ui;color:#212940;background:#f6f7fc;margin:auto;max-width:860px;padding:5vw 20px}a{color:#5143c8}nav{display:flex;justify-content:space-between}h1{font-size:clamp(34px,6vw,52px);letter-spacing:-.04em;line-height:1.1}pre{background:#171b33;color:#e3eaff;padding:20px;overflow:auto;border-radius:12px}td,th{text-align:left;background:white;border-bottom:1px solid #dadfea;padding:12px;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;font-size:14px}code{overflow-wrap:anywhere}</style></head>
 <body><nav><a href="/">Agent Lab</a><b>${title}</b></nav><main>${body}</main></body></html>`;
}
export function documentation(origin) {
  return page(
    "API v1",
    `<h1>Connect a local Python agent</h1>
<p>Open Benchmarks → Local agents. Create a worker key, then run these commands in a Python 3.11+ virtual environment on macOS or Linux.</p>
<pre>python -m pip install ${origin}/sdk/agentlab_worker-0.9.0-py3-none-any.whl
agentlab login
agentlab worker start --once</pre>
<p>Choose Local demo and run Refunds. To use your own trusted policy, replace the last command with <code>agentlab worker start --agent policy:decide --name Support</code>. Save the following as policy.py in the same directory for a limited example.</p>
<pre>def decide(turn):
    history = turn["history"]
    if not history: return "refund"
    if history[-1] == "timeout": return "lookup"
    return "confirmed" if history[-1] in ("found","receipt") else "pending"</pre>
<p>This example intentionally ignores authorization. Inspect its violations. Your callable receives request, history, delivery, scenario and actions. Return one allowed action name or a dictionary with an action field. Replace production tools with these simulated actions before connecting. This trusted process is not sandboxed. Disable real writes, external tracing and paid inference unless intended.</p>
<p>Use --framework langgraph for a compiled graph with invoke(turn), crewai for a Crew with kickoff(inputs=turn), or openai for an Agents SDK Agent receiving JSON. Install the framework in the same environment. Use --tools book_room,send_notice to add synthetic idempotent writes with a dropped first receipt. Select Custom tools, perform the requested operation, look it up and complete. Agent code, provider credentials and raw output stay off the dashboard. Model calls may send inputs to your provider.</p>
<p>Worker keys are limited to POST /v1/local/ login, register, poll, step, fail and stop operations. Revoke a worker key in Developer tools to remove its workers and history. Local runs expire after 90 seconds without progress.</p>
<h1>Run a benchmark from CI</h1>
 <p>In Benchmarks, register a Reference policy or Faulty baseline. Open Developer tools and create a Run key. Save it in your secret manager as LAB_KEY. Read keys can only list records and inspect evidence. Keys expire after 90 days.</p>
 <p><a href="/openapi.json">OpenAPI specification</a> · <a href="/healthz">Service health</a></p>
 <pre>export LAB_URL="${origin}"
curl -fsS -H "Authorization: Bearer $LAB_KEY" "$LAB_URL/v1/agents"</pre>
 <p>Use a returned built-in agent ID in place of 1. The server returns a completed run with id, done and passed. A completed run may contain violations. Each POST creates a new record.</p>
 <pre>curl -fsS -H "Authorization: Bearer $LAB_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"agent":1,"domain":"calendar","repeats":1}' \\
  "$LAB_URL/v1/runs"</pre>
 <p>Choose ${Object.keys(titles).join(", ")}. Refunds run by default. Repeats range from one to five. Custom JavaScript runs only in the browser sandbox.</p>
 <pre>curl -fsS -H "Authorization: Bearer $LAB_KEY" "$LAB_URL/v1/runs"
curl -fsS -H "Authorization: Bearer $LAB_KEY" "$LAB_URL/v1/runs/1"</pre>
 <p>The last endpoint returns replayed trial objects. Check verdict.result, verdict.issues, events and ledger. A missing fault yields uncovered if there are no other findings. Treat only pass as success.</p>
 <h2>Limits and errors</h2><p>Up to 240 reads and 10 start attempts per minute per account, shared with the UI. Store up to 100 runs. A 429 response includes Retry-After in seconds. Errors return JSON with an error field.</p>
 <p>400 invalid inputs · 401 missing, expired or revoked key · 403 insufficient scope · 404 unknown record · 409 unavailable built-in agent or full history · 413 oversized request · 415 expected application/json · 503 temporary failure.</p>
 <p>Keep keys out of URLs, public reports and browser code. Only signed-in users can create keys, manage schedules, delete records or publish summaries.</p>`,
  );
}
export function schema(origin) {
  const integer = { type: "integer" },
    str = { type: "string" },
    error = {
      description: "Request error",
      content: {
        "application/json": {
          schema: { type: "object", properties: { error: str } },
        },
      },
    };
  function operation(summary, shape, code = 200) {
    return {
      summary,
      responses: {
        [code]: {
          description: "Success",
          content: { "application/json": { schema: shape } },
        },
        default: error,
      },
    };
  }
  const list = (properties) => ({
    type: "array",
    items: { type: "object", properties },
  });
  const run = { id: integer, done: integer, passed: integer, state: str };
  return {
    openapi: "3.1.0",
    info: { title: "Agent Lab", version: "1.0.0" },
    servers: [{ url: origin }],
    security: [{ key: [] }],
    components: {
      securitySchemes: { key: { type: "http", scheme: "bearer" } },
    },
    paths: {
      "/v1/agents": {
        get: operation(
          "List private agents",
          list({
            id: integer,
            name: str,
            target: str,
            revision: { type: ["string", "null"] },
          }),
        ),
      },
      "/v1/runs": {
        get: operation(
          "List private runs",
          list({ ...run, agent: integer, started: integer, repeats: integer }),
        ),
        post: {
          ...operation(
            "Run a registered built-in policy with Run access",
            { type: "object", properties: run },
            201,
          ),
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["agent"],
                  properties: {
                    agent: integer,
                    domain: {
                      type: "string",
                      enum: Object.keys(titles),
                      default: "refund",
                    },
                    repeats: {
                      type: "integer",
                      minimum: 1,
                      maximum: 5,
                      default: 1,
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/v1/runs/{id}": {
        get: {
          ...operation(
            "Inspect trial evidence",
            list({
              scenario: str,
              seed: integer,
              verdict: { type: "object" },
              events: { type: "array", items: { type: "object" } },
            }),
          ),
          parameters: [
            { in: "path", name: "id", required: true, schema: integer },
          ],
        },
      },
    },
  };
}
