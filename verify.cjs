'use strict';
// Run only with the supplied, trusted workflow. This tests its two Code nodes
// and compares their output with the reports from n8n. No dependencies.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const read = file => readFileSync(join(__dirname, file), 'utf8').replace(/^\uFEFF/, '');
const flow = JSON.parse(read('event-registrations.json'));
function execute(name, input) {
  const node = flow.nodes.find(n => n.name === name);
  assert.equal(node.type, 'n8n-nodes-base.code');
  const code = '(function(){\n' + node.parameters.jsCode + '\n})()';
  const result = runInNewContext(code, {$input:{first:()=>({json:structuredClone(input)})}}, {timeout:2000});
  return JSON.parse(JSON.stringify(result)).map(i => i.json);
}
const batch = execute('Registration batch')[0];
const check = input => execute('Check each registration', input);
const by = (rows, status) => rows.filter(row => row.status === status);
const counts = rows => ['NEW','DUPLICATE','REVIEW'].map(label => by(rows,label).length);
const first = check(batch);
assert.deepEqual(counts(first), [5,4,3]);
assert.deepEqual(by(first,'NEW').map(r=>r.ref), ['F-101','F-103','F-106','F-107','F-110']);
assert.equal(first[1].matched_ref,'F-101');
assert.equal(first[3].matched_ref,'CRM-91');
assert.equal(first[4].reason,'MISSING_EMAIL');
assert.equal(first[8].reason,'INVALID_EMAIL');
assert.equal(first[10].reason,'UNKNOWN_SESSION');
assert.equal(first[0].email, first[2].email);
assert.notEqual(first[0].session, first[2].session);
console.log('PASS  First pass, alternate event, corrected form, existing match');
const saved = [...batch.existing, ...by(first,'NEW')];
const replay = check({...batch, existing:saved});
assert.deepEqual(counts(replay),[0,9,3]);
assert.deepEqual(by(first,'REVIEW'),by(replay,'REVIEW'));
assert.deepEqual(check(batch),first);
console.log('PASS  Refreshed snapshot and unchanged snapshot');
const testRow = (changes={})=>check({...batch, incoming:[{...batch.existing[0],ref:'TRY',...changes}]})[0];
assert.equal(testRow({name:'Someone Else'}).reason,'NAME_CONFLICT');
assert.equal(testRow({name:'    '}).reason,'MISSING_NAME');
assert.equal(testRow({name:' ALEX  HUANG ',email:' ALEX@example.org '}).status,'DUPLICATE');
assert.equal(testRow({email:'alex+work@example.org'}).status,'NEW');
assert.equal(testRow({email:'a.lex@example.org'}).status,'NEW');
const unsafe = testRow({name:' =1+1'});
assert.equal(unsafe.reason,'UNSAFE_FIELD');
assert.equal(unsafe.name,"'=1+1");
assert.throws(()=>testRow({ref:''}), /needs a reference/);
assert.throws(()=>check({...batch,existing:batch.existing.concat(batch.existing)}),/snapshot/);
assert.throws(()=>check({...batch,sessions:[]}),/session IDs/);
assert.deepEqual(check({...batch,incoming:[]}),[]);
console.log('PASS  Conflicts, case, whitespace, aliases, invalid input, empty batch and spreadsheet prefix');
// These fixture fields contain no embedded commas, quotes or line breaks.
for(const [file,rows,status] of [
  ['ready',first,'NEW'],['duplicates',first,'DUPLICATE'],
  ['review',first,'REVIEW'],['replay-duplicates',replay,'DUPLICATE']
]) {
  const response = by(rows,status);
  const keys = Object.keys(response[0]);
  const matrix = [keys,...response.map(r=>keys.map(k=>r[k]))];
  assert.equal(matrix.some(row=>row.some(v=>/[",\r\n]/.test(v))),false);
  assert.equal(read(file+'.csv').trimEnd().replace(/\r\n/g,'\n'),
    matrix.map(row=>row.join(',')).join('\n'));
}
const preview = read('index.html').match(/^const data=(.+);$/m);
assert.deepEqual(JSON.parse(preview[1]), [first,replay]);
console.log('PASS  Four report files and both displayed runs match the workflow');
