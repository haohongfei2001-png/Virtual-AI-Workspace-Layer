// One reproducible checkpoint for the four user journeys. The role of this
// command is to catch regressions, never to issue an account/release receipt.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {evaluateReturnBudget} from './return-budget.mjs';
import {packageHost,verifyHost} from '../extension/package.mjs';

const args=process.argv.slice(2),quick=args[0]==='--core';
const measure=args[0]==='--measure-return';
if(quick||measure)args.shift();
if(args.length&&!(args.length===2&&args[0]==='--output'&&!args[1].startsWith('-')))
 throw Error('Usage: node tools/check-product.mjs [--core | --measure-return] [--output NEW_DIRECTORY]');
const output=args.length?resolve(args[1]):null;
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const directory=mkdtempSync(join(tmpdir(),'vaiwl-check-')),file=join(directory,'result.json');
const digest=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const report={status:'RUNNING',scope:quick?'CORE':'CORE_AND_JOURNEYS',started:new Date().toISOString(),
 timingEnvironment:process.env.VAIWL_TIMING_ENV==='mac-local-app'?'MAC_LOCAL_APP':'DIRECT',
 realChatGPT:'NOT_RUN',physicalIME:'NOT_RUN',releaseStatus:'NOT_RELEASE_READY',jobs:[]};
