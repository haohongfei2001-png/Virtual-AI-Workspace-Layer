// The production Browser Local renderer and CSS, with synthetic frame data.
// No login, host site, network access, private titles or extension storage.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../b1/tooling/package.json',import.meta.url))('playwright');
const browser=await chromium.launch({headless:true,...(process.env.FREE_CHROME_EXECUTABLE?{executablePath:process.env.FREE_CHROME_EXECUTABLE}:{})});
const errors=[];
async function mount({role='workspace',touch=false,width=1188,height=748}={}){
 const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async request=>{
  const {origin,pathname}=new URL(request.request().url());
  if(origin!=='https://fixture.invalid')return request.abort();
  if(pathname==='/')return request.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>body,html{margin:0;height:100%}</style><body></body>'});
  if(!/^\/src\/[a-z0-9/-]+\.mjs$/.test(pathname))return request.abort();
  return request.fulfill({body:await readFile(new URL('../..'+pathname,import.meta.url)),contentType:'text/javascript'});
 });
 await page.goto('https://fixture.invalid/');
 await page.evaluate(async role=>{
  const {createWorkspaceNavigation}=await import('/src/navigation/workspace-shell.mjs');
  const plan=(entity,item)=>({plan:{mode:'href',disposition:'new-tab-preserve-current',target:{kind:'resolved',entity,nativeId:item.id,navigationURL:item.nativeUrl}}});
  const list=(items=[],total=items.length,limit=5)=>({items,total,offset:0,limit,hasMore:items.length<total});
  const rows=(prefix,n)=>Array.from({length:n},(_,i)=>({
   id:prefix+'_'+i,nativeTitle:'Native '+i,displayTitle:i===1?'很长的标题'.repeat(24):'聊天 '+i,
   nativeUrl:'https://fixture.invalid/c/'+prefix+'_'+i,membership:'PROJECT',projectId:prefix,segment:0,inWorkingSet:i===2
  }));
  const names=['研究','同名','Long project '.repeat(14),'同名','课程','工作'];
  const group=(name,i)=>({id:'p'+i,name,nativeName:name,segment:0,nativeUrl:'https://fixture.invalid/g/g-p-'+i+'/project',
   icon:i===0?'atom':'book',color:i===0?'#3779c7':null,
   lists:{current:list(rows('p'+i,5),i===1?7:5),old:list(rows('old'+i,4)),unknown:list()}});
  const dto={protocol:'vaiwl-free-frame/1',role,scope:'scopeA',completeSnapshot:false,segment:0,
   current:{nativeUrl:'https://fixture.invalid/c/p0_0',projectId:'p0',refId:'p0_0'},
   viewSession:{H:30,T:20000,Z:'UTC',policyRevision:0},navigation:{hasNewer:false,hasOlder:true,maxSegment:8},
   groups:list(names.map(group),names.length,24),entries:{noProject:{...list(),inventoryTotal:0},unknown:{...list(),inventoryTotal:0}},selection:null};
  const nav=createWorkspaceNavigation({document,surface:{role,root:document.body},
   adapter:{currentURL:()=>dto.current.nativeUrl,isCurrent:()=>false,status(){},nativeHref:v=>v,projectNavigationPlan:g=>plan('project',g),navigationPlan:r=>plan('conversation',r)},
   onWorkingSetRequest:q=>{writes.push(q);return {ok:true,workspaceRevision:1};},
   onProjectionRequest:q=>{
    if(q.groupId!=='p1'||q.list!=='current'||q.rowLimit!==17)return null;
    dto.groups.items[1].lists.current=list(rows('p1',7),7,17);return dto;
   }});
  nav.updateFrameProjection(dto);
  const sh=nav.roots()[role].shadow;
  Object.assign(window,{sh,nav,dto,writes:[],links:0,$:q=>sh.querySelector(q),all:q=>[...sh.querySelectorAll(q)]});
  document.addEventListener('click',e=>{if(e.composedPath().some(n=>n?.matches?.('a.row'))){e.preventDefault();links++;}});
 },role);
 return page;
}
try{
 const page=await mount();
 const size=()=>page.evaluate(()=>['.card','.card-head','.theme-glyph','.working-set-row','.old'].map(q=>$(q).offsetHeight));
 assert.deepEqual(await size(),[286,38,21,36,34]);
 assert.equal(await page.locator('.project-title').first().getAttribute('href'),'https://fixture.invalid/g/g-p-0/project');
 assert.equal(await page.locator('.theme-glyph').first().evaluate(n=>getComputedStyle(n).color),'rgb(55, 121, 199)');
 assert.ok(await page.locator('.theme-name').nth(2).evaluate(n=>n.clientHeight<=46&&n.scrollHeight>n.clientHeight));
 const old=page.locator('.old').first(),box=await old.boundingBox();
 await page.evaluate(()=>{window.neighbor=all('.card')[1];window.neighborTop=neighbor.offsetTop;});
 for(const expected of [true,false,true,false]){
  await page.mouse.click(box.x+box.width-18,box.y+box.height/2);
  assert.equal(await old.getAttribute('aria-expanded'),String(expected));
  assert.deepEqual(await old.boundingBox(),box);
  assert.equal(await page.evaluate(()=>neighbor===all('.card')[1]&&neighbor.offsetTop===neighborTop),true);
 }
 // Force a reversal while the first reveal is still in flight. A stale
 // clip on the smaller card must never mask the next physical hit.
 assert.equal(await page.evaluate(()=>{
  const control=$('.old'),rect=control.getBoundingClientRect();
  const hit=()=>sh.elementFromPoint(rect.right-18,rect.y+rect.height/2)?.closest('.old');
  for(let i=0;i<12;i++){
   if(hit()!==control)return false;
   hit().click();
   if(hit()!==control||control.getAttribute('aria-expanded')!==String(i%2===0))return false;
  }
  return true;
 }),true);
 const more=page.locator('.card .more').first();
 assert.equal(await more.innerText(),'再显示 2 条');await more.focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>sh.activeElement?.dataset.refId==='p1_5');
 // A write settling after keyup must not replace the next focus target.
 const nextAction=await page.locator('.working-set-add').nth(2).elementHandle();
 await page.locator('.working-set-add').first().focus();await page.keyboard.press('Enter');await page.keyboard.press('Enter');
 assert.deepEqual(await page.evaluate(()=>writes),[{action:'add',refId:'p0_0'}]);
 await page.locator('.working-set-add').nth(2).focus();await page.keyboard.press('Enter');
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 assert(await nextAction.evaluate(n=>n.isConnected&&n===all('.working-set-add')[2]&&n.getAttribute('aria-expanded')==='true'),'next menu survived the earlier write');
 await nextAction.dispose();
 assert.equal(await page.locator('.row-menu button').innerText(),'从工作集移除');
 await page.keyboard.press('Escape');
 assert.equal(await page.evaluate(()=>sh.activeElement===all('.working-set-add')[2]),true);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(()=>{dto.compactRows=false;nav.updateFrameProjection(dto);document.documentElement.dataset.vaiwlTheme='dark';});
 // The Enter keyup may still own the deferred interaction flush. Count
 // the actual commit, not the caller's return from the projection callback.
 await page.waitForFunction(()=>sh.host.dataset.vaiwlCompact==='false',null,{timeout:1000});
 assert.equal((await size())[3],45);
 assert.equal(await page.locator('.card').first().evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(33, 33, 33)');
 const gutter=await page.evaluate(()=>innerWidth-$('.workspace').clientWidth);
 for(const width of [1440,1004,1003,652,651,390,320,250,216]){
  await page.setViewportSize({width:width+gutter,height:752});
  const result=await page.evaluate(()=>{
   dispatchEvent(new Event('resize'));
   const cards=all('.card'),viewport=$('.workspace');
   return [viewport.clientWidth,new Set(cards.map(n=>n.offsetLeft)).size,viewport.scrollWidth<=viewport.clientWidth,cards.every(n=>n.scrollWidth<=n.clientWidth+1)];
  });
  assert.deepEqual(result,[width,width>=1004?3:width>=652?2:1,true,true]);
 }
 await page.close();
 const side=await mount({role:'sidebar',width:245});
 assert.equal(await side.locator('.project-group-head').first().evaluate(n=>n.children.length===3&&n.firstElementChild.matches('a.project-title')&&n.lastElementChild.matches('button.theme-toggle')),true);
 const toggle=side.locator('.theme-toggle').first();await toggle.focus();await side.keyboard.press('Enter');
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');await side.close();
 const mobile=await mount({touch:true,width:390,height:844});
 const session=await mobile.context().newCDPSession(mobile);
 const link=await mobile.locator('.card .row').first().boundingBox();
 assert.equal(link.height,42);
 const fire=(type,dy=0)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:['touchEnd','touchCancel'].includes(type)?[]:[{x:link.x+26,y:link.y+18+dy}]});
 for(const duration of [680,2400]){
  await fire('touchStart');await mobile.waitForTimeout(duration);await fire('touchEnd');await mobile.waitForTimeout(100);
  assert.deepEqual(await mobile.evaluate(()=>[links,all('.row-menu').length,sh.activeElement?.getAttribute('role')]),[0,1,'menuitem']);
  await mobile.keyboard.press('Escape');assert.equal(await mobile.locator('.row-menu').count(),0);
 }
 await fire('touchStart');await fire('touchCancel');
 await fire('touchStart');await fire('touchEnd');await mobile.waitForFunction(()=>links===1);
 await fire('touchStart');await mobile.waitForTimeout(550);await fire('touchMove',-64);await fire('touchEnd');await mobile.waitForTimeout(100);
 assert.deepEqual(await mobile.evaluate(()=>[links,all('.row-menu').length]),[1,0]);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({renderer:'Browser Local',synthetic:true,widths:9,pressMs:[680,2400],failed:[]}));
}finally{await browser.close();}
