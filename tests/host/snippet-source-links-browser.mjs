// Synthetic local-only frame and source pages. No host account or selection bridge.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '../b1/tooling/node_modules/playwright/index.mjs';
const browser=await chromium.launch({headless:true,...(process.env.FREE_CHROME_EXECUTABLE?{executablePath:process.env.FREE_CHROME_EXECUTABLE}:{})});
try{
 const context=await browser.newContext({viewport:{width:320,height:490}}),origin='http://127.0.0.1';
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url()),path=url.pathname;
  if(url.origin!==origin)return route.abort();
  if(path==='/'||path.startsWith('/c/'))return route.fulfill({contentType:'text/html',body:'<!doctype html><main></main>'});
  if(!/^\/src\/(?:host|b1)\/[a-z0-9-]+\.mjs$/.test(path))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../..'+path,import.meta.url))});
 });
 const page=await context.newPage();await page.goto(origin+'/');
 const id='33333333-3333-4333-8333-333333333333',nativeUrl=origin+'/c/'+id;
 await page.evaluate(async({id,nativeUrl})=>{
  const {createFreeFrameSnippets}=await import('/src/host/free-frame-snippets.mjs');
  window.sent=[];window.item={id:'s1',refId:id,nativeUrl,title:'Synthetic source',preview:'Synthetic selected <script> text'};
  window.panel=createFreeFrameSnippets({document,container:document.querySelector('main'),currentRef:()=>({id,nativeUrl}),parentOrigin:location.origin,onClose(){},
   request:async m=>{sent.push(m.type);return {ok:true,nativeSelectionAvailable:false,workspaceRevision:1,snippets:{total:1,offset:0,limit:12,items:[item]}};}});
  await panel.open();
 },{id,nativeUrl});
 const source=page.locator('[data-snippet-source]');
 assert.equal(await source.getAttribute('href'),nativeUrl);
 assert.equal(await source.getAttribute('rel'),'noopener noreferrer');
 assert.equal(await source.locator('script').count(),0);
 assert.equal(await page.getByText('定位片段',{exact:true}).isDisabled(),true);
 assert.equal(await page.getByText('保存当前选区',{exact:true}).isDisabled(),true);
 for(const part of ['h3','p']){
  const [opened]=await Promise.all([context.waitForEvent('page'),source.locator(part).click()]);
  await opened.waitForLoadState();assert.equal(opened.url(),nativeUrl);
  assert.equal(await opened.evaluate(()=>window.opener),null);await opened.close();
 }
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(await page.evaluate(()=>window.sent),['HOST_UI_SNIPPET_LIST']);
 await page.evaluate(()=>{window.prior=document.querySelector('[data-snippet-source]');item.nativeUrl=null;item.title=null;panel.invalidate();});
 assert.equal(await source.count(),0);assert.equal(await page.getByText('删除片段',{exact:true}).isEnabled(),true);
 assert.equal(await page.evaluate(()=>prior.dispatchEvent(new MouseEvent('click',{cancelable:true}))),false);
 for(const url of ['https://example.invalid/c/'+id,origin+'/c/44444444-4444-4444-8444-444444444444']){
  await page.evaluate(url=>{item.nativeUrl=url;panel.invalidate();},url);
  assert.equal(await source.count(),0);assert.equal(await page.getByRole('alert').count(),1);
 }
 console.log(JSON.stringify({kind:'WEB_MECHANISM_ONLY',browser:browser.version(),sourceAndPreview:true,selectionDisabled:true,invalidLinksBlocked:true}));
}finally{await browser.close();}
