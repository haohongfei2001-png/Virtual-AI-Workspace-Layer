import test from 'node:test';
import assert from 'node:assert/strict';
import {createFreeFrameClient} from '../../src/host/free-frame-client.mjs';

// Production grant, cancellation and request deadlines, synthetic transport only.
const idle=()=>new Promise(resolve=>setImmediate(resolve));
async function fixture(t){
 const role='workspace',win=Object.assign(new EventTarget(),{parent:{postMessage(){}}});
 const document=Object.assign(new EventTarget(),{visibilityState:'visible',defaultView:win,
  body:{append(){},replaceChildren(){}},createElement:()=>({setAttribute(){},remove(){}})});
 let now=0,id=0,options,policyRevision=0,invalidated=0,receive,retry;
 const timers=new Map(),pages=[],states=[],writes=[],reads=[];
 const grant={id:'grant',mountId:'mount',uiDocumentId:'ui',parentDocumentId:'parent',scopeGrantId:'scope',role,expiresAt:new Date(20000).toISOString()};
 const session=()=>({H:policyRevision?30:7,T:20740,Z:'UTC',policyRevision});
 const ready=()=>({ok:true,state:'ready',page:{protocol:'vaiwl-free-frame/1',role,scope:'A',completeSnapshot:false,groups:{items:[]},entries:{noProject:{items:[]},unknown:{items:[]}},selection:null,workspaceRevision:policyRevision,viewSession:session()},navigation:[]});
 let view=ready;
 const runtime={
  connect:()=>({onMessage:{addListener(fn){receive=fn;},removeListener(){receive=null;}},onDisconnect:{addListener(){},removeListener(){}},disconnect(){}}),
  async sendMessage(m){
   if(m.type==='HOST_UI_VIEW'){reads.push(m);return view(m);}
   if(m.type==='HOST_UI_WORKING_SET'){
    writes.push(m);
    return {ok:true,workspaceRevision:policyRevision,workingSet:{total:1,currentRefId:'ref'}};
   }
   if(m.type==='HOST_UI_SET_HORIZON'){
    writes.push(m);policyRevision++;
    return {ok:true,segment:0,workspaceRevision:policyRevision,viewSession:session()};
   }
   return {ok:true,grant};
  }
 };
 const client=createFreeFrameClient({document,runtime,role,parentOrigin:'https://chatgpt.com',
  now:()=>now,elapsedNow:()=>now,makeNonce:()=>'nonce',onState:s=>states.push(s),
  schedule(fn,ms){timers.set(++id,{fn,at:now+ms});return id;},cancel:key=>timers.delete(key),
  navigationFactory(config){options=config;return {updateFrameProjection:p=>pages.push(p),invalidate(){invalidated++;},stop(){}};},
  readErrorFactory:({onRetry})=>{retry=onRetry;return {show(){},stop(){}};}
 });
 t.after(()=>client.stop());
 await client.start();await idle();
 assert.equal(pages.length,1);reads.length=0;
 return {client,reads,writes,pages,states,ready,get invalidated(){return invalidated;},view(fn){view=fn;},
  retry(){retry({});},
  hint(){receive?.({type:'VAIWL_UI_DATA_CHANGED'});},
  async advance(ms){now+=ms;for(const [k,v]of [...timers])if(v.at<=now&&timers.delete(k))v.fn();await idle();},
  edit(query){return options.onProjectionRequest({search:{query,projectId:null,offset:0,limit:24}},'search-edit');},
  leave(){return options.onProjectionRequest({segment:0,offset:0,limit:8});},
  add(){return options.onWorkingSetRequest({action:'add',refId:'ref'});},
  change(){return options.onHorizonRequest({H:30,segment:0,anchorRefId:null});}
 };
}
for(const absent of [null,undefined])test('committed horizon + one absent read resolves without a second write or input teardown: '+absent,async t=>{
 const f=await fixture(t);f.view(()=>f.reads.length===1?absent:f.ready());
 const result=await f.change();assert.equal(result.ok,true);assert.equal(f.writes.length,1);
 assert.equal(f.reads.length,2);assert.deepEqual(f.reads[1],f.reads[0]);
 assert.equal(f.invalidated,0);assert.equal(f.pages.at(-1).viewSession.H,30);
});
for(const response of [null,{}, {ok:false,reason:'scope-revoked'},{ok:false,reason:'stale-view-retry'}])test('failed refresh cannot report success, retry an owner rejection or loop: '+JSON.stringify(response),async t=>{
 const f=await fixture(t);f.view(()=>response);
 assert.equal((await f.change()).ok,false);f.hint();await f.advance(1000);
 assert.equal(f.writes.length,1);assert.equal(f.reads.length,response===null?2:1);assert.equal(f.pages.length,1);
});
test('missing response cannot buy a second six-second deadline',async t=>{
 const f=await fixture(t);let release;
 f.view(()=>new Promise(resolve=>{if(!release)release=resolve;}));
 const operation=f.change();await idle();await f.advance(5900);release(null);await idle();
 assert.equal(f.reads.length,2);await f.advance(100);
 assert.equal((await operation).ok,false);assert.equal(f.writes.length,1);assert.equal(f.pages.length,1);
});
test('stopped owner cannot send a new read or acknowledge a retired refresh',async t=>{
 const f=await fixture(t);let release;f.view(()=>new Promise(resolve=>{release=resolve;}));
 const op=f.change();await idle();f.client.stop();release(undefined);await idle();
 assert.equal((await op).ok,false);assert.equal(f.writes.length,1);assert.equal(f.reads.length,1);
});
test('continuous edits retire stale work immediately and send only the latest query in one burst',async t=>{
 const f=await fixture(t),text='UI10 definitely absent query'.repeat(5)+' end';
 assert.equal(text.length,144);
 const calls=[];for(let i=1;i<=text.length;i++){calls.push(f.edit(text.slice(0,i)));await idle();}
 assert.equal(f.reads.length,0);await f.advance(40);
 const results=await Promise.all(calls);assert(results.slice(0,-1).every(p=>p===null));assert.equal(results.at(-1).scope,'A');
 assert.equal(f.reads.length,1);assert.equal(f.reads[0].query.search.query,text);
 assert.deepEqual(Object.keys(f.reads[0]).sort(),['grantId','mountId','query','type','v']);
});
for(const action of ['leave','stop'])test('pending search cannot cross '+action,async t=>{
 const f=await fixture(t);const last=f.edit('synthetic');await idle();
 if(action==='leave')await f.leave();else f.client.stop();
 await f.advance(100);assert.equal(await last,null);
 assert.equal(f.reads.length,action==='leave'?1:0);assert(f.reads.every(m=>!m.query.search));
});

