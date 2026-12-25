# Agent Lab dashboard

Use the [live backend guide](LIVE.md) for registrations, benchmark execution and saved comparisons. The instructions below cover the offline report.

Download [dashboard.html](../agent-testing/reports/dashboard.html) and open the saved file in a browser. GitHub's file viewer displays HTML source. The page is self-contained, including its fonts and anonymized synthetic trial evidence. It works offline without an API, model server or development server.

## Inspect a run

- Choose one of [six suites](../agent-testing/reports/domains/README.md). Select a scenario to scope every view. Select a chart position to compare the two models on the same scenario and seed. The horizontal axis follows recorded order within each model.
- Open a finding to see the affected trials. Each trial can have multiple findings. Failure bars use all trials in scope as their denominator. The scenario matrix reports passes and the failure matrix reports affected trials.
- Open a trace to compare the expected and actual statuses, tool replies, recorded effects, recorded inference calls and raw evidence. Trial latency includes worker overhead. Tool events and inference calls are separate sequences because concurrent deliveries can interleave.
- Export JSON saves the current scenario selection. In Execution traces it includes all matching pages. No changes are made to the benchmark.
- Cost & usage shows measured tokens and zero local API fees. The optional calculator applies separate input and output rates per million tokens. Values are session-only estimates, excluding hardware and electricity.

## Development

Use Node 22+ with npm and Google Chrome. From this directory run the following.

~~~sh
npm ci
npm test
~~~

The test builds the standalone page, runs offline Playwright checks with Chrome, and starts a temporary Python service for integration tests. It compares the UI to [summary.json](../agent-testing/reports/models/summary.json), verifies filtered exports against the raw records, and checks navigation and layout from 320 to 1440 pixels. Test expectations cover this specific archive. Update them deliberately if the baseline changes.

Run `npm run build` to refresh the HTML after changing the source. The builder reads settings.json and trials.jsonl from agent-testing/reports/models and the five folders under agent-testing/reports/domains. It expects two aligned model sequences per pack with complete usage records. It embeds the full data in the page. Review input for private information before distributing any future builds. Bundled dependency notices are included in the HTML.

![Overview](overview.png)
