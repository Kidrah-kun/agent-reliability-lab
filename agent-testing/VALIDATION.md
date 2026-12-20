# Would a team rely on this?

**Current status: unvalidated.** A useful demo, an installed package, a repeated CI run, a changed release decision and a paid renewal are different milestones. Track each independently. The thresholds below are proposed decisions for a small pilot, not market estimates.

## First 10 working days

| When | Action | Evidence to collect |
| --- | --- | --- |
| Days 1–2 | Identify 20–30 prospects through public agent integrations, support automation communities and engineering contacts. Seek developers, support owners and budget holders at 10 distinct teams. | Which teams actually let an agent write to an order system, how often it changes and who owns failures |
| Days 3–5 | Interview qualified teams about their last incident or near miss before showing the demo. Include teams that decided against AI writes. | Anonymized timeline, current prevention, measurable cost and why existing checks missed it |
| Days 6–7 | Compare a hand-written pytest fixture, AgentProbe, Ancha where compatible and our proposed case. | Time to implement, work needed to model provider state, quality of the failed report, supported deployment modes and ongoing maintenance |
| Days 8–10 | Show the smallest reproduced incident and ask a team to wire it into a disposable branch. | Access to a synthetic fixture, actual engineering time allocated, integration blockers and a named reviewer |

If recruitment is slower, extend discovery. A lack of responses could reflect distribution problems. Do not count silence as proof that the problem is solved.

### Short invitation

We're studying how engineering teams test AI support agents that can change orders or issue refunds. Could you walk me through the last time a tool call failed or returned an uncertain result? A 20-minute conversation using a fictional order would be enough. Please leave out customer records and credentials.

### Questions before showing a solution

1. What is the last action your agent was allowed to take without a human? What still requires approval?
2. Walk me through the last failure or near miss. How was it detected? Who investigated it and how long did that take?
3. Can you show how the team tests a timeout after an operation succeeds? Which tests actually block releases?
4. What do your existing tools miss? When did you last change a test because of a real incident?
5. Can your agent accept injected tool implementations? What would prevent a local CI runner from being approved?
6. Who defines a valid outcome? Who would investigate a disputed result or approve an exception?
7. What engineering time or software budget already goes toward this? Who authorized the last purchase?
8. Can we reproduce one sanitized case next week with a named engineer? What result would make you keep or remove the check?

## Fair comparison

Give each approach the same synthetic order, two safe recovery paths, duplicate-write bug, no-op agent and inaccurate success claim. Record the actual tool version and whether the team needs a custom ledger or private code upload. Time setup separately from authoring a second case. Ask a second developer to identify the broken rule from the report without coaching. Mark untested features unknown. If an existing runner wins, try shipping the refund cases as a plugin instead.

## Suggested go or stop decisions

| Decision | Proposed evidence | If missing |
| --- | --- | --- |
| Build beyond demo | At least 4 of 10 qualified teams describe a recent related failure or costly workaround, 2 agree to a hands-on pilot | Investigate a more frequent action such as order cancellation or ticket escalation |
| Retain local runner | Two outside teams integrate, first useful result within one hour of hands-on setup each, all pre-agreed critical seeded bugs caught, safe alternatives accepted | Reduce adapter work or correct grading before adding scope |
| Trust in release process | Two teams voluntarily run it over three consecutive weeks, one documents a release change or retained regression test, reviewers can explain every critical verdict | Keep advisory mode and investigate ignored results or false alarms |
| Build shared paid features | Two teams ask for the same shared workflow and at least one buyer agrees to a paid pilot with price, owner and date | Keep the toolkit local and avoid hosted costs |
| Continue after launch | Review 30- and 60-day retention, support hours, paid continuation, false blocks, missed incidents and team-specific value | Narrow supported contracts or discontinue features with no repeat use |

Any confirmed missed critical fixture pauses the affected gate until repaired. Record denominators for false blocks and seeded defects. Zero known misses in a small sample does not establish production safety.

## Pilot economics

Compare the team's measured monthly hours saved on scenario authoring, diagnosis and maintenance against extra CI time, model bills, reviewer time and fees. Count avoided incidents only with credible evidence. For our side, subtract support time valued at a realistic hourly rate, hosted storage and compute from pilot revenue.

Offer free local execution with customer-provided models. If teams want shared reviews, test a paid four-week pilot with one workflow, agreed success criteria and a written price. Example price experiment: $200 per team for the pilot, excluding model costs. This is a hypothesis, not an observed market price. Ask for a purchase decision, record objections and distinguish a one-off consulting engagement from a recurring subscription.

For market sizing, count reachable teams that actually meet the technical and workflow criteria. Multiply qualified teams by observed pilot conversion, paid conversion and annual contract value only after measuring those inputs. Avoid extrapolating a survey percentage to all software companies.

## Evidence log

Copy [the template](pilot-log-template.csv) to pilot-log.csv and use it, one row per team per check-in. Keep identities and commercial details private. Use synthetic descriptions only. A recurring scheduled job alone does not count as adoption. Ask who read the report and what they decided.
