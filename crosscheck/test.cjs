'use strict';
// Run with: node --test test.cjs   (or: node test.cjs)
// Synthetic data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const fs = require('node:fs');

const engine = require('./engine.js');
const { reconcile, parseAmount } = engine;

const STATUSES = new Set(['missing_id', 'invalid_amount', 'duplicate', 'left_only', 'right_only', 'mismatch', 'match']);
const byKey = (res, key) => res.find((g) => g.key === key);
const deepFreeze = (o) => {
  Object.values(o).forEach((v) => { if (v && typeof v === 'object') deepFreeze(v); });
  return Object.freeze(o);
};

test('API shape: module.exports and globalThis.ReconEngine expose the same functions', () => {
  assert.equal(typeof reconcile, 'function');
  assert.equal(typeof parseAmount, 'function');
  assert.equal(globalThis.ReconEngine, engine);
  assert.deepEqual(Object.keys(engine).sort(), ['parseAmount', 'reconcile']);
});

test('loads as a plain classic script without module/require (browser-like)', () => {
  const code = fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8');
  const sandbox = {};
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  assert.equal(typeof sandbox.ReconEngine.reconcile, 'function');
  assert.equal(sandbox.ReconEngine.parseAmount('1,234.56'), 123456);
});

test('parseAmount: numbers convert to cents regardless of decimal mode', () => {
  assert.equal(parseAmount(12.3), 1230);
  assert.equal(parseAmount(12.3, ','), 1230);
  assert.equal(parseAmount(0), 0);
  assert.equal(Object.is(parseAmount(-0), 0), true);
  assert.equal(parseAmount(-5), -500);
  assert.equal(parseAmount(0.1 + 0.2), null); // float noise = more than 2 decimals
  assert.equal(parseAmount(1.005), null);
  assert.equal(parseAmount(NaN), null);
  assert.equal(parseAmount(Infinity), null);
  assert.equal(parseAmount(1e21), null);
});

test('parseAmount: dot mode (English) formats', () => {
  assert.equal(parseAmount('1,234.56'), 123456);
  assert.equal(parseAmount('1234.56'), 123456);
  assert.equal(parseAmount('1,234,567.8'), 123456780);
  assert.equal(parseAmount('  12.30  '), 1230);
  assert.equal(parseAmount('1 234.56'), 123456);
  assert.equal(parseAmount('1\u00A0234.56'), 123456);
  assert.equal(parseAmount('$1,234.56'), 123456);
  assert.equal(parseAmount('1,234'), 123400);
  assert.equal(parseAmount('007.50'), 750);
});

test('parseAmount: comma mode (European / Turkish) formats', () => {
  assert.equal(parseAmount('1.234,56', ','), 123456);
  assert.equal(parseAmount('1234,56', ','), 123456);
  assert.equal(parseAmount('1.234.567,8', ','), 123456780);
  assert.equal(parseAmount('1 234,56', ','), 123456);
  assert.equal(parseAmount('₺1.234,56', ','), 123456);
  assert.equal(parseAmount('1.234,56 TL', ','), 123456);
  assert.equal(parseAmount('0,5', ','), 50);
});

test('parseAmount: negatives with minus and parentheses', () => {
  assert.equal(parseAmount('-12.30'), -1230);
  assert.equal(parseAmount('(12.30)'), -1230);
  assert.equal(parseAmount('( 1,234.56 )'), -123456);
  assert.equal(parseAmount('-1.234,56', ','), -123456);
  assert.equal(parseAmount('(1.234,56)', ','), -123456);
  assert.equal(parseAmount('-$12.30'), -1230);
  assert.equal(parseAmount('$-12.30'), -1230);
  assert.equal(parseAmount('\u221212.30'), -1230); // Unicode minus
  assert.equal(Object.is(parseAmount('-0.00'), 0), true);
});

