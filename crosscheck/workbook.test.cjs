'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('./exceljs-4.4.0.min.js');
const { reconcile, parseAmount } = require('./engine.js');
global.ExcelJS = ExcelJS;
const Files = require('./files.js');

function file(name, data) {
  const bytes = Buffer.from(data);
  return {name, size: bytes.length, arrayBuffer: async () => Uint8Array.from(bytes).buffer};
}
test('UTF-8 CSV preserves quoted separators, reference zeros and physical row offsets', async () => {
  const csv = await Files.load(file('invoice.csv', 'ID;Tutar;Note\r\n0017;1.204,90;"x;y"\r\n\r\n2;12,50;ok'));
  const {data} = csv.get(0);
  assert.equal(data.length, 2);
  assert.deepEqual(data[0].values, ['0017','1.204,90','x;y']);
  assert.equal(parseAmount(data[0].values[1], ','), 120490);
  assert.equal(data[1].row, 4);
});
test('misaligned CSV is rejected before matching', async () => {
  await assert.rejects(Files.load(file('bad.csv','ID,Amount\nA,2,34')), /column count/);
  await assert.rejects(Files.load(file('bad.csv','ID,Amount\nA,"2,34')), /Unclosed quote/);
});
test('XLSX keeps padded invoice numbers and identifies formula cells', async () => {
  const w = new ExcelJS.Workbook();
  const s = w.addWorksheet('Sales');
  s.addRow(['ID','Amount']); s.addRow([17,212]); s.getCell('A2').numFmt='00000';
  s.addRow(['B',{formula:'1+2',result:3}]);
  const input=await Files.load(file('Invoices.xlsx',await w.xlsx.writeBuffer()));
  const {data}=input.get(0);
  assert.equal(data[0].values[0],'00017');
  assert.ok(data[1].values[1].issue);
});
test('Excel export preserves every source row, including split payments and literal text', async () => {
  const row=(row,id,amount)=>({row,id,amount,original:amount,cents:parseAmount(amount)});
  const a=[row(2,'=5+5',100),row(3,'0012',70)];
  const b=[row(2,'=5+5',100),row(3,'0012',35),row(4,'0012',35)];
  const groups=reconcile(a,b).map(g=>({...g,label:g.left[0].id}));
  const sources=[a,b].map((data,i)=>({file:{name:i?'payments.csv':'invoices.csv'},sheet:{name:'List',headers:['ID','Amount'],data},id:0,amount:1,decimal:'.'}));
  const book=Files.makeReport({groups,sources,currency:'USD',tolerance:0,strict:false,totals:[17000,17000,0],labels:{match:'Matched',duplicate:'Repeated ID'},guide:{match:'OK',duplicate:'Check split'},demo:true});
  const output=new ExcelJS.Workbook();
  await output.xlsx.load(await book.xlsx.writeBuffer());
  assert.deepEqual(output.worksheets.map(s=>s.name),['Overview','Needs review','Matched','Source rows']);
  assert.equal(output.getWorksheet('Needs review').getCell('C2').value,'Repeated ID');
  assert.equal(output.getWorksheet('Needs review').getCell('H2').value,0);
  assert.equal(output.getWorksheet('Matched').getCell('B2').value,'=5+5');
  assert.equal(output.getWorksheet('Source rows').rowCount,6);
});
