'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {createLab, first} = require('./run-demo.cjs');

async function afterLostReceipt(t) {
  const controller = new AbortController();
  const lost = new Error('Simulated client timeout after the SMS write');
  const lab = createLab({observe(event) {
    // Abort at the write boundary, before the receiver can send its reply.
    if (event.kind === 'write' && event.dest === 'sms') controller.abort(lost);
  }});
  const port = await lab.listen(0);
  t.after(() => lab.close());
  const packet = {
    run: 'test-1', key: first.site + '/' + first.callId, call: first,
    sms: {text: 'Please call back before noon.'}
  };
  function post(dest, body, cancel) {
    const timeout = AbortSignal.timeout(5000);
    return fetch(`http://127.0.0.1:${port}/${dest}`, {
      method: 'POST', redirect: 'error', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body), signal: cancel ? AbortSignal.any([cancel, timeout]) : timeout
    });
  }
  const reservation = await post('claim', packet);
  assert.equal((await reservation.json()).action, 'new');
  await assert.rejects(post('sms', packet, controller.signal), err => err === lost);
  assert.deepEqual(lab.outbox.sms, [packet.sms]);
  return {lab, packet, post};
}

test('a lost SMS receipt can be recovered without a second write', async t => {
  const {lab, packet, post} = await afterLostReceipt(t);
  const retry = await post('sms', packet);
  assert.equal(retry.status, 200);
  assert.deepEqual((await retry.json()).confirmations, ['sms']);
  assert.deepEqual(lab.outbox.sms, [packet.sms]);
  assert.equal(lab.events.filter(e => e.kind === 'write').length, 1);
});

test('a changed SMS after a lost receipt cannot claim the original delivery', async t => {
  const {lab, packet, post} = await afterLostReceipt(t);
  const changed = await post('sms', {...packet, sms: {text: 'Call back tomorrow.'}});
  assert.equal(changed.status, 409);
  assert.deepEqual(await changed.json(), {error: 'delivery payload conflict'});
  const retry = await post('sms', packet);
  assert.equal(retry.status, 200);
  assert.deepEqual((await retry.json()).confirmations, ['sms']);
  assert.deepEqual(lab.outbox.sms, [packet.sms]);
});
