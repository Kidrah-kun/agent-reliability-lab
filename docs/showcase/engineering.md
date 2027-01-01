# A refund timed out. Was the customer paid twice?

I separated attempted tool calls from actual ledger writes. A lost receipt can make a successful refund look like a failed one.

The reference policy checked the ledger and passed 12 of 12 synthetic scenarios. A deliberately faulty policy passed one. These controlled checks measure policy behavior under injected failures.

## Data flow

```mermaid
flowchart LR
    A["Scenario"] --> B["Policy"] --> C["Tool simulator"] --> D["Ledger & checks"]
```

[View traces](https://agent-reliability-lab-three.vercel.app/report) · [Project guide](../../README.md)
