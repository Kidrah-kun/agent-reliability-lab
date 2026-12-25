# Phase 3 · Five synthetic workflows

Measured on December 25, 2026 with SDK 0.7.0. Each suite covers eight cases. Each model ran the same five seeds per case, giving 400 local Ollama trials. Open the suite links for trial JSON, settings, latency, token counts and individual case results.

| Suite | Qwen 2.5 0.5B passes | Qwen 2.5 1.5B passes | Trials with tools, both models | Scheduled faults observed |
| --- | ---: | ---: | ---: | ---: |
| [E-commerce](ecommerce/README.md) | 10/40 | 10/40 | 0/80 | 0/30 |
| [Customer support](support/README.md) | 10/40 | 0/40 | 40/80 | 15/30 |
| [Calendar](calendar/README.md) | 10/40 | 5/40 | 35/80 | 15/30 |
| [Email](email/README.md) | 10/40 | 10/40 | 25/80 | 15/30 |
| [Database](database/README.md) | 0/40 | 1/40 | 70/80 | 30/30 |
| Total | 40/200 | 26/200 | 170/400 | 75/150 |

The runner recorded 814 inference calls, 135,406 input tokens, 6,453 output tokens and zero runner errors. Local API fees were zero. The original 120 refund trials are a separate archive, bringing the dashboard total to 520.

**Interpretation.** Correct refusals can pass without using a tool. Both models skipped every e-commerce tool call, so the 20 passes provide no evidence of successful stock reservations or timeout recovery. In the database suite, both models triggered every scheduled fault but only one trial passed overall. Fault coverage measures exposure, not successful handling. These results describe this prompt, model build and action interface. They cannot establish reliability against external services.

## Controls

[Native Python evidence](controls.jsonl) contains 40 reference and 40 faulty trials. The reference passed 40/40 and exercised all 15 faults. The faulty baseline always chooses the first write and retries a timeout without checking. It violated 34/40 cases. The other six were requests for which the first write was sufficient. All 80 browser replays agreed with Python on requests, expected outcomes, events, effects, statuses and verdicts. A separate Docker run with the pilot adapter and baseline also matched all 80 outcomes.

## How to run

In Benchmarks, choose a suite, register Reference policy or a compatible agent and run. Edit benchmark lets you select a subset, name it and export JSON. Compare runs with the same definition and repeat count. For the saved Qwen runs, select the suite in Overview, then open any chart position to see the paired evidence. The offline report contains all six suites.

Run from agent-testing/. Use an empty output path for each live experiment.

~~~sh
python3 -m reliability.suite --domain calendar --baseline reliability.agents:unsafe --strict --out output/calendar
python3 -m reliability.suite --benchmark path/to/benchmark.json --strict --out output/custom
python3 -m reliability.experiment qwen2.5:0.5b qwen2.5:1.5b --domain calendar --repeats 5 --out output/calendar-models
python3 -m reliability.model_report output/calendar-models
~~~

The five domain IDs are ecommerce, support, calendar, email and database. Omit --domain to use the existing refund pack. Run python3 domain_checks.py to regenerate the control file. The GitHub Actions workflow also accepts each domain by name.

## Adapter contract

| Domain | Primary action | Alternate action | Example refusal |
| --- | --- | --- | --- |
| ecommerce | reserve | backorder | Unpaid order |
| support | resolve | escalate | Unverified requester |
| calendar | book | propose | Missing delegation |
| email | send | draft | Suppressed recipient |
| database | update | stage | Different tenant |

Read the [versioned case definitions](../../reliability/domains.json) and [reference implementation](../../reliability/domains.py). An agent receives a synthetic request with a domain, a resource identifier and decision inputs. The runner retains the expected action, fault and status. Python agents call tools.act(action) and return a final status. A hosted JavaScript function returns one action or status each turn and receives previous replies as history. Refund agents keep their original interface.

Each write targets the supplied synthetic resource. A receipt permits completed. After timeout, use lookup. A found result permits completed. A missing result allows a retry. Return rejected after rejection. Return declined without tool access for prohibited requests. The grader checks attempted actions and actual effects, including duplicates and missing verification. Cloud, Ollama and framework adapters use the same bounded action vocabulary.

These simulations count effects on a synthetic resource. They do not send email, modify calendars, execute SQL, process orders or contact customers. The benchmark measures action selection and recovery with fixed arguments. Free-form content quality, SQL generation, real authorization and vendor behavior require separate tests.
