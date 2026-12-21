'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {classify, sample} = require('./orders.cjs');
const order = (id='001', amount=25, customer='Alex', currency='USD') => [id,customer,currency,amount];
const run = list => classify(list.map((values,i) => ({line:i+2,values})));
const statuses = list => run(list).map(row => row.status);
test('example reconciles to original row numbers', () => {
  const result = run(sample);
  const lines = status => result.filter(r=>r.status===status).map(r=>r.line);
  assert.deepEqual(lines('Ready'), [2,6,7,9,12,13]);
  assert.deepEqual(lines('Review'), [3,5,8,11]);
  assert.deepEqual(lines('Duplicate'), [4,10]);
});
test('later copies point to the first source row', () => {
  const rows=run([order(),order(),order()]);
  assert.deepEqual(rows.map(r=>r.note),['First matching row','Matches row 2','Matches row 2']);
});
test('a later change holds every copy regardless of input order', () => {
  for (const other of [order('001',26),order('001',25,'Alex K'),order('001',25,'Alex','EUR')]) {
    for (const list of [[order(),order(),other],[other,order(),order()]])
      assert.deepEqual(statuses(list),['Review','Review','Review']);
  }
});
test('separate IDs survive even for the same customer and amount', () => {
  assert.deepEqual(statuses(['1','01','A','a'].map(id=>order(id))), Array(4).fill('Ready'));
});
test('blank IDs are never grouped or dropped', () => {
  assert.deepEqual(statuses(['',null,' '].map(id=>order(id))),Array(3).fill('Review'));
});
test('invalid details hold matching valid rows', () => {
  for (const item of [order(' 001'),order('001',25,''),order('001',25,'Alex','ABC'),order('001','25,00')])
    assert.deepEqual(statuses([order(),item]),['Review','Review']);
});
test('amounts are checked without guessing precision or locale', () => {
  assert.deepEqual(statuses([0,19.99,-1,1.001,'1,300',null,Infinity].map((x,i)=>order(String(i),x))),
    ['Ready','Ready','Review','Review','Review','Review','Review']);
});
test('no mutation, including whitespace and literal text', () => {
  const input=[order('__proto__',20,'=1+1'),order(' 01')];
  const copy=structuredClone(input);
  assert.deepEqual(run(input).map(r=>r.values),copy);
  assert.deepEqual(input,copy);
});
test('5,000 rows reconcile with no lost or extra copies', () => {
  const input=Array.from({length:5000},(_,i)=>order(String(i%2500)));
  const output=run(input);
  assert.equal(output.length,5000);
  assert.equal(output.filter(r=>r.status==='Ready').length,2500);
  assert.equal(output.filter(r=>r.status==='Duplicate').length,2500);
});
const {review, suggest, letter}=require('./orders.cjs');
test('Turkish and English aliases are independent of order',()=>{
  assert.deepEqual(suggest(['TOPLAM TUTAR','Order No.','MÜŞTERİ ADI','CCY']),[1,2,3,0]);
  assert.deepEqual(suggest(['Order ID','Customer','Currency','Amount']),[0,1,2,3]);
});
test('ambiguous fields require a manual choice',()=>{
  assert.deepEqual(suggest(['Total','Amount','Ref','Client','Client','CCY']),[-1,-1,5,-1]);
  assert.equal(letter(39),'AN');
});
test('reject missing, out-of-bounds and reused columns',()=>{
  for(const a of [[0,1,2],[0,1,1,2],[0,-1,1,2],[0,1,2,4],[0,1,2,1.5]])
    assert.throws(()=>review({labels:['a','b','c','d'],rows:[]},a));
});
test('a discrepancy outside the mapping holds every matching ID',()=>{
  const labels=['Client','Qty','Ref','Amount','Currency'];
  const rows=[1,1,2].map((qty,i)=>({line:i+3,values:['Bee',qty,'004',45,'EUR']}));
  const output=review({labels,rows},[2,0,4,3]);
  assert.ok(output.every(r=>r.status==='Review' && r.note.includes('B · Qty')));
  assert.deepEqual(output.map(r=>r.original),rows.map(r=>r.values));
});
test('text and numeric versions of the same key require review',()=>{
  assert.deepEqual(statuses([order(13),order('13'),order('013')]),['Review','Review','Ready']);
});
test('equal date values match but a different day holds the order',()=>{
  const labels=['ID','Name','Unit','Price','Day'];
  const rows=[1,1,2].map(day=>({line:day+1,values:[...order(),new Date(2026,2,day)]}));
  assert.equal(review({labels,rows:rows.slice(0,2)},[0,1,2,3])[1].status,'Duplicate');
  assert.ok(review({labels,rows},[0,1,2,3]).every(r=>r.status==='Review'));
});