test('parseAmount: broken, ambiguous and unsupported values are null', () => {
  const bad = [
    '', '   ', '-', '()', '$', '€', 'TL', '--12', '(-12)', '-(12)', '12-', '+12',
    '1,23.45', '12,34', '1,2345.00', '1,234 567.00', '12.', '.5', '12.345',
    '12%', '1e5', '1E-2', 'abc', '12abc', '1.2.3', '$12$', '$ 12 USD', '0x10',
    '99999999999999999.00', '(12.30', '12.30)'
  ];
  for (const v of bad) assert.equal(parseAmount(v), null, `dot mode should reject ${JSON.stringify(v)}`);

  const badComma = ['12.34', '1.234.56', '1,234.56', '1.23,45', '12,345', '12,'];
  for (const v of badComma) assert.equal(parseAmount(v, ','), null, `comma mode should reject ${JSON.stringify(v)}`);

  for (const v of [null, undefined, true, {}, [], 10n]) assert.equal(parseAmount(v), null);
});

test('parseAmount: safe-integer boundary', () => {
  assert.equal(parseAmount('90071992547409.91'), 9007199254740991);
  assert.equal(parseAmount('90071992547409.92'), null);
  assert.equal(parseAmount(90071992547409.91), null); // double cannot hold this cent value exactly
  assert.equal(parseAmount(12345678901.23), 1234567890123);
  assert.equal(parseAmount(-17592186044415.5), -1759218604441550);
  assert.equal(parseAmount(17592186044416), null); // 2^44: cents no longer exact for numbers
});

test('parseAmount: invalid decimal option throws', () => {
  assert.throws(() => parseAmount('1', ';'), TypeError);
});

test('reconcile: 1:1 match, mismatch, left_only and right_only', () => {
  const left = [
    { row: 2, id: 'A1', amount: '10.00' },
    { row: 3, id: 'A2', amount: '20.00' },
    { row: 4, id: 'A3', amount: '5' }
  ];
  const right = [
    { row: 2, id: 'A1', amount: 10 },
    { row: 3, id: 'A2', amount: '19.99' },
    { row: 4, id: 'B9', amount: '1.00' }
  ];
  const res = reconcile(left, right);
  assert.equal(res.length, 4);

  const a1 = byKey(res, 'a1');
  assert.equal(a1.status, 'match');
  assert.deepEqual([a1.leftCents, a1.rightCents, a1.deltaCents], [1000, 1000, 0]);
  assert.equal(a1.left[0], left[0], 'left must hold the original record object');
  assert.equal(a1.right[0], right[0]);

  const a2 = byKey(res, 'a2');
  assert.equal(a2.status, 'mismatch');
  assert.equal(a2.deltaCents, 1);

  const a3 = byKey(res, 'a3');
  assert.equal(a3.status, 'left_only');
  assert.deepEqual([a3.leftCents, a3.rightCents, a3.deltaCents], [500, null, null]);
  assert.deepEqual(a3.right, []);

  const b9 = byKey(res, 'b9');
  assert.equal(b9.status, 'right_only');
  assert.deepEqual([b9.leftCents, b9.rightCents, b9.deltaCents], [null, 100, null]);
});

test('reconcile: tolerance in cents applies to 1:1 pairs only', () => {
  const left = [{ row: 2, id: 'X', amount: '10.00' }, { row: 3, id: 'D', amount: '1.00' }, { row: 4, id: 'D', amount: '1.00' }];
  const right = [{ row: 2, id: 'X', amount: '10.02' }, { row: 3, id: 'D', amount: '2.01' }];
  assert.equal(byKey(reconcile(left, right, { tolerance: 1 }), 'x').status, 'mismatch');
  const res = reconcile(left, right, { tolerance: 2 });
  assert.equal(byKey(res, 'x').status, 'match');
  assert.equal(byKey(res, 'x').deltaCents, -2);
  const d = byKey(res, 'd');
  assert.equal(d.status, 'duplicate', 'duplicate even when totals are within tolerance');
  assert.equal(d.deltaCents, -1);
});

