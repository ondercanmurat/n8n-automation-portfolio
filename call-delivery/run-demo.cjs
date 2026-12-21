'use strict';
// Local-only test endpoints. No outbound connections except to the loopback n8n webhook.
const http=require('node:http'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{setTimeout:wait}=require('node:timers/promises');
const {isDeepStrictEqual}=require('node:util');
const {DatabaseSync}=require('node:sqlite');
const os=require('node:os');
const first={site:'ATL',callId:'ATL-1042',contact:'Maya R.',callbackNumber:'+14045550142',service:'AC repair',area:'Decatur',summary:'AC stopped cooling.',priority:'High',next:'Call back before noon.',time:'09:14 ET'};
const second={site:'ATL',callId:'ATL-1043',contact:'Noah K.',callbackNumber:'+14045550143',service:'Furnace tune-up',area:'Midtown',summary:'Annual service requested.',priority:'Routine',next:'Confirm a Friday visit.',time:'09:18 ET'};
const endpoints=['row','email','sms','agency'];
const url='http://127.0.0.1:17952/webhook/sample-call-summary-v1';
function createLab({slow=false,observe=()=>{},database=':memory:'}={}){
 const db=new DatabaseSync(database);
 db.exec('CREATE TABLE IF NOT EXISTS calls (id TEXT PRIMARY KEY, state TEXT NOT NULL); CREATE TABLE IF NOT EXISTS deliveries (id TEXT, dest TEXT, body TEXT NOT NULL, PRIMARY KEY(id,dest))');
 const lookup=db.prepare('SELECT state FROM calls WHERE id=?');
 const store=db.prepare('INSERT INTO calls VALUES(?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state');
 const put=db.prepare('INSERT OR IGNORE INTO deliveries VALUES(?,?,?)');
 const saved=db.prepare('SELECT body FROM deliveries WHERE id=? AND dest=?');
 const seen=db.prepare('SELECT dest FROM deliveries WHERE id=? ORDER BY rowid');
 function getCall(key){
  const prior=lookup.get(key);
  if(!prior)return;
  return {...JSON.parse(prior.state),done:new Set(seen.all(key).map(x=>x.dest))};
 }
 const events=[],outbox={row:[],email:[],sms:[],agency:[]};
 for(const row of db.prepare('SELECT dest,body FROM deliveries ORDER BY rowid').all())outbox[row.dest].push(JSON.parse(row.body));
 const now=Date.now();let failNext=true;
 function log(kind,info){const entry={ms:Date.now()-now,kind,...info};events.push(entry);observe(entry)}
 const server=http.createServer(async(req,res)=>{
  const reply=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))};
  try{
   const dest=req.url.slice(1);
   if(req.method!=='POST'||(dest!=='claim'&&!endpoints.includes(dest))||req.headers.origin)return reply(404,{error:'local demo only'});
   let buf='';for await(const chunk of req){buf+=chunk;if(buf.length>16000)return reply(413,{})}
   const p=JSON.parse(buf);const {run,key,call}=p;
   if(!call||!run||key!=='ATL/'+call.callId||!/^ATL-\d{4}$/.test(call.callId))return reply(400,{error:'invalid test input'});
   const ref={id:call.callId,run:String(run)};let item=getCall(key);
   if(dest==='claim'){
     const fingerprint=JSON.stringify(Object.keys(call).sort().map(k=>[k,call[k]]));
     let action;
     if(!item){item={fingerprint,run,original:run,done:new Set(),until:Date.now()+40000};action='new'}
     else if(item.fingerprint!==fingerprint)action='conflict';
     else if(item.done.size===endpoints.length)action='duplicate';
     else if(item.run!==run&&Date.now()<item.until)action='in_progress';
     else{action='new';item.run=run;item.until=Date.now()+40000}
     if(action==='new'){
      const {done,...state}=item;
      store.run(key,JSON.stringify(state));
     }
     log('claim',{...ref,action,original:item.original});
     if(slow) await wait(830);
     return reply(200,{...p,action,original:item.original,confirmations:[...item.done]});
   }
   if(!item||item.run!==run)return reply(409,{error:'no reservation'});
   const body=p[dest==='agency'?'callback':dest];
   if(!body)return reply(400,{error:'no payload'});
   if(slow)await wait(880);
   if(dest==='agency'&&call.callId===second.callId&&failNext){
     failNext=false;log('failed',{...ref,dest,code:503});return reply(503,{error:'Intentional one-time outage'})
   }
   if(put.run(key,dest,JSON.stringify(body)).changes===1){
     item.done.add(dest);outbox[dest].push(body);
     log('write',{...ref,dest,code:200,body});
   }else if(!isDeepStrictEqual(JSON.parse(saved.get(key,dest).body),body)){
     // A receipt for the original payload cannot confirm a different message.
     return reply(409,{error:'delivery payload conflict'});
   }
   return reply(200,{...p,confirmations:[...getCall(key).done]});
  }catch(err){return reply(400,{error:err.message})}
 });
 async function send(call){
  log('input',{id:call.callId,call});
  const response=await fetch(url,{method:'POST',redirect:'error',body:JSON.stringify(call),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(24000)});
  const txt=await response.text();
  if(!response.ok||!txt)throw Error('Check local n8n on port 17952: HTTP '+response.status+' '+txt.slice(0,300));
  const result=JSON.parse(txt);log('receipt',{id:call.callId,...result});return result;
 }
 function counts(){return endpoints.map(k=>outbox[k].length)}
 return {events,outbox,counts,send,log,now,
  listen:(port=17951)=>new Promise((ok,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',()=>ok(server.address().port))}),
  close:()=>new Promise(resolve=>{server.close(()=>{db.close();resolve()});server.closeAllConnections()})};
}
async function verify(){
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'call-proof-'));
 const database=path.join(temp,'test.sqlite');
 const h=createLab({database,observe:e=>{if(['receipt','failed'].includes(e.kind))console.log(e.ms+'ms',JSON.stringify(e))}});
 let current=h;
 await h.listen();
 try{
  const firstResult=await h.send(first);
  assert.equal(firstResult.action,'sent');assert.deepEqual(h.counts(),[1,1,1,1]);
  assert.equal(h.outbox.row[0].callId,first.callId);assert.equal(h.outbox.agency[0].next,first.next);
  assert.ok(h.outbox.email[0].body.includes(first.next));assert.ok(h.outbox.sms[0].text.includes(first.contact));
  assert.equal(h.outbox.row[0].callbackNumber,first.callbackNumber);
  assert.equal(h.outbox.agency[0].callbackNumber,first.callbackNumber);
  assert.match(h.outbox.email[0].subject,/^Urgent/);
  assert.ok(h.outbox.email[0].body.includes(first.callbackNumber));
  assert.ok(h.outbox.sms[0].text.startsWith('Urgent')&&h.outbox.sms[0].text.includes(first.callbackNumber)&&h.outbox.sms[0].text.includes(first.next));
  const replay=await h.send(first);assert.equal(replay.action,'duplicate');assert.equal(replay.original,firstResult.run);assert.deepEqual(h.counts(),[1,1,1,1]);
  const changed=await h.send({...first,callbackNumber:second.callbackNumber});assert.equal(changed.action,'conflict');
  const bad=await h.send({...first,callId:'ATL-1030',contact:''});assert.equal(bad.action,'invalid');assert.deepEqual(h.counts(),[1,1,1,1]);
  for(const [field,value] of [['callbackNumber',undefined],['callbackNumber','invalid'],['time','25:73 ET']]){
   const missing=await h.send({...first,callId:'ATL-1031',[field]:value});
   assert.equal(missing.action,'invalid');assert.equal(missing.reason,field);
   assert.deepEqual(h.counts(),[1,1,1,1]);
  }
  const other=await h.send(second);assert.equal(other.action,'sent');assert.deepEqual(h.counts(),[2,2,2,2]);
  const outage=h.events.filter(e=>e.kind==='failed'),recovered=h.events.find(e=>e.id===second.callId&&e.kind==='write'&&e.dest==='agency');
  assert.equal(outage.length,1);assert.equal(outage[0].run,recovered.run);assert.ok(recovered.ms-outage[0].ms>=2750);
  const test3={...first,callId:'ATL-1044'};
  const pair=await Promise.all([h.send(test3),h.send(test3)]);
  assert.equal(pair.filter(v=>v.action==='sent').length,1);assert.ok(pair.some(v=>['duplicate','in_progress'].includes(v.action)));
  assert.deepEqual(h.counts(),[3,3,3,3]);assert.equal(h.outbox.row[0].area,'Decatur');
  assert.match(h.outbox.email[1].subject,/^Routine/);
  await h.close();
  current=createLab({database});await current.listen();
  const again=await current.send(first);
  assert.equal(again.action,'duplicate');assert.equal(again.original,firstResult.run);
  assert.deepEqual(current.counts(),[3,3,3,3]);
  assert.equal(current.events.filter(e=>e.kind==='write').length,0);
  assert.equal(current.outbox.row[0].callbackNumber,first.callbackNumber);
  const restartedAt=current.now-h.now;
  const output={verified:true,checks:['four outputs','callback number and priority','duplicate','changed callback number on same ID','missing contact','missing callback number','malformed callback number','invalid clock time','503 then success','concurrent delivery','duplicate after receiver restart'],retryDelayMs:recovered.ms-outage[0].ms,counts:current.counts(),events:[...h.events,{kind:'receiver_restart',ms:restartedAt},...current.events.map(e=>({...e,ms:e.ms+restartedAt}))]};
  fs.writeFileSync(path.join(__dirname,'test-results.json'),JSON.stringify(output,null,2));
  console.log('PASS',output.checks,output.retryDelayMs+'ms',output.counts)
 }finally{await current.close();fs.unlinkSync(database);fs.rmdirSync(temp)}
}
module.exports={createLab,first,second,endpoints};
if(require.main===module)verify().catch(e=>{console.error(e);process.exitCode=1});
