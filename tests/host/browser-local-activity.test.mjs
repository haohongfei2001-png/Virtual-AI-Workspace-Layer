import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizedScope} from '../../src/b1/identity.mjs';
import {createBrowserLocalMemory} from '../../src/runtime/browser-local-memory.mjs';
import {createHostNativeActivityOwner} from '../../src/runtime/host-native-activity-owner.mjs';
import {LOCAL_USE_PROFILE as profile} from '../../src/runtime/native-activity-profile.mjs';
import {createHostBindingService} from '../../src/runtime/host-binding-service.mjs';
import {createURLPolicy} from '../../src/host/url-policy.mjs';
import {CHATGPT_OBSERVED_PROFILE} from '../../src/host/chatgpt-observed-profile.mjs';

const iso=t=>new Date(t).toISOString();
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const scope=normalizedScope({kind:'browser-local',storage:'session',spaceId:'activity-test'});
function setup(){
 let time=1000;
 const memory=createBrowserLocalMemory({clock:()=>iso(time)});
 const owner=createHostNativeActivityOwner({evidenceRepository:()=>memory.evidence,profileFor:id=>id===profile.id?profile:null,now:()=>time});
 memory.setGates({activity:owner.gate});
 const use=(conversationId,at,actionKey='activate_'+conversationId+at,guard=()=>true,signal)=>owner.consume({
  observation:{profileId:profile.id,profileVersion:profile.revision,scopeKey:scope.key,observedAt:iso(at),items:[{conversationId,usedAt:iso(at),actionKey}]},
  context:{scope,providerProfile:profile.providerProfile,signal},guard});
 return {memory,owner,use,setTime:t=>time=t};
}
test('independent local uses in one clock tick survive concurrent persistence',async()=>{
 const {memory,owner,use}=setup();
 try{
  const ids=[A,B,...Array.from({length:6},(_,i)=>A.replace('11111111',String(i+3).repeat(8)))];
  const result=await Promise.all(ids.map(id=>use(id,1000)));
  assert(result.every(r=>r.ok));
  const evidence=await memory.evidence.read(scope),hints=Object.values(evidence.hints);
  assert.deepEqual(hints.map(h=>h.conversationId).sort(),ids);
  assert(hints.every(h=>h.hintType==='local-recent-use'&&h.usedAt===iso(1000)));
  assert.deepEqual(evidence.events,{});assert.deepEqual(evidence.coverage,{});
  assert.equal((await use(A,1000)).replayed,true);
  await assert.rejects(use(A,1000,'different'),/stale-native-activity/);
 }finally{owner.stop();memory.stop();}
});
test('a queued activation rechecks the grant and a failed write does not poison the next one',async()=>{
 const {memory,owner,use,setTime}=setup();
 let live=true;
 const first=use(A,1000);
 const pending=use(B,1000,'departed',()=>live);
 live=false;
 try{
  assert((await first).ok);
  await assert.rejects(pending,/stale-native-activity/);
  assert.deepEqual(Object.values((await memory.evidence.read(scope)).hints).map(h=>h.conversationId),[A]);
  setTime(1001);
  assert((await use(B,1001)).ok);
  assert(owner.isIdle());
 }finally{owner.stop();memory.stop();}
});
test('a cancelled storage read cannot block a later arrival or commit after its lease',async()=>{
 const {memory,owner,use}=setup();
 const read=memory.evidence.page;
 let release,enter;
 const entered=new Promise(resolve=>{enter=resolve;});
 const pause=new Promise(resolve=>{release=resolve;});
 memory.evidence.page=async(...args)=>{
  memory.evidence.page=read;
  const result=await read(...args);enter();await pause;return result;
 };
 const cancel=new AbortController();
 const first=use(A,1000,'interrupted',()=>true,cancel.signal);
 try{
  await entered;cancel.abort();
  await assert.rejects(first,/stale-native-activity/);
  assert(!owner.isIdle());
  assert((await use(B,1000)).ok);
  release();await new Promise(resolve=>setImmediate(resolve));
  assert(owner.isIdle());
  assert.deepEqual(Object.values((await memory.evidence.read(scope)).hints).map(h=>h.conversationId),[B]);
 }finally{release();owner.stop();memory.stop();}
});
test('out-of-order local uses retain each original witness and cannot reverse a newer use',async()=>{
 const {memory,owner,use,setTime}=setup();
 try{
  setTime(2000);
  assert((await use(B,2000)).ok);
  assert((await use(A,1000)).ok);
  await assert.rejects(use(B,1000),/stale-native-activity/);
  await assert.rejects(use(A,2000,'denied',()=>false),/stale-native-activity/);
  const evidence=await memory.evidence.read(scope);
  const hints=Object.values(evidence.hints);
  assert.equal(hints.length,2);
  const earlier=hints.find(h=>h.conversationId===A);
  assert.equal(earlier.observedAt,iso(1000));assert.equal(earlier.validUntil,iso(61000));
  assert.equal(evidence.sources[earlier.sourceId].observedAt,iso(2000));
  assert.equal(hints.find(h=>h.conversationId===B).usedAt,iso(2000));
  assert.deepEqual((await memory.evidence.read({kind:'browser-local',storage:'session',spaceId:'other'})).hints,{});
 }finally{owner.stop();memory.stop();}
});

test('an arrival survives a parallel renewal only within its original document, route and lease',async()=>{
 let time=1000,n=0;
 const origin='https://activity.invalid',urlPolicy=createURLPolicy({origin,nativeProjectGrammar:'pane-v1'});
 const host={...CHATGPT_OBSERVED_PROFILE,visibleNavigationOnly:true,urlPolicy};
 const frame={tabId:1,frameId:0,documentId:'doc',actualURL:origin+'/',documentLifecycle:'active',incognito:false};
 const service=createHostBindingService({extensionId:'extension',profile:{id:'browser-local-session'},surfaceProfiles:new Map([[host.id,host]]),
  dispatchCurrent:async()=>{},getFrame:async()=>frame,allowedURL:url=>new URL(url).origin===origin,
  navigationURLPolicy:urlPolicy,now:()=>time,makeId:()=>'token_'+(++n)});
 const {authority}=service;
 function arrival(id){
  const url=origin+'/c/'+id;
  assert(authority.prepareNavigation(frame,url));
  authority.invalidateTab(1,{documentId:'doc',url,documentLifecycle:'active'});
  frame.actualURL=url;
  return service.acceptLocalArrival({...frame});
 }
 try{
  await authority.refresh(frame);
  const first=arrival(A);
  time++;await authority.refresh(frame);
  assert.equal(await first,true);
  assert.equal(await service.acceptLocalArrival(frame),false);
  const switched=arrival(B);
  authority.invalidateTab(1);
  await authority.refresh(frame);
  assert.equal(await switched,false);
  const expired=arrival(A);
  time+=6000;await authority.refresh(frame);
  assert.equal(await expired,false);
 }finally{service.stop();}
});
