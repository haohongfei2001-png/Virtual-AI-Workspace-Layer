import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {snippetsRunnerPaths,runSnippetsLifecycle} from './snippets-runner-lifecycle.mjs';

for(const [platform,expected]of [['darwin','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],['linux','/usr/bin/chromium']])test(`${platform} uses system temp and its explicit browser default`,()=>{
 const paths=snippetsRunnerPaths({platform,env:{},temp:'/owned temp'});
 assert.deepEqual(paths,{executablePath:expected,tempPrefix:join('/owned temp','vaiwl-snippets-package-'),output:join('/owned temp','host-snippets-package-mv3.json')});
});
test('explicit browser and output are preserved, including spaces and Windows paths',()=>{
 const paths=snippetsRunnerPaths({platform:'win32',env:{FREE_CHROME_EXECUTABLE:'C:\\Program Files\\Chrome\\chrome.exe'},temp:'temporary',output:'chosen.json'});
 assert.equal(paths.executablePath,'C:\\Program Files\\Chrome\\chrome.exe');assert.equal(paths.output,'chosen.json');
});
for(const options of [{platform:'win32',env:{}},{env:{FREE_CHROME_EXECUTABLE:''}},{env:{FREE_CHROME_EXECUTABLE:'   '}}])test('missing or empty explicit browser fails clearly',()=>assert.throws(()=>snippetsRunnerPaths(options),/FREE_CHROME_EXECUTABLE/));

function fixture(overrides={}){
 const report={status:'NOT_RUN',results:[]},calls=[],saved=[],diagnostics=[];
 const options={report,output:'report.json',execute:async({own})=>{
  own('server',async()=>calls.push('server'));own('context',async()=>calls.push('context'));calls.push('execute');
 },integrityChecks:[['source-integrity',async()=>calls.push('source')],['package-integrity',async()=>calls.push('package')]],writeReport:async(path,text)=>{calls.push('write');saved.push({path,report:JSON.parse(text)});},diagnostic:message=>diagnostics.push(message),...overrides};
 return {report,calls,saved,diagnostics,options};
}
test('successful execution closes both resources and checks integrity before writing PASS',async()=>{
 const f=fixture(),result=await runSnippetsLifecycle(f.options);
 assert.equal(result.exitCode,0);assert.equal(result.reportWritten,true);assert.deepEqual(f.calls,['execute','context','server','source','package','write']);assert.equal(f.saved[0].report.status,'PASS');
});
for(const stage of ['before-resources','after-server','after-context'])test(`${stage} failure closes exactly the acquired resources and writes the original failure`,async()=>{
 const f=fixture();f.options.execute=async({own})=>{if(stage==='before-resources')throw Error(stage);own('server',()=>f.calls.push('server'));if(stage==='after-server')throw Error(stage);own('context',()=>f.calls.push('context'));throw Error(stage);};
 const result=await runSnippetsLifecycle(f.options);assert.equal(result.exitCode,1);assert.equal(result.reportWritten,true);assert.match(f.saved[0].report.error,new RegExp(stage));
 assert.deepEqual(f.calls,[...(stage==='after-context'?['context']:[]),...(stage!=='before-resources'?['server']:[]),'source','package','write']);
});
test('failure diagnostics do not replace the primary error or prevent cleanup',async()=>{
 const f=fixture();f.options.execute=async({own})=>{own('server',()=>f.calls.push('server'));throw Error('original');};f.options.inspectFailure=async()=>{throw Error('screenshot-failed');};
 const result=await runSnippetsLifecycle(f.options);assert.equal(result.exitCode,1);assert.match(f.report.error,/original/);assert.deepEqual(f.report.lifecycleErrors.map(x=>x.stage),['execute','failure-diagnostics']);assert(f.calls.includes('server'));assert(f.calls.includes('write'));
});
for(const originalFailure of [false,true])test(`cleanup errors never skip later resources or integrity (original failure ${originalFailure})`,async()=>{
 const f=fixture();f.options.execute=async({own})=>{own('server',()=>{f.calls.push('server');throw Error('server-close');});own('context',()=>{f.calls.push('context');throw Error('context-close');});if(originalFailure)throw Error('original');};
 const result=await runSnippetsLifecycle(f.options);assert.equal(result.exitCode,1);assert.equal(f.report.status,'FAIL_CLEANUP');assert.deepEqual(f.report.cleanupErrors.map(x=>x.name),['context','server']);assert.deepEqual(f.calls,['context','server','source','package','write']);if(originalFailure)assert.match(f.report.error,/original/);
});
for(const failed of ['source-integrity','package-integrity'])test(`${failed} exception is recorded without suppressing the other check or report`,async()=>{
 const f=fixture();f.options.integrityChecks=f.options.integrityChecks.map(([name,check])=>[name,async()=>{await check();if(name===failed)throw Error('hash-read-failed');}]);
 const result=await runSnippetsLifecycle(f.options);assert.equal(result.exitCode,1);assert.equal(f.saved[0].report.status,'FAIL');assert.equal(f.report.lifecycleErrors[0].stage,failed);assert.deepEqual(f.calls,['execute','context','server','source','package','write']);
});
test('cleanup, integrity, and report-write errors remain visible with the original failure',async()=>{
 const f=fixture();f.options.execute=async({own})=>{own('server',()=>{throw Error('close');});throw Error('original');};f.options.integrityChecks=[['source-integrity',()=>{throw Error('read');}]];f.options.writeReport=()=>{throw Error('disk-full');};
 const result=await runSnippetsLifecycle(f.options);assert.equal(result.exitCode,1);assert.equal(result.reportWritten,false);assert.equal(f.report.status,'FAIL_CLEANUP');assert.match(f.report.error,/original/);assert.match(f.report.reportWriteError,/disk-full/);assert.equal(f.report.cleanupErrors.length,1);assert.deepEqual(f.report.lifecycleErrors.map(x=>x.stage),['execute','source-integrity','report-write']);assert.equal(f.diagnostics.length,1);assert.match(f.diagnostics[0],/^SNIPPETS_REPORT_WRITE_FAILED /);assert.match(f.diagnostics[0],/original/);
});
test('a report-write failure after a successful journey is nonzero with a fallback diagnostic',async()=>{
 const f=fixture({writeReport:async()=>{throw Error('output-denied');}}),result=await runSnippetsLifecycle(f.options);assert.equal(result.exitCode,1);assert.equal(result.reportWritten,false);assert.equal(f.report.status,'FAIL');assert.equal(f.diagnostics.length,1);assert.match(f.report.error,/output-denied/);
});

const runner=await readFile(new URL('./snippets-package-mv3-browser.mjs',import.meta.url),'utf8');
test('six-case browser journey retains original assertions plus explicit return and focus checks',()=>{
 // Normalize only the enumerated passive records and the equivalent sequence
 // cursor. Every original business assertion still contributes to the old hash.
 const passiveChanges=[
  ["page.on('console',m=>recordSnippetsProbeConsole(report,m.text()));","page.on('console',m=>{if(m.text().startsWith('SNIPPET_PUBLIC_TRACE '))try{report.transport.push(JSON.parse(m.text().slice('SNIPPET_PUBLIC_TRACE '.length)));}catch{}});"],
  [" for(const frame of [workspace,sidebar])await frame.evaluate(installSnippetsQueryProbe,{role:frame===workspace?'workspace':'sidebar'});\n await page.evaluate(installSnippetsQueryProbe,{role:'host'});", " for(const frame of [workspace,sidebar])await frame.evaluate(()=>{const send=chrome.runtime.sendMessage.bind(chrome.runtime);chrome.runtime.sendMessage=async message=>{const result=await send(message);console.log('SNIPPET_PUBLIC_TRACE '+JSON.stringify({type:message.type,action:message.action,ok:result?.ok,state:result?.state,reason:result?.reason}));return result;};});"],
  [" report.searchDiagnostic.afterFill=await workspace.evaluate(()=>globalThis.__vaiwlSnippetQueryProbe.snapshot('after-fill'));\n",''],
  [' const beforeSearchLocate=report.transportSequence;',' const beforeSearchLocate=report.transport.length;'],
  [" report.searchDiagnostic.beforeLocate=await match.getByRole('button',{name:'定位片段',exact:true}).evaluate(node=>globalThis.__vaiwlSnippetQueryProbe.snapshot('before-locate',node));\n",''],
  ["assert.equal(report.transport.some(r=>r.sequence>beforeSearchLocate&&r.type==='HOST_UI_SNIPPET'&&r.action==='locate'&&r.ok===true),true);","assert.equal(report.transport.slice(beforeSearchLocate).some(r=>r.type==='HOST_UI_SNIPPET'&&r.action==='locate'&&r.ok===true),true);"],
  [" report.searchDiagnostic.afterReturn=await search.evaluate(node=>globalThis.__vaiwlSnippetQueryProbe.snapshot('after-return',node));\n",'']
 ];
 let comparable=runner;
 // Preserve the original journey byte-for-byte after independently checking
 // the additional hit-test helper, exact click sequence and single-request proof.
 const hitHelper=comparable.slice(comparable.indexOf(' // The out-of-process sidebar'),comparable.indexOf(' const draft=async()=>'));
 assert.equal(createHash('sha256').update(hitHelper).digest('hex'),'cac14344e13cf448058d9c44618d781b08e962d2606b2d661c19cd9ec6f3ec1f');
 comparable=comparable.replace(hitHelper,'');
 const clicks=[...comparable.matchAll(/await clickSidebar\((sidebar|panel),'([^']+)'\);/g)];
 assert.deepEqual(clicks.map(m=>m[2]),['已保存片段','保存当前选区','返回工作空间','查找已知项目与聊天','已保存片段','定位片段','定位片段','删除片段']);
 const guardedLocate=" const beforePanelLocate=report.transportSequence;\n await clickSidebar(panel,'定位片段');\n await panel.getByText('已定位片段。',{exact:true}).waitFor({timeout:10000});\n assert.deepEqual(report.transport.filter(r=>r.sequence>beforePanelLocate&&r.type==='HOST_UI_SNIPPET').map(r=>[r.role,r.action,r.ok]),[['sidebar','locate',true]]);\n ";
 assert.equal(comparable.split(guardedLocate).length,2);
 comparable=comparable.replace(guardedLocate," await clickSidebar(panel,'定位片段');await panel.getByText('已定位片段。',{exact:true}).waitFor({timeout:10000});");
 for(const [call,scope,name]of clicks){
  comparable=comparable.replace(call,"await "+scope+".getByRole('button',{name:'"+name+"',exact:true}).click();");
 }
 for(const [addition,prior]of passiveChanges){assert.equal(comparable.split(addition).length,2,addition);comparable=comparable.replace(addition,prior);}
 const probeStart=' await page.evaluate(installSnippetsPresentationProbe);\n try{\n';
 const probeEnd=" }finally{\n  try{report.presentationDiagnostic=await page.evaluate(()=>globalThis.__vaiwlSnippetPresentationProbe.finish());}\n  catch{report.presentationDiagnostic={kind:'PASSIVE_PRESENTATION_DIAGNOSTIC_NOT_ACCEPTANCE',status:'UNAVAILABLE'};}\n }\n";
 assert.equal(runner.split(probeStart).length,2);assert.equal(runner.split(probeEnd).length,2);
 // Preserve the historical checksum of the whole journey. Permit exactly the
 // reviewed return-search transition, requiring retained query/result followed
 // by explicit close, visible-member and draft assertions verbatim.
 const correctedReturn=" // The sole return retains the originating search; explicit close restores\n // the main list before continuing the independent saved-panel journey.\n await search.waitFor({state:'visible',timeout:10000});\n assert.equal(await search.inputValue(),'uniquely selected fixture words');\n await match.getByText('uniquely selected fixture words',{exact:true}).waitFor({timeout:10000});\n await workspace.getByRole('button',{name:'关闭已知查找',exact:true}).click();\n await workspace.locator(`a[data-ref-id=\"${C}\"]`).first().waitFor({state:'visible',timeout:10000});\n assert.equal(await search.count(),0);await draft();";
 assert.equal(comparable.split(correctedReturn).length,2);
 const core=comparable.slice(comparable.indexOf(' page=await context.newPage()'),comparable.indexOf('},inspectFailure:')).replace(probeStart,'').replace(probeEnd,'');
 const focusChecks=["assert.equal(await panel.getByRole('heading',{name:'已保存片段',exact:true}).evaluate(n=>n.getRootNode().activeElement===n),true);","await sidebar.getByRole('button',{name:'已保存片段',exact:true}).waitFor();assert.equal(await sidebar.getByRole('button',{name:'已保存片段',exact:true}).evaluate(n=>n.getRootNode().activeElement===n),true);"];
 // Only the obsolete startup precondition changes: the current backend has
 // document-flow surfaces and keeps native project/history sections reachable.
 const currentStartup=core.slice(core.indexOf(' const C='),core.indexOf(' for(const frame of [workspace,sidebar])'));
 for(const evidence of ["['workspace','sidebar'].every",':not([popover])',"workspace.locator('.workspace')","sidebar.locator('.sidebar-footer')",'nativeProjectVisible','nativeNAVUnmasked','assert(Object.values(report.flowSidebar).every(Boolean))'])assert(currentStartup.includes(evidence),evidence);
 assert(!currentStartup.includes("popover-open').length===2"));
 const historicalStartup=" const C='33333333-3333-4333-8333-333333333333';await page.goto(server.origin+'/c/'+C);await page.waitForFunction(()=>document.querySelectorAll('[data-va-owned]:popover-open').length===2,{},{timeout:15000});const workspace=page.frames().find(f=>f.url()===`chrome-extension://${id}/workspace.html`),sidebar=page.frames().find(f=>f.url()===`chrome-extension://${id}/sidebar.html`);assert(workspace&&sidebar);\n";
 let historical=core.replace(currentStartup,historicalStartup).replace(correctedReturn," await workspace.getByRole('button',{name:'关闭派生查找',exact:true}).click();");
 // Require both additive focus assertions exactly once, then compare all of
 // the original journey to its unchanged historical checksum.
 for(const addition of focusChecks){assert.equal(core.split(addition).length,2);historical=historical.replace(addition,'');}
 assert.equal(createHash('sha256').update(historical).digest('hex'),'35ae69a5d220476893f79f0ef215295eae2ffc36f228bf69fe58eecf612aaa0b');
 assert.equal((core.match(/report\.results\.push\(/g)??[]).length,6);
});

// Execute the actual runner shell with injected I/O, stopping before any DOM
// journey. This is lifecycle wiring evidence, never a real MV3/browser PASS.
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
async function runShell(fault){
 const calls=[],writes=[],reportErrors=[],fakeProcess={argv:['node','runner','result.json'],exitCode:0};
 let sourceReads=0,manifestReads=0;
 const manifest=JSON.stringify({sourceHashes:{'source.mjs':createHash('sha256').update('source').digest('hex')}});
 const fail=name=>{throw Error(name);};
 const fakeRead=async path=>{
  if(path.endsWith('build-manifest.json')){manifestReads++;if(fault==='manifest-final'&&manifestReads===2)fail(fault);return manifest;}
  if(path==='source.mjs'){sourceReads++;if(fault==='source-final')fail(fault);return 'source';}
  return 'runner';
 };
 const shell=runner.replace(/^import .*;\n/gm,'').replace("await import('../b1/tooling/node_modules/playwright/index.mjs')",'await loadChromium()');
 const fn=new AsyncFunction('createHistoricalNetworkGuard','historicalNetworkGuardArgs','assert','mkdtemp','readFile','join','tmpdir','createHash','createHostFixtureServer','packageHost','verifyHost','snippetsRunnerPaths','runSnippetsLifecycle','loadChromium','process','console',shell);
 const context={close:async()=>{calls.push('context-close');if(fault==='context-close')fail(fault);},route:async()=>fail('route-stop')};
 await fn(async()=>{calls.push('guard-open');if(fault==='guard-open')fail(fault);return {config:{fixtureOrigin:'http://127.0.0.1:1234',proxyPort:1235},snapshot:()=>({mode:'DISPOSABLE_CHROME_REJECT_PROXY'}),close:async()=>{calls.push('guard-close');if(fault==='guard-close')fail(fault);}};},()=>['--proxy-server=guard'],assert,async()=>{calls.push('mkdtemp');if(fault==='mkdtemp')fail(fault);return '/owned-new';},fakeRead,join,()=>'/system-temp',createHash,
  async()=>{calls.push('server-open');if(fault==='server-open')fail(fault);return {origin:'http://127.0.0.1:1234',close:async()=>{calls.push('server-close');if(fault==='server-close')fail(fault);}};},
  ()=>{calls.push('package');if(fault==='package')fail(fault);return {unpacked:'/owned-new/package'};},()=>{},
  options=>snippetsRunnerPaths({...options,env:{FREE_CHROME_EXECUTABLE:'/explicit-test-browser'},temp:'/system-temp'}),
  options=>runSnippetsLifecycle({...options,writeReport:async(path,text)=>{calls.push('write');if(fault==='write')fail(fault);writes.push(JSON.parse(text));},diagnostic:text=>reportErrors.push(text)}),
  async()=>{if(fault==='import')fail(fault);return {chromium:{launchPersistentContext:async(path,options)=>{calls.push('launch');assert.equal(path,join('/owned-new','profile'));assert.equal(options.executablePath,'/explicit-test-browser');assert.deepEqual(options.ignoreDefaultArgs,['--disable-extensions']);assert.deepEqual(options.args,['--enable-unsafe-extension-debugging','--proxy-server=guard']);if(fault==='launch')fail(fault);return context;}}};},fakeProcess,{log:()=>{}});
 return {calls,writes,reportErrors,sourceReads,manifestReads,exitCode:fakeProcess.exitCode};
}
for(const fault of ['server-open','guard-open','guard-close','mkdtemp','package','import','launch','context-close','server-close','source-final','manifest-final','write'])test(`actual runner shell reports ${fault} and continues all acquired cleanup`,async()=>{
 const f=await runShell(fault);assert.equal(f.exitCode,1);assert(f.calls.includes('write'));
 if(fault!=='server-open')assert(f.calls.includes('server-close'));
 if(!['server-open','guard-open'].includes(fault))assert(f.calls.includes('guard-close'));
 if(['context-close','server-close','source-final','manifest-final','write'].includes(fault))assert(f.calls.includes('context-close'));
 if(fault==='write'){assert.equal(f.writes.length,0);assert.equal(f.reportErrors.length,1);}else{assert.equal(f.writes.length,1);assert.notEqual(f.writes[0].status,'PASS');}
 if(['source-final','manifest-final'].includes(fault)){assert.equal(f.sourceReads,1);assert.equal(f.manifestReads,2);assert.match(f.writes[0].error,/route-stop/);assert(f.writes[0].lifecycleErrors.some(x=>x.stage===`${fault.split('-')[0]==='manifest'?'package':'source'}-integrity`));}
});
