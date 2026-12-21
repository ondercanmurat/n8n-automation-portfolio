'use strict';
const el = id => document.getElementById(id);
const cards = [...document.querySelectorAll('[data-kind]')];
const numbers = new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
let results, kind, base, data, applied, loading = false;
function render() {
  const search = el('search').value.trim().toLowerCase();
  const filtered = results.filter(r => (kind === 'All' || kind === r.status) &&
    r.values.slice(0,2).some(s => String(s??'').toLowerCase().includes(search)));
  for (const card of cards) {
    const k = card.dataset.kind;
    card.setAttribute('aria-pressed',String(k === kind));
    card.querySelector('strong').textContent = k === 'All' ? results.length : results.filter(r=>r.status===k).length;
  }
  const body = document.createDocumentFragment();
  for (const {line,values:[id,name,unit,amount],status,note} of filtered) {
    const tr = document.createElement('tr');
    const price = typeof amount==='number' && Math.round(amount*100)/100 === amount
      ? numbers.format(amount) : String(amount??'—');
    [line,id,name,(unit??'—')+' '+price,status,note].forEach((v,index)=>{
      const td = tr.insertCell();
      const field = index===4 ? td.appendChild(document.createElement('span')) : td;
      if (index===4) field.className='tag '+status;
      field.textContent = v === '' || v == null ? '—' : v;
    });
    body.append(tr);
  }
  el('records').replaceChildren(body);
  el('count').textContent = filtered.length ? filtered.length+' of '+results.length+' rows' : 'No matching rows';
  document.querySelector('.scroll').scrollTop = 0;
}
const selectors = headers.map((name,i)=>{
  const label=document.createElement('label');
  label.textContent=name;
  const select=document.createElement('select');
  select.id='column-'+i;
  select.setAttribute('aria-label',name);
  const example=document.createElement('small');
  label.append(select,example);
  el('columns').append(label);
  select.onchange=refresh;
  return select;
});
function selection(){return selectors.map(s=>Number(s.value));}
function refresh(){
  const mapping=selection();
  const current=applied && applied.every((v,i)=>v===mapping[i]);
  const first=data.rows[0];
  selectors.forEach((s,i)=>{
    const col=mapping[i], example=s.nextElementSibling;
    const invalid=col<0 || mapping.filter(x=>x===col).length>1;
    s.setAttribute('aria-invalid',String(invalid));
    const v=first.values[col];
    example.textContent=col<0?'Select a column':'Row '+first.line+'  ·  '+(v==null||v===''?'(empty)':String(v));
    example.title=example.textContent;
    s.disabled=loading;
  });
  let issue='';
  try {validateFields(data,mapping);} catch(e){issue=e.message;}
  const extras=data.labels.filter((_,i)=>!mapping.includes(i));
  const suggestions=suggest(data.labels);
  const changed=headers.filter((h,i)=>suggestions[i]>=0 && suggestions[i]!==mapping[i]);
  const message=extras.length?'Also checked and kept: '+extras.slice(0,3).join(', ')+(extras.length>3?' + '+(extras.length-3)+' more.':'.'):'All four columns are checked.';
  el('hint').textContent=issue || (current?message:changed.length?'Different from the header suggestions: '+changed.join(', ')+'. Check the values before applying.':'Check the sample values, then apply your selection. '+message);
  el('hint').className=issue || (!current && changed.length)?'warn':'';
  el('apply').className=current?'':'primary pending';
  el('apply').textContent=current?'✓ Mapping applied':'Apply mapping';
  el('apply').disabled=Boolean(loading||issue||current);
  el('export').disabled=Boolean(loading||!current);
  el('results').hidden=!current;
}
function guess(){
  const mapping=suggest(data.labels);
  selectors.forEach((s,i)=>s.value=String(mapping[i]));
  refresh();
}
function apply(){
  const mapping=selection();
  validateFields(data,mapping);
  results=review(data,mapping);
  applied=mapping;
  kind='All';
  el('search').value='';
  render();
  refresh();
}
function show(book,label,filename){
  data=readSource(book);
  applied=null;
  base=filename;
  el('source').textContent=label+'  /  '+data.labels.length+' columns  /  '+data.rows.length.toLocaleString('en-US')+' rows';
  el('file').textContent=label;
  el('error').textContent='';
  el('mapping').hidden=false;
  selectors.forEach(s=>{
    s.replaceChildren(new Option('Choose column…','-1'));
    data.labels.forEach((name,i)=>s.add(new Option(letter(i)+'  ·  '+name,String(i))));
  });
  guess();
}
function demo(){show(makeBook(),'Sample orders · Fictional data','sample-orders');apply();}
el('guess').onclick=guess;
el('apply').onclick=apply;
for (const card of cards) card.onclick=()=>{kind=card.dataset.kind;render();};
el('search').oninput=render;
el('reset').onclick=demo;
el('open').onclick=()=>el('upload').click();
async function busy(work) {
  loading=true;
  const controls=['open','export','reset','before','apply','guess',...selectors.map(s=>s.id)];
  controls.forEach(id=>el(id).disabled=true);
  try {await work();} catch(e) {el('error').textContent=e.message;}
  finally {loading=false; controls.forEach(id=>el(id).disabled=false); if(data) refresh(); else el('export').disabled=true;}
}
el('upload').onchange=()=>busy(async()=>{
  const file=el('upload').files[0];
  if (!file) return;
  el('upload').value='';
  try {
    if (!/\.xlsx$/i.test(file.name)|| file.size>2000000) throw Error('Choose an .xlsx file up to 2 MB.');
    const book=new ExcelJS.Workbook();
    try {await book.xlsx.load(await file.arrayBuffer());} catch {throw Error('Cannot read this workbook. Check the format and encryption.');}
    show(book,file.name,file.name.slice(0,-5));
  } catch(e) {
    data=applied=results=null;
    el('mapping').hidden=el('results').hidden=true;
    el('error').textContent='File not loaded. '+e.message+' Open a valid file or reload the example.';
  }
});
function save(book,filename) {
  return busy(async()=>{
    const data=await book.xlsx.writeBuffer();
    const url=URL.createObjectURL(new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const a=document.createElement('a');
    a.href=url;
    a.download=filename;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  });
}
el('export').onclick=()=>save(makeBook(results,data.labels,applied),base+'-reviewed.xlsx');
el('before').onclick=()=>save(makeBook(),'sample-orders.xlsx');
demo();
