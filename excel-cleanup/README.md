# Order review for Excel

**Which rows can I import without guessing?** In the [sample workbook](before.xlsx), order 00481 appears twice at USD 145.00. The second copy points back to the first. Order 00482 appears at both USD 240.00 and USD 280.00. Both rows stay out of the import list until someone checks the source.

[See the three output sheets](after.xlsx) · [Open the screenshot](preview.png)

| Source rows | Ready | Duplicate | Review |
| ---: | ---: | ---: | ---: |
| 12 | 6 | 2 | 4 |

The two other review rows have a missing ID and a text amount. All data is fictional.

## Try it locally

From this folder, with Node 24 and npm available, run the following commands. The first step downloads ExcelJS 4.4.0. The build verifies the browser bundle and includes the MIT license in the generated file.

```sh
npm pack exceljs@4.4.0 --ignore-scripts
tar -xf exceljs-4.4.0.tgz package/dist/exceljs.min.js package/LICENSE
node build.cjs package
node --test check.cjs
```

Open `order-review.html` in a browser. No server or account is required. Pick **Review** and search for **00482**. Download the results while filtering. All 12 records should be present across the three sheets. Use **Open Excel file** to import the sample or a trusted export matching the same schema.

## Map your own columns

Open a trusted workbook. Select **Order ID**, **Customer**, **Currency** and **Amount** from the four menus. Each option shows the original Excel column letter. Check the preview values before choosing **Apply mapping**. Unknown or ambiguous headers require a manual choice. Reusing one column for two fields blocks analysis. Changing a selection disables export until the mapping is applied or restored.

For the example, select C (Order No.), A (Client), E (CCY) and D (Total). Market and Channel remain in the output. Changing only Channel on a duplicate holds both copies for review.

## Matching contract

- One row per complete order. Use 4–40 named columns in any order. Common English and Turkish headings are suggested. Column names cannot establish business meaning. Verify each selection, especially if several columns hold similar values.
- Plain text IDs preserve leading zeros. Plain non-negative integer IDs with up to 15 digits are accepted. Convert formatted IDs to text first. Customer names are text. Use USD, EUR, GBP or TRY and amounts from 0 to 999,999,999.99 with up to two decimal places.
- IDs are case-sensitive. Only identical valid values across **all** columns count as duplicates. Any conflict holds the group. Missing IDs go to review individually. Blank rows are ignored.
- Use one visible sheet without hidden data, formulas or merged cells. Header row 1. Maximum 2 MB and 5,000 data rows including gaps. Extra columns can hold text, numbers, dates and booleans. The new workbook preserves values and column order, with the source row number and reason appended. Styling and metadata are not copied.
- Matching tests run without n8n or ExcelJS. Browser import and export were tested separately in Chrome. No online account or API is used.
