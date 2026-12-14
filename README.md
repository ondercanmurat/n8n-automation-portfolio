# n8n automation portfolio

**Murat Önder** · Computer engineer

I build and test workflows for teams that need reliable data before it reaches their business systems. This portfolio includes importable n8n workflows, synthetic inputs, actual test outputs and the limits of each example.

| Project | Tested scenario | Files |
| --- | --- | --- |
| **02 · Invoice intake** | Extract text from PDFs, check totals and identify conflicting records | [Workflow](invoice-intake.json) · [Excel audit](invoice-audit.xlsx) · [Tests](invoice-test.cjs) |
| **01 · Event registration** | Keep valid bookings across events while catching repeats | [Workflow](event-registrations.json) · [Ready list](ready.csv) · [Tests](verify.cjs) |

To explore either demo offline, select **Code → Download ZIP** and extract the folder. Open `invoice-demo.html` for invoices or `index.html` for event registrations. Both support English and Turkish.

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
