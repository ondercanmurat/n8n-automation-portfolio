# Service desk · Call summary delivery

A service business needs to know who called, how urgent it is and when to call back. The test sends the same structured call twice. Only the first event creates a row, email, text and agency update.

![Fictional urgent service request with a callback number and a deadline](preview.png)

If the same ID arrives with a different callback number, the test returns a conflict and preserves the original. A missing or malformed number gets an invalid result before any destination is called. The sample accepts only fictional numbers from +1 404 555 0100 to +1 404 555 0199 in compact format. [NANPA lists this fictional range](https://www.nanpa.com/numbering/555-line-numbers).

## What happens when the agency is offline?

In the second unique call, the simulated agency endpoint fails after the owner has already received both alerts. The workflow waits three seconds and retries the last request.

```mermaid
sequenceDiagram
    participant N as n8n
    participant L as Call log
    participant O as Owner
    participant A as Agency
    N->>L: Save one row
    N->>O: Send one email
    N->>O: Send one text
    N->>A: Forward summary
    A-->>N: 503 Service Unavailable
    Note over N,A: Wait three seconds
    N->>A: Retry the summary
    A-->>N: 200 OK
```

The [recorded events](recording.json) show one row, one email, one text and two attempts to reach the agency for this call. All destinations are local test services.

## What if the text was saved but the receipt never arrived?

Run `node --test call-delivery/retry.test.cjs` from the repository root with Node.js 24. The [two tests](retry.test.cjs) cancel the client request immediately after the simulated SMS is stored. They use the local receiver on a temporary loopback port and an in-memory database. No n8n instance or SMS provider is involved.

| Retry for the same call and destination | Receiver response | Stored texts |
|---|---|---|
| Same message | 200 confirms the original write | One |
| Different message | 409 flags the conflict for review | One, unchanged |

These checks exercise the receiver separately from the 11 n8n checks below.

## See the workflow

Open [index.html](index.html) in a browser from the extracted folder. The self-contained English player shows three recorded local n8n executions. Press **Play**, or skip to **Duplicate**, **Retry** or **Results**. Expand the execution timings and sample requests below the player.

The [recording](recording.json) comes from local n8n executions 12, 13 and 14 on December 15, 2026. The simulated endpoints delayed their acknowledgements to make each stage visible. The diagrams group related nodes. Select **Owner alert** to read the sample text.

| Event | Result |
|---|---|
| First delivery | A simulated row, email, text and callback were acknowledged |
| Replayed call | The ID and payload matched. No additional writes |
| Second call | The agency returned 503 once. n8n repeated only the agency request and received 200 |

## Reproduce the 11 checks

The [workflow](workflow.json) and [test harness](run-demo.cjs) ran on December 15 with local n8n 2.50.11 and Node.js 24.24.0 on Windows. The [test results](test-results.json) cover validation, duplicate and conflicting events, failure recovery, concurrent requests and a repeat after reopening the test receiver. The automated suite covers three distinct valid calls. The replay covers two.

1. Use an isolated local n8n CLI installation with a fresh test database. The webhook accepts unsigned sample input, so run it only on loopback. From this folder in a new PowerShell terminal with no service or database overrides, run

```powershell
$env:N8N_USER_FOLDER = Join-Path $env:TEMP ("demo-" + [guid]::NewGuid())
$env:N8N_LISTEN_ADDRESS = "127.0.0.1"
$env:N8N_HOST = "127.0.0.1"
$env:N8N_PORT = "17952"
$env:N8N_RUNNERS_BROKER_PORT = "17953"
$env:N8N_DIAGNOSTICS_ENABLED = "false"
n8n import:workflow --input=workflow.json
n8n publish:workflow --id=CallSummaryLab26
n8n start
```

2. Wait for n8n to activate the workflow. The editor can become available a few seconds before the webhook is ready. Run `node run-demo.cjs` with Node.js 24 in a second terminal from the same folder on the same machine. If the first request returns HTTP 404 with “webhook is not registered”, wait for activation and rerun the command. The harness starts a test receiver on 127.0.0.1 port 17951, posts 11 events, checks the outcomes, replaces the local test report on success and closes the receiver. Look for **PASS** and three writes per destination.
3. Stop n8n with Ctrl+C in the first terminal. No public URL, provider account or paid service is needed.

## Boundaries

The input is an already structured call summary. n8n handles validation, formatting, branching, HTTP requests and one retry. The separate local receiver reserves IDs and simulates all four destinations. The automated suite closes the receiver and reopens its temporary SQLite database for the last test, then removes that database. The visual replay used an in-memory SQLite database.

No real people or external accounts are contacted. The test covers one receiver process and synthetic calls. Before connecting live systems, agree on authentication, tenant isolation, conflict review, delivery receipts, provider-specific retry rules and recovery after a permanent error. A provider may accept a message even when its acknowledgement is lost. This example cannot guarantee exactly-once delivery through external services.

**Türkçe** — `index.html` dosyasında **Duplicate** aynı çağrının ikinci kez gelmesini, **Retry** geçici kesintiyi, **Results** sonuçları gösterir. Arayüz İngilizcedir. Test alıcıları yerel çalışır. Gerçek bir mesaj gönderilmez.
