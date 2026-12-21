# Crosscheck · Excel reconciliation

[Open the browser tool](https://www.muratcanonder.com/crosscheck) · [Sample report](sample-report.xlsx) · [Download practice files](practice-files.zip)

Compare invoices with payments by reference and amount. See which rows differ or appear on just one side, then export the review as a new Excel workbook. No credentials, upload endpoint or server process are required.

![Crosscheck showing the sample invoice and payment comparison](preview.png)

## Try the example

Open `index.html` after downloading and extracting this repository. The built-in example uses 11 invoice rows and 12 payment rows. It produces 12 groups. Eight match and four need review.

| Reference | What the report shows |
| --- | --- |
| INV-1049 | The invoice is 840.00 and the payment is 800.00. |
| INV-1050 | Two payments of 130.00 total 260.00. Check whether they represent instalments or duplicate entries. |
| INV-1051 | An invoice for 189.50 has no matching payment reference. |
| INV-1059 | A payment of 85.00 has no matching invoice reference. |

The difference between the invoice and payment totals is **144.50 USD**. Select a result to see its source rows. The separate practice archive includes a smaller pair of workbooks and an expected report.

## Compare your files

1. Select **Use my files**. Choose two XLSX files or UTF-8 CSV exports. Use column names on row one.
2. Select each sheet, reference column, amount column and number format. Check the preview and confirm a single shared currency.
3. Select **Compare files**. Review missing references, invalid amounts, unmatched rows, differences and repeated IDs. Only unique pairs can match.
4. **Export Excel** saves a snapshot with Overview, Needs review, Matched and Source rows. Filters do not remove rows from the export. The source files are unchanged.
5. **Next pair** reuses mappings for matching headers in the current tab.

## Scope

Maximum 5 MB per file, 10,000 data rows and 100 columns per sheet. Use plain values and text IDs when leading zeros matter. All nonempty rows on the selected sheet are considered, including filtered rows. Check your currency and decimal convention before matching. No exchange rates, posting to accounting software or automatic allocation of partial payments. Blank IDs never match. Invalid amounts suppress affected totals.

## Run the tests

With Node.js 24, from the repository root run

```sh
node --test crosscheck/test.cjs crosscheck/workbook.test.cjs
```

Tests cover integer-cent arithmetic, locale rules, repeated references, row preservation, malformed files and a workbook round trip. Sample data is fictional.

The bundled ExcelJS 4.4.0 browser build and Inter typeface have their own licenses in [exceljs-LICENSE.txt](exceljs-LICENSE.txt) and [License-Inter.txt](License-Inter.txt).
