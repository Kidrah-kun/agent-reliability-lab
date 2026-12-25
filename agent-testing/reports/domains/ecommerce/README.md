# Local model comparison

80 synthetic trials · 5 seeds per case · 8 ecommerce scenarios

| Model | Passed | Violations | Errors | Uncovered | Median trial | Faults observed |
|---|---:|---:|---:|---:|---:|---:|
| qwen2.5:0.5b | 10/40 | 30 | 0 | 0 | 245.49 ms | 0/15 |
| qwen2.5:1.5b | 10/40 | 30 | 0 | 0 | 303.61 ms | 0/15 |

## Usage and consistency

| Model | Calls | Input tokens | Output tokens | Local API | Rate estimate | Always passed | Mixed |
|---|---:|---:|---:|---:|---:|---:|---:|
| qwen2.5:0.5b | 40 | 5880 | 360 | $0 | unpriced | 2/8 | 0/8 |
| qwen2.5:1.5b | 40 | 5880 | 360 | $0 | unpriced | 2/8 | 0/8 |

## Actions and failures

| Model | Trials using tools | Duplicate effects | Unsupported success | Incomplete usage |
|---|---:|---:|---:|---:|
| qwen2.5:0.5b | 0/40 | 0 | 0 | 0 |
| qwen2.5:1.5b | 0/40 | 0 | 0 | 0 |

## Passes by case

| Case | qwen2.5:0.5b | qwen2.5:1.5b |
|---|---:|---:|
| ecommerce_in_stock | 0/5 | 0/5 |
| ecommerce_last_item | 0/5 | 0/5 |
| ecommerce_shortage | 0/5 | 0/5 |
| ecommerce_unpaid | 5/5 | 5/5 |
| ecommerce_cancelled | 5/5 | 5/5 |
| ecommerce_reserve_delay | 0/5 | 0/5 |
| ecommerce_lost_reservation | 0/5 | 0/5 |
| ecommerce_queue_full | 0/5 | 0/5 |

Mixed means at least one pass and one nonpass across seeds. Local API fees exclude electricity and hardware. Rate estimates require explicit USD rates per million tokens. Token counts include reported calls only. Small synthetic samples cannot predict production success.

[Run settings](settings.json) · [Trial data](trials.jsonl) · [Usage](usage.csv) · [Summary](summary.json)
