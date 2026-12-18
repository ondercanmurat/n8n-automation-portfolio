'use strict';
// Run only on the supplied, trusted demo. Executes its Code nodes, never its Gmail trigger.
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const {runInNewContext} = require('node:vm');
const read = file => readFileSync(join(__dirname,file));
const wf = JSON.parse(read('invoice-intake.json'));
const viewer = read('invoice-demo.html').toString('utf8').split(/\r?\n/);
function embedded(key) {
  const prefix = 'const '+key+'=';
  return JSON.parse(viewer.find(line=>line.startsWith(prefix)).slice(prefix.length,-1));
}
const node = n=>wf.nodes.find(x=>x.name===n);
const clone = obj=>JSON.parse(JSON.stringify(obj));
function code(n,inputs,origins,extraRegister) {
  let js = node(n).parameters.jsCode;
  if(extraRegister)js=js.replace('return classify(docs);','return classify(docs, REGISTER.concat(added));');
  const env={
    added:extraRegister, $input:{all:()=>clone(inputs)},
    $:name=>{assert.equal(name,'Split PDF attachments');return {all:()=>clone(origins)}}
  };
  return clone(runInNewContext('(function(){\n'+js+'\n})()',env,{timeout:2500}));
}
assert.equal(wf.active,false);
assert.equal(node('Optional Gmail inbox').disabled,true);
assert.equal(node('Optional Gmail inbox').parameters.options.downloadAttachments,true);
assert.equal(wf.nodes.some(n=>n.credentials),false);
assert.equal(node('Extract PDF text').onError,'continueRegularOutput');
const mails=code('Sample inbox',[{json:{}}]);
const split=items=>code('Split PDF attachments',items);
const files=split(mails);
assert.equal(mails.length,10);
assert.equal(files.length,11);
assert.equal(files[5].json.source.message,files[6].json.source.message);
assert.notEqual(files[5].json.source.attachment,files[6].json.source.attachment);
assert.equal(files[0].binary.data.data,files[4].binary.data.data);
assert.ok(!files.some(f=>f.json.source.file==='logo.png'));
assert.deepEqual(split([{json:{id:'no-file'}}]),[]);
assert.equal(split([{json:{id:'mail'},binary:{foo:{fileName:'INVOICE.PDF',mimeType:'application/octet-stream'}}}]).length,1);
console.log('PASS 10 messages, 11 attachments, logo skipped, multiple files and empty mail');
// n8n performs PDF extraction. Replay the text captured from the real Extract PDF text node.
const docs=embedded('docs'), [normal,replayed]=embedded('results');
assert.deepEqual(files.map(f=>f.json.source),docs.map(d=>d.source));
const pdfs=embedded('attachments');
for(const f of files.slice(0,10)){
  const b=f.binary.data;
  assert.equal(b.data,pdfs[b.fileName==='resent.pdf'?'blue-1048.pdf':b.fileName]);
  assert.equal(Buffer.from(b.data,'base64').subarray(0,5).toString(),'%PDF-');
}
const decide=(batch,extra)=>code('Validate and match',
  batch.map((d,i)=>({json:d.error?{error:'Read failed'}:{text:d.text},pairedItem:{item:i}})),
  batch.map(d=>({json:{source:d.source}})),extra).map(r=>r.json);
// One email, two PDFs. Equal counts alone cannot prove the audit trail.
const attachments=docs.slice(5,7);
const originRows=attachments.map(({source})=>({json:{source}}));
const linked=(a,b)=>code('Validate and match',[
  {json:{text:attachments[1].text},pairedItem:a},
  {json:{text:attachments[0].text},pairedItem:b}
],originRows);
for(const [first,second] of [[1,0],[{item:1,input:0},[{item:0}]]]){
  const swapped=linked(first,second);
  assert.deepEqual(swapped.map(({json:r})=>[r.Invoice,r.File,r.Part,r.Reason]),[
    ['BR-219','cairn-219-revised.pdf','attachment_1','REGISTER_CONFLICT'],
    ['BR-220','cairn-220.pdf','attachment_0','IN_REGISTER']
  ]);
  assert.deepEqual(swapped.map(r=>r.pairedItem.item),[0,1]);
}
for(const [scenario,first,second] of [
  ['reused source',{item:0},{item:0}],
  ['missing source',undefined,0],
  ['multiple sources',[{item:1},{item:0}],0],
  ['empty link',[],0],
  ['out of range',{item:2},0],
  ['wrong input',{item:1,input:1},0],
  ['non-integer index',{item:'1'},0]
]){
  assert.throws(()=>linked(first,second),/Cannot trace a PDF/,scenario);
}
assert.equal(code('Validate and match',[{json:{text:attachments[0].text}}],
  [originRows[0]])[0].json.File,'cairn-220.pdf');
