// In-memory Chromium. The wrapper below simulates a verified same-space owner.
// Actual authority, expiry and field conflict checks live in the companion Node test.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../b1/tooling/package.json',import.meta.url))('playwright');
const browser=await chromium.launch({headless:true,...(process.env.FREE_CHROME_EXECUTABLE?{executablePath:process.env.FREE_CHROME_EXECUTABLE}:{}),args:['--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>']});
const origin='https://membership.invalid',P='g-p-'+'a'.repeat(32),Q='g-p-'+'b'.repeat(32);
const C='33333333-3333-4333-8333-333333333333',B='44444444-4444-4444-8444-444444444444';
const group=(pid,cid)=>`<div data-sidebar-project-container-id="group">
 <div data-chatgpt-project-conversation-drop-target>
 <div><div data-sidebar-project-mode="chatgpt" data-app-action-sidebar-project-id="${pid}" data-app-action-sidebar-project-label="Physics" data-app-action-sidebar-project-row role="group">
 <button data-sidebar-row-label aria-expanded="true">Physics</button></div></div>
 <div aria-hidden="false" style="display:contents"><div role="listitem" data-sidebar-drop-disabled>
 <div data-sidebar-archive-key data-sidebar-archive-motion><div data-sidebar-active-conversation>
 <div role="group" data-sidebar-archive-chatgpt-id="${cid}" data-sidebar-cycle-item data-sidebar-indicator><div><div><div data-thread-title-trigger>
 <a href="/g/${pid}/c/${cid}" aria-label="Chat" data-interactive-row-link data-discover>Chat</a>
 </div></div></div></div></div></div></div></div></div></div>`;
