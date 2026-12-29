// Browser-only replay. The leading group contains no project or chat rows.
// Role/owner authorization is exercised separately by the package journeys.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '../b1/tooling/node_modules/playwright/index.mjs';

const attrs='data-sidebar-recents data-app-action-sidebar-section data-app-action-sidebar-section-collapsed data-app-action-sidebar-section-heading';
const html=`<!doctype html><style>
 body{margin:0}nav,.column{display:flex;flex-direction:column}
 nav{margin-top:52px;width:226px;height:715px}header{height:79px;flex:none}
 #scroll{overflow:auto;position:relative;height:636px}
 .column{position:relative}#groups{display:contents}
 .column>:first-child{height:92px}section{position:relative}
 #head,#recent{padding-bottom:20px}#head section{height:410px}
 #project section{height:1756px}#recent section{height:518px}
 [data-va-sidebar-slot]{flex:none;height:var(--va-slot-height)}
 main{position:absolute;inset:0 0 0 226px}main header{height:52px}
 #reading{height:700px}main form{height:52px}
 </style><nav role=navigation><header><button>New</button></header>
 <div id=scroll data-app-action-sidebar-scroll><div class=column><div></div>
 <div id=groups>
  <div id=head data-sidebar-project-container-id><section ${attrs}><button>Native group</button></section></div>
  <div id=project><section ${attrs}><button data-app-action-sidebar-project-row>Project</button></section></div>
  <div id=recent><div data-sidebar-project-container-id><section ${attrs}><div id=history><button data-sidebar-chatgpt-conversation-key>Recent</button></div></section></div></div>
 </div></div></div></nav><main><header></header><div id=reading></div><form></form></main>`;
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
 const result=await page.evaluate(async()=>{
  const {nativeSidebarComposition}=await import('/src/host/native-sidebar-composition.mjs');
  const source=document.querySelector('nav'),get=id=>document.getElementById(id);
  const [groups,scroll,head,project,recent,history]=['groups','scroll','head','project','recent','history'].map(get);
  const owned=document.createElement('section');owned.dataset.vaSidebarSlot='';
  owned.style.setProperty('--va-slot-height','128px');
  const compose=()=>nativeSidebarComposition({document,source,history,isOwnedSurface:n=>n===owned});
  const native=[head,project,recent],original=native.map(n=>n.offsetTop),r={};
  const p=compose();
  r.partition=p?.before===head&&p.leading===head&&p.project===project&&p.recent===recent&&p.scrollPort===scroll;
  r.visible=p?.rect?.height===128&&p.rect.width>=180&&p.rect.y===223;
  p.parent.insertBefore(owned,p.before);
  r.measured=p.measure(owned)?.height===128;
  r.inFlow=native.every((n,i)=>n.parentNode===groups&&n.offsetTop===original[i]+128);
  r.readmitted=compose()?.slot===owned;
  r.nativeClicks=native.every(n=>{
   const button=n.querySelector('button');button.scrollIntoView({block:'center'});
   const b=button.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===button;
  });
  const last=scroll.scrollTop;
  r.offscreen=last>0&&compose()?.rect===null&&p.measure(owned)===null&&scroll.scrollTop===last;
  scroll.scrollTop=128;
  const m=p.measure(owned);
  r.clipped=m?.height===92&&m.contentRect.height===128;
  scroll.scrollTop=0;
  const extra=document.createElement('div');
  groups.append(extra);r.extra=!compose()&&!p.measure(owned);extra.remove();
  groups.insertBefore(owned,project);r.misplaced=!compose()&&!p.measure(owned);
  groups.insertBefore(owned,head);
  const saved=project.querySelector('button');
  saved.removeAttribute('data-app-action-sidebar-project-row');r.noProject=!compose()&&!p.measure(owned);
  saved.setAttribute('data-app-action-sidebar-project-row','');
  head.firstElementChild.append(extra);extra.setAttribute('data-sidebar-chatgpt-conversation-key','');
  r.conflict=!compose()&&!p.measure(owned);extra.remove();
  project.style.position='absolute';r.outOfFlow=!compose();project.style.position='';
  scroll.style.overflow='visible';r.scrollLost=!compose()&&!p.measure(owned);scroll.style.overflow='';
  groups.style.display='grid';r.wrongParent=!compose()&&!p.measure(owned);groups.style.display='';
  owned.remove();r.restored=native.every((n,i)=>groups.children[i]===n&&n.offsetTop===original[i]);
  head.remove();
  const old=compose();r.legacy=old?.before===project&&old.recent===recent&&!old.leading;
  groups.prepend(owned);r.legacyMeasured=old?.measure(owned)?.height===128;
  owned.remove();groups.prepend(head);
  // A retired sidebar loses its old frame. Restoration requires the same
  // partition, including the middle management region, in original order.
  const {createFlowMountSurface}=await import('/src/navigation/flow-mount-surface.mjs');
  const surface=createFlowMountSurface({document,createFrameURL:({role})=>'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/'+role+'.html'});
  const main=document.querySelector('main'),[header,reading,composer]=main.children;
  const inspection={ok:true,regionEpoch:1,header,reading,composer,protectedRegions:[header,composer],
    sidebarPlacement:compose(),flowSeam:{version:'native-flow-seam-v1',roots:[main],shells:[]}};
  const handle=await surface.mount({binding:{documentToken:'pane-sidebar-fixture'}},inspection);
  r.dual=surface.showWorkspace(handle)&&surface.visibility(handle)?.sidebar===true;
  const frame=surface.frames(handle).find(s=>s.role==='sidebar').frame;
  const active=nativeSidebarComposition({document,source,history,isOwnedSurface:surface.isOwnedSurface});
  r.slot=active?.slot===frame.parentElement&&!!active.measure(active.slot);
  surface.retireRole(handle,'sidebar');
  r.retired=!frame.isConnected&&!surface.visibility(handle)?.sidebar;
  const replacement=project.cloneNode(true);
  project.replaceWith(replacement);
  r.stale=surface.restoreRole(handle,'sidebar')===null;
  replacement.replaceWith(project);
  const fresh=surface.restoreRole(handle,'sidebar')?.frame;
  r.renewed=!!fresh&&fresh!==frame&&fresh.isConnected&&fresh.parentElement.nextElementSibling===head;
  r.reopened=surface.showWorkspace(handle)&&surface.visibility(handle)?.sidebar===true;
  surface.dispose(handle);
  r.clean=!document.querySelector('[data-va-owned]')&&native.every((n,i)=>groups.children[i]===n&&n.offsetTop===original[i]);
  return r;
 });
 assert.equal(Object.keys(result).length,25);
 for(const [name,value] of Object.entries(result))assert.equal(value,true,name);
 console.log(JSON.stringify({status:'PASS',checks:Object.keys(result).length,evidence:'SYNTHETIC_CHROMIUM'}));
}finally{await browser.close();}