const save=()=>writeFileSync(file,JSON.stringify(report,null,2)+'\n');
const checkIndex=()=>{
 const matrix=readFileSync('docs/research/FREE_PRO_ACCEPTANCE.md','utf8');
 for(let i=1;i<=15;i++)assert(matrix.includes('| FR-'+String(i).padStart(2,'0')+' |'));
 for(const key of ['DEVELOPMENT','TASK','ISSUE','DESIGN','AESTHETIC','PERFORMANCE']){
  const markdown=readFileSync(key+'_CENTER.md','utf8');
  for(const [,path] of markdown.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g))
   if(!path.startsWith('https://'))assert(existsSync(path),'Missing reference '+path);
 }
};
try{
 checkIndex();
 const candidate=packageHost(output??join(directory,'candidate'),{browserLocal:true});
 report.archiveSha256=candidate.archiveSha256;
 report.buildManifestHash=digest(join(candidate.unpacked,'build-manifest.json'));
 const jobs=[
  ['speed-contract',['--test','tests/host/panel-speed.test.mjs','tests/host/return-budget.test.mjs']],
  ['search-editor',['tests/host/ui10-search-early-input-browser.mjs',join(directory,'editor.json')]],
  ['scroll-contract',['--test','tests/host/continuity-renewal.test.mjs']],
  ['continuity-and-project-contract',['--test','tests/host/frame-query-continuity.test.mjs','tests/host/pane-membership-reach.test.mjs','tests/host/browser-local-activity.test.mjs','tests/host/browser-local-working-set.test.mjs']],
  ['membership',['tests/host/membership-renewal-browser.mjs']],
  ['source-links-contract',['--test','tests/host/snippet-source-links.test.mjs']],
  ['source-links',['tests/host/snippet-source-links-browser.mjs']],
  ['project-cards',['tests/host/workspace-project-cards-browser.mjs']],
  ['project-reach',['tests/host/pane-membership-reach-browser.mjs']],
  ['panel-cost',['tests/host/project-sidebar-proof-browser.mjs']],
  ['url-contract',['--test','tests/host/membership-renewal-url.test.mjs']],
  ['pane-sidebar',['tests/host/pane-sidebar-browser.mjs']],
  ['pane-home',['tests/host/pane-home-flow-browser.mjs']],
  ['pane-chat',['tests/host/pane-chat-browser.mjs']],
  ['continuity',['tests/host/continuity-renewal-browser.mjs']],
  ['candidate',['tests/host/project-panel-slot-mv3.mjs','--sustained',...(measure?['--measure-return']:[])]],
  ...measure?[['pressure',['tests/host/project-panel-slot-mv3.mjs','--measure-return','--pressure']]]:[],
  ...quick?[]:[
   ['workspace-actions',['tests/host/project-panel-slot-mv3.mjs','--workspace-actions']],
   ['project-thread',['tests/host/project-panel-slot-mv3.mjs','--thread']],
   ['header',['tests/host/reading-return-gap-browser.mjs']],
   ['diagnostic',['tests/host/project-wrapper-diagnostic-mv3.mjs']],
   ['flow',['tests/host/browser-local-mv3.mjs','--flow-only']],
   ['nested-flow',['tests/host/browser-local-mv3.mjs','--flow-only','--nested-home']]
  ]
 ];
 save();
 for(const [name,cmd] of jobs){
  const log=join(directory,name+'.log'),start=Date.now();
  const child=spawnSync(process.execPath,cmd,{encoding:'utf8',maxBuffer:8*1024*1024,
   env:{...process.env,VAIWL_LOCAL_CANDIDATE:candidate.unpacked}});
  writeFileSync(log,(child.stdout??'')+'\n'+(child.stderr??'')+(child.error?.message??''));
  const row={name,elapsedMs:Date.now()-start,exit:child.status,log,passed:child.status===0};
  try{
   if(!name.endsWith('-contract')){
    const summary=name==='search-editor'?JSON.parse(readFileSync(join(directory,'editor.json'),'utf8')):JSON.parse(child.stdout.trim().split('\n').at(-1));
    if(name==='search-editor'){
     assert.equal(summary.status,'PASS_EARLY_INPUT_RENDERER_SUBCONTRACT_ONLY');
     for(const mode of ['composition','owner-during-edit','cancelled-edit','revoke-during-edit'])
      assert(summary.checks.some(c=>c.mode===mode),mode);
    }
    else if(name==='source-links')assert(summary.sourceAndPreview&&summary.selectionDisabled&&summary.invalidLinksBlocked);
    else if(name==='project-cards')assert(summary.widths===9&&summary.failed.length===0);
    else if(name==='membership')assert(summary.checks>=36&&summary.failed.length===0);
    else if(name==='project-reach')assert(summary.checks>=48&&summary.failed.length===0);
    else if(name==='panel-cost'){
     assert.equal(summary.status,'PASS');
     const checks=Object.values(summary.checks);
     assert(checks.length>=12&&checks.every(v=>v===true));
    }
    else if(name==='continuity')assert(summary.nativeFocusPreserved&&summary.reloadScroll>0);
    else assert.equal(summary.status,name==='header'?'PASS_WEB_MECHANISM_ONLY':'PASS');
    if(name==='workspace-actions'){
     assert.equal(summary.buildManifestHash,report.buildManifestHash);
     for(const check of ['workspace-design-and-controls','workspace-batch-cancel-confirm-remove-undo'])
      assert(summary.checks.includes(check),check);
    }
    if(name==='project-thread'){
     assert.equal(summary.buildManifestHash,report.buildManifestHash);
     const run=JSON.parse(readFileSync(summary.report,'utf8'));
     assert.equal(run.buildManifestHash,report.buildManifestHash);
     for(const check of ['project-member-opens-correct-chat','thread-middle-three-heights','reload-matches-native-scroller','thread-after-reload',
      'wrong-editor-placement-preserves-native','second-editor-preserves-native','second-form-preserves-native'])
      assert(run.checks.includes(check),check);
     assert.equal(run.threadReload.withExtension,run.threadReload.withoutExtension);
     assert.equal(run.threadReload.hostApplied,10275);
     row.threadReload=run.threadReload;
    }
    if(name==='pressure'){
     assert.equal(summary.buildManifestHash,report.buildManifestHash);
     const run=JSON.parse(readFileSync(summary.report,'utf8'));
     assert.equal(run.buildManifestHash,report.buildManifestHash);
     row.timingReport=summary.report;
     report.pressure={cadence:run.cadenceSummary,editing:run.editingSurface,
      text:run.inputBursts.map(({delay,attempted,valid})=>({delay,attempted,valid}))};
     assert.deepEqual(run.cadenceSummary.map(c=>c.period),[300,150,60]);
     assert.deepEqual(run.inputBursts.map(g=>g.delay),[0,12]);
     assert(run.inputBursts.every(g=>g.attempted===16&&g.valid===16)&&run.editingSurface.moves===0);
     console.log(JSON.stringify(report.pressure));
     assert(run.cadenceSummary.slice(0,2).every(c=>c.passed),'Fixed pacing missed a deadline');
     assert(run.cadenceSummary[2].overload===true&&run.cadence[2].received===40);

    }
    if(name==='candidate'){
     assert.equal(summary.buildManifestHash,report.buildManifestHash);
     assert.equal(child.status,0);
     const run=JSON.parse(readFileSync(summary.report,'utf8'));
     assert(run.checks.includes('minute-search-and-return')&&run.sustained.elapsedMs>=64000&&run.sustained.characters===144);
     row.sustained=run.sustained;
     if(measure){
      report.returnBudget=evaluateReturnBudget(run,report.buildManifestHash);
      report.scheduling=run.scheduling;
      row.timingReport=summary.report;
      console.log(JSON.stringify({returnBudget:report.returnBudget}));
     }
    }
    row.checks=typeof summary.checks==='number'?summary.checks:Object.keys(summary.checks??{}).length;
    row.browser=summary.browser;
   }
  }catch(e){row.passed=false;row.reason=e.message.slice(0,180);}
  report.jobs.push(row);save();console.log(JSON.stringify(row));
  if(!row.passed)console.error((child.stderr||child.stdout||'').slice(0,640));
 }
 verifyHost(candidate.unpacked);
 assert.equal(digest(candidate.archive),report.archiveSha256);
 assert.equal(packageHost(join(directory,'rebuild'),{browserLocal:true}).archiveSha256,report.archiveSha256,'Candidate changed while testing');
 assert(report.jobs.every(job=>job.passed),'One or more isolated checks failed');
 if(measure)assert(report.returnBudget?.passed,'Both directions require first hit p95 <= 50 ms and ready p95 <= 100 ms');
 report.status='ISOLATED_PASS';
}catch(e){report.status='FAIL';report.error=e.message;process.exitCode=1;}
finally{report.finished=new Date().toISOString();save();console.log(JSON.stringify({status:report.status,error:report.error,report:file,archiveSha256:report.archiveSha256}));}