test('working-set commit preserves its page and reads once more only on missing transport',async t=>{
 const f=await fixture(t);f.view(()=>f.reads.length===1?null:f.ready());
 const result=await f.add();
 assert.equal(result.ok,true);assert.equal(f.writes.length,1);assert.equal(f.reads.length,2);
 assert.deepEqual(f.reads[1],f.reads[0]);assert.equal(f.invalidated,0);
});
test('manual retry after two empty replies keeps the query but never repeats its mutation',async t=>{
 const f=await fixture(t),draft='五段输入后的检索词';
 const edit=f.edit(draft);await idle();await f.advance(40);await edit;
 f.view(()=>null);const result=await f.change();
 assert.equal(result.reason,'horizon-refresh-unavailable');assert.equal(f.reads.length,3);assert.equal(f.invalidated,1);
 f.view(({query})=>{
  const reply=f.ready();reply.page.search={...query.search,items:[],total:0,hasMore:false};return reply;
 });
 f.retry();await idle();
 assert.equal(f.reads.length,4);assert.equal(f.pages.at(-1).search.query,draft);
 assert.equal(f.pages.at(-1).viewSession.H,30);assert.equal(f.writes.length,1);
});
test('a new intent retires a delayed post-commit refresh without a retry or false success',async t=>{
 const f=await fixture(t);let release;
 f.view(()=>new Promise(resolve=>{release=resolve;}));
 const job=f.change();await idle();f.view(f.ready);
 const edit=f.edit('newer');await idle();release(null);await f.advance(40);
 assert.equal((await job).ok,false);assert.equal((await edit).scope,'A');assert.equal(f.reads.length,2);assert.equal(f.writes.length,1);
});
