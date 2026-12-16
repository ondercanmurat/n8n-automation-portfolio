// Run with node --test product-video/check.cjs. Only execute trusted workflow files.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const workflow = require('./workflow.json');
const recorded = require('./run.json');

function run(name, json) {
  const node = workflow.nodes.find(n => n.name === name);
  const code = new Function('$input', node.parameters.jsCode);
  return code({ first: () => ({ json }) }).map(item => item.json);
}
const sample = () => run('Sample catalog')[0];
function plan(edit = () => {}) {
  const batch = sample();
  edit(batch);
  return run('Check approval and budget', batch)[0];
}
const ready = data => run('Video request previews', data);
const excluded = data => run('Skipped and held rows', data);

test('matches the recorded n8n output and accounts for every line', () => {
  assert.equal(recorded.status, 'success');
  const data = plan();
  assert.deepEqual(data, recorded.result);
  assert.deepEqual(data.decisions.map(x => x.reason),
    ['approved', 'duplicate', 'existing-job', 'invalid-brief', 'approval-required', 'over-budget']);
  assert.deepEqual(ready(data).map(row => row.key), ['MUG-07:v1']);
  assert.deepEqual(excluded(data).map(row => row.line), [2, 3, 4, 5, 6]);
  assert.ok(excluded(data).every(row => !row.preview && row.plannedCents === 0));
  assert.deepEqual([data.plannedCents, data.remainingCents], [150, 100]);
});

test('the exact budget admits a second clip, one cent less holds it', () => {
  const exact = plan(batch => { batch.budgetCents = 300; });
  assert.deepEqual(ready(exact).map(row => row.key), ['MUG-07:v1', 'BAG-15:v1']);
  assert.equal(exact.remainingCents, 0);
  assert.equal(ready(plan(batch => { batch.budgetCents = 299; })).length, 1);
  assert.equal(ready(plan(batch => { batch.budgetCents = 0; })).length, 0);
});

test('a later change to the same revision holds both copies', () => {
  const data = plan(batch => { batch.requests[1].shot = 'Different camera motion'; });
  assert.deepEqual(data.decisions.slice(0, 2).map(x => x.reason),
    ['conflicting-revision', 'conflicting-revision']);
  assert.deepEqual(ready(data).map(row => row.key), ['BAG-15:v1']);
});

test('the same clip in supplied job history is skipped', () => {
  const data = plan(batch => {
    batch.previous.push({ ...batch.requests[0], jobId: 'done-1' });
  });
  assert.deepEqual(data.decisions.slice(0, 2).map(x => x.jobId), ['done-1', 'done-1']);
  assert.deepEqual(ready(data).map(row => row.key), ['BAG-15:v1']);
});

test('changing an existing brief requires a new revision', () => {
  const changed = plan(b => { b.requests[2].seconds++; });
  assert.equal(changed.decisions[2].reason, 'revision-changed');
  const revised = plan(b => { b.requests = [{ ...b.requests[2], revision: 'v2' }]; });
  assert.equal(ready(revised)[0].preview.requestKey, 'LAMP-19:v2');
});

test('rejects missing keys, invalid duration, missing images and string approval', () => {
  const data = plan(batch => {
    batch.requests = [null, { ...batch.requests[0], seconds: 0 },
      { ...batch.requests[3] }, { ...batch.requests[4], approved: 'true' }];
  });
  assert.deepEqual(data.decisions.map(x => x.reason),
    ['invalid-key', 'invalid-brief', 'invalid-brief', 'approval-required']);
  assert.equal(data.plannedCents, 0);
});

test('invalid monetary settings or ambiguous history stop planning', () => {
  for (const value of [-1, 1.2, '200', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => plan(b => { b.budgetCents = value; }), /Invalid batch settings/);
  }
  assert.throws(() => plan(b => { b.centsPerSecond = 0; }), /Invalid batch settings/);
  assert.throws(() => plan(b => { b.previous.push(b.previous[0]); }), /Invalid history/);
});

test('the demo is manual and has no external service nodes or credentials', () => {
  assert.equal(workflow.active, false);
  const allowed = ['manualTrigger', 'code', 'stickyNote'].map(t => 'n8n-nodes-base.' + t);
  assert.ok(workflow.nodes.every(n => allowed.includes(n.type) && !n.credentials));
  assert.deepEqual(workflow.connections['Check approval and budget'].main[0].map(x => x.node),
    ['Video request previews', 'Skipped and held rows']);
});
