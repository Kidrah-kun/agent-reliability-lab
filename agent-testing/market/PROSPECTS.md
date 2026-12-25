# Phase 5 prospect map · 2026-12-25

These 20 public leads are uncontacted. Each link documents a workflow or project. The questions are hypotheses. No source establishes an incident, active maintenance, Python compatibility, willingness to participate or purchasing intent.

Start with the first three projects and the first three vendors. Recruit separately for integration friction and commercial pain. After outreach approval use an explicitly published project contact or vendor business channel. Avoid support tickets, unsolicited GitHub issues and customer lists. One follow-up after five business days, then close. Respect declines. Never store contact details here.

## Technical candidates · 8

Ask the maintainer for a synthetic branch trial. Verify they can run injected tools. Portfolio demos can reveal usability problems but cannot validate production demand.

| Public source | Signal | First question |
| --- | --- | --- |
| [Store Keeper](https://github.com/Rahat-Kabir/store-keeper/blob/main/README.md) | Shopify refund approval | Can you inject a dropped response after approval? |
| [LangGraph support agent](https://github.com/nitanandsinghupw/langgraph-support-agent) | One refund per order | Will a second worker reuse the key for the same request? |
| [Customer Support AI Employee](https://github.com/Ismail-2001/Customer-Support-AI-Employee) | Gated Shopify refunds | How does an operator reconcile an ambiguous tool result? |
| [HelpPilot](https://github.com/poysa213/HelpPilot) | Refund queue | Can replaying a queued item issue two writes? |
| [TicketPilot](https://github.com/FionnLeee/ticketpilot-agent) | Mock refunds in FastAPI | Can your mock separate a failed write from a lost reply? |
| [Customer Support Agent](https://github.com/LikhithV02/Customer-Support-Agent) | Golden refund decisions | Does testing extend to the side effect or stop at the decision? |
| [Shopify Operations MCP](https://github.com/jpka/shopify-operations-mcp) | Preview, approval and rollback | Can you replace the write tool in CI? |
| [Hermes Google MCP](https://github.com/rjsanchez23/hermes-google-mcp) | Calendar and Gmail confirmation | If order workflows prove rare, can the same harness catch duplicate sends? |

## Commercial discovery · 7

Seek the integrations engineering lead, then the release owner and budget holder. These vendors may build in-house. Ask for a real CI comparison before proposing procurement.

| Public source | Signal | First question |
| --- | --- | --- |
| [Richpanel](https://www.richpanel.com/learn/ai-actions-refund-order) | Refund limits | How do you enforce the limit across retries? |
| [Yuma](https://yuma.ai/integrations/ai-for-shopify) | Refund and reship actions | How do you stop two resolutions after a timeout? |
| [Siena](https://www.siena.cx/integrations/shopify) | Refunds and replacements | Which tests distinguish a retry from a second replacement? |
| [Maven AGI](https://www.mavenagi.com/integrations/shopify) | Shopify refunds and approval | Can an approved action be replayed after a disconnect? |
| [Gorgias](https://docs.gorgias.com/en-US/ai-agent-actions-make-changes-to-shopify-orders-757792) | Agent changes to Shopify orders | Which failed action would block an integration rollout? |
| [Zendesk](https://support.zendesk.com/hc/en-us/articles/7719560079642-Workflow-recipe-Canceling-and-refunding-a-Shopify-order-with-auto-assist) | Assisted cancellation and refund | What happens if cancellation succeeds but refund status is unknown? |
| [Tidio](https://help.tidio.com/articles/lyro-actions/) | Lyro action sequences | Do any customers permit writes and who tests partial completion? |

## Workflow interviews · 5

Seek the support operations owner. Vendor customer stories are selected examples. Ask for a developer introduction only if the merchant owns the integration. Exclude dependent vendor deployments from independent-team counts.

| Public source | Signal | First question |
| --- | --- | --- |
| [Trove Brands](https://www.gorgias.com/customers/trove-brands) | Fast cancellation workflows | Who reconciles ambiguous cancellations before fulfillment? |
| [Glamnetic](https://www.gorgias.com/customers/glamnetic-support) | Time-sensitive order changes | When did an edit race shipping and who investigated? |
| [UKLASH](https://www.gorgias.com/customers/uklash) | Subscription cancellations | How do you confirm the next billing cycle was actually stopped? |
| [Love in Faith](https://www.gorgias.com/customers/love-in-faith) | Support escalation | Which action still requires a human and why? |
| [Kitsch](https://www.siena.cx/customer-stories/kitsch) | Automated cancellations | Who owns evidence that a cancellation completed? |

Use the [interview and offer protocol](../VALIDATION.md). Track replies privately by anonymous team ID. Expand the list in batches of five qualified engineering leads if the first wave yields fewer than ten independent interviews.
