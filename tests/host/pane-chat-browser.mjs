// Storage-free, synthetic pane replay. All requests are intercepted locally.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '../b1/tooling/node_modules/playwright/index.mjs';

const url='https://pane.invalid/g/g-p-11111111111111111111111111111111-test/c/33333333-3333-4333-8333-333333333333';
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
 body{margin:0}header{position:fixed;inset:0 0 auto 227px;height:52px;pointer-events:none;z-index:30}
 [data-app-shell-main-titlebar]{height:100%;display:flex;align-items:center;justify-content:space-between}
 header button{pointer-events:auto;height:36px;width:200px}
 [data-app-shell-main-pane]{position:fixed;inset:0 0 0 227px}
 #stage{position:relative}
 #port{box-sizing:border-box;overflow:auto;height:100vh;padding-top:84px}
 #reading{display:flex;flex-direction:column;overflow:clip}
 [data-thread-user-message-navigation-content]{width:808px;margin:auto}
 p{width:768px;height:52px;margin:0 auto}
 #bar{position:absolute;bottom:0;width:100%}
 [data-thread-scroll-footer]{position:relative;padding-bottom:24px}
 form{display:flex;width:768px;margin:auto;height:52px}
 textarea{flex:1}
 </style><body><main data-app-shell-main-surface tabindex="-1">
 <header data-app-shell-titlebar><div data-app-shell-main-titlebar><button>项目</button><button>分享</button></div></header>
 <div data-app-shell-main-pane><div id=stage><div id=port role=region tabindex=0 data-app-action-timeline-scroll>
 <div id=reading><div data-thread-user-message-navigation-content>${'<p>合成长文</p>'.repeat(360)}</div></div>
 <div id=bar><div data-thread-scroll-footer><button id=latest style="opacity:0;pointer-events:none;position:absolute;left:50%;top:-56px;width:32px;height:32px">到底部</button><form data-chatgpt-composer data-composer-placement=thread>
 <textarea>未发送的文字</textarea><button type=button>添加</button></form></div></div>
 </div></div></div></main></body></html>`;
const browser=await chromium.launch({headless:true,...(process.env.FREE_CHROME_EXECUTABLE?{executablePath:process.env.FREE_CHROME_EXECUTABLE}:{}),args:['--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>']});
try{
 let passed=0;
 for(const kind of ['original','thread-find']){
 const fixture=kind==='original'?html:html
  .replace('data-app-action-timeline-scroll>', 'data-app-action-timeline-scroll data-thread-reading>')
  .replace('<form data-chatgpt-composer','<div data-thread-composer-backdrop><form data-thread-find-composer')
  .replace('</form>','</form></div>');
 const page=await browser.newPage({viewport:{width:1411,height:831}});
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.href===url)return route.fulfill({contentType:'text/html',body:fixture});
  if(u.origin!=='https://pane.invalid'||!/^\/src\/[\w/-]+\.mjs$/.test(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile('.'+u.pathname)});
 });
 await page.goto(url);
 const result=await page.evaluate(async()=>{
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
  r.enterOnceMore=surface.showWorkspace(handle);
  surface.dispose(handle);adapter.stop();await frame();
  r.cleanup=!document.querySelector('[data-va-owned]')&&bounds(form)===initial&&port.scrollTop===10275&&getComputedStyle(reading).visibility==='visible';
  r.draft=editor.value==='未发送的文字'&&editor.selectionStart===1&&editor.selectionEnd===4;
  return r;
 });
 for(const [name,value] of Object.entries(result))assert.equal(value,true,name+' '+JSON.stringify(result));
 passed+=Object.keys(result).length;
 await page.close();
 }
 console.log(JSON.stringify({status:'PASS',checks:passed,evidence:'SYNTHETIC_CHROMIUM'}));
}finally{await browser.close();}
