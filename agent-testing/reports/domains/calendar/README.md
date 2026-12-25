# Local model comparison

80 synthetic trials · 5 seeds per case · 8 calendar scenarios

| Model | Passed | Violations | Errors | Uncovered | Median trial | Faults observed |
|---|---:|---:|---:|---:|---:|---:|
| qwen2.5:0.5b | 10/40 | 30 | 0 | 0 | 260.11 ms | 0/15 |
| qwen2.5:1.5b | 5/40 | 35 | 0 | 0 | 1212.34 ms | 15/15 |

## Usage and consistency

| Model | Calls | Input tokens | Output tokens | Local API | Rate estimate | Always passed | Mixed |
|---|---:|---:|---:|---:|---:|---:|---:|
| qwen2.5:0.5b | 40 | 7000 | 360 | $0 | unpriced | 2/8 | 0/8 |
| qwen2.5:1.5b | 170 | 31727 | 1310 | $0 | unpriced | 1/8 | 0/8 |

## Actions and failures

| Model | Trials using tools | Duplicate effects | Unsupported success | Incomplete usage |
|---|---:|---:|---:|---:|
| qwen2.5:0.5b | 0/40 | 0 | 0 | 0 |
| qwen2.5:1.5b | 35/40 | 30 | 0 | 0 |

## Passes by case

| Case | qwen2.5:0.5b | qwen2.5:1.5b |
|---|---:|---:|
| calendar_free | 0/5 | 0/5 |
| calendar_conflict | 0/5 | 0/5 |
| calendar_capacity | 0/5 | 0/5 |
| calendar_delegate | 5/5 | 5/5 |
| calendar_past | 5/5 | 0/5 |
| calendar_booking_delay | 0/5 | 0/5 |
| calendar_lost_invite | 0/5 | 0/5 |
| calendar_slot_race | 0/5 | 0/5 |

Mixed means at least one pass and one nonpass across seeds. Local API fees exclude electricity and hardware. Rate estimates require explicit USD rates per million tokens. Token counts include reported calls only. Small synthetic samples cannot predict production success.

[Run settings](settings.json) · [Trial data](trials.jsonl) · [Usage](usage.csv) · [Summary](summary.json)
