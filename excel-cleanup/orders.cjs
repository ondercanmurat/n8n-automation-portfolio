'use strict';

// One row per complete order, never one row per item.
const headers = ['Order ID', 'Customer', 'Currency', 'Amount'];
const sample = [
  ['00481','Maya Chen','USD',145],
  ['00482','Leon Ross','USD',240],
  ['00481','Maya Chen','USD',145],
  ['00482','Leon Ross','USD',280],
  ['00483','Ines Park','EUR',89.5],
  ['00484','Nora Hall','GBP',320],
  ['','Leo Jain','EUR',72],
  ['00485','Nora Hall','GBP',320],
  ['00483','Ines Park','EUR',89.5],
  ['00486','Ada Grey','USD','125,50'],
  ['00487','Remy Lane','USD',98],
  ['00488','Owen Lin','EUR',212]
];

const aliases = [
  ['order id','order no','order number','order #','sipariş no','sipariş numarası','sipariş kodu'],
  ['customer','customer name','client','buyer','müşteri','müşteri adı','alıcı'],
  ['currency','ccy','currency code','para birimi','döviz'],
  ['amount','total','order total','total amount','tutar','toplam','toplam tutar']
];
function suggest(labels) {
  const normalize = s=>s.trim().toLowerCase().replace(/ı/g,'i').replace(/\u0307/g,'').replace(/[_-]+/g,' ').replace(/\s+/g,' ').replace(/\.$/,'');
  const names = labels.map(normalize);
  return aliases.map(group => {
    const keys=group.map(normalize);
    const hits = names.map((s,i)=>keys.includes(s)?i:-1).filter(i=>i>=0);
    return hits.length===1 ? hits[0] : -1;
  });
}
function letter(i) {
  return (i>=26 ? 'A' : '') + String.fromCharCode(65+i%26);
}
function validateChoice(labels, mapping) {
  if (mapping.length!==4 || mapping.some(i=>!Number.isInteger(i)||i<0||i>=labels.length))
    throw Error('Select a source column for each field.');
  if (new Set(mapping).size!==4) throw Error('Choose four different columns. A column cannot be used twice.');
}
function review(data, mapping) {
  validateChoice(data.labels, mapping);
  const records=data.rows.map(({line,values})=>({
    line, original:values, values:mapping.map(i=>values[i])
  }));
  return classify(records,data.labels,mapping);
}

function classify(records, labels=headers, mapping=[0,1,2,3]) {
  const groups = new Map();
  const rows = records.map(({line, values, original=values}) => {
    const [id, customer, currency, amount] = values;
    const row = {line, values, original, status:'Review'};
    const numeric = Number.isSafeInteger(id) && id>=0 && id<1e15;
    if (!numeric && (typeof id !== 'string' || !id.trim())) {
      row.note = 'Check order ID';
      return row;
    }
    const key = String(id).trim();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
    if (!numeric && id !== key) row.note = 'Check spaces around ID';
    else if (typeof customer !== 'string' || !customer.trim()) row.note = 'Check customer name';
    else if (!['USD','EUR','GBP','TRY'].includes(currency)) row.note = 'Check currency';
    else if (!Number.isFinite(amount) || amount < 0 || amount > 999999999.99 ||
             Math.round(amount * 100) / 100 !== amount) row.note = 'Check numeric amount';
    return row;
  });
  for (const group of groups.values()) {
    const first = group[0];
    const differences = [];
    for (const [i,label] of labels.entries()) {
      const a=first.original[i];
      if (group.some(r => {
        const b=r.original[i];
        return a instanceof Date && b instanceof Date ? a.getTime()!==b.getTime() : a!==b;
      })) {
        const field=mapping.indexOf(i);
        differences.push(field<0 ? letter(i)+' · '+label.slice(0,40) : headers[field]);
      }
    }
    if (group.some(r => r.note) || differences.length) {
      for (const row of group) {
        row.note ||= differences.length ? 'Mismatch in ' + differences.join(', ') : 'Check related row';
      }
      continue;
    }
    first.status = 'Ready';
    first.note = group.length === 1 ? 'Unique order' : 'First matching row';
    for (const row of group.slice(1)) {
      row.status = 'Duplicate';
      row.note = 'Matches row ' + first.line;
    }
  }
  return rows;
}

if (typeof module !== 'undefined') module.exports = {classify, headers, sample, review, suggest, validateChoice, letter};