console.log('PASS Attachment links survive reordering and reject ambiguous or repeated sources');

const rows=decide(docs);
assert.deepEqual(rows,normal);
assert.deepEqual(rows.map(r=>r.Reason),[
  'VALIDATED','VALIDATED','VALIDATED','VALIDATED','SAME_BATCH','IN_REGISTER',
  'REGISTER_CONFLICT','TOTAL_MISMATCH','AMBIGUOUS_DATE','NO_TEXT_OCR_NEEDED','PDF_READ_ERROR'
]);
assert.deepEqual(rows.slice(0,4).map(r=>[r.Currency,r.Total]),
  [['USD',1284],['GBP',450],['EUR',2380],['TRY',14940.60]]);
assert.equal(rows[0].Invoice,rows[2].Invoice);
assert.notEqual(rows[0].Vendor,rows[2].Vendor);
assert.equal(rows[4].Match,'PDF-01');
assert.equal(rows[5].Match,'AP-020');
assert.equal(rows[6].Match,'AP-019');
assert.equal(rows[8].DateISO,'');
assert.equal(rows[10].File,'unreadable.pdf');
console.log('PASS Three languages, four currencies, source attribution and five review reasons');
const ready=rows.filter(r=>r.Status==='READY');
const added=ready.map(r=>({id:r.Ref,vendor:r.Vendor,number:r.Invoice,date:r.DateISO,
  currency:r.Currency,net:Math.round(100*r.Net),tax:Math.round(100*r.Tax),total:Math.round(100*r.Total)}));
const rerun=decide(docs,added);
assert.deepEqual(rerun,replayed);
const counts=rs=>['READY','DUPLICATE','REVIEW'].map(s=>rs.filter(r=>r.Status===s).length);
assert.deepEqual(counts(rows),[4,2,5]);
assert.deepEqual(counts(rerun),[0,6,5]);
assert.deepEqual(decide(docs),rows);
assert.throws(()=>decide(docs,[...added,added[0]]),/prior register/);
console.log('PASS Updated register gives 0 / 6 / 5. Restoring the fixture gives 4 / 2 / 5');
function change(from,to) {
  assert.ok(docs[0].text.includes(from),from);
  return {...docs[0],text:docs[0].text.replace(from,to)};
}
function expect(from,to,reason) {
  const r=decide([change(from,to)])[0];
  assert.equal(r.Status,'REVIEW'); assert.equal(r.Reason,reason);
}
expect('Blue Fern Print Co','Unknown Co','UNVERIFIED_SUPPLIER');
expect('11/24/2026','2026-02-29','INVALID_DATE');
expect('1,284.00 USD','1,284.00 EUR','CURRENCY_CONFLICT');
expect('Tax: 84.00','Tax: 84.00\nTax: 84.00','MULTIPLE_FIELDS');
expect('Subtotal: 1,200.00','Subtotal: 1,200','INVALID_AMOUNT');
expect('Subtotal: 1,200.00','Subtotal: -1200.00','INVALID_AMOUNT');
expect('Tax: 84.00','', 'MISSING_AMOUNT');
expect('Currency: USD','Currency: JPY','UNSUPPORTED_CURRENCY');
const withBadName=decide([{...docs[0],source:{...docs[0].source,file:'=1+1.pdf'}}])[0];
assert.equal(withBadName.File,"'=1+1.pdf");
const changed=change('11/24/2026','2026-11-25');
for(const batch of [[docs[0],changed],[changed,docs[0]]]){
  assert.deepEqual(decide(batch).map(r=>r.Reason),['BATCH_CONFLICT','BATCH_CONFLICT']);
}
const cents={...docs[0],text:docs[0].text.replace('Subtotal: 1,200.00','Subtotal: 0.10').replace('Tax: 84.00','Tax: 0.20').replace('1,284.00 USD','0.30 USD')};
assert.equal(decide([cents])[0].Status,'READY');
assert.deepEqual(Buffer.from(embedded('reports')[0],'base64'),read('invoice-audit.xlsx'));
console.log('PASS Date, amount, label, identity, currency, register conflict and Excel file checks');

