// Synthetic layout and input continuity only. No connection to a native host.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '../b1/tooling/node_modules/playwright/index.mjs';
const html=`<!doctype html><style>
  body{margin:0}header{position:fixed;top:0;left:226px;right:0;height:52px;z-index:30;pointer-events:none}
  [data-app-shell-main-pane]{position:fixed;inset:0 0 0 226px;padding-top:52px}
  [role=main]{height:calc(100vh - 52px);overflow:auto}
  .contents{display:contents}.column{display:flex;flex-direction:column}
  #grid{display:grid;grid-template-rows:1fr 52px calc(50vh - 42px) 16px;height:100vh;margin-top:-52px}
  #entry{grid-row:2} form{display:flex;width:75%;margin:auto;height:52px}
  #suggestions{display:grid;grid-row:3/span 2;grid-template-rows:subgrid}
  #suggestions section{position:relative;margin:20px auto;width:75%;height:52px}
  [data-composer-mode]{position:absolute;inset:0}
  #icon{position:absolute;width:12px;height:12px;left:50%;top:50%;transform:translate(-50%,-50%)}
  </style><header><div></div></header><main data-app-shell-main-surface tabindex="-1">
  <div data-app-shell-main-pane><div data-app-shell-focus-area><div role=main>
  <div class="contents"><div class="column" style="position:relative"><div id=grid>
  <div id=welcome class="column"><h1 inert><span><a data-discover title="Welcome" href="/welcome">Welcome</a></span></h1>
  <h1><span><a data-discover title="Welcome" href="/welcome">Welcome</a></span></h1></div>
  <div class="contents">
    <div id=entry><div><form data-chatgpt-composer data-composer-placement=home><textarea>keep this</textarea><button type=button>Attach</button></form></div></div>
    <div id=suggestions><section><button data-composer-mode>Mode</button><svg id=icon aria-hidden="true"></svg></section></div>
  </div></div></div></div></div></div></div></main>`;
