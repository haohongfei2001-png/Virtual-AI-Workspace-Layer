/** Real input against production renderer while initial owner read is pending.
 * Controlled synthetic owner replies: WEB_MECHANISM_ONLY, not packaged MV3. */
import assert from 'node:assert/strict';import http from 'node:http';import {readFile,writeFile,mkdtemp} from 'node:fs/promises';import {join,resolve,dirname,normalize} from 'node:path';import {tmpdir} from 'node:os';import {createHash} from 'node:crypto';import {chromium} from '../b1/tooling/node_modules/playwright/index.mjs';
const output=process.argv[2];assert(output);async function rendererFiles(){const seen=new Set(),pending=['src/navigation/navigation.mjs','tests/host/ui10-populated-world.mjs'];while(pending.length){const p=pending.pop();if(seen.has(p))continue;seen.add(p);const source=await readFile(p,'utf8');for(const match of source.matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g)){const dependency=normalize(join(dirname(p),match[1]));assert(dependency.startsWith('src/')||dependency.startsWith('tests/host/'),'renderer dependency outside allowed tree');pending.push(dependency);}}return [...seen,'extension/frame-shell.css','tests/host/ui10-search-early-input-browser.mjs'].sort();}const files=await rendererFiles();const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async p=>[p,createHash('sha256').update(await readFile(p)).digest('hex')]))),report={kind:'WEB_MECHANISM_ONLY',MV3:'NOT_RUN',fullV27Acceptance:'NOT_ESTABLISHED',status:'NOT_RUN',sourceBinding:'TRANSITIVE_STATIC_RENDERER_AND_PROJECTION_IMPORTS_PLUS_SHELL_CSS',checks:[],sourceBefore:await hashes()},dir=await mkdtemp(join(tmpdir(),'ui10-early-search-'));report.artifactDirectory=dir;let browser,page;
const server=http.createServer(async(req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/frame'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><html><head><link rel="stylesheet" href="/extension/frame-shell.css"></head><body><main id="mount"></main></body></html>');return;}if(p!=='/extension/frame-shell.css'&&p!=='/tests/host/ui10-populated-world.mjs'&&!/^\/src\/(navigation|data|b1|runtime|host)\/[a-z0-9-]+\.mjs$/.test(p))throw Error('not-allowed');res.writeHead(200,{'Content-Type':p.endsWith('.css')?'text/css':'text/javascript'});res.end(await readFile(resolve('.'+p)));}catch{res.writeHead(404);res.end();}});
try{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}`;browser=await chromium.launch({headless:true,executablePath:process.env.FREE_CHROME_EXECUTABLE??'/usr/bin/chromium'});const context=await browser.newContext();await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());page=await context.newPage();
 const editCases=['owner-during-edit','cancelled-edit','composition','revoke-during-edit'];
 for(const mode of ['initial-first','typed-first','initial-on-beforeinput','queued-presentation-before-input',...editCases]){await page.goto(origin+'/frame');await page.evaluate(async mode=>{const {createNavigation}=await import('/src/navigation/navigation.mjs'),{ui10PopulatedProjection}=await import('/tests/host/ui10-populated-world.mjs');globalThis.earlyCalls=[];globalThis.earlyPending=[];globalThis.earlyReleases=[];globalThis.earlyBeforeInputCount=0;globalThis.earlyReply=(i,reason)=>{earlyReleases.push({index:i,reason,order:earlyReleases.length});const q=earlyCalls[i];earlyPending[i]({...ui10PopulatedProjection(),search:{...q.search,items:[],total:0,hasMore:false}});};globalThis.earlyNav=createNavigation({document,surface:{role:'workspace',root:document.querySelector('#mount')},adapter:{currentURL:()=>'',isCurrent:()=>false,status(){}},onProjectionRequest:q=>{earlyCalls.push(structuredClone(q));return new Promise(r=>earlyPending.push(r));}});earlyNav.updateFrameProjection(ui10PopulatedProjection());earlyNav.present({kind:'search-known'});if(mode==='initial-on-beforeinput'){const input=earlyNav.roots().workspace.shadow.querySelector('input');input.addEventListener('beforeinput',()=>{earlyBeforeInputCount++;earlyReply(0,'beforeinput');},{once:true});}},mode);
  const input=page.getByRole('searchbox',{name:'已知聊天查找输入',exact:true});await input.waitFor();assert.equal(await input.isDisabled(),false);assert.equal(await page.evaluate(()=>earlyCalls.length),1);await page.getByText('正在查找已知记录…',{exact:true}).waitFor();
  if(editCases.includes(mode)){
   // Exercise the native default edit, not a value assigned to the input.
   // Chromium composition commands are an IME protocol check, not a physical keyboard.
   if(mode==='owner-during-edit')await page.evaluate(async()=>{
    const {ui10PopulatedProjection}=await import('/tests/host/ui10-populated-world.mjs');
    earlyNav.updateFrameProjection({...ui10PopulatedProjection(),presentation:{revision:0,intent:{kind:'show-workspace'}}});
   });
   await input.click();
   await input.evaluate((n,mode)=>{
    const results=n.getRootNode().querySelector('.search-results');
    globalThis.editTarget=n;globalThis.editStatus=results.firstChild;
    globalThis.editCounts={before:0,starts:0,ends:0};
    n.addEventListener('compositionstart',()=>editCounts.starts++);
    n.addEventListener('compositionend',()=>editCounts.ends++);
    n.addEventListener('beforeinput',event=>{
     if(!event.isTrusted||editCounts.before++)return;
     if(mode==='revoke-during-edit'){earlyNav.invalidate('source-revoked');return;}
     if(mode==='owner-during-edit')queueMicrotask(()=>earlyNav.present({kind:'search-known'}));
     if(mode==='cancelled-edit')event.preventDefault();
     earlyReply(0,'before-native-edit');
    });
   },mode);
   if(mode==='composition'){
    const session=await context.newCDPSession(page);
    try{
     await session.send('Input.imeSetComposition',{text:'pin',selectionStart:3,selectionEnd:3});
     assert.equal(await input.inputValue(),'pin');
     assert.equal(await page.evaluate(()=>earlyCalls.length),1,'preedit was queried');
     await session.send('Input.insertText',{text:'品'});
    }finally{await session.detach();}
   }else await page.keyboard.type(mode==='owner-during-edit'?'abcdef':'x');
   const expected=mode==='composition'?'品':mode==='owner-during-edit'?'abcdef':'';
   if(mode==='revoke-during-edit'){
    assert.deepEqual(await page.evaluate(()=>[editTarget.isConnected,editCounts.before,earlyCalls.length]),[false,1,1]);
   }else{
    if(mode==='owner-during-edit')assert(await page.evaluate(()=>editStatus.isConnected),'pending status replaced during burst');
    if(mode==='owner-during-edit')await page.evaluate(async()=>{
     const {ui10PopulatedProjection}=await import('/tests/host/ui10-populated-world.mjs');
     const current={...ui10PopulatedProjection(),presentation:{revision:1,intent:{kind:'search-known',themeId:null}}};
     current.search={...earlyCalls.at(-1).search,items:[],total:0,hasMore:false};
     earlyPending.at(-1)(current);
    });
    else if(expected)await page.evaluate(()=>earlyReply(earlyCalls.length-1,'committed-edit'));
    await page.getByText('未找到已知记录。可以继续使用原生搜索。',{exact:true}).waitFor({timeout:6000});
    const current=await page.evaluate(()=>({
     queries:earlyCalls.map(x=>x.search.query),value:editTarget.value,focus:editTarget.isConnected&&editTarget.getRootNode().activeElement===editTarget,
     caret:[editTarget.selectionStart,editTarget.selectionEnd],...editCounts
    }));
    assert.deepEqual(current.queries,['',...(mode==='owner-during-edit'?[...'abcdef'].map((_,i)=>expected.slice(0,i+1)):expected?[expected]:[])]);
    assert.equal(current.value,expected);assert.equal(current.focus,true);assert.deepEqual(current.caret,[expected.length,expected.length]);
    if(mode==='composition')assert.deepEqual([current.starts,current.ends],[1,1]);
    if(mode==='owner-during-edit')assert.equal(current.before,expected.length);
    if(mode==='cancelled-edit')assert.equal(current.before,1);
   }
   report.checks.push({mode,status:'PASS_BROWSER_EDIT'});await page.evaluate(()=>earlyNav.stop());continue;
  }
  if(mode==='queued-presentation-before-input'){const box=await input.boundingBox();assert(box);await page.mouse.move(box.x+10,box.y+10);await page.mouse.down();await page.evaluate(()=>earlyNav.present({kind:'search-known'}));}
  // Exactly one real user input operation; never write the value through evaluate.
  await input.fill('一次输入不得丢失');await page.waitForFunction(()=>earlyCalls.length===2,null,{timeout:6000});assert.equal(await input.inputValue(),'一次输入不得丢失');assert.equal(await page.evaluate(()=>earlyCalls[1].search.query),'一次输入不得丢失');
  if(mode==='queued-presentation-before-input')await page.mouse.up();
  if(mode==='initial-first'||mode==='queued-presentation-before-input')await page.evaluate(()=>earlyReply(0,'initial-first'));await page.evaluate(()=>earlyReply(1,'typed-result'));await page.getByText('未找到已知记录。可以继续使用原生搜索。',{exact:true}).waitFor({timeout:6000});if(mode==='typed-first')await page.evaluate(()=>earlyReply(0,'typed-first-late-initial'));
  assert.equal(await input.inputValue(),'一次输入不得丢失');assert.equal(await page.evaluate(()=>earlyCalls.length),2);const releaseEvidence=await page.evaluate(()=>({releases:earlyReleases,beforeInputCount:earlyBeforeInputCount}));assert.deepEqual(releaseEvidence.releases.map(x=>x.index),mode==='typed-first'?[1,0]:[0,1]);assert.deepEqual(releaseEvidence.releases.map(x=>x.reason),(mode==='initial-first'||mode==='queued-presentation-before-input')?['initial-first','typed-result']:mode==='typed-first'?['typed-result','typed-first-late-initial']:['beforeinput','typed-result']);assert.equal(releaseEvidence.beforeInputCount,mode==='initial-on-beforeinput'?1:0);const screenshot=join(dir,mode+'.png');await page.screenshot({path:screenshot});report.checks.push({mode,status:'PASS_EARLY_SINGLE_INPUT',query:await input.inputValue(),requests:await page.evaluate(()=>earlyCalls),releaseEvidence,screenshot});if(mode==='typed-first'){
   await input.evaluate(n=>{globalThis.continuousSearchInput=n;globalThis.continuousSearchEvents=0;n.addEventListener('input',()=>{continuousSearchEvents++;const index=earlyCalls.length-1;queueMicrotask(()=>earlyReply(index,'continuous-keyboard'));});});
   await input.click();await page.keyboard.type('abc');
   await page.waitForFunction(()=>earlyNav.roots().workspace.shadow.querySelector('.search-results')?.textContent.includes('未找到已知记录。'),null,{timeout:6000});
   const continuous=await page.evaluate(()=>({sameInput:continuousSearchInput===earlyNav.roots().workspace.shadow.querySelector('input'),connected:continuousSearchInput.isConnected,events:continuousSearchEvents,focused:continuousSearchInput.getRootNode().activeElement===continuousSearchInput,value:continuousSearchInput.value}));
   assert.deepEqual(continuous,{sameInput:true,connected:true,events:3,focused:true,value:'一次输入不得丢失abc'});report.checks.push({mode:'continuous-keyboard-owner-reply-per-input',...continuous});
   const refreshed=await page.evaluate(async()=>{
    const {ui10PopulatedProjection}=await import('/tests/host/ui10-populated-world.mjs');
    const n=continuousSearchInput,shadow=earlyNav.roots().workspace.shadow,dto=ui10PopulatedProjection();
    const member=dto.groups.items[0].lists.current.items[0];member.displayTitle='合成成员更新';dto.evidenceRevision=2;
    dto.search={...earlyCalls.at(-1).search,items:[member],total:1,hasMore:false};
    const unchanged=()=>n.isConnected&&shadow.querySelector('input')===n&&n.getRootNode().activeElement===n&&n.selectionStart===n.value.length&&n.selectionEnd===n.value.length;
    earlyNav.updateFrameProjection(dto);
    const updated=unchanged()&&shadow.querySelector('.search-results').textContent.includes(member.displayTitle);
    const retired=shadow.querySelector('.search-results [data-ref-id]');
    dto.search.items=[];dto.search.total=0;dto.evidenceRevision++;dto.groups.items[0].lists.current.items.shift();
    earlyNav.updateFrameProjection(dto);
    const withdrawn=unchanged()&&!!retired&&!retired.isConnected&&!shadow.querySelector('.search-results [data-ref-id]');
    dto.viewSession={...dto.viewSession,policyRevision:dto.viewSession.policyRevision+1};dto.timePolicy.revision++;
    earlyNav.updateFrameProjection(dto);
    return {updated,withdrawn,boundary:!n.isConnected};
   });
   assert.deepEqual(refreshed,{updated:true,withdrawn:true,boundary:true});report.checks.push({mode:'continuous-keyboard-member-refresh',...refreshed});
  }await page.evaluate(()=>earlyNav.stop());
 }report.status='PASS_EARLY_INPUT_RENDERER_SUBCONTRACT_ONLY';
}catch(e){report.status=browser?'FAIL_OR_BLOCKED':'NOT_RUN_BROWSER_STARTUP';report.error=e.stack;process.exitCode=1;if(page)try{report.diagnostics=await page.evaluate(()=>({calls:globalThis.earlyCalls,input:globalThis.earlyNav?.roots()?.workspace?.shadow.querySelector('input')?.value}));}catch{}}
finally{report.sourceAfter=await hashes();if(JSON.stringify(report.sourceBefore)!==JSON.stringify(report.sourceAfter)){report.status='FAIL_SOURCE_CHANGED';process.exitCode=1;}await browser?.close();await new Promise(r=>server.close(r));await writeFile(output,JSON.stringify(report,null,2));}
