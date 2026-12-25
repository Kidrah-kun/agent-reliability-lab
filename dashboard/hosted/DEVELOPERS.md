# Developer workflows · 0.8.0

[Dashboard](https://agent-reliability-lab.melodicmorel64.chatgpt.site) · [Public API guide](https://agent-reliability-lab.melodicmorel64.chatgpt.site/docs) · [OpenAPI JSON](https://agent-reliability-lab.melodicmorel64.chatgpt.site/openapi.json)

## First comparison

Sign in and open **Benchmarks → Quick start**. Select Refunds, register a Faulty baseline and run one repeat. Register a Reference policy, keep the same suite and repeat count, and run again. Inspect the reference run and select the baseline under Compare with. Open Timeout after commit and compare the ledger entries. The baseline spends twice when a successful write loses its receipt. The reference looks up the original write before deciding whether to retry.

## Share a completed run

Choose **Inspect → Share or schedule this run → Create public link**. Anyone with the URL can read the summary for seven days. It shows the domain, scenario identifiers, counts and findings. It omits user identity, custom titles, names, code, requests, events and raw evidence. A new link replaces the previous one for the same run. Use **Developer tools → Shared reports → Revoke** to disable it. Deleting the run also removes access. Treat the URL as a secret. Copies made by recipients cannot be recalled.

## Use the API

Create a named key in Developer tools. Read keys access private agents, runs and trial evidence. Run keys additionally launch built-in benchmarks. Save the displayed value once in your secret manager. The application stores its digest and a short display prefix. Each account can hold five keys. Keys expire after 90 days. Rotate by creating a replacement, switching clients and revoking the old key. Browser sessions are required for key management, publishing reports and scheduling.

With LAB_KEY set in your environment, this example checks a registered built-in policy. Replace 1 with its ID. Use only synthetic data and avoid displaying keys in logs.

~~~sh
export LAB_URL=https://agent-reliability-lab.melodicmorel64.chatgpt.site
curl -fsS -H "Authorization: Bearer $LAB_KEY" "$LAB_URL/v1/agents"
curl -fsS -H "Authorization: Bearer $LAB_KEY" -H "Content-Type: application/json" \
  -d '{"agent":1,"domain":"database","repeats":1}' "$LAB_URL/v1/runs"
~~~

Each request creates a separate completed run. Inspect GET /v1/runs/{id} for replayed results. A successful HTTP response alone says nothing about policy quality. Confirm passed equals done and inspect fault coverage. See the public guide for errors, limits and available domains. Browser-only JavaScript and remote Python execution are outside this endpoint.

## Repeat a benchmark

Inspect a completed built-in run. Choose daily or weekly and select Schedule benchmark. This saves the agent, selected cases and repeats. The first run is due one interval after creation. Up to five schedules are allowed per account. The dispatcher checks at minute 17 of each UTC hour. Actions queue delays can move execution later. No open tab is required.

Developer tools lists next due times, the previous result and Stop. New results appear in run history. A schedule can outlive its original run. Deleting its agent removes the schedule. At 100 retained runs, scheduled attempts are skipped until you free space. Each scheduled occurrence consumes one slot. No records are automatically pruned.

The [dispatcher](../../.github/workflows/schedules.yml) uses the dedicated AGENT_LAB_TICK secret stored in GitHub Actions and Sites. This trigger cannot choose agents, read evidence or create schedules. The workflow has no checkout or repository permissions. It checks up to ten batches of eight due entries per invocation. Each batch atomically advances the due dates before processing. Missed intervals coalesce. A crash after claim can skip that occurrence. A stranded Processing status warrants a log check. Stop the workflow in Actions to pause unattended execution for the entire site. Rotate both copies of the secret and redeploy Sites before resuming. Each hourly workflow invocation consumes Actions minutes, including idle checks.

## Pull requests

[PR regression evidence](../../.github/workflows/pr-evidence.yml) builds separate base and head images and runs the packaged Python pilot in offline containers. All 52 cases use the base branch evaluator. The comparison fails on any pass-to-nonpass transition, even when an improvement hides it in the total. Runner errors fail the job as incomplete. This gate compares the repository pilot adapter, not agents registered privately on the site. To adopt it in another repository, package the reviewed adapter in its image and update [pr_compare.py](../../agent-testing/pr_compare.py) on the base branch first.

A separate job with pull request write access checks out no code. It validates the comparison outputs, checks the current head and updates one bot-authored comment. Fork and Dependabot PRs skip the comment job. The existing read-only test workflow runs independently. Repository administrators can require the compare check in branch protection.

## Operating boundaries

The hosted API and scheduled execution call only the two compiled policies for each suite. They never evaluate user source on the server. Interactive custom JavaScript stays in QuickJS in a browser worker and remains advisory. Shared summaries expose selected results, not proof of execution. Local Python dashboards have the guided comparison and retain their single-user model. Hosted links, keys and schedules require the managed deployment.
