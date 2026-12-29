/** Actual packaged renderer, real MV3 events, isolated synthetic document only.
 * Proves bounded layout reproof, not live ChatGPT/Mac acceptance. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from '../b1/tooling/node_modules/playwright/index.mjs';
import {packageHost,verifyHost} from '../../extension/package.mjs';
import {materializePartitionedSidebar} from './fixtures/observed-host-replay.mjs';
import partition from './fixtures/observed-sidebar-project-details-20261026.json' with {type:'json'};
import {createHistoricalNetworkGuard,historicalNetworkGuardArgs} from './historical-network-guard.mjs';
import {observedProjectHTML} from './fixtures/observed-project.mjs';
import {replayClicks,testPanelInput} from './panel-speed.mjs';
import {findThread} from './fixtures/observed-thread.mjs';
import {exerciseProjectThread,measureThreadControl} from './project-thread-journey.mjs';
const journey=process.argv.includes('--thread');
const pressure=process.argv.includes('--pressure');
const P='g-p-11111111111111111111111111111111';
const C='33333333-3333-4333-8333-333333333333';
const report={status:'RUNNING',evidence:'PACKAGED_MV3_SYNTHETIC_HOST',realChatGPT:'NOT_RUN',checks:[]};
const directory=await mkdtemp(join(tmpdir(),'vaiwl-panel-slot-mv3-'));report.directory=directory;
let server,guard,context,page;
try{
 server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end(observedProjectHTML(P,C));});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 guard=await createHistoricalNetworkGuard({fixtureOrigin:origin});
 // Route a synthetic document in the isolated process only. No traffic goes
 // to ChatGPT. Test the same files that are packaged for manual testing.
 const source=process.env.VAIWL_LOCAL_CANDIDATE;
 report.package=source?{unpacked:source}:packageHost(join(directory,'package'),{browserLocal:true});
 const manifest=await readFile(join(report.package.unpacked,'build-manifest.json'));
 const build=JSON.parse(manifest);
 assert(build.browserLocal===true&&build.origin==='https://chatgpt.com'&&build.status==='HOST_IMPLEMENTATION_UNVERIFIED');
 report.buildManifestHash=createHash('sha256').update(manifest).digest('hex');
 verifyHost(report.package.unpacked);
 const target=build.origin+'/g/'+P+'/project';
 const article=build.origin+'/g/'+P+'/c/'+C;
 const headless=process.env.FREE_PANEL_HEADED!=='1';
 report.browserMode=headless?'HEADLESS':'HEADED';
 context=await chromium.launchPersistentContext(join(directory,'profile'),{headless,viewport:{width:1400,height:900},executablePath:process.env.FREE_CHROME_EXECUTABLE,ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging',...historicalNetworkGuardArgs(guard.config)]});
 report.browser=context.browser().version();await context.route('**/*',route=>{
  const request=route.request();
  if(journey&&request.url()===article&&request.method()==='GET'&&request.resourceType()==='document')
   return route.fulfill({contentType:'text/html',body:findThread});
  if(request.url()===target&&request.method()==='GET'&&request.resourceType()==='document')
   return route.fulfill({contentType:'text/html',body:pressure?observedProjectHTML(P,C).replace('</style><main',`@media(max-width:720px){
    aside{display:none!important}
    [data-app-shell-main-content-layout],main[data-app-shell-main-surface]{left:0!important;width:100%!important}
    [data-app-shell-main-titlebar]{margin-left:0!important;width:100%!important}
   }</style><main`):observedProjectHTML(P,C)});
  return request.url().startsWith('chrome-extension://')?route.continue():route.abort();
 });
 if(journey)report.threadReload={withoutExtension:await measureThreadControl(context,article)};
 const cdp=await context.browser().newBrowserCDPSession(),{id}=await cdp.send('Extensions.loadUnpacked',{path:report.package.unpacked});
 page=await context.newPage();report.browserErrors=[];page.on('pageerror',error=>report.browserErrors.push(error.message));
 verifyHost(report.package.unpacked);
 await page.addInitScript({content:'if(window===window.top&&location.pathname.endsWith("/project"))document.addEventListener("DOMContentLoaded",()=>{('+materializePartitionedSidebar.toString()+')('+JSON.stringify(partition.sidebarStructure.rows)+');},{once:true});'});
 await page.addInitScript(()=>{
  if(window!==window.top||!location.pathname.endsWith('/project'))return;
  document.addEventListener('DOMContentLoaded',()=>{
   const panel=document.querySelector('#project-panel'),wrapper=document.createElement('div');
   wrapper.id='fixture-shell';wrapper.style.cssText='display:flex;flex-direction:column';
   panel.replaceWith(wrapper);wrapper.append(panel);
   // Native pane layout. The title tools and tabs have independent row
   // wrappers; neither should be flattened to place the member list.
   const heading=document.querySelector('h1'),row=document.createElement('div');
   row.style.display='flex';heading.replaceWith(row);row.append(heading);
   document.querySelector('#tabs-branch').style.cssText='display:flex;flex-wrap:wrap';
   const label=document.createElement('div');
   label.style.cssText='position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden';
   document.querySelector('#composer-body').append(label);
   if(sessionStorage.getItem('project-editor')==='native'){
    const form=document.querySelector('#composer-branch form');
    document.querySelector('#composer-branch').setAttribute('data-image-options-composer','');
    form.removeAttribute('data-chatgpt-composer');
    form.setAttribute('data-thread-find-composer','');form.setAttribute('data-composer-placement','home');
    const native=document.createElement('div');native.id='draft';native.contentEditable='true';
    native.setAttribute('role','textbox');native.textContent='fixture draft';
    document.querySelector('#draft').replaceWith(native);
   }
   window.originalEditor=document.querySelector('#draft');
   window.originalShell=wrapper.style.cssText;
   window.originalModel=document.querySelector('#model');
   window.modelClicks=0;originalModel.onclick=()=>window.modelClicks++;
  },{once:true});
 });
 await page.goto(target);
 const workspace=page.locator('#fixture-shell > [data-va-owned][id$="_workspace"]');
 const back=page.getByRole('button',{name:'返回工作空间',exact:true});
 page.setDefaultTimeout(8000);
 const enter=async()=>{
  await workspace.waitFor({state:'visible'});
  const frame=workspace.frameLocator('iframe');
  await frame.locator('.workspace').waitFor();
  await frame.getByRole('link',{name:'Native B',exact:true}).first().waitFor();
  const card=frame.locator('.card').filter({hasText:'Native Project'});
  await card.getByRole('link',{name:'Native A',exact:true}).waitFor();
  assert.equal(await card.count(),1);
  assert.equal(await frame.locator('.free-list').getByRole('link',{name:'Native A',exact:true}).count(),0);
  assert(await workspace.evaluate(async n=>{
   const original=n.querySelector('iframe');
   for(let i=0;i<8;i++){
    await new Promise(requestAnimationFrame);
    if(!n.isConnected||n.clientHeight<96||original!==n.querySelector('iframe')||getComputedStyle(n).visibility!=='visible')return false;
   }
   return true;
  }),'workspace blinked before first gesture');
 };
 await enter();
 const original=await workspace.locator('iframe').elementHandle();
 const preserved=async()=>assert(await page.evaluate(()=>originalEditor===document.querySelector('#draft')&&(originalEditor.isContentEditable?originalEditor.textContent:originalEditor.value)==='fixture draft'&&originalModel===document.querySelector('#model')&&document.querySelector('#fixture-shell').style.cssText===originalShell));
 await preserved();
 assert.equal(await page.locator('[data-va-flow-shell]').count(),0);
 assert(await page.locator('#project-panel').evaluate(n=>getComputedStyle(n).interactivity==='inert'));
 report.checks.push('unseamed-project-rendered');
 const points=[];
 if(pressure)points.push(await workspace.getByRole('button',{name:'返回原生阅读'}).boundingBox());
 // Do not let Playwright's actionability waits hide a missing first hit.
 // Observe one real activation at bubble time, before the next task or rAF.
 await workspace.getByRole('button',{name:'返回原生阅读'}).evaluate(close=>{
  document.addEventListener('click',function check(e){
   if(!e.isTrusted||e.target!==close)return;
   document.removeEventListener('click',check);
   const entries=document.querySelectorAll('button[aria-label="返回工作空间"]');
   const button=entries[0],r=button?.getBoundingClientRect();
   window.sameClickReturn=entries.length===1&&r.width>0&&r.height>0&&
    button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&
    document.querySelector('#project-panel').checkVisibility({checkVisibilityCSS:true});
  });
 });
 await workspace.getByRole('button',{name:'返回原生阅读'}).click();
 assert.equal(await page.evaluate(()=>window.sameClickReturn),true,'return missing at end of close activation');
 await back.waitFor();await preserved();
 assert(await page.locator('#project-panel').isVisible());report.checks.push('native-panel-restored');
 if(pressure)points.push(await back.boundingBox());
 await back.click();await workspace.waitFor();await preserved();
 assert(await original.evaluate(n=>n.isConnected&&n===document.querySelector('#fixture-shell iframe')));
 report.checks.push('return-with-same-frame');
 if(process.argv.includes('--measure-return')){
  // Trusted host click to the first animation frame after two consecutive
  // correct hit/visibility checks. This does not time compositor presentation,
  // host networking, or user authentication. Never warm away a failed sample.
  const close=workspace.getByRole('button',{name:'返回原生阅读'});
  await page.evaluate(()=>{
   window.turnSamples=[];window.gestureIndex=0;
   // Separate synchronous handlers from the next rendering opportunity.
   // No layout reads, extra animation frames or timing adjustments.
   const dispatches=new WeakMap();
   window.addEventListener('click',event=>{
    const sample=dispatches.get(event);
    if(sample)sample.bubbleMs=performance.now()-sample.at;
   },{passive:true});
   document.addEventListener('click',event=>{
    if(!event.isTrusted)return;
    const name=event.target.closest('button')?.getAttribute('aria-label');
    if(!['返回工作空间','返回原生阅读'].includes(name))return;
    const index=gestureIndex++,start=performance.now(),show=name==='返回工作空间';
    let ready=false,firstFrame=null,firstHit=null,firstHitFrame=null,frames=0;
    // Reserve the click's slot at dispatch. A late rAF must never certify a
    // later visit to the same view or get counted as another button press.
    const sample={index,at:start,show,settled:false};
    turnSamples.push(sample);
    dispatches.set(event,sample);
    const measure=()=>{
     if(gestureIndex!==index+1){
      Object.assign(sample,{interrupted:true,firstFrame,firstHit,firstHitFrame,frames});
      return;
     }
     frames++;
     if(frames===1)sample.frameStartMs=performance.now()-start;
     const board=document.querySelector('#fixture-shell > [data-va-owned][id$="_workspace"]');
     const n=show?board?.querySelector('iframe'):document.querySelector('button[aria-label="返回工作空间"]');
     const rect=n?.getBoundingClientRect();
     const hit=rect&&document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
     const now=performance.now();
     const correct=!!rect&&rect.width>0&&rect.height>0&&n.contains(hit)&&
       document.querySelector('#project-panel').checkVisibility({checkVisibilityCSS:true})!==show;
     firstFrame??=now-start;
     if(correct&&firstHitFrame===null){firstHit=now-start;firstHitFrame=frames;}
     if(ready&&correct)Object.assign(sample,{settled:true,ms:now-start,firstFrame,firstHit,firstHitFrame,frames});
     else if(now-start<3000){ready=correct;requestAnimationFrame(measure);}
    };
    requestAnimationFrame(measure);
   },true);
  });
  for(let round=0;round<20;round++){
   await close.click();await page.waitForFunction(n=>turnSamples.length===n&&turnSamples[n-1].settled,round*2+1);
   await back.click();await page.waitForFunction(n=>turnSamples.length===n&&turnSamples[n-1].settled,round*2+2);
   await preserved();
   assert(await original.evaluate(n=>n.isConnected&&n===document.querySelector('#fixture-shell iframe')));
  }
  const samples=await page.evaluate(()=>turnSamples);
  // Diagnostic only. Keep every full two-frame sample in the budget, even
  // when the browser delayed its very first animation frame.
  report.scheduling={};
  report.response={};
  for(const show of [true,false]){
   const direction=samples.filter(v=>v.show===show);
   // Distinct callbacks may share a rounded timestamp. Count the first
   // actual hit and both stable frames independently of clock resolution.
   report.scheduling[show?'workspace':'native']=direction.map(({firstFrame,firstHit,ms,firstHitFrame,frames})=>({firstFrame,firstHit,ms,firstHitFrame,frames}));
   const values=direction.map(v=>v.ms);
   assert.equal(values.length,20);
   const sorted=[...values].sort((a,b)=>a-b);
   report.response[show?'workspace':'native']={count:values.length,first:values[0],p50:sorted[9],p95:sorted[18],max:sorted[19],values};
  }
  console.log(JSON.stringify(report.response));
  report.checks.push('twenty-trusted-round-trips');
 }
 if(process.argv.includes('--workspace-actions')){
  const frame=workspace.frameLocator('iframe');
  const header=frame.getByRole('button',{name:'工作空间菜单',exact:true});
  const tool=name=>frame.getByRole('button',{name,exact:true});
  const ui=frame.locator('[data-vaiwl-design="workspace-2026"]');
  assert.equal(await ui.count(),1);
  await header.click();
  await page.keyboard.press('Escape');
  assert(await header.evaluate(n=>n.getRootNode().activeElement===n&&n.getAttribute('aria-expanded')==='false'));
  await header.click();await tool('工作空间设置').click();
  const appearance=frame.getByLabel('工作空间外观',{exact:true});
  await appearance.selectOption('dark');
  assert.equal(await ui.getAttribute('data-work-theme'),'dark');
  await appearance.selectOption('auto');
  const follow=tool('阅读时展开当前项目');
  for(const expected of ['false','true']){
   await follow.click();assert.equal(await follow.getAttribute('aria-pressed'),expected);
  }
  await tool('本地数据').click();await tool('返回设置').click();
  await tool('关闭设置').click();
  const card=frame.locator('.card').filter({hasText:'Native A'}).first();
  await card.locator('.card-head').hover();await card.locator('.card-actions').click();
  await frame.getByRole('menuitem',{name:'编辑工作集',exact:true}).click();
  const editor=frame.getByRole('dialog',{name:'编辑工作集'});
  const check=editor.getByRole('checkbox').first();
  await check.check();
  const picked=tool('仅看已选');
  await picked.click();assert.equal(await editor.getByRole('checkbox').count(),1);
  assert.equal(await check.isChecked(),true);await picked.click();
  await editor.getByRole('searchbox').fill('absent-zzzz');
  assert.equal(await editor.getByRole('checkbox').count(),0);
  await page.keyboard.press('Escape');
  if(await editor.isVisible())await page.keyboard.press('Escape');
  await editor.waitFor({state:'hidden'});
  assert(await card.locator('.card-actions').evaluate(n=>n===n.getRootNode().activeElement));
  await preserved();
  report.checks.push('workspace-design-and-controls');
  await card.locator('.card-head').hover();await card.locator('.card-actions').click();
  await frame.getByRole('menuitem',{name:'编辑工作集',exact:true}).click();
  assert.equal(await check.isChecked(),false);
  const member=await check.locator('..').innerText();
  await check.check();await tool('完成编辑').click();
  await frame.getByText('工作集已更新',{exact:true}).waitFor();
  await header.click();await tool('当前工作集').click();
  const row=frame.locator('.working-set-saved').filter({hasText:member});
  await row.getByRole('button',{name:'从工作集移除'}).click();
  await tool('撤销').waitFor();
  assert.equal(await row.count(),0);
  await tool('撤销').click();await row.waitFor();
  await tool('返回工作空间').click();
  await card.waitFor();await preserved();
  report.checks.push('workspace-batch-cancel-confirm-remove-undo');
 }
 if(pressure){
  assert(process.argv.includes('--measure-return')&&points.every(p=>p&&p.width>0&&p.height>0));
  report.cadenceSummary=await replayClicks({page,points,report,preserved,original});
  await testPanelInput({page,workspace,back,original,preserved,report});
  report.checks.push('paced-project-gestures','same-iframe-editing');
 }
 if(process.argv.includes('--sustained')){
  // Cross a full minute on the actual local package. The loopback
  // observation profile has a separate hard deadline and cannot prove this.
  const frame=workspace.frameLocator('iframe');
  const byName=name=>frame.getByRole('button',{name,exact:true});
  await byName('工作空间菜单').click();
  await byName('查找工作空间').click();
  const input=frame.getByRole('searchbox',{name:'已知聊天查找输入',exact:true});
  await input.click();
  const first=await input.elementHandle(),start=performance.now();
  let query='';
  try{
   for(let part=0;part<5;part++){
    const wait=start+part*16250-performance.now();
    if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
    const text=(part?' ':'')+'UI10 definitely absent query';
    await page.keyboard.type(text);query+=text;
    await frame.getByText('未找到已知记录。可以继续使用原生搜索。',{exact:true}).waitFor();
    assert(await first.evaluate((n,q)=>n.isConnected&&n.getRootNode().activeElement===n&&
     document.hasFocus()&&n.value===q&&n.selectionStart===q.length&&n.selectionEnd===q.length,query),
     'Search lost its original input, value, focus or caret on part '+(part+1));
    await preserved();
    assert(await original.evaluate(n=>n.isConnected&&n===document.querySelector('#fixture-shell iframe')));
   }
  }finally{await first.dispose();}
  report.sustained={elapsedMs:performance.now()-start,characters:query.length,segments:5};
  assert(report.sustained.elapsedMs>=64000&&query.length===144);
  await byName('关闭已知查找').click();
  await workspace.getByRole('button',{name:'返回原生阅读'}).click();
  await back.waitFor();await preserved();await back.click();await enter();
  assert(await original.evaluate(n=>n.isConnected&&n===document.querySelector('#fixture-shell iframe')));
  report.checks.push('minute-search-and-return');
 }
 await page.locator('#model').click();await page.waitForFunction(()=>modelClicks===1);
 await preserved();report.checks.push('original-model-first-click');
 await back.waitFor();await back.click();await workspace.waitFor();
 await page.locator('#chats-tab').evaluate(n=>n.setAttribute('aria-selected','false'));
 await workspace.waitFor({state:'hidden'});await preserved();
 report.checks.push('lost-selection-restores-native');
 await page.reload();await enter();await preserved();report.checks.push('refresh-reestablishes-panel');
 for(const [reason,mutate] of [
  ['ambiguous-selection',()=>document.querySelector('#files-tab').setAttribute('aria-selected','true')],
  ['duplicate-id',()=>{const clone=document.createElement('div');clone.id='chats-tab';document.body.append(clone);}],
  ['files-not-chats',()=>{document.querySelector('#project-panel a').href='/files/example';}],
  ['panel-replaced',()=>document.querySelector('#project-panel').replaceChildren(document.createElement('article'))],
 ]){
  await page.evaluate(mutate);
  await workspace.waitFor({state:'hidden'});await preserved();assert(await page.locator('#project-panel').isVisible());
  report.checks.push(reason+'-preserves-native');
  await page.reload();await enter();
 }
 await page.locator('#fixture-shell').evaluate(n=>{n.tabIndex=0;});
 await workspace.waitFor({state:'hidden'});await preserved();report.checks.push('interactive-wrapper-rejected');
 await page.reload();await enter();
 if(journey){
  await exerciseProjectThread({page,workspace,article,report});
  await enter();await preserved();
  await page.evaluate(()=>sessionStorage.setItem('project-editor','native'));
  for(const [reason,mutate] of [
   ['wrong-editor-placement',()=>originalEditor.closest('form').setAttribute('data-composer-placement','thread')],
   ['second-editor',()=>originalEditor.after(originalEditor.cloneNode(true))],
   ['second-form',()=>{const f=document.createElement('form');f.setAttribute('data-chatgpt-composer','');originalEditor.closest('form').after(f);}]
  ]){
   await page.reload();await enter();await preserved();
   assert(await page.evaluate(()=>originalEditor.isContentEditable));
   await workspace.getByRole('button',{name:'返回原生阅读'}).click();await back.waitFor();await preserved();
   await back.click();await enter();await preserved();
   await page.evaluate(mutate);await workspace.waitFor({state:'hidden'});await preserved();
   assert(await page.locator('#project-panel').isVisible());report.checks.push(reason+'-preserves-native');
  }
  await page.evaluate(()=>sessionStorage.removeItem('project-editor'));
  await page.reload();await enter();await preserved();
 }
 await cdp.send('Extensions.uninstall',{id});
 await page.locator('#project-panel').waitFor();await preserved();
 await page.locator('#model').click();await page.waitForFunction(()=>modelClicks===1);
 assert.equal(await workspace.isVisible(),false);
 report.checks.push('uninstall-restores-native-first-click');
 assert.deepEqual(report.browserErrors,[]);
 report.status='PASS';
}catch(e){
 report.status='FAIL';report.error=e.message;
 throw e;
}finally{
 await context?.close();await guard?.close();if(server)await new Promise(r=>server.close(r));
 await writeFile(join(directory,'report.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({status:report.status,checks:report.checks,browser:report.browser,buildManifestHash:report.buildManifestHash,report:join(directory,'report.json')}));
}
