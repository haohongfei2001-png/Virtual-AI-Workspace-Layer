import assert from 'node:assert/strict';

const readNativePosition=page=>page.locator('#port').evaluate(async n=>{
 await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 return n.scrollTop;
});

// The scroller belongs to the site. Measure its own reload behavior in the
// same browser before loading the extension. No cookies or live data.
export async function measureThreadControl(context,article){
 const page=await context.newPage();
 try{
  await page.goto(article);
  assert.equal(await page.locator('[data-va-owned]').count(),0);
  await page.locator('#port').evaluate(n=>{n.scrollTop=10275;});
  assert.equal(await readNativePosition(page),10275);
  await page.reload();
  return await readNativePosition(page);
 }finally{await page.close();}
}

// This runs only against the two intercepted documents. The extension must
// choose the member address. The driver never substitutes the destination.
export async function exerciseProjectThread({page:projectPage,workspace,article,report}){
 const member=workspace.frameLocator('iframe').getByRole('link',{name:'Native A',exact:true});
 await member.first().waitFor();
 assert.equal(await member.count(),1);
 const context=projectPage.context();
 const href=await member.getAttribute('href');
 assert.equal(href,article);
 const [page]=await Promise.all([context.waitForEvent('page',{timeout:4000}),member.click()]);
 page.setDefaultTimeout(5000);
 page.on('pageerror',error=>report.browserErrors.push(error.message));
 await page.waitForURL(article,{timeout:6500});
 await page.locator('#port').waitFor();
 assert(await page.evaluate(()=>opener===null));
 report.checks.push('project-member-opens-correct-chat');
 const open=page.getByRole('button',{name:'返回工作空间',exact:true});
 const close=page.getByRole('button',{name:'返回原生阅读',exact:true});
 const frame=page.locator('[data-va-owned][id$="_workspace"] > iframe');
 const enterReading=async()=>{
  await open.or(close).first().waitFor();
  if(await close.isVisible())await close.click();
  await open.waitFor();
 };
 for(const reloaded of [false,true]){
  if(reloaded)await page.reload();
  await enterReading();
  if(reloaded){
   report.threadReload.withExtension=await readNativePosition(page);
   assert.equal(report.threadReload.withExtension,report.threadReload.withoutExtension);
   report.checks.push('reload-matches-native-scroller');
   // Independent second case. Simulate the host applying its own late
   // reading position. Never count this write as automatic scroll recovery.
   await page.locator('#port').evaluate(n=>n.scrollTo(0,10275));
   report.threadReload.hostApplied=await readNativePosition(page);
   assert.equal(report.threadReload.hostApplied,10275);
  }
  await page.evaluate(first=>{
   const port=document.querySelector('#port'),jump=document.querySelector('#latest');
   jump.style.opacity='1';jump.style.pointerEvents='auto';
   jump.onclick=()=>{port.scrollTop=port.scrollHeight;};
   if(first)port.scrollTop=10275;
   const form=document.querySelector('form'),editor=form.querySelector('textarea');
   editor.setSelectionRange(1,4);
   window.threadSnapshot={editor,form,port,jump};
  },!reloaded);
  const position=()=>page.evaluate(async()=>{
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
   const {editor,form,port,jump}=threadSnapshot;
   const rect=n=>{const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
   const b=jump.getBoundingClientRect();
   return {reading:port.scrollTop,form:rect(form),jump:rect(jump),jumpHit:document.elementFromPoint(b.x+16,b.y+16)===jump,
    intact:form.isConnected&&editor===document.querySelector('textarea')&&editor.value==='未发送的文字',
    selection:[editor.selectionStart,editor.selectionEnd]};
  });
  const original=await frame.elementHandle();
  for(const height of [52,136,52]){
   await page.locator('form').evaluate((n,h)=>n.style.height=h+'px',height);
   const before=await position();
   assert(before.intact&&before.jumpHit&&before.reading===10275);
   assert.equal(before.form[3],height);assert.deepEqual(before.selection,[1,4]);
   await open.click();await close.waitFor({timeout:3000});
   assert.deepEqual(await position(),before);
   await close.click();await open.waitFor({timeout:3000});
   assert.deepEqual(await position(),before);
   assert(await original.evaluate(n=>n.isConnected&&n===document.querySelector('[data-va-owned][id$="_workspace"] > iframe')));
  }
  await original.dispose();
  await page.locator('#latest').click();
  assert(await page.locator('#port').evaluate(n=>n.scrollTop===n.scrollHeight-n.clientHeight));
  if(!reloaded){
   await page.locator('#port').evaluate(n=>{n.scrollTop=10275;});
   assert.equal((await position()).reading,10275);
  }
  report.checks.push(reloaded?'thread-after-reload':'thread-middle-three-heights');
 }
 await page.close();await projectPage.bringToFront();
 assert.equal(await projectPage.locator('#draft').inputValue(),'fixture draft');
 assert(await workspace.isVisible());
}
