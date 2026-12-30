import assert from 'node:assert/strict';
import test from 'node:test';
import {createHostSnippetService} from '../../src/runtime/host-snippet-service.mjs';
const auth={v:1,grantId:'grant',mountId:'mount'};
const id='33333333-3333-4333-8333-333333333333';
const saved={id:'sample',refId:id,messageId:'m1',branchId:'b1',text:'Synthetic selection',bodyHash:'c'.repeat(64)};
const list={...auth,type:'HOST_UI_SNIPPET_LIST',offset:0,limit:12};
for(const available of [true,false])test('a confirmed local snippet may link only to a live scoped source: '+available,async t=>{
 let writes=0,scope='test';
 const target={available,id,nativeUrl:'https://chatgpt.com/c/'+id,nativeTitle:'Synthetic source'};
 const service=createHostSnippetService({
  ui:{withScope:(_request,work)=>work({scope:{key:'test',kind:'browser-local',storage:'personal'},role:'workspace',isCurrent:()=>true})},
  resolveView:async()=>({isCurrent:()=>true,workspaceRevision:3,index:{byId:value=>value===id?{...target,scope}:null},preferences:{savedSnippets:{value:[saved]}}}),
  workspaceRepository:{command:async()=>{writes++;return {ok:true,revision:4};}},selectionBridge:null
 });
 t.after(()=>service.stop());
 const result=await service.handle(list,{});assert.equal(result.nativeSelectionAvailable,false);
 assert.deepEqual(result.snippets.items,[{id:saved.id,refId:id,preview:saved.text,title:available?target.nativeTitle:null,nativeUrl:available?target.nativeUrl:null}]);
 for(const action of ['save','locate']){
  const req={...auth,type:'HOST_UI_SNIPPET',expectedRevision:3,action,id:action==='save'?id:saved.id,operationId:'action'};
  assert.deepEqual(await service.handle(req,{}),{ok:false,reason:'snippet-unavailable'});
 }
 scope='other';assert.deepEqual(await service.handle(list,{}),{ok:false,reason:'snippet-unavailable'});assert.equal(writes,0);
});