test('reconcile: keys are trimmed, case-insensitive by default, leading zeros kept', () => {
  const left = [{ row: 2, id: '  inv-001 ', amount: '1' }, { row: 3, id: '001', amount: '1' }];
  const right = [{ row: 2, id: 'INV-001', amount: '1' }, { row: 3, id: 1, amount: '1' }];
  const res = reconcile(left, right);
  assert.equal(byKey(res, 'inv-001').status, 'match');
  assert.equal(byKey(res, '001').status, 'left_only');
  assert.equal(byKey(res, '1').status, 'right_only');

  const cs = reconcile(left, right, { caseSensitive: true });
  assert.equal(byKey(cs, 'inv-001').status, 'left_only');
  assert.equal(byKey(cs, 'INV-001').status, 'right_only');
});

test('reconcile: blank ids are never matched and each forms its own group', () => {
  const left = [{ row: 2, id: '', amount: '1' }, { row: 3, id: '   ', amount: '1' }, { row: 4, id: null, amount: 'bad' }];
  const right = [{ row: 2, id: undefined, amount: '1' }, { row: 3, amount: '1' }];
  const res = reconcile(left, right);
  assert.equal(res.length, 5);
  for (const g of res) {
    assert.equal(g.status, 'missing_id');
    assert.equal(g.key, '');
    assert.equal(g.left.length + g.right.length, 1);
    assert.equal(g.deltaCents, null);
  }
  assert.equal(res[2].leftCents, null, 'invalid amount in a blank-id row still gives null cents');
});

test('reconcile: status priority missing_id > invalid_amount > duplicate > left/right_only', () => {
  const left = [
    { row: 2, id: 'P', amount: '1.00' }, { row: 3, id: 'P', amount: 'oops' }, // duplicate + invalid
    { row: 4, id: 'Q', amount: '1.00' }, { row: 5, id: 'Q', amount: '1.00' }, // duplicate, left only
    { row: 6, id: 'R', amount: '12%' }                                        // invalid, left only
  ];
  const right = [{ row: 2, id: 'P', amount: '2.00' }];
  const res = reconcile(left, right);
  const p = byKey(res, 'p');
  assert.equal(p.status, 'invalid_amount');
  assert.deepEqual([p.leftCents, p.rightCents, p.deltaCents], [null, 200, null]);
  assert.equal(byKey(res, 'q').status, 'duplicate');
  assert.equal(byKey(res, 'q').leftCents, 200);
  assert.equal(byKey(res, 'r').status, 'invalid_amount');
});

test('reconcile: duplicate on either side even if totals are equal', () => {
  const left = [{ row: 2, id: 'Z', amount: '10' }];
  const right = [{ row: 2, id: 'z', amount: '4' }, { row: 3, id: 'Z ', amount: '6' }];
  const g = byKey(reconcile(left, right), 'z');
  assert.equal(g.status, 'duplicate');
  assert.deepEqual([g.leftCents, g.rightCents, g.deltaCents], [1000, 1000, 0]);
  assert.deepEqual(g.right.map((r) => r.row), [2, 3]);
});

test('reconcile: negative amounts and refunds in comma mode', () => {
  const left = [{ row: 2, id: 'R1', amount: '(1.234,50)' }, { row: 3, id: 'R2', amount: '-0,01' }];
  const right = [{ row: 2, id: 'R1', amount: '-1234,5' }, { row: 3, id: 'R2', amount: '0,01' }];
  const res = reconcile(left, right, { decimal: ',' });
  assert.equal(byKey(res, 'r1').status, 'match');
  assert.equal(byKey(res, 'r1').leftCents, -123450);
  const r2 = byKey(res, 'r2');
  assert.equal(r2.status, 'mismatch');
  assert.equal(r2.deltaCents, -2);
});

