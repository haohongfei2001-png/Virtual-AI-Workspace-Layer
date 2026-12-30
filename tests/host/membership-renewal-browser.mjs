// Chromium, in-memory HTML and package source modules only. No real-account assertion.
import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {observedProjectHTML} from './fixtures/observed-project.mjs';
const {chromium}=createRequire(new URL('../b1/tooling/package.json',import.meta.url))('playwright');
const browser=await chromium.launch({headless:true,...(process.env.FREE_CHROME_EXECUTABLE?{executablePath:process.env.FREE_CHROME_EXECUTABLE}:{}),args:['--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>']});
const origin='https://membership.invalid',P='g-p-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',C='33333333-3333-4333-8333-333333333333',B='44444444-4444-4444-8444-444444444444';
const root=new URL('../../',import.meta.url);
const results=[];
try{
 const page=await browser.newPage({viewport:{width:1120,height:780}});
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin)return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
  if(!/^\/src\/(host|b1)\/[a-z0-9-]+\.mjs$/.test(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(u.pathname.slice(1),root))});
 });
 await page.goto(origin);
 await page.evaluate(async({P,C,B})=>{
  const {createSurfaceDiscovery,LEGACY_SURFACE_PROFILE}=await import('/src/host/surface-discovery.mjs');
  const {CHATGPT_OBSERVED_PROFILE}=await import('/src/host/chatgpt-observed-profile.mjs');
  const {createURLPolicy}=await import('/src/host/url-policy.mjs');
  const {surfaceBatch}=await import('/src/host/surface-batch.mjs');
  const binding={documentToken:'doc',producerToken:'actor',routeEpoch:1};
  const start=(profile,isOwnedSurface)=>{
   const urlPolicy=createURLPolicy({origin:location.origin,nativeProjectGrammar:profile.nativePaneFlow??'canonical'});
   const discovery=createSurfaceDiscovery({document,binding,urlPolicy,profile,isOwnedSurface});
   const scan=(cursor=null)=>{
    const {payload,cursor:next}=discovery.scanPage(cursor);
    const batch=surfaceBatch({...binding,protocol:'vaiwl-host-observation/1',localSeq:1,profileId:profile.id,profileVersion:profile.revision,bodyProofId:null,kind:'surface-delta',payload},
     {scope:{kind:'browser-local',storage:'session',spaceId:'test'},binding,profile,urlPolicy,sourceRevision:1,observedAt:1,validUntil:2});
    const members=batch.membership.map(r=>r.state+'-'+(r.id===C?'C':'B')).sort();
    return {next,candidates:payload.candidates,members,ids:batch.refs.map(r=>r.id),projects:batch.projects.map(r=>r.id),claims:payload.membershipClaims};
   };
   return {scan,stop:discovery.stop,unresolved:()=>discovery.scanCandidatePage().payload.candidates};
  };
  Object.assign(globalThis,{start,legacy:LEGACY_SURFACE_PROFILE,observed:{...CHATGPT_OBSERVED_PROFILE,visibleNavigationOnly:true},P,C,B});
 },{P,C,B});
 for(const test of ['normal','hidden-peer','long-peer','hidden-witness','conflicting-container','broken-idref','preview-hidden','title-guard','scroll-away','late-proof']){
  const result=await page.evaluate(({test,body})=>{
   history.replaceState({},'','/g/'+P+'/project');document.body.innerHTML=body;
   const panel=document.getElementById('project-panel'),[a,b]=panel.querySelectorAll('a'),peer=b.querySelector('div>div'),heading=document.getElementById('chats-tab');
   let forbidden=0;
   for(const node of panel.querySelectorAll('a,a>div,a>div>div:last-child'))Object.defineProperty(node,'textContent',{get(){forbidden++;throw Error('preview read');}});
   if(test==='hidden-peer')peer.hidden=true;
   if(test==='long-peer')peer.textContent='x'.repeat(201);
   if(test==='hidden-witness')a.hidden=true;
   if(test==='conflicting-container')b.href='/g/g-p-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/c/'+B;
   if(test==='broken-idref')heading.removeAttribute('aria-controls');
   if(test==='preview-hidden')b.querySelector('div>div:last-child').hidden=true;
   const hidePeer=()=>{
    b.parentElement.style.position='absolute';b.parentElement.style.top='2400px';
    Object.defineProperty(peer,'textContent',{get(){forbidden++;throw Error('offscreen title');}});
   };
   if(test==='title-guard')hidePeer();
   if(test==='late-proof')a.href='/c/'+C;
   const d=start(observed);
   const first=d.scan();
   if(test==='scroll-away')hidePeer();
   if(test==='late-proof')a.href='/g/'+P+'/c/'+C;
   const final=d.scan();d.stop();
   return {initial:first.members,members:final.members,ordinaryReachable:final.ids.includes(C),forbidden};
  },{test,body:observedProjectHTML(P,C)});
  const expected=['broken-idref','conflicting-container','hidden-witness'].includes(test)?[]:['hidden-peer','long-peer','title-guard','scroll-away'].includes(test)?['PROJECT-C']:['PROJECT-B','PROJECT-C'];
  results.push({test,result,expected,ok:result.ordinaryReachable&&result.forbidden===0&&JSON.stringify(result.members)===JSON.stringify(expected)&&(test!=='late-proof'||!result.initial.length)});
 }
 for(const test of ['wrapped','wrapped-extra','wrapped-interactive','wrapped-cloned','wrapped-nested','wrapped-stale','closed-workspace','cloned-shell','cloned-exit','visible-shell','open-switch','wrong-position','extra-sibling','sidebar','no-linked-row']){
  const result=await page.evaluate(({test,body})=>{
   history.replaceState({},'','/g/'+P+'/project');document.body.innerHTML=body;
   const panel=document.getElementById('project-panel');
   const holder=document.createElement('div');
   if(test.startsWith('wrapped')){panel.replaceWith(holder);holder.append(panel);}
   const shell=document.createElement('section'),exit=document.createElement('div');
   shell.dataset.vaOwned=exit.dataset.vaOwned='va_test';shell.id='va_test_workspace';exit.id=shell.id+'_exit';
   shell.style.display='none';exit.setAttribute('popover','manual');exit.style.cssText='width:0;height:0;padding:0;border:0';
   shell.innerHTML='<button popovertarget="va_test_workspace_exit" popovertargetaction="hide">×</button><iframe></iframe>';
   document.body.append(exit);panel.before(shell);
   const d=start(observed,node=>node===shell||node===exit);
   const first=d.scan();
   if(test==='wrapped-extra')holder.prepend(document.createElement('button'));
   if(test==='wrapped-interactive')holder.tabIndex=0;
   if(test==='wrapped-cloned')shell.replaceWith(shell.cloneNode(true));
   if(test==='wrapped-nested'){const extra=document.createElement('div');holder.replaceWith(extra);extra.append(holder);}
   if(test==='wrapped-stale')panel.setAttribute('aria-labelledby','unrelated');
   if(test==='cloned-shell')shell.replaceWith(shell.cloneNode(true));
   if(test==='cloned-exit')exit.replaceWith(exit.cloneNode(true));
   if(test==='visible-shell')shell.style.display='block';
   if(test==='open-switch')exit.showPopover();
   if(test==='wrong-position')panel.parentElement.prepend(shell);
   if(test==='extra-sibling')shell.before(document.createElement('div'));
   if(test==='sidebar')shell.dataset.vaSidebarSlot='';
   if(test==='no-linked-row')panel.querySelector('a').href='/c/'+C;
   const final=d.scan();d.stop();
   return {initial:first.members,members:final.members,ordinaryReachable:final.ids.includes(C)};
  },{test,body:observedProjectHTML(P,C)});
  const positive=['PROJECT-B','PROJECT-C'],expected=['closed-workspace','wrapped'].includes(test)?positive:[];
  results.push({test,result,expected,ok:result.ordinaryReachable&&JSON.stringify(result.initial)===JSON.stringify(positive)&&JSON.stringify(result.members)===JSON.stringify(expected)});
 }
 // The new pane has neither a project link nor the old conversation key.
 // Synthetic selectors reproduce the observed visible hierarchy only.
 for(const test of ['pane-member','slug-page','unknown-slug','ordinary-page','collapsed','label-drift','member-drift','offscreen-header','hidden-row','other-container',
                    'plain-link','foreign-link','duplicate-anchor','wrong-tree','multiple-buttons','old-profile','reopen','later-page']){
  const result=await page.evaluate(test=>{
   history.replaceState({},'',test==='ordinary-page'?'/c/'+C:'/g/'+P+(test==='slug-page'?'-my-project-42':test==='unknown-slug'?'-oops--future':'')+'/project');
   const row=(id,href,title)=>'<div role="listitem" data-sidebar-drop-disabled><div data-sidebar-archive-key data-sidebar-archive-motion><div data-sidebar-active-conversation>'+
    '<div role="group" data-sidebar-archive-chatgpt-id="'+id+'" data-sidebar-cycle-item data-sidebar-indicator><div><div><div data-thread-title-trigger>'+
    '<a href="'+href+'" aria-label="'+title+'" data-interactive-row-link data-discover>'+title+'</a></div></div></div></div></div></div></div>';
   document.body.innerHTML='<nav><div data-sidebar-project-container-id="group"><div data-chatgpt-project-conversation-drop-target>'+
    '<div><div data-sidebar-project-mode="chatgpt" data-app-action-sidebar-project-id="'+P+'" data-app-action-sidebar-project-label="Physics" data-app-action-sidebar-project-row role="group">'+
    '<button data-sidebar-row-label aria-expanded="true">Physics</button></div></div>'+
    '<div id="members" aria-hidden="false" style="display:contents"><div>'+row(C,'/g/'+P+'/c/'+C,'Alpha')+'</div></div></div></div>'+
    row(B,'/c/'+B,'Beta')+'</nav>';
   const list=document.querySelector('#members'),a=list.querySelector('a'),button=document.querySelector('button');
   let forbidden=0,clicks=0;button.onclick=()=>clicks++;
   const protect=node=>Object.defineProperty(node,'textContent',{get(){forbidden++;throw Error('forbidden metadata');}});
   protect(button.parentElement);protect(list);
   if(test==='collapsed'||test==='reopen')button.setAttribute('aria-expanded','false');
   if(test==='label-drift')button.textContent='Different';
   if(test==='member-drift')a.setAttribute('aria-label','Different');
   if(test==='offscreen-header'){button.style.cssText='position:absolute;top:3000px';protect(button);}
   if(test==='hidden-row'){list.setAttribute('aria-hidden','true');protect(a);}
   if(test==='other-container')a.href='/g/g-p-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/c/'+C;
   if(test==='plain-link')a.href='/c/'+C;
   if(test==='foreign-link')a.href='https://foreign.invalid/g/'+P+'/c/'+C;
   if(test==='duplicate-anchor')a.after(a.cloneNode(true));
   if(test==='wrong-tree')list.parentElement.after(list);
   if(test==='multiple-buttons')button.after(button.cloneNode(true));
   if(test==='later-page')document.querySelector('nav').prepend(document.querySelector('nav').lastElementChild);
   const profile={...observed,nativePaneFlow:test==='old-profile'?undefined:'pane-v1',controls:'a[href],button',maxCandidates:test==='later-page'?2:256};
   const d=start(profile),first=d.scan();
   if(test==='reopen')button.setAttribute('aria-expanded','true');
   const final=d.scan(test==='later-page'?first.next:null),unresolved=d.unresolved();d.stop();
   const p=final.candidates.find(x=>x.entity==='project'),c=final.candidates.find(x=>x.target.nativeId===C);
   return {members:final.members,projects:final.projects,initial:first.members,pair:p?.target.navigationURL===location.href&&p?.nativeTitle==='Physics'&&p.target.liveHandle===null&&c?.target.navigationURL===a.href&&c?.nativeTitle==='Alpha',
    reachable:!!c,ordinary:first.ids.includes(B),forbidden,clicks,unresolved:unresolved.length};
  },test);
  const positive=['pane-member','slug-page','reopen','later-page'].includes(test);
  const ok=!result.forbidden&&!result.clicks&&!result.unresolved&&(result.ordinary||test==='old-profile')&&
    result.reachable===!['hidden-row','foreign-link','old-profile'].includes(test)&&
    (positive?result.pair&&result.members.join()==='PROJECT-C'&&result.projects.join()===P:!result.members.length&&!result.projects.length)&&
    (test!=='reopen'||!result.initial.length);
  results.push({test,result,ok});
 }
 for(const test of ['positive','stale','ordinary-only','project-name-collision','transparent','disabled','pending-choice','pending-property','wrong-group','missing-current','observed-refuses-legacy']){
  const result=await page.evaluate(test=>{
   history.replaceState({},'','/c/'+C);
   document.body.innerHTML='<aside><nav aria-label="Chat history"><a href="/c/'+C+'">Current</a></nav></aside><dialog open id="move-dialog" data-conversation-id="'+C+'"><form method="dialog"><div class="options"><label><input type="radio" name="project" checked>No project</label><label><input type="radio" name="project">Other</label></div></form></dialog>';
   const dialog=document.querySelector('dialog'),[none,other]=dialog.querySelectorAll('input');
   if(test==='stale')dialog.dataset.conversationId=B;
   if(test==='ordinary-only')dialog.remove();
   if(test==='project-name-collision')other.parentNode.lastChild.data='No project';
   if(test==='transparent')none.parentElement.style.opacity='0';
   if(test==='disabled')none.disabled=true;
   if(test.startsWith('pending-'))other.checked=true;
   if(test==='wrong-group')none.name='folder';
   if(test==='missing-current')document.querySelector('a').remove();
   const d=start(test==='observed-refuses-legacy'?observed:legacy);
   if(test==='pending-choice'){d.scan();none.click();}
   if(test==='pending-property'){d.scan();none.checked=true;}
   const current=d.scan();d.stop();
   return {states:current.claims.map(c=>c.asserted),members:current.members,reachable:current.ids.includes(C)};
  },test);
  const expected=test==='positive'?'NONE':'UNKNOWN';
  const missing=test==='missing-current'||test==='observed-refuses-legacy';
  const ok=missing?!result.states.length:result.reachable&&result.states.length===1&&result.states[0]===expected&&result.members.length===(test==='positive'?1:0);
  results.push({test,expected,result,ok});
 }
}finally{await browser.close();}
const failed=results.filter(t=>!t.ok);
console.log(JSON.stringify({checks:results.length,failed,actualChatGPT:'NOT_RUN'}));
assert.equal(failed.length,0);
