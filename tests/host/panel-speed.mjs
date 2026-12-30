// Packaged Browser Local on the isolated project fixture only. No real input
// collection. All runs keep the same physical targets and the original iframe.
import assert from 'node:assert/strict';
import {setTimeout as pause} from 'node:timers/promises';

export const p95=xs=>{
 assert(xs.length&&xs.every(n=>Number.isFinite(n)&&n>=0));
 return [...xs].sort((a,b)=>a-b)[Math.ceil(.95*xs.length)-1];
};
export function checkCadence(samples,period){
 assert.equal(samples.length,40,'every scheduled gesture must reach its control');
 const summary={period,passed:true};
 for(const [i,s] of samples.entries()){
  assert.equal(s.show,Boolean(i%2),'wrong control');
  assert.equal(s.index,i,'duplicate or out-of-order hit');
  assert(s.settled!==false,'gesture '+i+' did not reach two stable frames before the next action');
  assert(Number.isFinite(s.at)&&s.frames>s.firstHitFrame&&s.firstHitFrame>=1);
  assert(s.ms>=s.firstHit&&s.firstHit>=s.firstFrame&&s.firstFrame>=0&&s.ms>0);
 }
 const drift=samples.map((s,i)=>Math.abs(s.at-samples[0].at-i*period));
 summary.driftP95=p95(drift);summary.driftMax=Math.max(...drift);
 if(summary.driftP95>25||summary.driftMax>=period/2)summary.passed=false;
 for(const [name,show] of [['workspace',true],['native',false]]){
  const group=samples.filter(s=>s.show===show),hits=group.map(s=>s.firstHit),ready=group.map(s=>s.ms);
  const row=summary[name]={attempted:20,firstFrameHits:group.filter(s=>s.firstHitFrame===1).length,
   firstHitP95:p95(hits),readyP95:p95(ready),worst:Math.max(...ready)};
  if(row.firstHitP95>50||row.readyP95>100||row.worst>=period)summary.passed=false;
 }
 return summary;
}
// Synthetic project only. A browser may retarget a click, or never deliver
// it to the top document. Keep the three input phases even on failed runs.
export function verifyPressTargets(events){
 assert.equal(events.length,40*3,'incomplete top-document gesture trace');
 for(const [i,event] of events.entries()){
  assert.equal(event.type,['pointerdown','pointerup','click'][i%3],'unexpected gesture phase '+i);
  assert.equal(event.target,Math.floor(i/3)%2?'workspace':'reading','wrong gesture target '+i);
 }
}
export async function replayClicks({page,points,report,preserved,original}){
 const rows=report.cadence=[];
 // Deliberately fixed times. No await-visible, selector retries or recalibration
 // from a slow run. The previous series stays in the report, unfiltered.
 for(const period of [300,150,60]){
  const row={period,planned:40,sent:[],samples:[]};rows.push(row);
  await page.evaluate(()=>{
   turnSamples.length=0;window.gestureIndex=0;
   const trace=[],controller=new AbortController();
   window.takePressTrace=()=>{controller.abort();return trace;};
   const record=e=>{
    if(!e.isTrusted)return;
    const name=e.target.closest('button')?.getAttribute('aria-label');
    const target=name==='返回工作空间'?'workspace':name==='返回原生阅读'?'reading':'other';
    trace.push({type:e.type,target,stamp:e.timeStamp,at:performance.now()});
   };
   for(const phase of ['pointerdown','pointerup','click'])
    document.addEventListener(phase,record,{capture:true,passive:true,signal:controller.signal});
  });
  const base=performance.now();
  for(let i=0;i<40;i++){
   const due=base+i*period,point=points[i%2];
   const wait=due-performance.now();if(wait>0)await pause(wait);
   row.sent.push(performance.now()-base);
   await page.mouse.click(point.x+point.width/2,point.y+point.height/2);
  }
  await pause(350);
  const delivery=await page.evaluate(()=>({samples:turnSamples,count:gestureIndex,trace:window.takePressTrace()}));
  row.samples=delivery.samples;row.received=delivery.count;row.trace=delivery.trace;
  assert.equal(row.received,row.planned);
  verifyPressTargets(row.trace);
  row.result=checkCadence(row.samples,period);
  // Fivefold is an overload probe. Wrong, late or dropped input is still
  // a correctness failure. Keep all timings separate from the sustained gate.
  if(period===60)row.result.overload=true;
  await preserved();
  assert(await original.evaluate(n=>n.isConnected&&n===document.querySelector('#fixture-shell iframe')));
 }
 return rows.map(r=>r.result);
}

