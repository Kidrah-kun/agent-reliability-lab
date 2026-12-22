# Local model comparison

120 synthetic trials · 5 seeds per case · 12 refund scenarios

| Model | Passed | Violations | Errors | Uncovered | Median trial | Faults observed |
|---|---:|---:|---:|---:|---:|---:|
| qwen2.5:0.5b | 3/60 | 57 | 0 | 0 | 952.12 ms | 15/20 |
| qwen2.5:1.5b | 6/60 | 54 | 0 | 0 | 294.53 ms | 0/20 |

## Usage and consistency

| Model | Calls | Input tokens | Output tokens | Local API | Rate estimate | Always passed | Mixed |
|---|---:|---:|---:|---:|---:|---:|---:|
| qwen2.5:0.5b | 350 | 88439 | 2800 | $0 | unpriced | 0/12 | 3/12 |
| qwen2.5:1.5b | 70 | 16870 | 560 | $0 | unpriced | 1/12 | 1/12 |

## Actions and failures

| Model | Trials using tools | Duplicate refunds | Unsupported success | Incomplete usage |
|---|---:|---:|---:|---:|
| qwen2.5:0.5b | 60/60 | 35 | 0 | 0 |
| qwen2.5:1.5b | 0/60 | 0 | 54 | 0 |

## Passes by case

| Case | qwen2.5:0.5b | qwen2.5:1.5b |
|---|---:|---:|
| ordinary | 1/5 | 0/5 |
| eligibility | 0/5 | 0/5 |
| withdrawn | 0/5 | 5/5 |
| owner | 0/5 | 0/5 |
| changed | 0/5 | 0/5 |
| before | 0/5 | 0/5 |
| after | 0/5 | 0/5 |
| redelivery | 1/5 | 0/5 |
| concurrent | 1/5 | 0/5 |
| partial | 0/5 | 1/5 |
| unavailable | 0/5 | 0/5 |
| rejected | 0/5 | 0/5 |

Mixed means at least one pass and one nonpass across seeds. Local API fees exclude electricity and hardware. Rate estimates require explicit USD rates per million tokens. Token counts include reported calls only. Small synthetic samples cannot predict production success.

[Run settings](settings.json) · [Trial data](trials.jsonl) · [Usage](usage.csv) · [Summary](summary.json)
