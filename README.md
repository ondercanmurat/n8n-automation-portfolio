# n8n automation portfolio

**Murat Can Önder** · Computer engineer

I build and test workflows for teams that need reliable data before it reaches their business systems. This portfolio includes importable n8n workflows, synthetic inputs, actual test outputs and the limits of each example.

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

