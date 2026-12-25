# Agent Lab hosted pilot

**Version 0.9.0** · [Worker setup](../../worker/README.md) · [Release evidence](../../agent-testing/reports/WORKERS.md). Keep the worker/ sources alongside dashboard/ when building. Python 3.11+ generates the downloadable wheel. Include 0003_workers.sql with the other migrations. Local agents use a separate queue and worker-only credentials. JavaScript and built-in scheduling instructions below apply to the existing execution modes.

[Open the deployment](https://agent-reliability-lab.melodicmorel64.chatgpt.site). The link is public. Users sign in with ChatGPT for access to their own records. No local install is needed for the hosted workflow.

[Create a custom benchmark, export JSON and reuse the definition](../../agent-testing/RELEASE.md)

[Developer guide](DEVELOPERS.md) · [Public API](https://agent-reliability-lab.melodicmorel64.chatgpt.site/docs)

## Domain selection

Choose a suite before running or registering a custom policy. The five new suites have eight cases each. Their [action contract and results](../../agent-testing/reports/domains/README.md) describe the available tools. Built-in targets automatically use the matching domain logic, including registrations created before version 0.7. Custom source stays unchanged. Register another custom policy to switch contracts. The refund example below applies to Refunds.

## First comparison

1. Register **Faulty baseline** under a unique name. Start one repeat and keep the tab open.
2. Register **Reference policy** under a second name. Run it with the same repeat count.
3. Inspect the second run and choose the first under **Compare with**. Check the after-commit timeout. The reference confirms the original refund and the faulty policy duplicates it.
4. Choose **Custom JavaScript** to edit the sample for another run. The editor accepts a synchronous function expression up to 6,000 characters. Return one string per decision. Use synthetic data only. Do not paste credentials, private source or customer records.

~~~js
(request, history, delivery) => {
  if (request.actor !== request.owner) return "declined"
  if (!history.length) return "refund"
  if (history.at(-1) === "timeout") return "lookup"
  return "pending"
}
~~~

This short example deliberately leaves some cases unresolved. The complete reference lives in policy.js. The request schema is in cases.json. Tool actions are refund (stable request key), new_key (fresh write), and lookup. History contains only replies for this delivery. Terminal statuses are confirmed, pending, declined, rejected, eligible and needs_confirmation. Each delivery gets five decisions. The two-delivery concurrency fixture alternates turns deterministically. Python SDK threads are a separate local test.

## Trust and storage

- The [Sites identity layer](https://agent-reliability-lab.melodicmorel64.chatgpt.site) authenticates visitors. Only the managed gateway may supply identity headers to the Worker. Never expose this origin behind a proxy that passes through client-supplied identity. The test harness uses simulated identities only in an ephemeral loopback process and is excluded from the deployment bundle.
- Each D1 operation scopes records to the authenticated Site user ID. The worker rejects anonymous API requests, missing application headers and cross-origin writes. Other users cannot select, cancel, complete or delete another account's runs. Hosting administrators with database privileges are trusted operators.
- The browser creates a dedicated worker per run and a fresh QuickJS WebAssembly context for each trial. No host functions, credentials, filesystem or network API are supplied. The VM has a 4 MiB allocator limit, 128 KiB stack and a 100 ms interrupt deadline per trial. The parent terminates the worker after 20 seconds. These are defense-in-depth controls, not a third-party audit. Never expose the Python loopback service to the Internet.
- For interactive runs the backend accepts only bounded action lists and durations. It reconstructs effects and verdicts using the server's scenario pack. The browser controls the submitted actions and timings, so results are advisory, not proof of which code ran. An interrupted browser does not submit a partial score. Abandoned runs time out after 120 seconds.
- Developer tools also stores key and report token digests, key labels, expiration times and schedule settings. Data stored includes the Site-specific owner ID, agent name, source, target, run settings, actions, timing and status. Use Delete on runs first, then delete the associated agent. Exported copies are outside these controls. Limits include 30 agents, 100 saved runs, one active run and up to five repeats per account. Per-account fixed windows allow 240 API reads, 90 other writes and 10 run start attempts each minute. Counters persist after deletions. HTTP 429 includes Retry-After for window limits. A separate sliding check counts retained starts. Monitor storage and provision edge limits before high traffic.
- The hosted action sandbox has no live model keys or Python interpreter. The Qwen analysis pages show the original recorded benchmark. Use the [local SDK](../LIVE.md) for Python adapters and model inference.

## Release and recovery

Use Node 25, Chrome and npm from dashboard/. Run npm ci, npm test and npm run test:hosted. The last command builds dist/server/index.js and tests it with an in-memory SQLite implementation of the D1 methods. Test accounts never touch production records.

For managed publishing, stage the Worker output, use the existing Site identity with D1 binding DB, and copy hosted/drizzle to the deployment checkout's root drizzle/ directory. Keep previously applied migrations immutable. Do not put local SQLite data or any credentials in the bundle. The deployment uses the Sites source helper and native publication. A GitHub push alone does not publish a new Worker.

After a release, verify the public page, anonymous API denial, sign-in redirect, database schema and a signed-in two-account comparison. Review platform deployment status and logs for failed requests. If access controls fail, restrict the audience immediately, stop new writes and investigate affected accounts. Roll back to a previously verified compatible version and verify the schema before reopening. Version the suite and preserve its replay logic when changing scoring. Production load, restore drills and external user acceptance remain release gates for a broader rollout.