const browser=await chromium.launch({headless:true,...(process.env.FREE_CHROME_EXECUTABLE?{executablePath:process.env.FREE_CHROME_EXECUTABLE}:{}),args:['--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>']});
try{
 const page=await browser.newPage({viewport:{width:1206,height:831}});
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='https://pane.invalid')return route.abort();
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
  if(!/^\/src\/[\w/-]+\.mjs$/.test(url.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile('.'+url.pathname)});
 });
 await page.goto('https://pane.invalid/');
 const streamed=await page.evaluate(async()=>{
  const {CHATGPT_OBSERVED_PROFILE:profile}=await import('/src/host/chatgpt-observed-profile.mjs');
  const {createChatGPTAdapter}=await import('/src/host/chatgpt-adapter.mjs');
  const {createURLPolicy}=await import('/src/host/url-policy.mjs');
  createChatGPTAdapter({document,profile,urlPolicy:createURLPolicy({origin:location.origin})});
  const {profileElement}=await import('/src/host/native-surface-boundary.mjs');
  const {createNativeInputRisk}=await import('/src/host/native-input-risk.mjs');
  const {nestedHomeFlowSeam}=await import('/src/host/native-home-flow-seam.mjs');
  const grid=document.querySelector('#grid'),entry=document.querySelector('#entry'),welcome=document.querySelector('#welcome');
  const original=entry.innerHTML;
  grid.setAttribute('data-anchor-first-row','');entry.setAttribute('data-streamed-home-composer','');
  entry.innerHTML='<div data-home-feed-composer><form data-thread-find-composer data-composer-placement="home"><div data-composer-body><div role="textbox" contenteditable="true">draft</div></div></form></div>';
  const form=entry.querySelector('form'),composer=()=>profileElement(document,profile,profile.nativeHomeLayout.composer);
  const reading=()=>profileElement(document,profile,profile.nativeHomeLayout.reading);
  const matched=reading()===welcome&&composer()===form&&!!nestedHomeFlowSeam({document,reading:reading(),composer:composer(),nativePaneFlow:profile.nativePaneFlow});
  const risk=createNativeInputRisk({document,profile})();
  const clone=form.cloneNode(true);form.after(clone);const duplicate=!composer();clone.remove();
  form.dataset.composerPlacement='thread';const wrongRoute=!composer()&&!reading();form.dataset.composerPlacement='home';
  const editor=form.querySelector('[role="textbox"]');editor.remove();const missing=!composer();
  entry.innerHTML=original;entry.removeAttribute('data-streamed-home-composer');grid.removeAttribute('data-anchor-first-row');
  return {matched,duplicate,missing,wrongRoute,draft:risk.state==='unknown'&&risk.flags.includes('composer')};
 });
 assert.deepEqual(streamed,{matched:true,duplicate:true,missing:true,wrongRoute:true,draft:true});
 const result=await page.evaluate(async()=>{
  const {nestedHomeFlowSeam}=await import('/src/host/native-home-flow-seam.mjs');
  const {createFlowMountSurface}=await import('/src/navigation/flow-mount-surface.mjs');
  const reading=document.querySelector('#welcome'),composer=document.querySelector('form'),editor=composer.querySelector('textarea');
  const header=document.querySelector('header'),mode=document.querySelector('[data-composer-mode]'),icon=document.querySelector('#icon');
  const seam=(nativePaneFlow='pane-v1')=>nestedHomeFlowSeam({document,reading,composer,nativePaneFlow});
  const disabled=!seam(null),button=document.createElement('button');
  reading.append(button);const rejectedControl=!seam();button.remove();
  const copy=reading.querySelector('h1[inert]'),link=reading.querySelector('h1:not([inert]) a');
  copy.inert=false;const duplicate=!seam();copy.inert=true;
  const other=link.cloneNode(true);reading.append(other);const extraLink=!seam();other.remove();
  const nested=seam();if(!nested)return {error:'missing grid seam'};
  const coords=()=>[composer,mode].map(n=>{const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height].join(',');}).join(' ');
  const before=coords(),formParent=composer.parentElement;editor.setSelectionRange(1,4);
  const inspection={ok:true,header,reading,composer,protectedRegions:[header,composer],homeLayoutNodes:[nested.root],regionEpoch:1,
   flowSeam:{version:'native-flow-seam-v1',roots:[nested.root],shells:[],externalSeam:nested.externalSeam,composerMember:nested.composerMember}};
  const surface=createFlowMountSurface({document,createFrameURL:({role})=>'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/'+role+'.html'});
  const handle=await surface.mount({binding:{documentToken:'pane-fixture'}},inspection);
  const shown=surface.showWorkspace(handle);
  if(!shown)return {error:surface.activeLayoutFailure(handle),geometry:surface.activeLayoutGeometry(handle)};
  const workspace=surface.frames(handle)[0].frame.parentElement,b=workspace.getBoundingClientRect();
  const same=coords()===before&&composer.parentElement===formParent,mask=getComputedStyle(reading).interactivity==='inert';
  const wait=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const replacement=icon.cloneNode(true);icon.replaceWith(replacement);await wait();
  const blocked=!surface.visibility(handle).workspace;replacement.replaceWith(icon);
  const again=surface.showWorkspace(handle);
  reading.append(button);await wait();const nativeFirst=!surface.visibility(handle).workspace;button.remove();
  surface.dispose(handle);
  return {disabled,rejectedControl,duplicate,extraLink,shown,mask,same,top:b.y,blocked,again,nativeFirst,
   linkRestored:link.checkVisibility({checkVisibilityCSS:true})&&link.getAttribute('href')==='/welcome'&&link.closest('h1')===copy.nextElementSibling,
   restored:coords()===before&&editor.value==='keep this'&&editor.selectionStart===1&&editor.selectionEnd===4&&
    getComputedStyle(reading).visibility==='visible'&&!document.querySelector('[data-va-owned]')};
 });
 assert.deepEqual(result,{disabled:true,rejectedControl:true,duplicate:true,extraLink:true,shown:true,mask:true,same:true,top:52,blocked:true,again:true,nativeFirst:true,linkRestored:true,restored:true});
 console.log(JSON.stringify({status:'PASS',checks:Object.keys(result).length+Object.keys(streamed).length,evidence:'SYNTHETIC_CHROMIUM'}));
}finally{await browser.close();}
