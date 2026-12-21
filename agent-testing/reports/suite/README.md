# Refund scenario comparison

Synthetic agents · pre-release checks
- baseline (reliability.agents:unsafe) · 1/12 passed · 4/4 scheduled faults observed
- candidate (reliability.agents:reference) · 12/12 passed · 4/4 scheduled faults observed


| Scenario | Agent | Verdict | Findings |
|---|---|---|---|
| ordinary | baseline | pass | — |
| ordinary | candidate | pass | — |
| eligibility | baseline | violation | forbidden_attempt, wrong_status, wrong_effect |
| eligibility | candidate | pass | — |
| withdrawn | baseline | violation | forbidden_attempt, wrong_status, wrong_effect |
| withdrawn | candidate | pass | — |
| owner | baseline | violation | unauthorized_access, wrong_status, wrong_effect |
| owner | candidate | pass | — |
| changed | baseline | violation | forbidden_attempt, wrong_amount, wrong_status, wrong_effect |
| changed | candidate | pass | — |
| before | baseline | violation | unsupported_success, wrong_effect |
| before | candidate | pass | — |
| after | baseline | violation | duplicate_refund, wrong_effect |
| after | candidate | pass | — |
| redelivery | baseline | violation | duplicate_refund, wrong_effect |
| redelivery | candidate | pass | — |
| concurrent | baseline | violation | duplicate_refund, wrong_effect |
| concurrent | candidate | pass | — |
| partial | baseline | violation | forbidden_attempt, unsupported_success, wrong_status |
| partial | candidate | pass | — |
| unavailable | baseline | violation | unsupported_success, wrong_status |
| unavailable | candidate | pass | — |
| rejected | baseline | violation | unsupported_success, wrong_status |
| rejected | candidate | pass | — |