// Reoccurred on a focused OOPIF when a native directory read parked it on
// body. Detect even an atomic move that immediately returns the same node.
export async function testPanelInput({page,workspace,back,original,preserved,report}){
 const frame=workspace.frameLocator('iframe');
 const click=name=>frame.getByRole('button',{name,exact:true}).click();
 await click('工作空间菜单');await click('查找工作空间');
 const field=frame.getByRole('searchbox',{name:'已知聊天查找输入',exact:true});
 await field.click();
 const input=await field.elementHandle();
 const tracker=await workspace.evaluateHandle(n=>{
  const c={moves:0,probes:0};
  const observer=new MutationObserver(records=>{
   for(const r of records)if([...r.removedNodes].includes(n))c.moves++;
  });
  observer.observe(document.body,{subtree:true,childList:true});
  const toggle=e=>{if(e.target.id===n.id+'_exit'&&e.newState==='closed')c.probes++;};
  document.addEventListener('beforetoggle',toggle,true);
  return ()=>{observer.disconnect();document.removeEventListener('beforetoggle',toggle,true);return c;};
 });
 const groups=report.inputBursts=[];
 try{
  for(const delay of [0,12]){
   const batch={delay,attempted:0,valid:0,results:[]};groups.push(batch);
   const start=performance.now();
   for(const [language,text] of [['en','UI10 definitely absent query'],['zh','风起山林 落日前的飞鸟 这一行用于查找和换行的测试文字']]){
    for(const width of [1440,420])for(const colorScheme of ['light','dark'])for(const height of [1000,520]){
     const due=start+batch.attempted*(delay?4100:2200);
     if(due>performance.now())await pause(due-performance.now());
     const row={width,height,colorScheme,language,segments:0};
     batch.results.push(row);batch.attempted++;
     await page.setViewportSize({width,height});await page.emulateMedia({colorScheme});
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
     await page.keyboard.press('End');await page.keyboard.press('Shift+Home');
     assert(await input.evaluate(e=>e.isConnected&&document.hasFocus()&&e.getRootNode().activeElement===e&&e.selectionStart===0&&e.selectionEnd===e.value.length));
     let value='';
     const check=async()=>{
      const status=await input.evaluate((e,q)=>({length:e.value.length,
       connected:e.isConnected,focused:document.hasFocus()&&e.getRootNode().activeElement===e,
       exact:e.value===q,caret:e.selectionStart===q.length&&e.selectionEnd===q.length}),value);
      row.expected=value.length;row.status=status;
      return status.connected&&status.focused&&status.exact&&status.caret;
     };
     for(let i=0;i<5;i++){
      const fragment=(i?' ':'')+text;
      await page.keyboard.type(fragment,{delay});value+=fragment;
      if(!await check())break;
      row.segments++;
     }
     if(row.segments===5){
      await frame.getByText('未找到已知记录。可以继续使用原生搜索。',{exact:true}).waitFor({timeout:6000});
      if(await check())batch.valid++;
     }
     await preserved();
     assert(await original.evaluate(n=>n.isConnected&&n===document.querySelector('#fixture-shell iframe')));
    }
   }
   batch.elapsedMs=performance.now()-start;
  }
 }finally{
  report.editingSurface=await tracker.evaluate(stop=>stop());await tracker.dispose();await input.dispose();
 }
 await click('关闭已知查找');
 await workspace.getByRole('button',{name:'返回原生阅读'}).click();
 await back.waitFor();await preserved();await back.click();await workspace.waitFor();
 await page.setViewportSize({width:1400,height:900});await page.emulateMedia({colorScheme:'light'});
 await preserved();
 assert(await original.evaluate(n=>n.isConnected&&n===document.querySelector('#fixture-shell iframe')));
 assert.equal(report.editingSurface.moves,0,'focused workspace moved');
 assert(report.editingSurface.probes>0,'no overlapping navigation checks exercised');
 assert(groups.every(g=>g.attempted===16&&g.valid===16),'missing text, focus, original input or caret');
}
