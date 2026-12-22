# Live model evaluation

The SDK supports local Ollama chat models through a bounded JSON action loop. The worker receives the synthetic request and responses from its own tools. It chooses a refund with a stable or fresh key, a lookup, or a terminal status. It cannot see the expected verdict or direct the verifier. Order and amount are supplied by the harness. The test measures action choice under these constraints, not free-form tool argument generation.

## Reproduce

Install Ollama and start its local server. From agent-testing/ use an unused output directory. These model downloads require about 1.4 GB. No paid API key is needed.

~~~sh
ollama pull qwen2.5:0.5b
ollama pull qwen2.5:1.5b
python3 -m reliability.experiment qwen2.5:0.5b qwen2.5:1.5b --repeats 5 --out output/live
~~~

For an installed wheel, agent-models takes the same arguments. The client connects to loopback on port 11434 unless --port is supplied. Use only locally installed, local-inference models and a trusted server. Model tags can change. Check the digests in [settings.json](reports/models/settings.json). The benchmark ran with Ollama 0.15.2 on Apple Silicon. Python 3.14.7 was used.

The runner rotates model order by case and repeat. Each model gets the same five starting seeds, 1000 through 1004. Each subsequent turn increments the seed. Repeated deliveries share the initial seed. The maximum is five decisions per delivery, 32 generated tokens per decision, ten tool calls per trial and 60 seconds per trial. A step limit counts as a failed task. Runner errors remain in the denominator. No best-of retry is performed. Seeds cannot guarantee deterministic GPU inference or thread ordering.

Trial latency includes worker startup and local calls. The runner warms models before the schedule. The [Ollama chat API](https://docs.ollama.com/api/chat) supplies prompt_eval_count and eval_count. The worker reports each response to the parent before executing the requested action. Raw records include observed outcomes, model calls and timing. They omit raw model prose. Malformed responses and provider errors remain visible. A killed request may lack usage. Partial totals are lower bounds.

## Pricing and offline reporting

Local API fees are zero. For a hypothetical price comparison, supply rates in USD per million input and output tokens. The following numbers are illustrative only.

~~~json
{"qwen2.5:0.5b":{"input":"0.10","output":"0.30"},"qwen2.5:1.5b":{"input":"0.20","output":"0.50"}}
~~~

~~~sh
python3 -m reliability.model_report output/live --rates rates.json
~~~

The report command overwrites derived files in the specified folder without calling a model. It preserves trials.jsonl and settings.json. The estimate equals (input tokens × input rate + output tokens × output rate) / 1,000,000. Missing prices or incomplete usage leave estimates unset. Never interpret estimates as invoices. The benchmark excludes hardware cost, electricity, and probes outside the recorded schedule.

Use index.html for inspection, README.md for GitHub, usage.csv for per-trial costs and summary.json for totals. An incomplete or reordered schedule fails report generation. An always-passed case must pass every repeat. Mixed cases have both passes and nonpasses. Five samples per case are exploratory. Keep results advisory.
