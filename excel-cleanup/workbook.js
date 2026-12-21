'use strict';
const exampleHeaders = ['Client','Market','Order No.','Total','CCY','Channel'];
const example = sample.map(([id,customer,unit,amount])=>
  [customer,unit==='USD'?'US':unit==='GBP'?'UK':'EU',id,amount,unit,id==='00483'?'Retail':'Online']);

function readSource(book) {
  const [sheet] = book.worksheets;
  if (!sheet || book.worksheets.length !== 1 || sheet.state !== 'visible' ||
      sheet.columnCount < 4 || sheet.columnCount > 40 || sheet.rowCount > 5001 ||
      sheet.hasMerges || sheet.columns.some(c => c.hidden)) {
    throw Error('Use one visible sheet with 4–40 visible columns, no merges and up to 5,000 orders.');
  }
  const labels=Array.from({length:sheet.columnCount},(_,i)=>{
    const value=sheet.getRow(1).getCell(i+1).value;
    if (typeof value!=='string' || !value.trim()) throw Error('Add a text header in '+letter(i)+'1.');
    return value;
  });
  const rows=[], formatted=new Set();
  sheet.eachRow((row,line)=>{
    if(row.hidden) throw Error('Unhide row '+line+' before importing.');
    if(line===1) return;
    const values=labels.map((_,i)=>{
      const cell=row.getCell(i+1), v=cell.value;
      if(v!==null && !(v instanceof Date && Number.isFinite(v.getTime())) && !['number','string','boolean'].includes(typeof v))
        throw Error('Check '+cell.address+'. Use plain values. Paste formulas as values.');
      if(typeof v==='number' && !['General','0'].includes(cell.numFmt||'General')) formatted.add(i);
      return v;
    });
    if(values.some(v=>v!==null && v!=='')) rows.push({line,values});
  });
  if(!rows.length) throw Error('Include at least one order below the header.');
  return {labels,rows,formatted};
}

function validateFields(data,mapping) {
  validateChoice(data.labels,mapping);
  if(data.formatted.has(mapping[0])) throw Error('Convert formatted order IDs to text to preserve leading zeros.');
  const checks=[
    v=>typeof v==='string' && v.trim() || Number.isSafeInteger(v) && v>=0 && v<1e15,
    v=>typeof v==='string' && v.trim(),
    v=>['USD','EUR','GBP','TRY'].includes(v),
    v=>Number.isFinite(v)
  ];
  checks.forEach((ok,i)=>{
    if(!data.rows.some(r=>ok(r.values[mapping[i]]))) throw Error('Check '+headers[i]+'. No compatible values found in column '+letter(mapping[i])+'.');
  });
}

function addSheet(book, name, labels, records, color, mapping) {
  const sheet = book.addWorksheet(name, {views:[{state:'frozen', ySplit:1, showGridLines:false}],
    properties:{tabColor:{argb:color}}});
  const widths = [22,32,17,19];
  sheet.columns = labels.map((header,i) => ({header, width:Math.max(Math.min(header.length+6,48),widths[mapping.indexOf(i)] || (header.endsWith('Reason') && i===labels.length-1 ? 52 : 21))}));
  for (const values of records) sheet.addRow(values);
  sheet.autoFilter = {from:{row:1,column:1},to:{row:records.length+1,column:labels.length}};
  sheet.eachRow((row, line) => {
    row.height = line === 1 ? 30 : 23;
    row.eachCell({includeEmpty:true},(cell,i) => {
      cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:line===1?color:line%2?'FFF1F6F5':'FFFFFFFF'}};
      cell.font = {name:'Calibri',size:11,bold:line===1,color:{argb:line===1?'FFFFFFFF':'FF153937'}};
      cell.alignment = {vertical:'middle', horizontal:i===mapping[3]+1?'right':'left',indent:1};
      if (cell.value instanceof Date) cell.numFmt='yyyy-mm-dd hh:mm:ss';
      if (line>1 && i===mapping[3]+1 && typeof cell.value==='number' && Math.round(cell.value*100)/100===cell.value) cell.numFmt = '#,##0.00';
      if (line>1 && i===mapping[0]+1 && typeof cell.value==='string') cell.numFmt = '@';
    });
  });
}

function makeBook(results,labels,mapping) {
  const book = new ExcelJS.Workbook();
  if (!results) addSheet(book,'Orders',exampleHeaders,example,'FF163D38',suggest(exampleHeaders));
  else {
    const columns=labels.slice();
    for(const title of ['Source row','Reason']) {
      let name=title;
      while(columns.some(c=>c.trim().toLowerCase()===name.toLowerCase())) name='Audit '+name;
      columns.push(name);
    }
    for (const [status,color] of [['Ready','FF006650'],['Review','FF934608'],['Duplicate','FF425677']]) {
      const records = results.filter(r=>r.status===status).map(r=>[...r.original,r.line,r.note]);
      addSheet(book,status,columns,records,color,mapping);
    }
  }
  return book;
}
