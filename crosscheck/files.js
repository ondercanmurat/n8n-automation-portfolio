'use strict';
const Files=(()=>{
  const maxRows=10000, maxColumns=100;
  function requireValue(condition,message){if(!condition)throw new Error(message)}
  function csv(raw){
    let str=raw.replace(/^\uFEFF/,'');
    let sep=str.match(/^sep=([;,\t|])\r?\n/i);
    if(sep)str=str.slice(sep[0].length);
    const counts={',':0,';':0,'\t':0,'|':0};
    let quoted=false;
    for(const c of str){
      if(c==='"')quoted=!quoted;
      if(!quoted&&(c==='\n'||c==='\r'))break;
      if(!quoted&&Object.hasOwn(counts,c))counts[c]++;
    }
    const delim=sep?sep[1]:Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
    let rows=[],row=[],value='',q=false,ended=false;
    function finish(){
      requireValue(value.length<32700,'One CSV field is too long for Excel.');
      row.push(value);value='';ended=false;
      requireValue(row.length<=maxColumns,'Use at most 100 columns.');
    }
    for(let i=0;i<str.length;i++){
      const c=str[i];
      if(q){
        if(c==='"'){
          if(str[i+1]==='"'){value+='"';i++}else{q=false;ended=true}
        }else value+=c;
      }else if(c===delim){finish()}
      else if(c==='\n'||c==='\r'){
        if(c==='\r'&&str[i+1]==='\n')i++;
        finish();rows.push(row);row=[];
        requireValue(rows.length<=maxRows+1,'Use at most 10,000 data rows per file.');
      }else if(c==='"'&&value===''&&!ended){q=true}
      else if(ended&&/\s/.test(c)){continue}
      else{requireValue(!ended&&c!=='"','Check quotation marks in the CSV.');value+=c}
    }
    requireValue(!q,'Unclosed quote in CSV.');
    if(row.length||value||ended){finish();rows.push(row)}
    rows.forEach((r,i)=>requireValue(r.length===rows[0].length||r.every(v=>!v.trim()),'CSV row '+(i+1)+' has a different column count. Check the separator and quoted fields.'));
    return rows;
  }
  function grid(name,rows){
    requireValue(rows.length<=maxRows+1,'Use at most 10,000 rows plus a header.');
    requireValue(rows[0]?.length>=2,'Use at least two columns with headers in the first row.');
    const headers=Array.from(rows[0],(h,i)=>String(h??'').trim()||('Column '+(i+1)));
    const data=rows.slice(1).map((r,i)=>({row:i+2,values:r})).filter(r=>r.values.some(v=>v!=null&&String(v).trim()));
    requireValue(data.length,'The sheet has no data rows.');
    return {name,headers,data};
  }
  // Reject oversized archives before passing a local workbook to ExcelJS.
  function checkArchive(buffer){
    const data=new DataView(buffer);let p=buffer.byteLength-22;
    const check=()=>requireValue(false,'Invalid, encrypted or unsupported workbook. Save a new .xlsx file with values only.');
    while(p>=Math.max(0,buffer.byteLength-65557)&&data.getUint32(p,true)!==0x06054b50)p--;
    if(p<Math.max(0,buffer.byteLength-65557))check();
    const n=data.getUint16(p+10,true);let pos=data.getUint32(p+16,true),size=0;
    if(!n||n>1000)check();
    for(let i=0;i<n;i++){
      if(pos+46>p||data.getUint32(pos,true)!==0x02014b50||data.getUint16(pos+8,true)&1)check();
      size+=data.getUint32(pos+24,true);
      requireValue(size<32*1024*1024,'The unpacked workbook is too large. Save the two required columns as CSV.');
      pos+=46+data.getUint16(pos+28,true)+data.getUint16(pos+30,true)+data.getUint16(pos+32,true);
    }
  }
  function readCell(cell){
    const v=cell.value;
    if(v===null||v===undefined)return '';
    if(typeof v==='number'){
      if(/^0{2,}$/.test(cell.numFmt)&&Number.isSafeInteger(v)&&v>=0)return String(v).padStart(cell.numFmt.length,'0');
      if(!Number.isFinite(v)||Math.abs(v)>=1e15)return {issue:'Large number. Format it as plain text.'};
      if(/%/.test(cell.numFmt||''))return {issue:'Percentage. Use plain values.'};
      return v;
    }
    if(typeof v==='string')return v;
    if(v.richText)return v.richText.map(part=>part.text).join('');
    if(v.hyperlink)return String(v.text??'');
    return {issue:'Formula, date or error. Paste the values as plain text or numbers.'};
  }
  async function load(file){
    requireValue(file.size>0&&file.size<=5*1024*1024,'Choose a non-empty file of up to 5 MB.');
    const buffer=await file.arrayBuffer();
    if(/\.csv$/i.test(file.name)){
      let str;
      try{str=new TextDecoder('utf-8',{fatal:true}).decode(buffer)}catch{throw new Error('Save this CSV as UTF-8, or use an .xlsx file.')}
      requireValue(!str.includes('\0'),'Use a UTF-8 CSV file.');
      const sheet=grid('CSV',csv(str));
      return {name:file.name,sheets:['CSV'],get:()=>sheet};
    }
    requireValue(/\.xlsx$/i.test(file.name),'Choose an .xlsx or .csv file.');
    checkArchive(buffer);
    const book=new ExcelJS.Workbook();
    try{await book.xlsx.load(buffer,{ignoreNodes:['drawing','picture','conditionalFormatting','dataValidations','extLst']})}
    catch{throw new Error('Could not read the workbook. Save a new .xlsx or CSV file and retry.')}
    const sheets=book.worksheets.filter(s=>s.state!=='veryHidden'&&s.state!=='hidden'&&s.actualRowCount);
    requireValue(sheets.length,'This workbook has no visible data sheets.');
    return {name:file.name,sheets:sheets.map(s=>s.name),get(i){
      const s=sheets[i];
      requireValue(s.rowCount<=maxRows+1&&s.columnCount<=maxColumns,'Keep the sheet under 10,001 rows including its header and 100 columns.');
      const rows=Array.from({length:s.rowCount},()=>[]);
      s.eachRow((row,n)=>row.eachCell((c,j)=>{rows[n-1][j-1]=readCell(c)}));
      if(rows[0].some(h=>h&&typeof h==='object'))throw new Error('Use plain text column names on the first row.');
      if(rows[0].length<s.columnCount)rows[0].length=s.columnCount;
      return grid(s.name,rows);
    }};
  }
  function clean(text){
    return String(text??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').slice(0,32767);
  }
  function makeReport({groups,sources,currency,tolerance,strict,totals,labels,guide,demo}){
    const book=new ExcelJS.Workbook();book.creator='Crosscheck';
    const color={green:'FF105443',clay:'FF97451E',slate:'FF2E4862'};
    const num='#,##0.00;[Red](#,##0.00);0.00';
    function tab(name,headers,widths,rows,nums,accent){
      const ws=book.addWorksheet(name,{views:[{state:'frozen',ySplit:1,showGridLines:false}],properties:{tabColor:{argb:accent}}});
      ws.columns=widths.map(width=>({width}));
      const head=ws.addRow(headers);head.height=27;
      head.eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:accent}};c.font={bold:true,color:{argb:'FFFFFFFF'},name:'Calibri',size:11};c.alignment={vertical:'middle',indent:1}});
      rows.forEach((vals,i)=>{
        const row=ws.addRow(vals.map(v=>typeof v==='string'?clean(v):v));row.height=21;
        row.eachCell((c,n)=>{
          if(i%2===0)c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF0F6F3'}};
          if(nums.includes(n))c.numFmt=num;
          if(typeof c.value==='string')c.numFmt='@';
          c.alignment={vertical:'middle',indent:1,horizontal:typeof c.value==='number'?'right':'left'};
        });
      });
      if(name!=='Overview'&&rows.length)ws.autoFilter={from:{row:1,column:1},to:{row:rows.length+1,column:headers.length}};
      return ws;
    }
    const val=c=>c==null?null:c/100, matched=groups.filter(g=>g.status==='match').length;
    const overview=[
      ['Mode',demo?'Illustrative sample data':'Local file comparison'],['Currency',currency],['Groups',groups.length],['Matched',matched],['Needs review',groups.length-matched],
      ['Invoice total',val(totals[0])??'Unavailable — check invalid amounts'],['Payment total',val(totals[1])??'Unavailable — check invalid amounts'],
      ['Invoices − payments',val(totals[2])??'Unavailable — check invalid amounts'],['Allowed difference',val(tolerance)],['Match letter case',strict?'Yes':'No'],
      ['Rules','One-to-one only. Repeated references always need review. Empty IDs stay separate.'],
      ['Scope','All groups are included. Search and status filters apply only on screen.'],
      ['Amounts','Blank totals indicate missing or invalid amounts. No exchange rates applied.'],
      ['Source rows','Rows link to the original sheet. Blank lines are skipped. Group numbers link the tabs.']
    ];
    sources.forEach((s,i)=>{
      const label=i?'Payments':'Invoices';
      overview.push([label+' file',s.file.name],[label+' sheet',s.sheet.name],[label+' rows',s.sheet.data.length],[label+' ID',s.sheet.headers[s.id]],[label+' amount',s.sheet.headers[s.amount]],[label+' number style',s.decimal==='.'?'1,234.56':'1.234,56']);
    });
    const summary=tab('Overview',['Crosscheck','Reconciliation report'],[28,100],overview,[],color.green);
    for(const n of [7,8,9,10])summary.getCell(n,2).numFmt=num;
    const audit=[],ok=[],review=[];
    groups.forEach((g,i)=>{
      const item=[i+1,g.label,labels[g.status],g.left.length,g.right.length,val(g.leftCents),val(g.rightCents),val(g.deltaCents),guide[g.status]];
      (g.status==='match'?ok:review).push(item);
      for(const side of ['left','right'])for(const rec of g[side]){
        audit.push([i+1,side==='left'?'Invoices':'Payments',rec.row,String(rec.id??''),String(rec.original??''),val(rec.cents),labels[g.status]]);
      }
    });
    for(const [name,rows,col] of [['Needs review',review,color.clay],['Matched',ok,color.green]]){
      tab(name,['Group','Reference','Status','Invoice rows','Payment rows','Invoices','Payments','Difference','Review note'],[12,27,23,17,18,20,20,20,85],rows,[6,7,8],col);
    }
    tab('Source rows',['Group','File','Sheet row','Reference as read','Amount as read','Parsed amount','Status'],[12,16,16,31,24,22,23],audit,[6],color.slate);
    return book;
  }
  return {load,grid,makeReport};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Files;
