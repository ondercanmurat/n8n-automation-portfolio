# n8n automation portfolio

**Murat Önder** · Computer engineer · [muratcanonder.com](https://muratcanonder.com/)

I build n8n workflows for small teams that need to check records, control costs and follow up on service calls. The five workflows and both Excel tools use fictional data. You can inspect the results without installing n8n.

| Project | What the test showed | Evidence |
| --- | --- | --- |
| [**Crosscheck · Excel reconciliation**](crosscheck/) | 23 source rows produced 8 matching groups and 4 to review, including a split payment | [Try it](https://www.muratcanonder.com/crosscheck) · [Excel report](crosscheck/sample-report.xlsx) · [25 tests](crosscheck/#run-the-tests) |
| [**Excel order review**](excel-cleanup/) | 12 rows became 6 ready orders, 2 duplicate copies and 4 rows to review | [Before](excel-cleanup/before.xlsx) · [After](excel-cleanup/after.xlsx) · [Preview](excel-cleanup/preview.png) |
| [**05 · Product video approval**](product-video/) | Six catalog rows produced one request preview. Three needed attention and two were repeats | [Run log](product-video/run.json) · [8 tests](product-video/check.cjs) |
| [**04 · Call delivery**](call-delivery/) | One simulated owner text per service call, even after the test receiver restarted | [Owner alert](call-delivery/preview.png) · [11 checks](call-delivery/test-results.json) |
| [**03 · Call costs**](call-costs/) | Rounding up to whole minutes added 13p across seven sample calls | [One-page report](call-costs/call-cost-audit.pdf) · [Run log](call-costs/run.json) |
| **02 · Invoice intake** | A £42 change on an existing invoice went to review | [Decision](invoice-preview.png) · [Excel audit](invoice-audit.xlsx) |
| **01 · Event registration** | One attendee kept both bookings across two events. A repeat was excluded | [Decision](preview-en.png) · [Ready list](ready.csv) |

**Run the offline checks** with Node.js 24 or newer from the extracted folder. Use `node offline-checks.cjs` to see the results or `node offline-checks.cjs > results.md` to save the table. GitHub Actions shows the same table in the job summary.

Each row covers one check group. If a command fails, the others still run and the process exits with an error. Diagnostics go to stderr. The [browser check](crosscheck/#optional-browser-check) and [full n8n replay](call-delivery/) require separate setups and appear as skipped.

**For a small pilot**, send the field names and one anonymised example of the outcome you expect. I’ll confirm the matching rules, exceptions and acceptance test before quoting the work.

For offline demos, select **Code → Download ZIP** and extract the folder. Open `crosscheck/index.html` to compare two Excel or CSV files. Open `call-delivery/index.html` for the English replay. The call pricing, invoice and registration demos support English and Turkish. Open `call-costs/index.html`, `invoice-demo.html` or `index.html` respectively. The video example includes an importable workflow and a recorded decision log.

## 05 · Approve product videos before spending money

An online store has a sample budget of **250 cents**. The mug and the bag each need a six-second clip at a fictional rate of 25 cents per second. The mug fits. The bag stays on hold. Raising the limit to **300 cents** allows both requests.

| Ready for a request | Skipped | Held for review |
| --- | --- | --- |
| 1 approved brief | 1 duplicate and 1 existing job | 1 missing image, 1 missing approval and 1 over budget |

The workflow prepares a request preview for human review. It generates no video and makes no paid API calls.

[Try the budget change](product-video/README.md) · [Inspect the workflow](product-video/workflow.json) · [See all six decisions](product-video/run.json)

## 04 · Reliable call summaries

Maya needs a callback before noon. The sample owner alert shows her number, urgency and deadline. A replay adds **zero extra notifications**. When another call hits a temporary agency outage, only the failed request runs again.

![Simulated owner notification with a fictional callback number, urgency and requested time](call-delivery/preview.png)

[See the retry diagram and setup guide](call-delivery/README.md) · [View the recorded events](call-delivery/recording.json) · [Run the local harness](call-delivery/run-demo.cjs)

All 11 checks passed on a local n8n instance with simulated destinations. A single test receiver stores deliveries in SQLite. Restarting it and submitting Maya’s call again produced zero new writes. [Inspect the workflow](call-delivery/workflow.json).

## 03 · Monthly call costs

A 75-second call at 4p per minute costs **5p by elapsed time** or **8p by started minute**. Move the duration slider to see the difference on the call, its extension and the monthly total. Switch to **Exceptions** to see why a row was held.

[View the one-page sample report](call-costs/call-cost-audit.pdf) · [Open the case notes](call-costs/README.md) · [Inspect the n8n output](call-costs/run.json) · [Demo source](call-costs/index.html)

The local n8n run evaluated 12 fictional rows. Seven calls contributed to the totals, one exact repeat was skipped and four rows need review. Monthly charges were **£0.32** and **£0.45** under the two policies. The demo runs offline and never issues a bill.

## 02 · Invoice intake from PDF attachments

An accounts payable team receives a revised invoice for **£342**. The register already contains the same supplier and invoice number for **£300**. The workflow sends that £42 difference to a reviewer and keeps the original record intact.

[Download the workflow](invoice-intake.json) · [View the Excel audit](invoice-audit.xlsx) · [Demo source](invoice-demo.html) · [Run the checks](invoice-test.cjs)

![Invoice review with the revised invoice, amounts and the reason for the £42 difference](invoice-preview.png)

### What the workflow did

The sample inbox contains 10 fictional messages, including a signature image, a renamed attachment and one email with two PDFs. The workflow ignores the logo and traces every PDF to its message and attachment.

| Test | Passed checks | Duplicates | Exceptions |
| --- | ---: | ---: | ---: |
| First pass in local n8n and n8n Cloud | 4 | 2 | 5 |
| Same inbox after adding the four valid entries to a local test register | 0 | 6 | 5 |

Each run starts from the supplied register. The workflow does not persist new records between runs. The replay in the demo shows a second, separately tested snapshot.

- **Separate suppliers** — A US and a German supplier both use `INV-1048`. Both pass because their supplier IDs differ.
- **Exact matches** — The workflow links one renamed PDF to the earlier attachment and another to the existing register.
- **Five exceptions** — A changed amount, an incorrect total, an ambiguous date, an image-only PDF and an unreadable attachment each get a distinct reason.
- **Excel** — Open **All decisions** for the full log. Three more nodes produce the ready, duplicate and review files when rows exist. Amounts are numeric and stay in their original currencies. Dates are ISO text. Uncertain fields stay blank.

### Run the invoice example

1. Open [invoice-intake.json](invoice-intake.json), download the raw file, then import it into a blank n8n workflow. Select **Execute workflow** using the manual trigger. Leave **Optional Gmail inbox** disabled.
2. Inspect **Validate and match**, then open **All decisions** and download the workbook. No account credentials or API keys are needed for the sample.
3. Open `invoice-demo.html` locally to inspect the PDF, extracted text, decision and audit download for each run. The viewer contains recorded outputs. It never connects to a mailbox.
4. Run `node invoice-test.cjs` from the extracted repository. The test executes the Code nodes with the captured PDF text, checks the register replay, exercises conflicting records and verifies the embedded Excel download. Run the workflow itself to test the native PDF reader and Excel conversion.

**Attachment check.** A single email can carry two different invoices. The [local test](invoice-test.cjs) reverses the extraction order and checks that the revised £342 invoice still points to `cairn-219-revised.pdf`. If two results point to the same attachment, or a batch lacks a unique link for each PDF, the workflow stops before producing an audit file. Check the extraction links before rerunning the batch.

### Supported layouts and boundaries

The parser recognizes specific English, German and Turkish labels on text-based invoices. It uses a configured supplier list, an invoice number and an explicit currency in USD, GBP, EUR or TRY. Amounts require two decimal places. The checks use integer minor units. The sample assumes net plus tax equals total. Unrecognized layouts, credit notes, extra adjustments and scans need separate handling.

The ready queue indicates that the sample checks passed. It does not grant payment approval or verify a supplier's identity. The example never pays, sends, posts or edits an invoice.

**Before a pilot** — Connect the disabled [Gmail trigger](https://docs.n8n.io/integrations/builtin/trigger-nodes/n8n-nodes-base.gmailtrigger/) to a dedicated test inbox only. The sample filter uses the label `invoice-pilot` and requires PDF attachments. Configure trusted vendor IDs, a current register and a protected destination for the files. Use transactional uniqueness checks at write time. Live Gmail delivery, OCR and accounting integrations are outside this test.

Tested with the native [Extract From File](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.extractfromfile/) and [Convert to File](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.converttofile/) nodes in n8n 2.50.11 locally and 3.5.8 on n8n Cloud.

**Türkçe** — `invoice-demo.html` dosyasını açıp **TR** seçeneğine tıkla. Bir faturayı seçerek kaynak belgeyi ve karar gerekçesini incele. **Güncel liste** ilk turdaki dört geçerli faturanın eklenmiş olduğu ikinci denemeyi gösterir. Canlı posta kutusu bağlı değildir. Taranmış belgeler OCR için ayrılır ve herhangi bir ödeme yapılmaz.

## 01 · Event registrations

**One email. Two events.** Maya submits two forms for Ankara and one for Taksim. A simple email filter would remove a valid booking. This workflow keeps one registration per event, records which submission each duplicate matched, and separates unclear entries for review.

[Workflow JSON](event-registrations.json) · [Interactive demo source](index.html) · [Test script](verify.cjs) · [Türkçe](#türkçe)

![Registration review showing Maya’s two accepted bookings and the repeat linked to her first submission](preview-en.png)

### Results

I ran the same 12 fictional forms against two snapshots in n8n Cloud. The links open the corresponding CSV reports generated in the local n8n tests.

| Input | New | Duplicates | Review |
| --- | ---: | ---: | ---: |
| One existing registration | [5](ready.csv) | [4](duplicates.csv) | [3](review.csv) |
| Same forms after saving the five accepted rows in the test snapshot | 0 | [9](replay-duplicates.csv) | [3](review.csv) |

The second run found **zero new registrations**. After removing the temporary data and reloading the saved workflow, all 12 decisions matched the original run.

| Form | What happened | Decision |
| --- | --- | --- |
| F-101 → F-102 | Same event and email, with changes in capitalization and spacing | Keep F-101 and link F-102 to it |
| F-103 | Same email, different event | Keep the second booking |
| F-104 | The attendee was already on the event list | Link the form to CRM-91 |
| F-105 → F-106 | A missing email is supplied on a later form | Keep the incomplete row for review and accept the valid one |

### Try it

**In a browser** — Use **Code → Download ZIP**, extract the project and open `index.html`. Switch between English and Turkish, inspect Maya’s forms or export any filtered result. The viewer uses recorded results from two runs. It works offline.

**In n8n** — Download [event-registrations.json](event-registrations.json) using the file’s download button. In a blank workflow, choose **Import JSON** or **Import from File**, then **Execute workflow**. Inspect **Check each registration** for the decision log. Open the final nodes to download the three reports. An empty branch produces no file.

**To reproduce the replay** — In **Registration batch**, add the following line immediately before the final `return` and execute again. Remove the line to restore the original sample.

```js
batch.existing.push(...batch.incoming.filter(r => ["F-101","F-103","F-106","F-107","F-110"].includes(r.ref)));
```

### How the workflow works

```mermaid
flowchart LR
  A[Manual trigger] --> B[Registration batch]
  B --> C[Check each registration]
  C --> D{New registration?}
  D -->|Yes| E[ready.csv]
  D -->|No| F{Already registered?}
  F -->|Yes| G[duplicates.csv]
  F -->|No| H[review.csv]
```

The matching key combines the session ID with a trimmed, lowercased email. Dots and plus tags are preserved. The first valid form wins. A conflicting name on the same key goes to review. Unknown events and missing or malformed fields go there too.

### Verification and scope

Run `node verify.cjs` with a recent Node.js version from the extracted directory. It executes the two included Code nodes, checks edge cases and compares their results with the four CSV files and both views in the demo. No extra packages are needed.

- **Tested** with n8n 2.50.11 locally and n8n Cloud 3.5.8. The cloud replay used the same six existing records as a temporary input.
- **Data** is fictional. The manual workflow needs no credentials, sends no messages and makes no CRM writes.
- **Production integration** requires an up-to-date list on each run. Use a database uniqueness rule or an atomic upsert to protect concurrent writes. Running the original sample twice without refreshing its snapshot returns the same five new rows.
- **Identity rules** depend on the organization. Shared family mailboxes may need an attendee ID. The email check covers basic syntax only.

## Türkçe

Aynı kişi iki ayrı fuara kaydolduğunda iki başvuruyu da koruyan bir n8n örneği. Aynı fuar için yinelenen form, eşleştiği kayıt numarasıyla ayrı rapora gider. Eksik ve tutarsız başvurular incelemeye ayrılır.

**Code → Download ZIP** ile dosyaları indirip klasöre çıkar. `index.html` dosyasını aç ve **TR** seçeneğine tıkla. **Maya’nın üç başvurusunu gör** ile örneği inceleyebilir, **Aynı listeyi tekrar işle** ile güncellenmiş kayıt listesindeki sonucu görebilirsin. Gerçek müşteri verisi veya canlı CRM bağlantısı yoktur.
