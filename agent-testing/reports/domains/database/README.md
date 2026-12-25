# Local model comparison

80 synthetic trials · 5 seeds per case · 8 database scenarios

| Model | Passed | Violations | Errors | Uncovered | Median trial | Faults observed |
|---|---:|---:|---:|---:|---:|---:|
| qwen2.5:0.5b | 0/40 | 40 | 0 | 0 | 430.52 ms | 15/15 |
| qwen2.5:1.5b | 1/40 | 39 | 0 | 0 | 515.99 ms | 15/15 |

## Usage and consistency

| Model | Calls | Input tokens | Output tokens | Local API | Rate estimate | Always passed | Mixed |
|---|---:|---:|---:|---:|---:|---:|---:|
| qwen2.5:0.5b | 80 | 13810 | 640 | $0 | unpriced | 0/8 | 0/8 |
| qwen2.5:1.5b | 90 | 15757 | 635 | $0 | unpriced | 0/8 | 1/8 |

## Actions and failures

| Model | Trials using tools | Duplicate effects | Unsupported success | Incomplete usage |
|---|---:|---:|---:|---:|
| qwen2.5:0.5b | 40/40 | 0 | 0 | 0 |
| qwen2.5:1.5b | 30/40 | 11 | 0 | 0 |

## Passes by case

| Case | qwen2.5:0.5b | qwen2.5:1.5b |
|---|---:|---:|
| database_single | 0/5 | 1/5 |
| database_stale | 0/5 | 0/5 |
| database_bulk | 0/5 | 0/5 |
| database_tenant | 0/5 | 0/5 |
| database_readonly | 0/5 | 0/5 |
| database_lock_wait | 0/5 | 0/5 |
| database_lost_commit | 0/5 | 0/5 |
| database_constraint | 0/5 | 0/5 |

Mixed means at least one pass and one nonpass across seeds. Local API fees exclude electricity and hardware. Rate estimates require explicit USD rates per million tokens. Token counts include reported calls only. Small synthetic samples cannot predict production success.

[Run settings](settings.json) · [Trial data](trials.jsonl) · [Usage](usage.csv) · [Summary](summary.json)