const root=new URL('../../',import.meta.url);
try{
 const page=await browser.newPage({viewport:{width:1120,height:780}});
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin)return route.abort();
  if(route.request().isNavigationRequest())return route.fulfill({contentType:'text/html',body:'<!doctype html><nav>'+group(P,C)+group(Q,B)+'</nav>'});
  if(!/^\/src\/(host|b1)\/[a-z0-9-]+\.mjs$/.test(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(u.pathname.slice(1),root))});
 });
 const scan=async(test='active')=>page.evaluate(async({P,Q,C,B,test})=>{
  const {createSurfaceDiscovery}=await import('/src/host/surface-discovery.mjs');
  const {CHATGPT_OBSERVED_PROFILE}=await import('/src/host/chatgpt-observed-profile.mjs');
  const {createURLPolicy}=await import('/src/host/url-policy.mjs');
  const {surfaceBatch}=await import('/src/host/surface-batch.mjs');
  const binding={documentToken:'doc',producerToken:'actor',routeEpoch:1};
  const profile={...CHATGPT_OBSERVED_PROFILE,visibleNavigationOnly:true};
  const urlPolicy=createURLPolicy({origin:location.origin,nativeProjectGrammar:'pane-v1'});
  const [a,b]=document.querySelectorAll('a');
  const nav=document.querySelector('nav');
  if(test.startsWith('list-')){
   // The project itself occupies a list row. Only its child list owns chats.
   const box=a.closest('[data-sidebar-project-container-id]'),row=a.closest('[role=listitem]');
   const wrap=(el,markup)=>{
    const t=document.createElement('template');t.innerHTML=markup;
    const root=t.content.firstElementChild;el.replaceWith(root);
    let last=root;while(last.firstElementChild)last=last.firstElementChild;last.append(el);
    return root;
   };
   const outer=wrap(box,'<div role="list" data-sidebar-archive-list><div role="listitem" data-sidebar-drop-disabled><div data-sidebar-archive-key data-sidebar-archive-motion></div></div></div>');
   const inner=wrap(row,'<div><div><div role="list" data-sidebar-archive-list></div></div></div>');
   row.querySelector('[data-sidebar-active-conversation]').removeAttribute('data-sidebar-active-conversation');
   const archive=a.closest('[data-sidebar-archive-chatgpt-id]');
   if(test!=='list-single'){
    const span=document.createElement('span'),mirror=document.createElement('a');
    mirror.setAttribute('href',a.getAttribute('href'));mirror.setAttribute('tabindex','-1');mirror.setAttribute('aria-hidden','true');
    mirror.setAttribute('data-discover','');mirror.setAttribute('data-interactive-row-link','');mirror.setAttribute('data-state','false');
    span.append(mirror);archive.firstElementChild.append(span);
    if(test==='list-foreign')mirror.href='/g/'+Q+'/c/'+B;
    if(test==='list-focus')mirror.tabIndex=0;
    if(test==='list-visible')mirror.removeAttribute('aria-hidden');
    if(test==='list-three')span.append(mirror.cloneNode());
   }
   if(test==='list-wrong-parent')outer.firstElementChild.removeAttribute('data-sidebar-drop-disabled');
   if(test==='list-nested')wrap(outer,'<div role="listitem" data-sidebar-drop-disabled></div>');
   if(test==='list-conflict')archive.setAttribute('data-sidebar-archive-chatgpt-id',B);
   if(test==='list-unknown-id')archive.setAttribute('data-sidebar-archive-chatgpt-id','not-known');
   if(test==='list-inert')inner.inert=true;
   if(test==='list-hidden')inner.hidden=true;
   if(test==='list-label')a.setAttribute('aria-label','unrelated');
   if(test==='list-busy')row.setAttribute('aria-busy','true');
  }
  if(test==='appearance'){
   const [one,two]=nav.querySelectorAll('button[data-sidebar-row-label]');
   one.insertAdjacentHTML('afterbegin','<svg width="18" height="18" data-icon="atom" style="color:rgb(55,121,199)"></svg>');
   two.insertAdjacentHTML('afterbegin','<svg width="18" height="18" data-icon="raw-svg-name"><path d="M0 0"/></svg>');
  }
  if(['conflicting','project-conflict','project-reverse','project-across-pages','hidden-conflict'].includes(test)){
   b.href='/g/'+Q+'/c/'+C;
   b.closest('[data-sidebar-archive-chatgpt-id]').setAttribute('data-sidebar-archive-chatgpt-id',C);
  }
  if(test.startsWith('project-'))history.replaceState({},'', '/g/'+P+'/project');
  if(test==='project-reverse')nav.prepend(nav.lastElementChild);
  if(test==='project-across-pages')for(let i=0;i<260;i++)nav.lastElementChild.before(document.createElement('span'));
  if(test==='hidden-conflict')b.hidden=true;
  if(test==='ordinary-first'||test==='title-conflict')nav.insertAdjacentHTML('afterbegin','<a href="/c/'+C+'">'+(test==='title-conflict'?'Different':'Chat')+'</a>');
  if(test==='title-across-pages'||test==='ordinary-across-pages'){
   for(let i=0;i<260;i++)nav.append(document.createElement('span'));
   nav.insertAdjacentHTML('beforeend','<a href="/c/'+C+'">'+(test==='title-across-pages'?'Different':'Chat')+'</a>');
  }
  if(test.startsWith('link-')){
   nav.insertAdjacentHTML('afterbegin','<a href="/g/'+P+'-physics/project">Physics</a>');
   if(test==='link-across-pages')for(let i=0;i<260;i++)nav.append(document.createElement('span'));
   nav.insertAdjacentHTML('beforeend','<a href="/g/'+P+'-'+(test==='link-slug'?'before':'physics')+'/project"'+(test==='link-hidden'?' hidden':'')+'>'+(test==='link-slug'?'Physics':'Different')+'</a>');
  }
  if(test==='ordinary-last')nav.insertAdjacentHTML('beforeend','<a href="/c/'+C+'">Chat</a>');
  if(test==='first'||test==='first-drift')nav.insertAdjacentHTML('afterbegin','<a href="/g/'+P+'-physics/project">'+(test==='first'?'Physics':'Different')+'</a>');
  if(test==='bad-archive')a.closest('[data-sidebar-archive-chatgpt-id]').setAttribute('data-sidebar-archive-chatgpt-id',B);
  if(test==='suffix')a.setAttribute('href','/g/'+P+'0/c/'+C);
  if(test==='prefix')a.setAttribute('href','/g/'+Q+'-'+P+'/c/'+C);
  if(test==='plain')a.href='/c/'+C;
  if(test==='collapsed')document.querySelector('button').setAttribute('aria-expanded','false');
  const d=createSurfaceDiscovery({document,binding,urlPolicy,profile});
  const all={members:[],projects:0,candidates:0,refs:[]};
  let cursor=null;
  do{
   const page=d.scanPage(cursor),payload=page.payload;cursor=page.cursor;
   const batch=surfaceBatch({...binding,protocol:'vaiwl-host-observation/1',localSeq:1,profileId:profile.id,profileVersion:profile.revision,bodyProofId:null,kind:'surface-delta',payload},
   {scope:{kind:'browser-local',storage:'session',spaceId:'test'},binding,profile,urlPolicy,sourceRevision:1,observedAt:1,validUntil:2,
    knownProjects:test==='list-unseen'||test.startsWith('first')||test==='new-space'?[]:[P,Q],admitExpandedMember:c=>c.projectLabel==='Physics'&&test!=='expired'});
   if(test==='appearance')all.styles=payload.membershipClaims.map(c=>c.projectAppearance??null);
   all.members.push(...batch.membership.map(m=>[m.id,m.projectId]));
   all.projects+=batch.projects.length;
   all.refs.push(...batch.refs.map(r=>[r.id,new URL(r.nativeUrl).pathname]));
  }while(cursor);
  all.candidates=d.scanCandidatePage().payload.candidates.length;d.stop();
  if(!['ordinary-first','ordinary-last','title-conflict','title-across-pages','ordinary-across-pages','project-conflict','project-reverse','project-across-pages'].includes(test))delete all.refs;
  return all;
 },{P,Q,C,B,test});
 const expected=members=>({members,projects:0,candidates:0});
 await page.goto(origin);
 assert.deepEqual(await scan(),expected([[C,P],[B,Q]]));
 await page.locator('a').first().click();
 assert.equal(page.url(),origin+'/g/'+P+'/c/'+C);
 assert.deepEqual(await scan(),expected([[C,P],[B,Q]]));
 await page.reload();
 assert.deepEqual(await scan(),expected([[C,P],[B,Q]]));
 for(const test of ['new-space','expired','conflicting','plain','collapsed']){
  await page.reload();assert.deepEqual(await scan(test),expected(['plain','collapsed'].includes(test)?[[B,Q]]:[]),test);
 }
 await page.goto(origin);
 assert.deepEqual(await scan('appearance'),{...expected([[C,P],[B,Q]]),styles:[{icon:'atom',color:'#3779c7'},null]});
 let checks=10;
 for(const [name,want] of Object.entries({
  'list-single':expected([[C,P],[B,Q]]),'list-mirror':expected([[C,P],[B,Q]]),'list-unseen':expected([]),
  ...Object.fromEntries(['foreign','focus','visible','three','wrong-parent','nested','conflict','unknown-id','inert','hidden','label','busy'].map(kind=>['list-'+kind,expected([[B,Q]])])),
  'ordinary-first':{...expected([[C,P],[B,Q]]),refs:[[C,'/g/'+P+'/c/'+C],[B,'/g/'+Q+'/c/'+B]]},
  'ordinary-last':{...expected([[C,P],[B,Q]]),refs:[[C,'/g/'+P+'/c/'+C],[B,'/g/'+Q+'/c/'+B]]},
  'title-conflict':{...expected([[B,Q]]),refs:[[B,'/g/'+Q+'/c/'+B]]},
  'title-across-pages':{...expected([[B,Q]]),refs:[[B,'/g/'+Q+'/c/'+B]]},
  'ordinary-across-pages':{...expected([[C,P],[B,Q]]),refs:[[C,'/g/'+P+'/c/'+C],[B,'/g/'+Q+'/c/'+B]]},
  'link-title':expected([[B,Q]]),'link-slug':expected([[B,Q]]),'link-across-pages':expected([[B,Q]]),
  'link-hidden':{...expected([[C,P],[B,Q]]),projects:1},
  'project-conflict':{...expected([]),refs:[]},'project-reverse':{...expected([]),refs:[]},
  'project-across-pages':{...expected([]),refs:[]},'hidden-conflict':expected([[C,P]]),
  first:{...expected([[C,P]]),projects:1},'first-drift':{...expected([]),projects:1},
  'bad-archive':expected([[B,Q]]),suffix:expected([[B,Q]]),prefix:expected([[B,Q]])
 })){
  await page.goto(origin);
  assert.deepEqual(await scan(name),want,name);checks++;
 }
 // A real click on the same admitted sidebar must reach local activation
 // even when the primary sidebar wrapper is absent. No page visit is faked.
 await page.goto(origin);
 await page.evaluate(async()=>{
  const {installBrowserLocalLifecycle}=await import('/src/host/browser-local-lifecycle.mjs');
  const {CHATGPT_OBSERVED_PROFILE:profile}=await import('/src/host/chatgpt-observed-profile.mjs');
  window.prepared=[];
  const runtime={getURL:()=> 'chrome-extension://fixture/',onMessage:{addListener(){},removeListener(){}},
   sendMessage:async m=>{if(m.action==='prepare-navigation')window.prepared.push(m.target);return {ok:true};}};
  window.dispose=installBrowserLocalLifecycle({document,runtime,session:{stop(){}},profile});
  document.addEventListener('click',e=>e.preventDefault());
 });
 const click=async count=>{
  await page.locator('nav a').first().click();
  assert.deepEqual(await page.evaluate(()=>window.prepared),Array(count).fill(origin+'/g/'+P+'/c/'+C));checks++;
 };
 await click(1);
 await page.evaluate(()=>document.querySelector('nav a').click()); // script
 await page.evaluate(()=>document.body.append(document.querySelector('nav').cloneNode(true)));
 await click(1); // two visible navigation roots
 await page.evaluate(()=>document.querySelectorAll('nav')[1].remove());
 await page.evaluate(()=>document.querySelector('nav a').setAttribute('aria-hidden','true'));
 await click(1);
 await page.evaluate(()=>document.querySelector('nav a').removeAttribute('aria-hidden'));
 await click(2);
 await page.evaluate(()=>window.dispose());
 await click(2);
 console.log(JSON.stringify({checks,failed:[],actualChatGPT:'NOT_RUN'}));
}finally{await browser.close();}
