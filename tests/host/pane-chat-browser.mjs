// Storage-free, synthetic pane replay. All requests are intercepted locally.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '../b1/tooling/node_modules/playwright/index.mjs';
import {observedProjectHTML} from './fixtures/observed-project.mjs';

const project='g-p-11111111111111111111111111111111',chat='33333333-3333-4333-8333-333333333333';
const threadUrl='https://pane.invalid/g/'+project+'-test/c/'+chat;
import {originalThread,findThread} from './fixtures/observed-thread.mjs';
const browser=await chromium.launch({headless:true,...(process.env.FREE_CHROME_EXECUTABLE?{executablePath:process.env.FREE_CHROME_EXECUTABLE}:{}),args:['--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>']});
try{
 let passed=0;
 for(const kind of ['original','thread-find','project']){
 const url=kind==='project'?'https://pane.invalid/g/'+project+'/project':threadUrl;
 const fixture=kind==='project'?observedProjectHTML(project,chat):kind==='original'?originalThread:findThread;
 const page=await browser.newPage({viewport:{width:1411,height:831}});
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.href===url)return route.fulfill({contentType:'text/html',body:fixture});
  if(u.origin!=='https://pane.invalid'||!/^\/src\/[\w/-]+\.mjs$/.test(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile('.'+u.pathname)});
 });
 await page.goto(url);
 const exercise=async kind=>{
  const {createChatGPTAdapter}=await import('/src/host/chatgpt-adapter.mjs');
  const {CHATGPT_OBSERVED_PROFILE:profile}=await import('/src/host/chatgpt-observed-profile.mjs');
  const {createURLPolicy}=await import('/src/host/url-policy.mjs');
  const {createFlowMountSurface}=await import('/src/navigation/flow-mount-surface.mjs');
  const surface=createFlowMountSurface({document,createFrameURL:({role})=>'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/'+role+'.html'});
  const adapter=createChatGPTAdapter({document,profile,urlPolicy:createURLPolicy({origin:location.origin,nativeProjectGrammar:profile.nativePaneFlow}),
   isOwnedSurface:surface.isOwnedSurface,isReadingProbeSurface:surface.isReadingProbeSurface,isOwnedMask:surface.isMasked});
  const binding={documentToken:'pane-chat',producerToken:'pane-chat',browserDocumentId:'pane-chat',routeEpoch:1,origin:location.origin,expiresAt:new Date(Date.now()+30000).toISOString()};
  await adapter.start({binding,emit:async p=>({state:'accepted',localSeq:p.localSeq,receiptId:'synthetic'})});
  const q=s=>document.querySelector(s),port=q('#port'),bar=q('#bar'),reading=q('#reading'),editor=q('textarea'),form=q('form');
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const bounds=n=>{const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height].join(',');};
  const validSlot=s=>!!s&&s.x===243&&s.y===60&&s.width===32&&s.height===32;
  const r={};
  if(kind==='project'){
   // A wrapping title, native tool row or multiline editor moves the panel
   // without changing its identity or the outer viewport dimensions.
   const panel=q('#project-panel'),wrapper=document.createElement('div'),sheet=document.createElement('style');
   wrapper.style.cssText='display:flex;flex-direction:column';panel.replaceWith(wrapper);wrapper.append(panel);
   document.head.append(sheet);await frame();
   const handle=await surface.mount({binding},adapter.inspect());
   const slot=surface.frames(handle)[0].frame,board=slot.parentElement;
   const checkSlot=async height=>{
    sheet.textContent='form{height:'+height+'px!important}';await frame();
    const y=panel.getBoundingClientRect().top,prior=bounds(form);
    const needs=surface.needsNativeBaselineRefresh(handle);
    const next=needs&&surface.refreshNativeBaseline(handle,()=>adapter.inspect());
    const shown=surface.showWorkspace(handle);await frame();
    const area=board.getBoundingClientRect();
    const valid=shown&&surface.visibility(handle).workspace&&area.top===y&&area.bottom<=q('#project-scroll').getBoundingClientRect().bottom&&
     bounds(form)===prior&&form.getBoundingClientRect().height===height&&editor.value==='fixture draft'&&slot.isConnected&&slot===surface.frames(handle)[0].frame;
    surface.showReading(handle);await frame();
    return needs&&!!next?.ok&&valid&&panel.getBoundingClientRect().top===y&&bounds(form)===prior&&!surface.needsNativeBaselineRefresh(handle);
   };
   r.projectGrow=await checkSlot(148);
   r.projectShrink=await checkSlot(52);
   surface.dispose(handle);adapter.stop();return r;
  }
  if(kind==='after-reload'){
   // The synthetic host restores its draft height and reading position
   // before mount. This checks the fresh layout, not account persistence.
   const latest=q('#latest');latest.style.cssText+=';opacity:1;pointer-events:auto';
   form.style.height='124px';port.scrollTop=14519;editor.setSelectionRange(1,4);await frame();
   const control=bounds(form),extent=port.scrollHeight;
   const handle=await surface.mount({binding},adapter.inspect());
   let jumps=0;
   latest.addEventListener('click',e=>{if(e.isTrusted){jumps++;port.scrollTop=extent;}});
   if(!surface.showWorkspace(handle))throw Error('fresh pane after reload');
   await frame();
   return async()=>{
    await frame();
    const state={reading:!surface.visibility(handle).workspace&&getComputedStyle(reading).visibility==='visible',
     position:port.scrollHeight===extent&&port.scrollTop===14519,composer:bounds(form)===control&&editor.value==='未发送的文字'&&editor.selectionStart===1&&editor.selectionEnd===4};
    return {state,finish:()=>{const ok=jumps===1&&port.scrollTop===extent-port.clientHeight;surface.dispose(handle);adapter.stop();return ok;}};
   };
  }
  // The native router can keep an old thread in a non-rendering sibling
  // of the active split. Its elements still match every raw selector.
  if(kind==='thread-find'){
   const area=document.createElement('div'),cached=document.createElement('div'),live=document.createElement('div');
   const main=port.closest('main'),past=main.cloneNode(true);
   area.setAttribute('data-app-shell-active-page','');area.style.display='contents';
   for(const node of [cached,live]){
    node.setAttribute('data-app-shell-page-surface','');node.setAttribute('data-app-shell-split','');
    node.style.display='contents';
   }
   for(const node of past.querySelectorAll('[id]'))node.removeAttribute('id');
   cached.style.display='none';main.replaceWith(area);area.append(cached,live);live.append(main);cached.append(past);
   const current=()=>{const a=adapter.inspect();return a.ok&&a.reading===reading&&a.composer===bar&&a.readingViewport===port&&validSlot(a.returnSlot);};
   r.cachedThreadExcluded=current();
   cached.style.display='contents';r.secondRenderedThreadRejected=!adapter.inspect().ok;
   cached.style.visibility='hidden';r.invisibleSiblingNotCache=!adapter.inspect().ok;
   cached.style.cssText='display:none';cached.removeAttribute('data-app-shell-split');
   r.unrelatedHiddenThreadRejected=!adapter.inspect().ok;
   cached.setAttribute('data-app-shell-split','');
   const fallback=bar.nextSibling;
   bar.remove();r.noComposerBorrowed=!adapter.inspect().ok;
   port.insertBefore(bar,fallback);r.activeThreadRestored=current();
  }
  port.scrollTop=10275;editor.setSelectionRange(1,4);await frame();
  const initial=bounds(form);
  r.reading=port.scrollTop===10275&&form.getBoundingClientRect().y===755;
  const before=adapter.inspect();
  r.profile=before.ok&&before.reading===reading&&before.readingViewport===port&&before.composer===bar;
  r.slot=validSlot(before.returnSlot);
  const control=document.createElement('button');
  control.style.cssText='position:fixed;top:60px;left:243px;width:32px;height:32px;border:0;padding:0;z-index:30;border-radius:9px';
  document.body.append(control);adapter.setReturnControl(control);
  r.realHit=adapter.isReturnSlotCurrent(before)&&document.elementFromPoint(259,76)===control;
  const blocker=document.createElement('button');
  blocker.style.cssText='position:fixed;top:64px;left:248px;width:2px;height:2px;padding:0;border:0;pointer-events:none';
  reading.append(blocker);
  r.betweenProbes=!adapter.isReturnSlotCurrent(before)&&!adapter.inspect().returnSlot;
  blocker.remove();adapter.setReturnControl(null);control.remove();
  blocker.style.cssText='position:fixed;inset:60px auto auto 243px;width:32px;height:32px;z-index:40';
  document.body.append(blocker);
  r.obstruction=!adapter.inspect().returnSlot;blocker.remove();
  const extra=document.createElement('div');extra.textContent='工具';bar.append(extra);
  r.unverified=!adapter.inspect().ok;extra.remove();
  const clean=adapter.inspect();
  r.recovered=validSlot(clean.returnSlot);
  const handle=await surface.mount({binding},clean);
  const height=port.scrollHeight,latest=q('#latest');
  latest.style.opacity='1';latest.style.pointerEvents='auto';
  r.shown=surface.showWorkspace(handle);
  await frame();
  const workspace=surface.frames(handle)[0].frame.parentElement,b=workspace.getBoundingClientRect();
  r.workspace=surface.visibility(handle)?.workspace&&b.y>=52&&b.bottom<=form.getBoundingClientRect().y;
  r.mask=getComputedStyle(reading).interactivity==='inert';
  r.unchangedPort=port.scrollTop===10275&&port.scrollHeight===height;
  const l=latest.getBoundingClientRect();
  r.nativeJump=document.elementFromPoint(l.x+16,l.y+16)===latest;
  r.still=bounds(form)===initial;
  r.inputHit=document.elementFromPoint(550,780)===editor;
  surface.showReading(handle);await frame();
  r.scroll=port.scrollTop===10275;
  r.original=bounds(form)===initial&&bar.contains(form)&&form.contains(editor);
  r.again=validSlot(adapter.inspect().returnSlot)&&surface.showWorkspace(handle);
  surface.showReading(handle);port.scrollTop=0;await frame();
  r.atTop=surface.showWorkspace(handle)&&workspace.getBoundingClientRect().y===52&&port.scrollTop===0&&port.scrollHeight===height;
  surface.showReading(handle);port.scrollTop=10275;await frame();
  // First rebase after the native jump button appears. Further updates
  // change only the size of the same editor and the scrollport padding.
  const rebase=()=>surface.refreshNativeBaseline(handle,()=>adapter.inspect())?.ok===true;
  r.jumpBaseline=surface.needsNativeBaselineRefresh(handle)&&rebase()&&!surface.needsNativeBaselineRefresh(handle);
  const sheet=document.createElement('style');document.head.append(sheet);
  const checkGrowth=async(height,padding)=>{
   sheet.textContent='form{height:'+height+'px}#port{padding-top:'+padding+'px}';await frame();
   const b=bounds(form),scroll=port.scrollTop,extent=port.scrollHeight;
   const fresh=surface.needsNativeBaselineRefresh(handle)&&rebase()&&!surface.needsNativeBaselineRefresh(handle);
   const shown=surface.showWorkspace(handle);await frame();
   const jump=latest.getBoundingClientRect(),area=workspace.getBoundingClientRect();
   const valid=shown&&surface.visibility(handle).workspace&&form.getBoundingClientRect().height===height&&bounds(form)===b&&port.scrollTop===scroll&&port.scrollHeight===extent&&
    area.top===52&&area.bottom<=jump.top&&document.elementFromPoint(jump.x+16,jump.y+16)===latest&&
    document.elementFromPoint(550,form.getBoundingClientRect().y+18)===editor;
   surface.showReading(handle);await frame();
   return fresh&&valid&&bounds(form)===b&&port.scrollTop===scroll&&port.scrollHeight===extent;
  };
  r.grown=await checkGrowth(136,84);
  r.shifted=await checkGrowth(136,96);
  r.shrunk=await checkGrowth(52,84);
  r.enterOnceMore=surface.showWorkspace(handle);
  surface.dispose(handle);adapter.stop();await frame();
  r.cleanup=!document.querySelector('[data-va-owned]')&&bounds(form)===initial&&port.scrollTop===10275&&getComputedStyle(reading).visibility==='visible';
  r.draft=editor.value==='未发送的文字'&&editor.selectionStart===1&&editor.selectionEnd===4;
  return r;
 };
 const result=await page.evaluate(exercise,kind);
 for(const [name,value] of Object.entries(result))assert.equal(value,true,name+' '+JSON.stringify(result));
 passed+=Object.keys(result).length;
 if(kind==='thread-find'){
  await page.reload();
  const check=await page.evaluateHandle(exercise,'after-reload');
  await page.getByRole('button',{name:'返回原生阅读',exact:true}).click({timeout:3500});
  const native=await check.evaluateHandle(next=>next());
  assert.deepEqual(await native.evaluate(n=>n.state),{reading:true,position:true,composer:true});
  await page.locator('#latest').click({timeout:3500});
  assert.equal(await native.evaluate(n=>n.finish()),true);
  passed+=4;
 }
 await page.close();
 }
 console.log(JSON.stringify({status:'PASS',checks:passed,evidence:'SYNTHETIC_CHROMIUM'}));
}finally{await browser.close();}
