'use strict';
const { spawnSync } = require('node:child_process');

// A row represents one command, regardless of how many assertions it contains.
const checks = [
  ['Invoice attachments and review decisions', ['invoice-test.cjs']],
  ['Event registration and CSV reports', ['verify.cjs']],
  ['Call cost calculations', ['call-costs/check.cjs']],
  ['SMS retries after a lost receipt', ['--test', 'call-delivery/retry.test.cjs']],
  ['Product video approval', ['--test', 'product-video/check.cjs']],
  ['Excel order matching', ['--test', 'excel-cleanup/check.cjs']],
  ['Crosscheck reconciliation and Excel round trips',
    ['--test', 'crosscheck/test.cjs', 'crosscheck/workbook.test.cjs']],
];
const skipped = [
  ['Crosscheck browser export', 'Requires Playwright and a browser'],
  ['Full call delivery replay', 'Requires a separate local n8n server'],
];

const rows = [];
let failed = 0;
for (const [name, args] of checks) {
  const command = 'node ' + args.join(' ');
  // Keep raw diagnostics out of the Markdown report, including on failure.
  console.error('\n> ' + command);
  const result = spawnSync(process.execPath, args, {
    cwd: __dirname, stdio: ['ignore', 2, 2], timeout: 60_000,
  });
  if (result.error) console.error(result.error.message);
  const ok = result.status === 0 && !result.error && !result.signal;
  if (!ok) failed++;
  rows.push(`| ${ok ? 'Passed' : 'Failed'} | ${name} | \`${command}\` |`);
}
for (const [name, reason] of skipped) {
  rows.push(`| Skipped | ${name} | ${reason} |`);
}

console.log([
  '## Offline portfolio checks',
  '',
  `**${checks.length - failed} passed · ${failed} failed · ${skipped.length} skipped** (check groups)`,
  '',
  '| Result | Coverage | Rerun from the repository root or reason skipped |',
  '| --- | --- | --- |',
  ...rows,
  '',
  'Fictional data only. This run does not exercise live integrations.',
].join('\n'));
if (failed) process.exitCode = 1;
