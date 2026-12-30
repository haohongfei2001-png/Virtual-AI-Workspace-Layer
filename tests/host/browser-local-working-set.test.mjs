import test from 'node:test';
import assert from 'node:assert/strict';
import {createHostBindingService} from '../../src/runtime/host-binding-service.mjs';
import {CHATGPT_OBSERVED_PROFILE} from '../../src/host/chatgpt-observed-profile.mjs';
import {createURLPolicy} from '../../src/host/url-policy.mjs';

const origin='https://workset.invalid',url=origin+'/';
const ids=Array.from({length:32},(_,i)=>String(i+1).padStart(8,'0')+'-1111-4111-8111-111111111111');
const [A,B,C,D]=ids,other=ids[30],unknown=ids[31];
const P='g-p-'+'a'.repeat(32),Q='g-p-'+'b'.repeat(32);
const add=id=>({id,add:true}),remove=id=>({id,add:false});
const drain=()=>new Promise(resolve=>setImmediate(resolve));

// Use the real local scope, document handshake, isolated frame grant, native
// ingestion and workspace CAS. No network provider, IDB or account fixtures.
async function fixture(t){
 let n=0,seq=0,mountId,grantId,elapsed=0;
 const makeId=()=>'token_'+(++n);
 const sender={id:'extension',tab:{id:1,incognito:false},frameId:0,documentId:'host',documentLifecycle:'active',url};
 const uiURLs={workspace:'chrome-extension://extension/workspace.html',sidebar:'chrome-extension://extension/sidebar.html'};
 const child={...sender,frameId:1,documentId:'workspace',url:uiURLs.workspace};
 const urlPolicy=createURLPolicy({origin,nativeProjectGrammar:'pane-v1'});
 const profile={...CHATGPT_OBSERVED_PROFILE,visibleNavigationOnly:true,currentBody:null,urlPolicy};
 const service=createHostBindingService({extensionId:'extension',profile:{id:'browser-local-session'},uiURLs,
  surfaceProfiles:new Map([[profile.id,profile]]),navigationURLPolicy:urlPolicy,makeId,elapsedNow:()=>elapsed,now:()=>Date.parse('2026-12-29T12:00:00Z'),
  getFrame:async()=>({documentId:sender.documentId,documentLifecycle:'active',url}),allowedURL:value=>value===url,
  getContexts:async({documentIds})=>documentIds.includes(child.documentId)?[{contextType:'TAB',documentId:child.documentId,frameId:1,tabId:1,
   incognito:false,documentUrl:child.url,documentOrigin:'chrome-extension://extension'}]:[]});
 t.after(()=>service.stop());
 const request=(type,extra={})=>service.handle({v:1,type,clientId:'client',seq:++seq,...extra},sender);
 const {documentToken,producerToken,routeEpoch}=(await request('HOST_HELLO')).binding;
 const auth={documentToken,producerToken,routeEpoch};
 assert.equal((await request('HOST_REFRESH',auth)).state,'verified');
 const descriptor={profileId:profile.id,profileVersion:profile.revision};
 const evidence={...descriptor,sourceKind:'native-dom',regionEpoch:1,fieldPaths:['history','textContent','href'],receiptId:null};
 const candidates=[P,Q].map(id=>({renderKey:'project:'+id,entity:'project',nativeTitle:'Same name',titleState:'exact',
  target:{kind:'resolved',entity:'project',nativeId:id,navigationURL:origin+'/g/'+id+'/project',
   liveHandle:{id:makeId(),documentToken,routeEpoch,regionEpoch:1,controlKind:'project'}},
  evidence:{...evidence,fieldPaths:['projects','textContent','href']}}));
 const membershipClaims=ids.map((conversationId,i)=>{
  const projectId=conversationId===unknown?null:conversationId===other?Q:P;
  candidates.push({renderKey:'conversation:'+conversationId,entity:'conversation',nativeTitle:'Known '+i,titleState:'exact',
   target:{kind:'resolved',entity:'conversation',nativeId:conversationId,
    navigationURL:origin+(projectId?'/g/'+projectId:'')+'/c/'+conversationId,liveHandle:null},evidence});
  return projectId?{conversationId,asserted:'PROJECT',projectId,projectLabel:'Same name',upstreamRevision:null,
   evidence:{...evidence,fieldPaths:['members','native-sidebar-project','expanded-member-link']}}:
   {conversationId,asserted:'UNKNOWN',projectId:null,reason:'not-observed',evidence};
 });
 const observed=await service.handle({protocol:'vaiwl-host-observation/1',...auth,...descriptor,localSeq:1,bodyProofId:null,kind:'surface-delta',
  payload:{candidates,membershipClaims,coverageClaims:[],detachedHandles:[]}},sender);
 assert.equal(observed.state,'accepted',JSON.stringify(observed));
 async function mount(){
  mountId=makeId();
  const target={...auth,mountId,regionEpoch:1};
  assert.equal((await service.handle({v:1,type:'HOST_UI_MOUNT',...target},sender)).ok,true);
  const nonce=makeId(),role='workspace';
  const join=service.handle({v:1,type:'HOST_UI_JOIN',nonce,role},child);
  assert.equal((await service.handle({v:1,type:'HOST_UI_CONFIRM',...target,nonce,role},sender)).ok,true);
  const granted=await join;assert.equal(granted.ok,true,JSON.stringify(granted));grantId=granted.grant.id;
 }
 async function page(offset=0){
  for(let i=0;i<100;i++){
   const result=await service.handle({v:1,type:'HOST_UI_VIEW',grantId,mountId,query:{workingSet:{offset}}},child);
   if(result.state==='preparing'){await drain();continue;}
   assert.equal(result.state,'ready',JSON.stringify(result));return result.page;
  }
  assert.fail('browser-local view preparation did not settle');
 }
 const edit=(expectedRevision,action,data,extra={})=>service.handle({v:1,type:'HOST_UI_WORKING_SET',operationId:makeId(),grantId,mountId,
  expectedRevision,action,...(action==='batch'?{changes:data}:{refId:data}),...extra},child);
 async function save(action,data){
  const before=await page(),result=await edit(before.workspaceRevision,action,data);
  assert.equal(result.ok,true,JSON.stringify(result));
  const after=await page();
  assert.equal(result.workspaceRevision,before.workspaceRevision+1);
  assert.equal(after.workspaceRevision,result.workspaceRevision);
  return after;
 }
 await mount();return {mount,page,edit,save,advance:ms=>{elapsed+=ms;}};
}
const order=page=>page.workingSet.items.map(row=>row.id);
test('browser-local working-set owner admits only known references',async t=>{
 const h=await fixture(t);
 const after=await h.save('add',A);
 assert.deepEqual(order(after),[A]);
 assert.equal((await h.edit(after.workspaceRevision,'add','not-observed')).ok,false);
 assert.deepEqual(order(await h.page()),[A]);
});
test('move-top uses the complete working set even outside the first page',async t=>{
 const h=await fixture(t),initial=ids.slice(0,30);
 await h.save('batch',initial.map(add));
 const saved=await h.save('move-top',initial.at(-1));
 const expected=[initial.at(-1),...initial.slice(0,-1)];
 assert.deepEqual([...order(saved),...order(await h.page(24))],expected);
 assert.equal(saved.workingSet.total,initial.length);
 assert.equal((await h.edit(saved.workspaceRevision,'move-top',unknown)).ok,false);
 assert.equal((await h.edit(saved.workspaceRevision,'undo',initial.at(-1))).ok,false);
});
test('undo restores the exact order and selection once, only for the last add or remove',async t=>{
 const h=await fixture(t);
 await h.save('add',A);await h.save('add',B);
 const before=await h.save('add',C),removed=await h.save('remove',B);
 assert.deepEqual(order(removed),[A,C]);
 assert.equal((await h.edit(removed.workspaceRevision,'undo',C)).ok,false);
 assert.equal((await h.edit(before.workspaceRevision,'undo',B)).ok,false);
 const restored=await h.save('undo',B);
 assert.deepEqual(order(restored),[A,B,C]);
 assert.equal(restored.workingSet.currentRefId,C);
 assert.equal((await h.edit(restored.workspaceRevision,'undo',B)).ok,false);
 await h.save('add',D);
 const prior=await h.save('undo',D);
 assert.deepEqual(order(prior),[A,B,C]);assert.equal(prior.workingSet.currentRefId,C);
 await h.save('remove',C);
 assert.equal((await h.save('undo',C)).workingSet.currentRefId,C);
});
test('a new mount or deadline retires undo without losing the actual preference',async t=>{
 const h=await fixture(t);
 const result=await h.save('add',A);
 await h.mount();assert.deepEqual(order(await h.page()),[A]);
 assert.equal((await h.edit(result.workspaceRevision,'undo',A)).ok,false);
 const next=await h.save('add',B);
 h.advance(15001);
 assert.equal((await h.edit(next.workspaceRevision,'undo',B)).ok,false);
 assert.deepEqual(order(await h.page()),[A,B]);
});
test('batch edits leave other projects, untouched rows and later pages in place',async t=>{
 const h=await fixture(t),group=ids.slice(0,27);
 await h.save('add',other);
 await h.save('batch',group.map(add));
 const prior=await h.save('add',unknown);
 const after=await h.save('batch',[remove(B),add(ids[28]),remove(ids[26])]);
 const kept=[other,...group.filter(id=>id!==B&&id!==ids[26]),unknown,ids[28]];
 assert.deepEqual([...order(after),...order(await h.page(24))],kept);
 assert.equal(after.workingSet.currentRefId,unknown);
 assert.equal((await h.edit(prior.workspaceRevision,'batch',[remove(C)])).ok,false);
 assert.equal((await h.edit(after.workspaceRevision,'undo',B)).ok,false);
 assert.deepEqual([...order(await h.page()),...order(await h.page(24))],kept);
});
test('malformed, mixed-project or missing references fail atomically',async t=>{
 const h=await fixture(t),before=await h.save('add',A);
 const revision=before.workspaceRevision;
 for(const changes of [
  [],[add(B),remove(B)],[add(B),add(B)],[add(B),add(other)],[add(B),add(unknown)],
  [remove(A),add('missing')],[add(B),add('__proto__')],[add(B),add('constructor')],
  [add(B),add('bad id')],[add(B),{id:C,add:1}],[add(B),{id:C,add:true,projectId:P}],
  Array.from({length:401},(_,n)=>add('id_'+n))
 ]){
  assert.equal((await h.edit(revision,'batch',changes)).ok,false);
 }
 assert.equal((await h.edit(revision,'batch',[add(B)],{refId:B})).ok,false);
 assert.equal((await h.edit(revision,'add',B,{changes:[add(C)]})).ok,false);
 const current=await h.page();
 assert.equal(current.workspaceRevision,revision);assert.deepEqual(order(current),[A]);
});
