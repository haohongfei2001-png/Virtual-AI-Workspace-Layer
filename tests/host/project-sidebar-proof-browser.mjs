// An isolated geometry replay. Counting layout queries is deterministic even
// when the wall clock is noisy. This does not certify real account behavior.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '../b1/tooling/node_modules/playwright/index.mjs';
import {observedProjectHTML} from './fixtures/observed-project.mjs';

const project='g-p-11111111111111111111111111111111',conversation='33333333-3333-4333-8333-333333333333';
const browser=await chromium.launch({headless:true,executablePath:process.env.FREE_CHROME_EXECUTABLE||undefined,
 args:['--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>','--disable-quic']});
try{
 const page=await browser.newPage({viewport:{width:1400,height:900}});
 const url='https://panel.invalid/g/'+project+'/project';
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.href===url)return route.fulfill({contentType:'text/html',body:observedProjectHTML(project,conversation)});
  if(u.origin!=='https://panel.invalid'||!/^\/src\/[\w/-]+\.mjs$/.test(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile('.'+u.pathname)});
 });
 await page.goto(url);
 const checks=await page.evaluate(async()=>{
  const {createChatGPTAdapter}=await import('/src/host/chatgpt-adapter.mjs');
  const {createURLPolicy}=await import('/src/host/url-policy.mjs');
  const {CHATGPT_OBSERVED_PROFILE:profile}=await import('/src/host/chatgpt-observed-profile.mjs');
  const urlPolicy=createURLPolicy({origin:location.origin,profile:{projectId:({container})=>container}});
  const nav=document.querySelector('nav'),recent=nav.firstElementChild;
  nav.style.overflow='auto';
  const projects=document.createElement('div');projects.setAttribute('data-app-action-sidebar-section','');
  projects.style.height='40px';
  const part=document.createElement('div');nav.append(part);part.append(projects,recent);
  const heading=document.querySelector('#heading'),measure=heading.getBoundingClientRect.bind(heading);
  let reads=0;
  heading.getBoundingClientRect=()=>{reads++;return measure();};
  const adapter=createChatGPTAdapter({document,profile,urlPolicy});
  const binding={documentToken:'fixture',producerToken:'producer',browserDocumentId:'fixture',routeEpoch:1,origin:location.origin,expiresAt:new Date(Date.now()+60000).toISOString()};
  await adapter.start({binding,emit:async p=>({state:'accepted',localSeq:p.localSeq,receiptId:'fixture'})});
  try{
   const out={};
   reads=0;
   const before=adapter.inspect();
   out.disjointRetainsSidebar=before.ok&&!!before.sidebarPlacement&&!!before.sidebarRect&&!before.historyMaskRoots.length;
   out.noHistoryScan=reads===0;
   out.originalNativeList=before.history===document.querySelector('#list')&&before.historySource===nav;
   nav.style.overflow='visible';reads=0;
   const unclipped=adapter.inspect();
   out.overflowFallback=unclipped.ok&&reads>0&&!unclipped.sidebarPlacement;
   nav.style.overflow='auto';nav.style.width='380px';reads=0;
   adapter.inspect();out.overlapFallback=reads>0;
   nav.style.width='200px';reads=0;
   const next=adapter.inspect();
   out.separatedAgain=next.ok&&!!next.sidebarPlacement&&reads===0;
   const viewport=next.readingViewport;
   const clip=document.createElement('div'),child=document.createElement('button');
   clip.style.cssText='overflow:hidden;position:absolute;left:0;top:0;width:12px;height:12px';
   child.style.cssText='position:absolute;left:200px;top:420px;width:34px;height:34px';
   viewport.append(clip);clip.append(child);
   out.clippedButtonSafe=adapter.inspect().ok;
   child.style.position='fixed';child.style.left='720px';
   const intrusion=adapter.inspect();
   out.escapedButtonRejected=!intrusion.ok&&intrusion.projectStage==='paint';
   clip.remove();
   const duplicate=document.createElement('div');duplicate.setAttribute('data-composer-body','');
   document.querySelector('form').append(duplicate);
   out.rejectAmbiguousShadow=!adapter.inspect().ok;
   duplicate.remove();
   out.recovered=adapter.inspect().ok;
   viewport.querySelector('[role="tabpanel"]').setAttribute('aria-hidden','true');
   out.freshPanelProof=adapter.inspectStructure(next).ok===false;
   viewport.querySelector('[role="tabpanel"]').removeAttribute('aria-hidden');
   const third=document.createElement('div');part.prepend(third);
   out.rejectUnknownPartition=!adapter.inspect().sidebarPlacement;
   return out;
  }finally{await adapter.stop();}
 });
 assert(Object.values(checks).every(Boolean),JSON.stringify(checks));
 console.log(JSON.stringify({status:'PASS',checks,browser:browser.version()}));
}finally{await browser.close();}
