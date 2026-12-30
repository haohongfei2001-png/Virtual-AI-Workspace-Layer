import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '../b1/tooling/node_modules/playwright/index.mjs';

// Real frame scroll, reload and focus. The owner and transport are synthetic.
const browser=await chromium.launch({headless:true,args:['--disable-background-networking'],
 ...(process.env.FREE_CHROME_EXECUTABLE?{executablePath:process.env.FREE_CHROME_EXECUTABLE}:{})});
try{
 const origin='http://127.0.0.1',context=await browser.newContext(),errors=[];
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url()),path=url.pathname;
  if(url.origin!==origin)return route.abort();
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><textarea id="native">UNSENT FIXTURE</textarea><iframe src="/frame" width="900" height="560"></iframe>'});
  if(path==='/frame')return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/frame-shell.css"><body data-frame-role="workspace"><main></main>'});
  if(path==='/frame-shell.css')return route.fulfill({contentType:'text/css',body:await readFile(new URL('../../extension/frame-shell.css',import.meta.url))});
  if(!/^\/src\/(?:host|navigation|data|b1)\/[a-z0-9-]+\.mjs$/.test(path))return route.abort();
  const body=await readFile(new URL('../..'+path,import.meta.url));
  return route.fulfill({contentType:'text/javascript',body});
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/');
 const frame=page.frames().find(f=>f.url()===origin+'/frame');assert(frame);
 async function mount(){
  await frame.evaluate(async()=>{
   const {createFreeFrameClient}=await import('/src/host/free-frame-client.mjs');
   const {createNavigation}=await import('/src/navigation/navigation.mjs');
   const role='workspace',scope='scopeA',id='33333333-3333-4333-8333-333333333333',nativeUrl=location.origin+'/c/'+id;
   const items=Array.from({length:40},(_,i)=>({id:i?'unknown_'+i:id,scope,displayTitle:'Window '+i,nativeTitle:'Window '+i,nativeUrl:i?null:nativeUrl,available:true,membership:'UNKNOWN',projectId:null,segment:null}));
   const empty={items:[],total:0,offset:0,limit:8,hasMore:false,inventoryTotal:0};
   const dto={protocol:'vaiwl-free-frame/1',role,scope,completeSnapshot:false,segment:0,viewSession:{H:30,T:20000,Z:'UTC',policyRevision:0},
    navigation:{hasNewer:false,hasOlder:false,maxSegment:0},groups:empty,entries:{noProject:empty,unknown:{items,total:40,inventoryTotal:40,offset:0,limit:40,hasMore:false}},selection:null,current:{refId:id,nativeUrl,projectId:null}};
   const plan={mode:'same-target',bodyProofId:'body-proof',planRevision:4,target:{kind:'resolved',entity:'conversation',nativeId:id,navigationURL:nativeUrl,liveHandle:null}};
   const grant={id:'grant',role,mountId:'mount',uiDocumentId:'ui',parentDocumentId:'parent',scopeGrantId:'scope',expiresAt:new Date(Date.now()+20000).toISOString()};
   const runtime={
    connect:()=>({onMessage:{addListener(fn){globalThis.receive=fn;},removeListener(){}},onDisconnect:{addListener(){},removeListener(){}},disconnect(){}}),
    async sendMessage(m){
     if(m.type==='HOST_UI_VIEW')return {ok:true,state:'ready',page:dto,navigation:[{refId:id,plan,targetKey:'key'}]};
     if(m.type==='HOST_UI_RESUME')return {ok:true,resume:structuredClone(parent.lastLayout)};
     if(m.type==='HOST_UI_SAVE_VIEW'){
      parent.lastLayout=structuredClone({query:m.expectedQuery,view:m.view});
      calls.push(['save',m.view.scroll]);return {ok:true};
     }
     if(m.type==='HOST_UI_DISPATCH_CURRENT'){calls.push(['dispatch']);return {ok:true,state:'already-current'};}
     return {ok:true,grant};
    }
   };
   globalThis.calls=[];
   globalThis.client=createFreeFrameClient({document,runtime,role,parentOrigin:location.origin,privateRoot:document.querySelector('main'),
    navigationFactory:options=>globalThis.nav=createNavigation(options)});
   if(!await client.start())throw Error('fixture-join-failed');
  });
  await frame.waitForFunction(()=>globalThis.nav?.roots()?.workspace?.scroller?.scrollHeight>nav.roots()?.workspace?.scroller?.clientHeight);
 }
 await mount();
 // All in one task, ahead of the first native scroll event.
 const captured=await frame.evaluate(()=>{
  calls.length=0;nav.roots().workspace.scroller.scrollTop=263;
  window.dispatchEvent(new PageTransitionEvent('pagehide'));
  return calls;
 });
 assert.deepEqual(captured,[['save',263]]);
 await Promise.all([page.waitForEvent('framenavigated',f=>f===frame),frame.evaluate(()=>{nav.roots().workspace.scroller.scrollTop=356;location.reload();})]);
 await mount();
 assert.equal(await frame.evaluate(()=>nav.roots().workspace.scroller.scrollTop),356);
 await frame.evaluate(()=>{
  calls.length=0;
  const page=nav.roots().workspace.scroller;page.scrollTop=407;
  page.querySelector('a[data-ref-id]').click();
 });
 await frame.waitForFunction(()=>nav.view().mode==='reading');
 assert.deepEqual(await frame.evaluate(()=>calls),[['save',407],['dispatch']]);
 assert.equal(await frame.evaluate(()=>{
  receive({type:'VAIWL_UI_WORKSPACE_ENTERED'});
  return nav.roots().workspace.scroller.scrollTop;
 }),407);
 // The parent can switch to native reading before the visibility receipt.
 assert.deepEqual(await frame.evaluate(()=>{
  calls.length=0;nav.roots().workspace.scroller.scrollTop=509;
  nav.enterReading(false);receive({type:'VAIWL_UI_SURFACE_STATE',revision:1,visible:false});
  return calls;
 }),[['save',509]]);
 await frame.evaluate(()=>{receive({type:'VAIWL_UI_SURFACE_STATE',revision:2,visible:true});receive({type:'VAIWL_UI_WORKSPACE_ENTERED'});});
 for(const kind of ['show-workspace','search-known']){
  const result=await frame.evaluate(async kind=>{
   nav.roots().workspace.scroller.focus({preventScroll:true});
   nav.present({kind});
   const native=parent.document.querySelector('#native');
   native.focus();native.setSelectionRange(2,7);
   await Promise.resolve();
   return [parent.document.activeElement===native,native.value,native.selectionStart,native.selectionEnd];
  },kind);
  assert.deepEqual(result,[true,'UNSENT FIXTURE',2,7],kind+' should respect the newer native focus');
 }
 assert.equal(await frame.evaluate(async()=>{
  nav.present({kind:'search-known'});await Promise.resolve();
  return nav.roots().workspace.shadow.activeElement?.tagName;
 }),'INPUT','an uninterrupted search still focuses its input');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({kind:'WEB_MECHANISM_ONLY',browser:browser.version(),reloadScroll:356,workspaceReturnScroll:407,nativeFocusPreserved:true}));
}finally{await browser.close();}
