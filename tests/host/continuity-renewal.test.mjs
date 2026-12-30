import test from 'node:test';
import assert from 'node:assert/strict';
import {createFreeFrameClient} from '../../src/host/free-frame-client.mjs';

const idle=()=>new Promise(resolve=>setImmediate(resolve));
const layout=scroll=>({segment:0,oldOpen:[],sidebarOpen:[],capacities:[],scroll,sidebarScroll:0,sidebarVisible:true});
async function fixture(t,role='workspace'){
 const win=Object.assign(new EventTarget(),{parent:{postMessage(){}}});
 const document=Object.assign(new EventTarget(),{visibilityState:'visible',defaultView:win,
  body:{append(){},replaceChildren(){}},createElement:()=>({setAttribute(){},remove(){}})});
 let now=1000,id=0,options,receive,save=()=>({ok:true}),resume;
 const timers=new Map(),saves=[],restored=[];
 const grant={id:'grant',mountId:'mount',uiDocumentId:'ui',parentDocumentId:'parent',scopeGrantId:'scope',role,expiresAt:new Date(21000).toISOString()};
 const page={protocol:'vaiwl-free-frame/1',role,scope:'A',completeSnapshot:false,groups:{items:[]},entries:{noProject:{items:[]},unknown:{items:[]}},selection:null};
 const runtime={
  connect:()=>({onMessage:{addListener(fn){receive=fn;},removeListener(){receive=null;}},onDisconnect:{addListener(){},removeListener(){}},disconnect(){}}),
  async sendMessage(m){
   if(m.type==='HOST_UI_VIEW')return {ok:true,state:'ready',page,navigation:[]};
   if(m.type==='HOST_UI_RESUME')return {ok:true,resume};
   if(m.type==='HOST_UI_SAVE_VIEW'){
    saves.push(m);const result=await save();
    if(result.ok)resume={query:m.expectedQuery,view:m.view};
    return result;
   }
   return {ok:true,grant};
  }
 };
 const client=createFreeFrameClient({document,runtime,role,parentOrigin:'https://chatgpt.com',
  now:()=>now,elapsedNow:()=>now,makeNonce:()=>'nonce',
  schedule(fn,ms){timers.set(++id,{fn,ms});return id;},cancel:key=>timers.delete(key),
  navigationFactory(config){options=config;return {updateFrameProjection(){},restoreFrameView(v){restored.push(v);},stop(){}};}
 });
 t.after(()=>client.stop());
 await client.start();await idle();
 options.onViewChange(layout(0));await idle();assert.equal(saves.length,1);
 return {
  client,saves,restored,get options(){return options;},onSave(fn){save=fn;},
  expire(){now=21000;},hide(){document.visibilityState='hidden';document.dispatchEvent(new Event('visibilitychange'));},
  leave(){win.dispatchEvent(new Event('pagehide'));},
  surface(revision,visible){receive?.({type:'VAIWL_UI_SURFACE_STATE',revision,visible});},
  get scrollTimers(){return [...timers.values()].filter(t=>t.ms===100).length;}
 };
}

for(const event of ['hide','leave','surface'])test('last coalesced workspace scroll survives '+event,async t=>{
 const f=await fixture(t);
 for(const n of [100,200,350])f.options.onViewChange({...layout(n),freeSession:{H:30,T:1,Z:'UTC',policyRevision:0}});
 assert.equal(f.scrollTimers,1);assert.equal(f.saves.length,1);
 if(event==='surface')f.surface(1,false);
 else f[event]();
 assert.equal(f.saves.length,2,'start the write in the leaving task');
 assert.deepEqual(f.saves[1].view,layout(350));assert.equal(f.scrollTimers,0);
 f.hide();f.leave();await idle();assert.equal(f.saves.length,2);
 f.client.stop();await f.client.start();await idle();
 assert.deepEqual(f.restored,[layout(350)]);
});

test('authenticated surface hide flushes native NAV only once and ignores stale revisions',async t=>{
 const f=await fixture(t,'sidebar');f.surface(3,true);
 const view={...layout(0),sidebarViewport:{owner:'native-nav',scroll:487}};
 f.options.onViewChange(view);f.surface(2,false);f.surface(3,false);
 assert.equal(f.saves.length,1);
 f.surface(4,false);f.leave();assert.equal(f.saves.length,2);assert.deepEqual(f.saves[1].view,view);
});

test('departure promotes the latest scroll behind an in-flight choice without racing it',async t=>{
 const f=await fixture(t);let release;
 f.onSave(()=>new Promise(resolve=>{release=resolve;}));
 const expanded={...layout(0),oldOpen:['home:p']};
 f.options.onViewChange(expanded);f.options.onViewChange({...expanded,scroll:12});
 f.leave();f.options.onViewChange({...expanded,scroll:40});
 assert.equal(f.saves.length,2);f.onSave(()=>({ok:true}));release({ok:true});await idle();
 assert.deepEqual(f.saves.map(m=>m.view.scroll),[0,0,40]);assert.equal(f.scrollTimers,0);
});

test('departure never retries a settled failed write or persists unrecognised fields',async t=>{
 const f=await fixture(t);f.onSave(()=>({ok:false}));
 f.options.onViewChange(layout(10));f.hide();await idle();
 f.options.onViewChange(layout(10));f.options.onViewChange({...layout(20),draft:'private'});
 f.leave();await idle();assert.deepEqual(f.saves.map(m=>m.view.scroll),[0,10]);
});

test('expired, retired and replaced renderers cannot submit stale state',async t=>{
 const f=await fixture(t),old=f.options;
 old.onViewChange(layout(100));f.client.stop();f.leave();assert.equal(f.saves.length,1);
 await f.client.start();await idle();
 f.options.onViewChange(layout(0));await idle();
 f.options.onViewChange(layout(150));old.onViewChange(layout(900));
 assert.deepEqual(f.saves.map(m=>m.view.scroll),[0,0]);
 f.hide();await idle();assert.deepEqual(f.saves.map(m=>m.view.scroll),[0,0,150]);
 f.options.onViewChange(layout(500));f.expire();f.leave();await idle();
 assert.deepEqual(f.saves.map(m=>m.view.scroll),[0,0,150]);
});
