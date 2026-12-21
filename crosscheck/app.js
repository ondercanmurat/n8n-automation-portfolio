'use strict';
(()=>{
const $=id=>document.getElementById(id);
const icons={
  lock:'M6 10h12v10H6z M8 10V7a4 4 0 0 1 8 0v3 M12 14v2',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M9.5 9a2.5 2.5 0 1 1 4 2c-1 .6-1.5 1-1.5 2 M12 16v.1',
  upload:'M4 15v5h16v-5 M12 16V3 M7 8l5-5 5 5',download:'M4 15v5h16v-5 M12 3v12 M7 10l5 5 5-5',
  sheet:'M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h8 M12 12v6', swap:'M4 8h16l-4-4 M20 16H4l4 4',
  switch:'M4 8h16l-4-4 M20 16H4l4 4',sliders:'M3 7h6m4 0h8 M3 17h10m4 0h4 M9 5h4v4H9z M13 15h4v4h-4z',
  down:'M6 9l6 6 6-6',arrow:'M4 12h16 M15 7l5 5-5 5',search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0 M15 15l6 6',
  prev:'M15 6l-6 6 6 6',next:'M9 6l6 6-6 6',close:'M6 6l12 12 M6 18L18 6',bank:'M3 9l9-6 9 6H3 M6 12v5m6-5v5m6-5v5 M3 20h18'
};
function glyph(i){return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i]+'"/></svg>'}
function el(tag,txt,cls){const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n}
function icon(i,cls){const e=el('i',null,cls);e.innerHTML=glyph(i);return e}
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=glyph(i.dataset.icon));
const labels={match:'Matched',mismatch:'Amount differs',duplicate:'Repeated ID',left_only:'Invoice only',right_only:'Payment only',missing_id:'Missing ID',invalid_amount:'Invalid amount'};
const guide={match:'One invoice and one payment agree within the selected tolerance.',mismatch:'Check the payment amount, fees and any outstanding balance.',duplicate:'Multiple rows share this ID. Check for instalments or duplicates before deciding.',left_only:'No payment has this reference. Check timing and the payment file.',right_only:'No invoice has this reference. Check the invoice file and spelling.',missing_id:'This row has no reference. It was kept separate from all other rows.',invalid_amount:'Check the amount format, precision and selected decimal separator.'};
const titles=['Invoices','Payments'], slots=[$('left'),$('right')];
let demo=true,sources=[null,null],results=null,tab='all',page=0,working=false,visibleRows=[];
const size=12;
let savedPair=null;
function nextPair(){
  if(working||demo||!results)return;
  savedPair=sources.map(s=>({name:s.sheet.name,headers:JSON.stringify(s.sheet.headers),id:s.id,amount:s.amount,decimal:s.decimal}));
  sources=[null,null];settings(false);update();setError();
  $('emptyHint').textContent='Choose two new files. Matching headers will reuse your column choices for this session.';
}
$('again').onclick=nextPair;
const fmt=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
function money(c){return c==null?'—':(c<0?'−':'')+fmt.format(Math.abs(c)/100)}
function status(s){return el('span',labels[s],'status '+s)}
function setError(msg=''){$('warning').textContent=msg;$('warning').hidden=!msg}
function showHelp(title,content){$('modalTitle').textContent=title;$('body').replaceChildren(content);$('modal').showModal()}
$('help').onclick=()=>showHelp('How it works',$('guide').content.cloneNode(true));
$('close').onclick=()=>$('modal').close();
$('modal').onclick=e=>{if(e.target===$('modal')&&e.offsetX<0)$('modal').close()};
function settings(open){$('settings').setAttribute('aria-expanded',String(open));$('options').hidden=!open}
$('settings').onclick=()=>settings($('options').hidden);
for(const k of Object.keys(labels))$('filter').add(new Option(labels[k],k));
function normalize(v){return String(v).replace(/İ/g,'i').replace(/ı/g,'i').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'')}
const idNames=['invoiceid','invoicenumber','invoiceno','invoiceref','invoice','faturano','faturanumarasi','belgeno','reference','referenceid','ref','orderid','orderno','siparisno','id','code','key','referans','referansno','documentno','paymentid','transactionid'];
const amtNames=['invoiceamount','paymentamount','amountpaid','paidamount','invoicetotal','netamount','amount','paid','balance','total','tutar','odenen','odenentutar','faturatutari','toplam','toplamtutar','net','debit','credit','value'];
function guess(headers,names){
  const keys=headers.map(normalize);
  for(const name of names){const p=keys.indexOf(name);if(p>=0)return p}return -1;
}
function chooseSheet(s,no){
  s.index=no;s.reused=false;s.sheet=null;s.error='';
  try{
    const sheet=s.file.get(no);s.sheet=sheet;
    s.id=guess(sheet.headers,idNames);s.amount=guess(sheet.headers,amtNames);
    s.decimal=sheet.data.slice(0,80).some(r=>typeof r.values[s.amount]==='string'&&/,\d{1,2}\s*(€|£|\$|₺|TL|TRY|USD|EUR|GBP)?\)?$/i.test(r.values[s.amount]))?',':'.';
  }catch(e){s.error=e.message}
}
function tableSource(file,previous){
  const s={file,index:0};chooseSheet(s,previous?Math.max(0,file.sheets.indexOf(previous.name)):0);
  if(previous&&s.sheet&&JSON.stringify(s.sheet.headers)===previous.headers){
    s.id=previous.id;s.amount=previous.amount;s.decimal=previous.decimal;s.reused=true;
  }
  return s;
}
function sample(i){
  const refs=['INV-1048','INV-1049','INV-1050','INV-1051','INV-1052','INV-1053','INV-1054','INV-1055','INV-1056','INV-1057','INV-1058'];
  const a=[1250,840,260,189.50,425,745,1750,312,980,620,220];
  const rows=[i?['Reference','Amount paid']:['Invoice ID','Invoice total']];
  refs.forEach((id,j)=>{
    if(i&&j===3)return;
    if(i&&j===2){rows.push([id,130],[id,130]);return}
    rows.push([id,i&&j===1?800:a[j]]);
  });
  if(i)rows.push(['INV-1059',85]);
  return tableSource({name:i?'Payments.xlsx':'Invoices.xlsx',sheets:[titles[i]],get:()=>Files.grid(titles[i],rows)});
}
function selectField(parent,id,title,opts,value,change){
  const label=el('label',title),pick=el('select');pick.id=id;label.append(pick);parent.append(label);
  for(const [v,t] of opts)pick.add(new Option(t,v));
  pick.value=String(value);pick.onchange=()=>{change(pick.value);invalidate()};return pick;
}
function slot(i){
  const holder=slots[i],s=sources[i],box=el('div',null,'line'),info=el('div',null,'info'),content=el('div');
  const file=el('input');file.type='file';file.id='file'+i;file.hidden=true;file.accept='.csv,.xlsx';file.onchange=()=>load(i,file.files[0]);
  const name=el('b',s?s.file.name:'Drop a file or browse');name.title=name.textContent;
  info.append(icon(i?'bank':'sheet','tile'),content);
  const amount=s?.sheet?.data.length;
  content.append(el('small',titles[i]),name,el('p',s?(amount?amount.toLocaleString('en-US')+' rows · '+s.sheet.name+(s.reused?' · Rules reused':''):'Select a valid sheet'):'XLSX or CSV · up to 5 MB'));
  const btn=el('button',s?'Replace':'Browse');btn.setAttribute('aria-label',btn.textContent+' '+titles[i].toLowerCase());btn.onclick=()=>file.click();
  box.append(info,btn,file);holder.replaceChildren(box);
  const map=$('map'+i);map.replaceChildren();
  if(!s){map.append(el('p','Choose a file for '+titles[i].toLowerCase()+'.','note'));return}
  const fields=el('div',null,'fields');map.append(fields);
  const sheets=selectField(fields,'sheet'+i,titles[i]+' sheet',s.file.sheets.map((n,j)=>[j,n]),s.index,v=>{chooseSheet(s,+v);slot(i);setError(s.error)});
  sheets.disabled=s.file.sheets.length===1;
  if(!s.sheet){map.append(el('p',s.error,'note'));return}
  selectField(fields,'decimal'+i,'Amount format',[['.','1,234.56'],[',','1.234,56']],s.decimal,v=>s.decimal=v);
  const choices=[[-1,'Select column…'],...s.sheet.headers.map((h,k)=>[k,(k+1)+' · '+h.slice(0,70)])];
  selectField(fields,'id'+i,'Reference column',choices,s.id,v=>s.id=+v);
  selectField(fields,'amt'+i,'Amount column',choices,s.amount,v=>s.amount=+v);
  const peek=el('p','','note');peek.id='peek'+i;map.append(peek);
}
function peek(i){
  const s=sources[i];if(!s?.sheet)return;
  const r=s.sheet.data[0].values;
  const display=v=>v?.issue?'Unsupported cell':String(v??'—').slice(0,50);
  const parsed=ReconEngine.parseAmount(r[s.amount],s.decimal);
  $('peek'+i).textContent='First row · '+display(r[s.id])+' / '+display(r[s.amount])+' → '+(parsed===null?'Check amount':money(parsed));
}
function invalidate(){
  results=null;$('again').hidden=true;$('output').hidden=true;$('export').disabled=true;$('empty').hidden=false;
  $('ruleText').textContent='';$('run').hidden=!sources.every(s=>s?.sheet);
  $('emptyTitle').textContent=$('run').hidden?'Add two files to begin':'Check your columns';
  $('emptyHint').textContent=$('run').hidden?'Your files stay in this browser. Choose one file on each side.':'Confirm the references and amounts, then select Compare files.';
  $('announcement').textContent=$('emptyTitle').textContent;
  [0,1].forEach(peek);
}
function update(){
  $('mode').hidden=!demo;$('reset').innerHTML=glyph(demo?'upload':'swap')+(demo?'Use my files':'Load example');
  $('reset').title=demo?'Start with two empty slots':'Clear the current inputs and restore sample data';
  [0,1].forEach(slot);invalidate();
}
function reset(isDemo){
  savedPair=null;demo=isDemo;sources=demo?[sample(0),sample(1)]:[null,null];
  $('currency').value='USD';$('tol').value='0.00';$('strict').checked=false;
  setError();settings(false);update();if(demo)run();
}
$('reset').onclick=()=>{if(!working)reset(!demo)};
for(const id of ['currency','strict','tol'])$(id).addEventListener(id==='tol'?'input':'change',invalidate);
async function busy(work){
  if(working)return;
  working=true;setError();$('reset').disabled=true;$('export').disabled=true;$('run').disabled=true;
  document.querySelector('.panel').inert=true;$('announcement').textContent='Working…';
  const old=$('export').innerHTML;$('export').textContent='Working…';
  try{await work()}catch(e){setError(e.message||'Could not complete that operation.');}
  finally{working=false;document.querySelector('.panel').inert=false;$('reset').disabled=false;$('export').innerHTML=old;$('export').disabled=!results;$('run').disabled=false}
}
function load(i,file){
  if(!file||working)return;
  if(demo)reset(false);
  sources[i]=null;update();
  return busy(async()=>{
    sources[i]=tableSource(await Files.load(file),savedPair?.[i]);update();
    const ready=sources.every(s=>s?.sheet);settings(ready||!!sources[i].error||sources[i].file.sheets.length>1);
    setError(sources[i].error);
  });
}
slots.forEach((zone,i)=>{
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('over')};
  zone.ondragleave=()=>zone.classList.remove('over');
  zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');if(e.dataTransfer.files.length!==1){setError('Drop one file on each side.');return}load(i,e.dataTransfer.files[0])};
});
for(const event of ['dragover','drop'])window.addEventListener(event,e=>e.preventDefault());
function records(s,i,currency,codes){
  if(s.id<0||s.amount<0||s.id===s.amount)throw new Error(titles[i]+': select two different columns for reference and amount.');
  const cur=guess(s.sheet.headers,['currency','currencycode','ccy','parabirimi','doviz']);
  const markers={'$':'USD','€':'EUR','₺':'TRY',TL:'TRY','£':'GBP'};
  const noteCode=code=>{
    if(!code)return;
    if(typeof code==='object')throw new Error('Use plain text values in the currency column.');
    code=String(code).trim().toUpperCase();if(!code)return;
    if(code==='$'&&['CAD','USD','AUD','NZD'].includes(currency))code=currency;
    codes.add(Object.hasOwn(markers,code)?markers[code]:code);
  };
  return s.sheet.data.map(({row,values})=>{
    const id=values[s.id]??'',raw=values[s.amount]??'';
    for(const v of [id,raw])if(v?.issue)throw new Error(titles[i]+' row '+row+': '+v.issue);
    if(cur>=0&&cur!==s.id&&cur!==s.amount)noteCode(values[cur]);
    if(typeof raw==='string')noteCode(raw.match(/USD|GBP|EUR|TRY|TL|[$€£₺]/i)?.[0]);
    const cents=ReconEngine.parseAmount(raw,s.decimal);
    // Use canonical strings to keep the two input locales independent.
    const amount=cents==null?null:(cents<0?'-':'')+Math.floor(Math.abs(cents)/100)+'.'+String(Math.abs(cents)%100).padStart(2,'0');
    return {row,id,amount,cents,original:raw};
  });
}
function run(){
  setError();invalidate();
  try{
    const currency=$('currency').value,strict=$('strict').checked,rawTol=$('tol').value.trim();
    if(!/^\d{1,6}([.,]\d{1,2})?$/.test(rawTol))throw new Error('Enter a non-negative difference with up to two decimals, such as 0.01.');
    const tolerance=ReconEngine.parseAmount(rawTol.replace(',','.'));
    const codes=new Set(),[a,b]=sources.map((s,i)=>records(s,i,currency,codes));
    if(codes.size>1)throw new Error('Multiple currencies detected. Split the files by currency before comparing.');
    if(codes.size&&currency!=='Other'&&!codes.has(currency))throw new Error('Currency does not match the files. Check the selected currency.');
    for(const r of [...a,...b]){
      if(r.cents!=null && Math.abs(r.cents)>999999999999999)throw new Error('An amount exceeds Excel precision. Use smaller values.');
    }
    const groups=ReconEngine.reconcile(a,b,{caseSensitive:strict,tolerance});
    const total=rows=>{
      let t=0;for(const rec of rows){
        if(rec.cents==null)return null;t+=rec.cents;
        if(!Number.isSafeInteger(t)||Math.abs(t)>999999999999999)throw new Error('The total exceeds Excel precision. Compare smaller batches.');
      }return t;
    };
    for(const g of groups){
      g.label=String((g.left[0]||g.right[0]).id).trim()||'—';
      if([g.leftCents,g.rightCents,g.deltaCents].some(n=>n!=null&&Math.abs(n)>999999999999999))throw new Error('Reference total exceeds Excel precision. Compare smaller batches.');
    }
    const x=total(a),y=total(b),z=(x===null||y===null)?null:x-y;
    if(Math.abs(z)>999999999999999)throw new Error('Difference exceeds Excel precision. Compare smaller batches.');
    results={groups,sources,currency,tolerance,strict,totals:[x,y,z],labels,guide,demo};
    const n=groups.length,m=groups.filter(g=>g.status==='match').length,pc=Math.round(m*100/n);
    $('percent').textContent=(pc===100&&m<n?'>99':pc)+'%';
    $('ring').style.setProperty('--pc',(m*100/n)+'%');
    $('matched').replaceChildren(document.createTextNode(m+' '),el('small','/ '+n));
    const cur=currency==='Other'?'Units':currency;
    ['inv','pay','gap'].forEach((id,i)=>{$(id).textContent=money(results.totals[i]);$(id).title=cur+' '+$(id).textContent});
    $('invalidNote').hidden=z!=null;$('invalidNote').textContent='One or more amounts could not be read. Affected totals are hidden. Inspect the status and source rows before using this report.';
    $('ruleText').textContent=cur+'  ·  '+(strict?'Case sensitive':'Ignore case')+'  ·  '+(tolerance?'Tolerance '+money(tolerance):'Exact amount');
    ['all','issues','matches'].forEach((k,i)=>$(k).querySelector('span').textContent=[n,n-m,m][i]);
    $('q').value='';$('filter').value='';$('empty').hidden=true;$('run').hidden=true;
    $('output').hidden=false;$('again').hidden=demo;$('export').disabled=false;settings(false);
    $('announcement').textContent=m+' matched, '+(n-m)+' groups need review.';
    tab='all';page=0;render();
  }catch(e){results=null;$('export').disabled=true;$('output').hidden=true;setError(e.message);settings(true)}
}
$('run').onclick=run;
function detail(g){
  const body=el('div');body.append(status(g.status),el('p',guide[g.status]));
  ['left','right'].forEach((side,i)=>{
    body.append(el('h3',titles[i]+' · '+sources[i].file.name));
    if(!g[side].length)body.append(el('p','No corresponding row.'));
    for(const rec of g[side]){
      const item=el('div',null,'entry');item.append(el('span','Row '+rec.row+' · '+(String(rec.id).trim()||'No ID')),el('b',String(rec.original).trim()||'Blank amount'));body.append(item);
    }
  });
  body.append(el('p','Raw values are shown above. The export includes all source row numbers.','note'));
  showHelp(g.label==='—'?'Missing reference':g.label,body);
}
function render(){
  if(!results)return;
  const q=$('q').value.trim().toLowerCase(),filter=$('filter').value;
  for(const key of ['all','issues','matches'])$(key).setAttribute('aria-pressed',String(key===tab));
  visibleRows=results.groups.filter(g=>(tab==='all'||(tab==='matches')===(g.status==='match'))&&(!filter||filter===g.status)&&g.label.toLowerCase().includes(q));
  const length=visibleRows.length,pages=Math.max(1,Math.ceil(length/size));page=Math.min(page,pages-1);
  const body=$('rows');body.replaceChildren();
  for(const g of visibleRows.slice(page*size,(page+1)*size)){
    const tr=el('tr',null,'open');tr.tabIndex=0;tr.setAttribute('aria-label',g.label+' · '+labels[g.status]+' · view source rows');
    tr.onclick=()=>detail(g);tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();detail(g)}};
    const s=el('td');s.append(status(g.status));const arrow=el('td');arrow.append(icon('next'));
    tr.append(el('td',g.label),s,el('td',money(g.leftCents)),el('td',money(g.rightCents)),el('td',money(g.deltaCents),g.deltaCents&&g.status!=='match'?'diff':''),arrow);body.append(tr)
  }
  if(!length){const row=body.insertRow(),c=row.insertCell();c.colSpan=6;c.className='zero';c.textContent='No results for these filters.'}
  $('count').textContent=(length?(1+page*size)+'–'+Math.min(length,(page+1)*size):'0')+' of '+length+' groups';
  $('page').textContent=(page+1)+' / '+pages;$('prev').disabled=page===0;$('next').disabled=page===pages-1;
}
for(const k of ['all','issues','matches'])$(k).onclick=()=>{tab=k;page=0;$('filter').value='';render()};
$('prev').onclick=()=>{if(page>0)page--;render()};$('next').onclick=()=>{page++;render()};
$('q').oninput=()=>{page=0;render()};$('filter').onchange=()=>{tab='all';page=0;render()};
$('export').onclick=()=>busy(async()=>{
  if(!results)return;
  const report=Files.makeReport(results);
  const data=await report.xlsx.writeBuffer();
  const link=el('a');link.download=(demo?'sample-':'')+'reconciliation-'+new Date().toISOString().slice(0,10)+'.xlsx';
  link.href=URL.createObjectURL(new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  $('announcement').textContent='Workbook created.';
});
reset(true);
})();
