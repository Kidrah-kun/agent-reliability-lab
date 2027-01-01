# Does a larger model recover more reliably?

In six synthetic suites, Qwen 2.5 0.5B passed 43 of 260 trials (16.5%). The 1.5B variant passed 32 (12.3%). A model upgrade alone would have missed the main engineering problem.

The grader found 398 incorrect final statuses and 329 incorrect effects across 520 runs. These overlap. A model can both perform the wrong operation and describe it incorrectly. In particular, 35 trials triggered the duplicate refund check. A timeout after a committed refund makes a blind retry dangerous. Verify the ledger with the original operation ID before retrying, then test the resulting state independently of the final message.

These are repeated synthetic cases on local hardware. They share scenarios and seeds, so treating the rows as independent user outcomes would overstate confidence. Neither model is a production recommendation. The next comparison should hold model and seed fixed and change only the reconciliation policy.

[Explore by suite and latency](https://agent-reliability-lab-three.vercel.app/insights) · [Read the original traces](https://agent-reliability-lab-three.vercel.app/report)

Regenerate with python3 agent-testing/insights.py from the repository root. Count each issue once per occurrence, and include passing rows in the denominator.
