'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const ExcelJS = require('./exceljs-4.4.0.min.js');

async function invoiceFile() {
  const book = new ExcelJS.Workbook();
  book.addWorksheet('Notes').addRows([['Notes'], ['Use the billing sheet']]);
  book.addWorksheet('Billing').addRows([
    ['Document key', 'Billed', 'Currency'],
    ['0007', 25, 'EUR'],
    ['0008', 140, 'EUR'],
    ['0009', 49.95, 'EUR'],
  ]);
  return {
    name: 'billing.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(await book.xlsx.writeBuffer()),
  };
}

function paymentFile(currency) {
  return {
    name: 'receipts.csv', mimeType: 'text/csv',
    buffer: Buffer.from([
      'Cash received;Payment key;Currency',
      '49,94;0009;' + currency,
      '60,00;0008;EUR',
      '25,00;0007;EUR',
      '80,00;0008;EUR',
    ].join('\r\n')),
  };
}

async function checkReport(download) {
  assert.match(download.suggestedFilename(), /^reconciliation-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await fs.readFile(await download.path()));
  assert.deepEqual(book.worksheets.map(sheet => sheet.name),
    ['Overview', 'Needs review', 'Matched', 'Source rows']);
  const rows = name => book.getWorksheet(name).getSheetValues().slice(2).map(row => row.slice(1));
  const summary = Object.fromEntries(rows('Overview'));
  assert.equal(summary.Currency, 'EUR');
  assert.equal(summary.Groups, 3, 'Filtering the screen must not truncate the export');
  assert.equal(summary.Matched, 1);
  assert.equal(summary['Needs review'], 2);
  assert.equal(summary['Invoices − payments'], 0.01);
  assert.deepEqual(rows('Matched').map(row => row[1]), ['0007']);
  const review = rows('Needs review').map(row => row.slice(1, 8)).sort(([a], [b]) => a.localeCompare(b));
  assert.deepEqual(review, [
    ['0008', 'Repeated ID', 1, 2, 140, 140, 0],
    ['0009', 'Amount differs', 1, 1, 49.95, 49.94, 0.01],
  ]);
  const audit = rows('Source rows');
  assert.equal(audit.length, 7);
  assert.deepEqual(audit.filter(row => row[3] === '0008').map(row => [row[1], row[2], row[5]]),
    [['Invoices', 3, 140], ['Payments', 3, 60], ['Payments', 5, 80]]);
}

test('Crosscheck keeps the full Excel audit when reviewing one split payment offline', async t => {
  const browser = await chromium.launch({ channel: process.env.CROSSCHECK_BROWSER || undefined });
  t.after(() => browser.close());
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block', acceptDownloads: true });
  const errors = [];
  context.on('request', request => {
    if (/^https?:/.test(request.url())) errors.push('Unexpected network request');
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  const at = id => page.locator('#' + id);
  const click = id => at(id).click();
  await page.goto(pathToFileURL(path.join(__dirname, 'index.html')).href);
  await page.getByRole('button', { name: 'Use my files' }).click();
  assert.ok(await at('export').isDisabled());

  // Use a non-default worksheet, unfamiliar headers and different decimal conventions.
  await at('file0').setInputFiles(await invoiceFile());
  await at('sheet0').selectOption({ label: 'Billing' });
  await at('id0').selectOption('0');
  await at('amt0').selectOption('1');
  async function loadPayments(currency) {
    await at('file1').setInputFiles(paymentFile(currency));
    await at('id1').selectOption('1');
    await at('amt1').selectOption('0');
    await at('decimal1').selectOption(',');
    await at('currency').selectOption('EUR');
    await click('run');
  }

  await loadPayments('USD');
  assert.match(await at('warning').innerText(), /Multiple currencies/);
  assert.ok(await at('export').isDisabled());
  assert.ok(await at('output').isHidden());

  await loadPayments('EUR');
  assert.ok(await at('warning').isHidden());
  assert.equal(await at('gap').innerText(), '0.01');
  await click('issues');
  assert.equal(await page.locator('#rows tr').count(), 2);
  await at('q').fill('0008');
  assert.equal(await page.locator('#rows tr').count(), 1);
  await page.getByRole('row', { name: /0008 · Repeated ID/ }).press('Enter');
  const detail = page.getByRole('dialog');
  await detail.waitFor();
  assert.deepEqual(await detail.locator('.entry span').allTextContents(),
    ['Row 3 · 0008', 'Row 3 · 0008', 'Row 5 · 0008']);
  await page.keyboard.press('Escape');

  const [download] = await Promise.all([page.waitForEvent('download'), click('export')]);
  await checkReport(download);
  await page.getByRole('button', { name: 'Next pair' }).click();
  assert.ok(await at('export').isDisabled());
  assert.ok(await at('output').isHidden());
  assert.deepEqual(errors, []);
});
