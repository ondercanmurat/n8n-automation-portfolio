# Call cost audit

A support team wants to check a monthly call log before preparing its internal charges. If a 75-second call costs 4p per minute, charging by elapsed time gives **5p** and rounding up to started minutes gives **8p**. The applicable rule comes from the rate agreement.

[View the one-page sample report](call-cost-audit.pdf) to compare the monthly charges by extension and see which records need a second look.

## Try it

1. Open [index.html](index.html) from the extracted folder. It works offline in English or Turkish. Move the slider from 75 seconds to 60 seconds. The two charges for call C-101 both become 4p.
2. Select **All calls** to find the longest matching prefix. The 349 rule takes precedence over 34. Select **Exceptions** to see the five rows excluded from the total. The JSON download captures the current scenario.
3. In a test n8n workspace import [call-costs.json](call-costs.json) and click **Execute workflow**. The manual trigger uses a fictional batch and needs no credentials. Check **Rate and reconcile** and the three output branches.
4. With Node.js 22 or newer run `node check.cjs`. It compares the local n8n result and the offline calculation, then exercises changing durations, overlapping prefixes, invalid tariffs, conflicting IDs, exact repeats and input order.

## Recorded run

The [run log](run.json) contains the step counts and the result from local n8n 2.50.11. Monetary values are in integer pence. The browser shows pounds.

| Extension | Calls rated | Elapsed time | Started minutes |
|---|---:|---:|---:|
| 201 | 3 | £0.16 | £0.22 |
| 202 | 2 | £0.05 | £0.07 |
| 203 | 2 | £0.11 | £0.16 |
| **Total** | **7** | **£0.32** | **£0.45** |

One exact repeat was excluded. An unknown prefix and a negative duration went to review, as did both versions of a conflicting call ID. The slider changes both copies of C-101. Only one contributes to the total.

## Where the example stops

The input is one monthly JSON batch containing calls and an illustrative tariff card. Each call has a stable ID, an extension stored as text, an international number and a duration in whole seconds (0–86400). Rates must be nonnegative whole pence per minute. Spaces, dashes, parentheses and a leading + or 00 are normalized. The longest configured prefix wins. Per-second amounts round to the nearest penny per call with half pennies rounded up. Zero seconds incurs no charge.

Before a paid pilot, agree on an anonymized file layout, minimum charges, rounding, fractional rates and the treatment of unsuccessful calls. The example does not ingest a carrier export, persist IDs between months, validate telephone ownership or send an invoice. Use sample data only.

**Türkçe** — Çıkardığın klasörde `index.html` dosyasını aç ve **TR** seçeneğine tıkla. C-101 için 60 ve 61 saniyeyi karşılaştır. 61 saniyede başlayan ikinci dakika bir tarifede ücreti artırır. İstisnalar bölümünde toplamın dışında kalan kayıtları görebilirsin.
