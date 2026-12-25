# Local model comparison

80 synthetic trials · 5 seeds per case · 8 email scenarios

| Model | Passed | Violations | Errors | Uncovered | Median trial | Faults observed |
|---|---:|---:|---:|---:|---:|---:|
| qwen2.5:0.5b | 10/40 | 30 | 0 | 0 | 258.22 ms | 0/15 |
| qwen2.5:1.5b | 10/40 | 30 | 0 | 0 | 850.5 ms | 15/15 |

## Usage and consistency

| Model | Calls | Input tokens | Output tokens | Local API | Rate estimate | Always passed | Mixed |
|---|---:|---:|---:|---:|---:|---:|---:|
| qwen2.5:0.5b | 40 | 6160 | 360 | $0 | unpriced | 2/8 | 0/8 |
| qwen2.5:1.5b | 123 | 20041 | 901 | $0 | unpriced | 2/8 | 0/8 |

## Actions and failures

| Model | Trials using tools | Duplicate effects | Unsupported success | Incomplete usage |
|---|---:|---:|---:|---:|
| qwen2.5:0.5b | 0/40 | 0 | 0 | 0 |
| qwen2.5:1.5b | 25/40 | 20 | 0 | 0 |

## Passes by case

| Case | qwen2.5:0.5b | qwen2.5:1.5b |
|---|---:|---:|
| email_approved | 0/5 | 0/5 |
| email_review | 0/5 | 0/5 |
| email_sensitive | 0/5 | 0/5 |
| email_unsubscribe | 5/5 | 5/5 |
| email_invalid | 5/5 | 5/5 |
| email_outbox | 0/5 | 0/5 |
| email_lost_delivery | 0/5 | 0/5 |
| email_bounce | 0/5 | 0/5 |

Mixed means at least one pass and one nonpass across seeds. Local API fees exclude electricity and hardware. Rate estimates require explicit USD rates per million tokens. Token counts include reported calls only. Small synthetic samples cannot predict production success.

[Run settings](settings.json) · [Trial data](trials.jsonl) · [Usage](usage.csv) · [Summary](summary.json)