test('reconcile: every source row appears exactly once; inputs are not mutated', () => {
  const left = deepFreeze([
    { row: 2, id: 'A', amount: '1' }, { row: 3, id: '', amount: '1' }, { row: 4, id: 'a', amount: 'x' }, { row: 5, id: 'B', amount: '3' }
  ]);
  const right = deepFreeze([
    { row: 2, id: 'B', amount: '3' }, { row: 3, id: null, amount: '1' }, { row: 4, id: 'C', amount: '9' }
  ]);
  const before = JSON.stringify([left, right]);
  const res = reconcile(left, right);
  assert.equal(JSON.stringify([left, right]), before);

  const seenLeft = res.flatMap((g) => g.left);
  const seenRight = res.flatMap((g) => g.right);
  assert.equal(seenLeft.length, left.length);
  assert.equal(seenRight.length, right.length);
  assert.equal(new Set(seenLeft).size, left.length);
  assert.equal(new Set(seenRight).size, right.length);
  for (const g of res) {
    assert.ok(STATUSES.has(g.status));
    assert.equal(typeof g.key, 'string');
    assert.deepEqual(Object.keys(g), ['key', 'status', 'left', 'right', 'leftCents', 'rightCents', 'deltaCents']);
  }
});

test('reconcile: output is deterministic and has no side effects between calls', () => {
  const left = [{ row: 2, id: 'K', amount: '1' }];
  const right = [{ row: 2, id: 'K', amount: '1' }];
  assert.deepEqual(reconcile(left, right), reconcile(left, right));
  assert.notEqual(reconcile(left, right)[0].left, reconcile(left, right)[0].left, 'fresh arrays every call');
});

test('reconcile: unsafe totals become invalid_amount with null cents', () => {
  const big = '90071992547409.91';
  const left = [{ row: 2, id: 'BIG', amount: big }, { row: 3, id: 'BIG', amount: big }];
  const right = [{ row: 2, id: 'S', amount: big }];
  const right2 = [{ row: 2, id: 'S', amount: '-' + big }];
  const res = reconcile(left, right);
  assert.equal(byKey(res, 'big').status, 'invalid_amount');
  assert.equal(byKey(res, 'big').leftCents, null);
  const pair = reconcile([{ row: 2, id: 'S', amount: big }], right2);
  assert.equal(pair[0].status, 'invalid_amount', 'delta outside safe range');
  assert.equal(pair[0].deltaCents, null);
});

test('reconcile: bad arguments throw TypeError', () => {
  assert.throws(() => reconcile(null, []), TypeError);
  assert.throws(() => reconcile([], {}), TypeError);
  assert.throws(() => reconcile([], [], { decimal: ';' }), TypeError);
  assert.throws(() => reconcile([], [], { tolerance: -1 }), TypeError);
  assert.throws(() => reconcile([], [], { tolerance: 0.5 }), TypeError);
  assert.deepEqual(reconcile([], []), []);
  assert.deepEqual(reconcile([], [], undefined), []);
});

test('reconcile: 5000 rows per side in linear time with correct counts', () => {
  const n = 5000;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const id = 'INV-' + String(i).padStart(5, '0');
    const cents = (i * 37) % 100000;
    const amount = (cents / 100).toFixed(2);
    left.push({ row: i + 2, id, amount });
    if (i % 10 === 0) continue;                                                 // 500 left_only
    if (i % 10 === 1) right.push({ row: i + 2, id, amount: ((cents + 5) / 100).toFixed(2) }); // 500 mismatch
    else right.push({ row: i + 2, id: ' ' + id.toLowerCase() + ' ', amount });                // 4000 match
  }
  for (let i = 0; i < 100; i++) right.push({ row: n + i + 2, id: 'EXTRA-' + i, amount: '1.00' }); // 100 right_only

  const t0 = process.hrtime.bigint();
  const res = reconcile(left, right);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;

  const counts = {};
  for (const g of res) counts[g.status] = (counts[g.status] || 0) + 1;
  assert.deepEqual(counts, { left_only: 500, mismatch: 500, match: 4000, right_only: 100 });
  assert.ok(ms < 1000, `5000-row reconcile took ${ms.toFixed(1)} ms`);

  // Scaling sanity check: 4x the data should not take ~16x the time.
  const big = [];
  for (let i = 0; i < 4 * n; i++) big.push({ row: i + 2, id: 'K' + i, amount: '1.00' });
  const t1 = process.hrtime.bigint();
  reconcile(big, big);
  const msBig = Number(process.hrtime.bigint() - t1) / 1e6;
  assert.ok(msBig < 2000, `20000-row reconcile took ${msBig.toFixed(1)} ms`);
});
