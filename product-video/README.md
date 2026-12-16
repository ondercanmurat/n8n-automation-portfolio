# Product video approval in n8n

One catalog export contains six requests for product videos. Only **one** is ready for a paid render. The team can inspect what would be sent to a video provider before spending anything.

[View the recorded run](run.json) · [Import the workflow](workflow.json) · [Inspect the tests](check.cjs)

## What happens to the six requests?

| Item | Decision | Reason |
| --- | --- | --- |
| Blue mug | Ready | Approved six-second brief. The preview includes the source image, camera direction, duration and request key. |
| Same mug | Skip | Same SKU, revision and brief as the first row. |
| Lamp | Skip | The sample history already contains a job ID for this revision. |
| Vase | Hold | The source image is missing. |
| Clock | Hold | The brief has no approval. |
| Bag | Hold | Preparing the clip would take the batch over its limit. |

The example uses a fictional rate of 25 cents per second. A six-second clip needs 150 cents of the 250-cent allowance. The bag needs another 150 cents, so it stays on hold. **No money is spent.** All images use reserved example URLs.

## Try the decision in under a minute

1. Import [workflow.json](workflow.json) into a test n8n workspace and select **Execute workflow**. The manual trigger needs no credentials.
2. Open **Video request previews** to inspect the mug brief. Open **Skipped and held rows** for the other five decisions.
3. In **Sample catalog**, change `budgetCents` from `250` to `300` and run again. The bag joins the mug. Change the value to `299` to put the bag back on hold.

The [recorded output](run.json) comes from a local n8n 2.50.11 run. It includes step counts and the decision output, with runtime metadata omitted. From this folder, run `node --test check.cjs` with Node.js 22 or later to replay the workflow logic offline and check eight scenarios.

## What the demo guarantees

The planner checks the full batch for conflicting briefs before allocating the budget in input order. Two different briefs for the same SKU and revision both go on hold. Previously submitted jobs are recognized only when the caller supplies them in the history. Replaying the unchanged fixture produces the same preview every time.

## Before connecting a video service

- Replace the sample rate with a current model quote. Include resolution, duration and retry charges.
- Validate asset ownership, permitted source hosts, file type and accessibility. This example checks URL format only.
- Store approvals, job IDs and budget reservations in a durable system with atomic writes. Reconcile pending jobs before retrying a paid request.
- Review the generated clip for label accuracy, shape and color before publishing.

This workflow stops at a provider-independent preview. It makes no network calls, generates no video and does not post to a store.
