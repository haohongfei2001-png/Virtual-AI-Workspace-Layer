import test from 'node:test';
import assert from 'node:assert/strict';
import {createNavigation} from '../../src/navigation/navigation.mjs';
import {freeNavigationSnapshot} from '../../src/navigation/free-view.mjs';
import {projectFreeFrame} from '../../src/runtime/free-frame-projection.mjs';
// Small DOM double exercises the existing renderer's event/data paths. Browser
// layout and screenshots remain separate real-MV3 acceptance.
function dom(){
 let doc;
 class Element{
  constructor(tag){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.attrs={};this.dataset={};this.style={};this.events={};this.isConnected=true;this.scrollTop=0;this.clientWidth=0;this.clientHeight=200;this.textContent='';}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='class'){this.className=String(v);if(this.className.split(' ').includes('workspace')){this.clientWidth=1000;this.clientHeight=200;}}}
  getAttribute(k){return k==='data-focus-key'?this.dataset.focusKey??this.attrs[k]??null:this.attrs[k]??null;}
  removeAttribute(k){delete this.attrs[k];}
  hasAttribute(k){return k==='data-focus-key'?this.getAttribute(k)!==null:k in this.attrs;}
  append(...nodes){for(const n of nodes){n.parentNode=this;this.children.push(n);}}
  prepend(...nodes){for(const n of nodes)n.parentNode=this;this.children.unshift(...nodes);}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(n=>n!==this);this.isConnected=false;}
  attachShadow(){return this.shadowRoot=new Element('shadow');}
  cloneNode(){const n=new Element(this.tagName);n.attrs={...this.attrs};return n;}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
  removeEventListener(k,fn){this.events[k]=(this.events[k]??[]).filter(value=>value!==fn);}
  click(){const event={button:0,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},composedPath:()=>[this]};for(const fn of this.events.click??[])fn(event);return event;}
  focus(){let root=this;while(root.parentNode)root=root.parentNode;root.activeElement=this;}
  getBoundingClientRect(){return {height:0,width:0};}
  matches(selector){const attr=selector.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);if(attr)return this.hasAttribute(attr[1])&&(attr[2]===undefined||this.getAttribute(attr[1])===attr[2]);return selector.startsWith('.')?(this.className??'').split(' ').includes(selector.slice(1)):this.tagName===selector;}
  querySelectorAll(selector){const direct=selector.startsWith(':scope > ');if(direct)selector=selector.slice(9);const out=[];const walk=n=>{for(const c of n.children){if(c.matches(selector))out.push(c);if(!direct)walk(c);}};walk(this);return out;}
  querySelector(s){return this.querySelectorAll(s)[0]??null;}
 }
 const handlers=new Map(),winHandlers=new Map();doc={handlers,winHandlers,defaultView:{setTimeout,clearTimeout,addEventListener(type,fn){if(!winHandlers.has(type))winHandlers.set(type,new Set());winHandlers.get(type).add(fn);},removeEventListener(type,fn){winHandlers.get(type)?.delete(fn);},crypto},addEventListener:(k,f)=>handlers.set(k,f),removeEventListener:k=>handlers.delete(k),createElement:tag=>new Element(tag)};doc.body=new Element('body');return doc;
}
const row=id=>({id,nativeTitle:`Native ${id}`,displayTitle:`Native ${id}`,nativeUrl:`https://chatgpt.com/c/${id}`,membership:'NONE',projectId:null,segment:0});
const page=(items=[],total=items.length,offset=0,limit=5)=>({items,total,offset,limit,hasMore:offset+items.length<total});
function projection(role='workspace'){
 const group=id=>({id,name:`Original ${id}`,nativeName:`Original ${id}`,segment:0,nativeUrl:null,lists:{current:page([row(`${id}_0`)],1000),old:page([row(`${id}_old`)],30),unknown:page()}});
 return {protocol:'vaiwl-free-frame/1',role,scope:'scopeA',completeSnapshot:false,segment:0,viewSession:{H:30,T:20000,Z:'UTC',policyRevision:0},navigation:{hasNewer:false,hasOlder:true,maxSegment:8},groups:page([group('P2'),group('P1')],100,0,24),entries:{noProject:{...page(),inventoryTotal:10},unknown:{...page([row('unknown')]),inventoryTotal:1}},selection:null};
}
function fixture(role='workspace',callback=()=>null,onHorizonRequest=null,onWorkingSetRequest=null,adapterOverride={},extra={}){const doc=dom(),intents=[];const nav=createNavigation({document:doc,surface:{role,root:doc.body},adapter:{currentURL:()=>'',isCurrent:()=>false,status(){},...adapterOverride},onHorizonRequest,onWorkingSetRequest,...extra,onProjectionRequest:callback,onPresentationRequest:v=>intents.push(v)});const pane=()=>nav.roots()[role].shadow;return {doc,nav,pane,intents,button:label=>[...pane().querySelectorAll('button'),...pane().querySelectorAll('[role="button"]')].find(n=>n.getAttribute('aria-label')===label)};}
const tick=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};

for(const role of ['workspace','sidebar'])test('reopening a folded list restores its requested window from fresh projection: '+role,async()=>{
 const scope='scopeA',refs=Array.from({length:30},(_,i)=>({...row('R'+i),scope,membership:'PROJECT',projectId:'P1',activityDecision:{segment:role==='workspace'?2:0}}));
 const world=stamp=>({snapshot:freeNavigationSnapshot({scope,viewMode:'free',revision:1,viewSession:{H:30,T:20000,Z:'UTC',policyRevision:0},refs:refs.map(r=>({...r,nativeTitle:stamp+r.id})),projects:[{id:'P1',scope,nativeName:'Project',members:refs.map(r=>r.id),activityDecision:{segment:0}}]})});
 let data=world('before-');const calls=[],f=fixture(role,q=>{calls.push(q);return projectFreeFrame(data,q);});
 const toggle=role==='workspace'?'展开旧聊天 Project':'侧栏项目 Project',more=role==='workspace'?'显示更多旧聊天 Project':'显示更多近期聊天';
 try{
  f.nav.updateFrameProjection(projectFreeFrame(data,{role}));f.button(toggle).click();await tick();f.button(more).click();await tick();
  assert.equal(f.pane().querySelectorAll('[data-ref-id]').length,17);
  f.button(toggle).click();data=world('fresh-');f.nav.updateFrameProjection(projectFreeFrame(data,{role}));
  f.button(toggle).click();await tick();assert.equal(calls.at(-1).rowLimit,17,'folding is not a request to reset the preview to five');
  assert.equal(f.pane().querySelectorAll('[data-ref-id]').length,17);
  assert(f.pane().querySelector('[data-ref-id="R16"]').querySelector('.window-title').textContent.startsWith('fresh-'),'restore layout only, not old row data');
  f.nav.updateFrameProjection({...projectFreeFrame(data,{role}),scope:'other'});f.button(toggle).click();await tick();assert.equal(calls.at(-1).rowLimit,5,'a new scope must not inherit the previous capacity');
 }finally{f.nav.stop();}
});
for(const boundary of ['same-scope-refresh','scope-replacement'])test('retired sidebar scroll cannot overwrite or save the current view: '+boundary,t=>{
 const saves=[],f=fixture('sidebar',()=>null,null,null,{}, {onViewChange:(value,scope)=>saves.push({value,scope})});t.after(()=>f.nav.stop());
 f.nav.updateFrameProjection(projection('sidebar'));const retired=f.pane().querySelector('.themes'),priorView=f.nav.view();
 const scroll=(list,value)=>{list.scrollTop=value;for(const handler of list.events.scroll)handler();};
 let before=saves.length;scroll(retired,173);assert.equal(priorView.sidebarScroll,173);assert.equal(saves.length,before+1);assert.equal(saves.at(-1).scope,'scopeA');assert.equal(saves.at(-1).value.sidebarScroll,173);
 const next=projection('sidebar');if(boundary==='scope-replacement')next.scope='scopeB';f.nav.updateFrameProjection(next);
 const current=f.pane().querySelector('.themes');assert.notEqual(current,retired);
 before=saves.length;scroll(current,89);assert.equal(f.nav.view().sidebarScroll,89);assert.equal(saves.length,before+1);assert.equal(saves.at(-1).scope,next.scope);assert.equal(saves.at(-1).value.sidebarScroll,89);
 // Invoke the retired listener deterministically. This models the event path,
 // not a claim that an actual browser scheduled this interleaving.
 before=saves.length;scroll(retired,0);assert.equal(current.scrollTop,89);assert.equal(f.nav.view().sidebarScroll,89);assert.equal(saves.length,before);
 assert.equal(priorView.sidebarScroll,boundary==='same-scope-refresh'?89:173);
 scroll(current,117);assert.equal(f.nav.view().sidebarScroll,117);assert.equal(saves.length,before+1);assert.equal(saves.at(-1).scope,next.scope);assert.equal(saves.at(-1).value.sidebarScroll,117);
});
for(const boundary of ['invalidate','stop'])test('retired sidebar scroll cannot mutate a detached view: '+boundary,t=>{
 const saves=[],f=fixture('sidebar',()=>null,null,null,{}, {onViewChange:(value,scope)=>saves.push({value,scope})});t.after(()=>f.nav.stop());
 f.nav.updateFrameProjection(projection('sidebar'));const retired=f.pane().querySelector('.themes'),priorView=f.nav.view();
 retired.scrollTop=173;for(const handler of retired.events.scroll)handler();assert.equal(priorView.sidebarScroll,173);
 f.nav[boundary]();assert.equal(f.nav.roots(),null);const before=saves.length;
 retired.scrollTop=0;for(const handler of retired.events.scroll)handler();
 assert.equal(priorView.sidebarScroll,173);assert.equal(saves.length,before);
});
test('bounded DTO uses original names/order and always renders NONE/UNKNOWN entries',()=>{const f=fixture();f.nav.updateFrameProjection(projection());assert.deepEqual(f.pane().querySelectorAll('[data-theme-id]').map(n=>n.getAttribute('data-theme-id')),['P2','P1']);assert.ok(f.pane().querySelectorAll('.theme-name').some(n=>n.textContent==='Original P2'));assert.deepEqual(f.pane().querySelectorAll('[data-free-list]').map(n=>n.getAttribute('data-free-list')),['noProject','unknown']);assert.ok(f.button('显示更多近期聊天'));assert.ok(f.button('显示更多项目'));assert.equal(f.button('较早的30日').disabled,false);});
test('more/old/history issue bounded owner queries instead of treating preview as complete',async()=>{
 const calls=[],f=fixture('workspace',q=>{calls.push(q);return null;});f.nav.updateFrameProjection(projection());f.button('显示更多近期聊天').click();assert.deepEqual(calls[0],{role:'workspace',segment:0,offset:0,limit:24,groupId:'P2',list:'current',rowOffset:0,rowLimit:17});f.button('展开旧聊天 Original P2').click();assert.equal(calls[1].list,'old');f.button('显示更多项目').click();assert.equal(calls[2].offset,24);f.button('较早的30日').click();assert.equal(calls[3].segment,1);assert.equal(calls[3].offset,0);f.nav.stop();
});
test('owner selected rows replace bounded page and accurate total keeps more reachable',async()=>{
 const f=fixture('workspace',q=>{const dto=projection();dto.selection={groupId:q.groupId,list:q.list,...page(Array.from({length:17},(_,i)=>row(`page_${i}`)),1000,0,17)};return dto;});f.nav.updateFrameProjection(projection());f.button('显示更多近期聊天').click();await tick();assert.equal(f.pane().querySelectorAll('[data-ref-id]').filter(n=>n.getAttribute('data-ref-id').startsWith('page_')).length,17);assert.ok(f.button('显示更多近期聊天'));assert.ok(f.button('显示更多项目'));
});
test('sidebar expansion requests bounded group page; shared presentation intent remains owner-directed',()=>{const calls=[],f=fixture('sidebar',q=>calls.push(q));f.nav.updateFrameProjection(projection('sidebar'));f.button('侧栏项目 Original P2').click();assert.equal(calls[0].groupId,'P2');assert.equal(calls[0].rowLimit,5);f.button('查找已知项目与聊天').click();assert.deepEqual(f.intents.at(-1),{kind:'search-known',themeId:null});assert.ok(f.button('显示更多项目'));});
test('projection cannot enter unframed/full-snapshot path and wrong role is rejected',()=>{const f=fixture();assert.throws(()=>f.nav.updateFrameProjection({...projection(),completeSnapshot:true}),/invalid-frame-projection/);assert.throws(()=>f.nav.updateFrameProjection(projection('sidebar')),/invalid-frame-projection/);const doc=dom(),nav=createNavigation({document:doc,adapter:{status(){}}});assert.throws(()=>nav.updateFrameProjection(projection()),/invalid-frame-projection/);});
test('late page after scope replacement is discarded',async()=>{let finish;const f=fixture('workspace',()=>new Promise(r=>finish=r));f.nav.updateFrameProjection(projection());f.button('显示更多项目').click();f.nav.updateFrameProjection({...projection(),scope:'scopeB'});finish(projection());await tick();assert.equal(f.nav.status().scope,'scopeB');});
test('bounded DTO is rejected by ordinary snapshot update and unsolicited same-scope page fences pending replies',async()=>{let finish;const f=fixture('workspace',()=>new Promise(r=>finish=r));assert.throws(()=>f.nav.update(projection()),/frame-projection-requires-explicit-consumer/);f.nav.updateFrameProjection(projection());f.button('显示更多项目').click();const fresh=projection();fresh.groups.items[0].name='Fresh owner name';f.nav.updateFrameProjection(fresh);finish(projection());await tick();assert.ok(f.pane().querySelectorAll('.theme-name').some(n=>n.textContent==='Fresh owner name'));});
test('last-known information stays in accessible descriptions without repeated visual labels',()=>{
 const f=fixture(),dto=projection();dto.groups.items[0].freshness='last-known';dto.groups.items[0].lists.current.items[0].freshness='last-known';dto.groups.items[1].freshness='current';dto.entries.unknown.items[0].freshness='last-known';
 f.nav.updateFrameProjection(dto);
 assert.deepEqual(f.pane().querySelectorAll('[data-theme-id]').map(n=>n.getAttribute('data-theme-id')),['P2','P1']);
 const card=f.pane().querySelector('[data-theme-id="P2"]');assert.equal(card.querySelector('.theme-name').textContent,'Original P2');assert.equal(card.querySelector('h2').getAttribute('data-freshness'),'last-known');
 const link=card.querySelector('[data-ref-id="P2_0"]');assert.equal(link.querySelector('.window-title').textContent,'Native P2_0');assert(link.getAttribute('title').startsWith('Native P2_0'));assert.equal(link.querySelector('.freshness-label'),null);assert(link.getAttribute('aria-description').includes('此前已知'));
 assert.equal(f.pane().querySelector('[data-theme-id="P1"]').querySelector('.freshness-label'),null);
 f.button('其他已知聊天').click();assert.equal(f.pane().querySelector('[data-ref-id="unknown"]').getAttribute('data-freshness'),'last-known');
 dto.groups.items[0].freshness='current';dto.groups.items[0].lists.current.items[0].freshness='current';dto.entries.unknown.items[0].freshness='current';f.nav.updateFrameProjection(dto);assert.equal(f.pane().querySelectorAll('.freshness-label').length,0);f.nav.stop();
});
test('sidebar freshness description does not rename native projects and clears across scope',()=>{
 const f=fixture('sidebar'),dto=projection('sidebar');dto.groups.items[0].freshness='last-known';f.nav.updateFrameProjection(dto);
 const button=f.button('侧栏项目 Original P2');assert.ok(button);assert.equal(button.querySelector('.theme-name').textContent,'Original P2');assert.equal(button.getAttribute('data-freshness'),'last-known');assert(button.getAttribute('aria-description').includes('此前已知'));assert.equal(button.querySelector('.freshness-label'),null);
 f.nav.updateFrameProjection({...projection('sidebar'),scope:'scopeB'});assert.equal(f.pane().querySelectorAll('.freshness-label').length,0);assert.ok(f.button('侧栏项目 Original P2'));f.nav.stop();
});
test('bounded current IDs select loaded group and row without a full index',()=>{const f=fixture('sidebar'),dto=projection('sidebar');dto.current={nativeUrl:'https://chatgpt.com/c/P1_0',refId:'P1_0',projectId:'P1'};f.nav.updateFrameProjection(dto);assert.equal(f.nav.currentRef().id,'P1_0');assert.equal(f.button('侧栏项目 Original P1').getAttribute('aria-expanded'),'true');assert.equal(f.pane().querySelectorAll('[aria-current]').find(n=>n.getAttribute('data-ref-id')==='P1_0').getAttribute('aria-current'),'page');assert.equal(f.nav.view().segment,0);});
test('current can locate a loaded selection page, but absent refs are never invented',()=>{const f=fixture(),dto=projection();dto.current={nativeUrl:'https://chatgpt.com/c/selected',refId:'selected',projectId:'P1'};dto.selection={groupId:'P1',list:'current',...page([row('selected')],1000,5,5)};f.nav.updateFrameProjection(dto);assert.equal(f.nav.currentRef().id,'selected');f.nav.updateFrameProjection({...dto,current:{...dto.current,refId:'unloaded',projectId:'unloaded_project'}});assert.equal(f.nav.currentRef(),undefined);f.nav.updateFrameProjection(projection());assert.equal(f.nav.currentRef(),undefined);});
test('malformed current metadata cannot enter framed renderer',()=>{const f=fixture();for(const current of [null,{nativeUrl:'',refId:null,projectId:null},{nativeUrl:'https://chatgpt.com/',refId:[],projectId:null},{nativeUrl:'https://chatgpt.com/',refId:null,projectId:null,scope:'B'}])assert.throws(()=>f.nav.updateFrameProjection({...projection(),current}),/invalid-frame-current/);});

const searchReply=(query,items,total=items.length)=>({...projection(),search:{...query,items,total,hasMore:query.offset+items.length<total}});
test('frame search requests owner inventory, shows waiting and uses bounded 24-row pages',async()=>{
 const calls=[],pending=[],f=fixture('workspace',q=>{calls.push(q);return new Promise(r=>pending.push(r));});f.nav.updateFrameProjection(projection());f.nav.present({kind:'search-known'});
 assert.deepEqual(calls[0].search,{query:'',projectId:null,offset:0,limit:24});assert(f.pane().querySelectorAll('[role="status"]').some(n=>n.textContent.includes('正在查找')));
 pending.shift()(searchReply(calls[0].search,[row('remote_only')],50));await tick();assert(f.pane().querySelector('[data-ref-id="remote_only"]'));assert(!f.pane().querySelector('[data-ref-id="P2_0"]'));
 f.button('显示更多查找结果').click();assert.equal(calls[1].search.offset,24);assert.equal(calls[1].search.limit,24);pending.shift()(searchReply(calls[1].search,[row('next')],50));await tick();assert(f.pane().querySelector('[data-ref-id="next"]'));assert(f.button('返回前页查找结果'));
});
test('search input bounds and late previous query never overwrite current result',async()=>{
 const calls=[],pending=[],f=fixture('workspace',q=>{calls.push(q);return new Promise(r=>pending.push(r));});f.nav.updateFrameProjection(projection());f.nav.present({kind:'search-known',themeId:'P1'});const input=f.pane().querySelector('input');input.value='x'.repeat(220);input.oninput();assert.equal(calls[1].search.query.length,200);assert.equal(calls[1].search.projectId,'P1');pending[1](searchReply(calls[1].search,[row('new')]));await tick();pending[0](searchReply(calls[0].search,[row('old')]));await tick();assert(f.pane().querySelector('[data-ref-id="new"]'));assert(!f.pane().querySelector('[data-ref-id="old"]'));
});
test('close clears owner search query and late/background search cannot reopen it',async()=>{
 const calls=[],pending=[],f=fixture('workspace',q=>{calls.push(q);return new Promise(r=>pending.push(r));});f.nav.updateFrameProjection(projection());f.nav.present({kind:'search-known'});f.button('关闭已知查找').click();assert.equal(calls[1].search,undefined);pending[0](searchReply(calls[0].search,[row('late')]));await tick();assert.equal(f.pane().querySelector('input'),null);f.nav.updateFrameProjection(searchReply(calls[0].search,[row('late')]));assert.equal(f.pane().querySelector('input'),null);assert(!f.pane().querySelector('[data-ref-id="late"]'));
});
test('scope replacement cancels old search and sidebar delegates without requesting inventory',async()=>{
 let finish;const f=fixture('workspace',()=>new Promise(r=>finish=r));f.nav.updateFrameProjection(projection());f.nav.present({kind:'search-known'});f.nav.updateFrameProjection({...projection(),scope:'B'});finish(searchReply({query:'',projectId:null,offset:0,limit:24},[row('A')]));await tick();assert.equal(f.nav.status().scope,'B');assert.equal(f.pane().querySelector('input'),null);
 const calls=[],side=fixture('sidebar',q=>calls.push(q));side.nav.updateFrameProjection(projection('sidebar'));side.button('查找已知项目与聊天').click();assert.deepEqual(calls,[]);assert.equal(side.intents.at(-1).kind,'search-known');
});
test('bounded search refinement uses the returned page limit for the next offset',async()=>{
 const calls=[],pending=[],f=fixture('workspace',q=>{calls.push(q);return new Promise(resolve=>pending.push(resolve));});f.nav.updateFrameProjection(projection());f.nav.present({kind:'search-known'});
 pending.shift()(searchReply({...calls[0].search,limit:12},[row('bounded')],40));await tick();assert(f.pane().querySelector('[data-ref-id="bounded"]'));f.button('显示更多查找结果').click();assert.equal(calls[1].search.offset,12);
});
const workReply=(items,total=items.length,offset=0,limit=24)=>({...projection(),workingSet:{...page(items,total,offset,limit),currentRefId:items[0]?.id??null}});
test('working set uses owner saved order, unavailable states and bounded refined pagination',async()=>{
 const calls=[],pending=[],f=fixture('workspace',q=>{calls.push(q);return new Promise(r=>pending.push(r));});f.nav.updateFrameProjection(projection());f.nav.present({kind:'show-working-set'});assert.deepEqual(calls[0].workingSet,{offset:0,limit:24});assert(f.pane().querySelectorAll('[role="status"]').some(n=>n.textContent.includes('正在读取')));
 pending[0](workReply([row('saved_z'),{...row('saved_a'),available:false}],30,0,2));await tick();assert.deepEqual(f.pane().querySelectorAll('[data-ref-id]').map(n=>n.getAttribute('data-ref-id')),['saved_z','saved_a']);assert.equal(f.pane().querySelector('[data-ref-id="saved_a"]').getAttribute('aria-disabled'),'true');assert.equal(f.pane().querySelector('[data-ref-id="saved_z"]').getAttribute('data-working-set-current'),'true');assert.equal(f.button('编辑当前工作集'),undefined);f.button('显示更多工作集聊天').click();assert.deepEqual(calls[1].workingSet,{offset:2,limit:24});
});
test('working set close sends ordinary page and presentation, stale result never reopens',async()=>{
 let finish;const calls=[],f=fixture('workspace',q=>{calls.push(q);return new Promise(r=>finish=r);});f.nav.updateFrameProjection(projection());f.nav.present({kind:'show-working-set'});const old=finish;f.button('返回工作空间').click();assert.equal(calls.at(-1).workingSet,undefined);assert.deepEqual(f.intents.at(-1),{kind:'show-workspace'});old(workReply([row('stale')]));await tick();assert(!f.pane().querySelector('[data-ref-id="stale"]'));f.nav.updateFrameProjection(workReply([row('stale')]));assert(!f.pane().querySelector('[data-ref-id="stale"]'));
});
test('search and working set are mutually exclusive and old scope results are discarded',async()=>{
 const pending=[],calls=[],f=fixture('workspace',q=>{calls.push(q);return new Promise(r=>pending.push(r));});f.nav.updateFrameProjection(projection());f.nav.present({kind:'show-working-set'});f.nav.present({kind:'search-known'});assert.equal(calls[1].workingSet,undefined);assert(calls[1].search);pending[0](workReply([row('old_work')]));await tick();assert(f.pane().querySelector('input'));f.nav.present({kind:'show-working-set'});assert.equal(calls[2].search,undefined);assert.equal(f.pane().querySelector('input'),null);f.nav.updateFrameProjection({...projection(),scope:'B'});pending[2](workReply([row('old_scope')]));await tick();assert.equal(f.nav.status().scope,'B');assert(!f.pane().querySelector('[data-ref-id="old_scope"]'));
});
test('sidebar working set only delegates, and malformed working set page is rejected',()=>{
 const calls=[],f=fixture('sidebar',q=>calls.push(q));f.nav.updateFrameProjection(projection('sidebar'));f.button('当前工作集').click();assert.deepEqual(calls,[]);assert.deepEqual(f.intents.at(-1),{kind:'show-working-set'});
 const w=fixture();w.nav.updateFrameProjection(projection());assert.throws(()=>w.nav.updateFrameProjection({...workReply([]),workingSet:{...workReply([]).workingSet,limit:25}}),/invalid-frame-working-set/);
});

test('manual horizon is opt-in workspace-only with five legal options and trusted loaded anchor',async()=>{
 const calls=[],f=fixture('workspace',()=>null,async q=>{calls.push(q);return {ok:true,segment:1,viewSession:{H:7}};});const dto=projection();dto.current={nativeUrl:'https://chatgpt.com/c/P1_0',refId:'P1_0',projectId:'P1'};f.nav.updateFrameProjection(dto);assert.equal(f.pane().querySelector('select'),null);f.button('工作空间设置').click();const select=f.pane().querySelector('select');assert.deepEqual(select.children.map(n=>n.getAttribute('value')),['auto','7','14','30','60','90']);assert.equal(select.value,'30');select.value='7';select.onchange();await tick();assert.deepEqual(calls,[{H:7,segment:0,anchorRefId:'P1_0'}]);assert.equal(f.nav.view().segment,0);assert.equal(f.pane().querySelector('select').value,'30','owner must publish new DTO');const legacy=fixture();legacy.nav.updateFrameProjection(projection());assert.equal(legacy.pane().querySelector('select'),null);const side=fixture('sidebar',()=>null,async()=>({ok:true}));side.nav.updateFrameProjection(projection('sidebar'));assert.equal(side.pane().querySelector('select'),null);
});
test('pending horizon blocks duplicate calls and failure preserves view with retry status',async()=>{
 let resolve;const calls=[],f=fixture('workspace',()=>null,q=>{calls.push(q);return new Promise(r=>resolve=r);});f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();const original=f.pane().querySelector('select');original.value='14';original.onchange();assert.equal(f.pane().querySelector('select').getAttribute('aria-disabled'),'true');assert.equal(f.pane().querySelector('select').disabled,false);original.value='60';original.onchange();assert.equal(calls.length,1);assert.equal(calls[0].anchorRefId,null);resolve({ok:false});await tick();assert.equal(f.pane().querySelector('select').disabled,false);assert.equal(f.pane().querySelector('select').value,'30');assert(f.pane().querySelectorAll('[role="status"]').some(n=>n.textContent.includes('失败')));assert.equal(f.nav.view().segment,0);
});
test('invalid horizon is ignored and late scope response cannot change new scope',async()=>{
 let resolve;const calls=[],f=fixture('workspace',()=>null,q=>{calls.push(q);return new Promise(r=>resolve=r);});f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();const select=f.pane().querySelector('select');select.value='999';select.onchange();assert.equal(calls.length,0);select.value='90';select.onchange();f.nav.updateFrameProjection({...projection(),scope:'B'});resolve({ok:false});await tick();assert.equal(f.nav.status().scope,'B');assert.equal(f.pane().querySelector('select'),null);f.button('工作空间设置').click();assert.equal(f.pane().querySelector('select').disabled,false);assert(!f.pane().querySelectorAll('[role="status"]').some(n=>n.textContent.includes('失败')));
});
test('manual horizon failure never changes an existing native input node or draft',async()=>{const f=fixture('workspace',()=>null,async()=>{throw Error('denied');}),native=f.doc.createElement('textarea');native.value='UNSENT NATIVE DRAFT';f.doc.body.append(native);f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();const select=f.pane().querySelector('select');select.value='60';select.onchange();await tick();assert.equal(f.doc.body.children.includes(native),true);assert.equal(native.value,'UNSENT NATIVE DRAFT');assert.equal(native.isConnected,true);});
for(const role of ['workspace','sidebar'])test(role+' keeps page-external current chat independently reachable without changing page counts',()=>{
 const f=fixture(role),dto=projection(role);dto.current={nativeUrl:'https://chatgpt.com/c/ref27',refId:'ref27',projectId:null};dto.currentRef={...row('ref27'),available:true,membership:'UNKNOWN',segment:9};const total=dto.entries.unknown.total;f.nav.updateFrameProjection(dto);
 assert.equal(f.nav.currentRef().id,'ref27');const context=f.pane().querySelector('[aria-label="当前聊天"]');assert(context);assert.equal(context.getAttribute('data-current-membership'),'UNKNOWN');assert.equal(context.querySelector('[data-ref-id="ref27"]').getAttribute('aria-current'),'page');assert.equal(dto.entries.unknown.total,total);assert.equal(f.nav.view().segment,0);
 const next={...dto,current:{nativeUrl:'https://chatgpt.com/c/ref28',refId:'ref28',projectId:null},currentRef:{...dto.currentRef,id:'ref28',nativeUrl:'https://chatgpt.com/c/ref28',nativeTitle:'Native ref28',displayTitle:'Native ref28'}};f.nav.updateFrameProjection(next);assert.equal(f.pane().querySelector('[data-ref-id="ref27"]'),null);assert.equal(f.pane().querySelector('[data-ref-id="ref28"]').getAttribute('aria-current'),'page');
 f.nav.updateFrameProjection({...projection(role),scope:'other'});assert.equal(f.nav.currentRef(),undefined);assert.equal(f.pane().querySelector('[data-ref-id="ref28"]'),null);
});
test('current fallback does not duplicate an already displayed row and rejects mismatched owner identity',()=>{
 const f=fixture(),dto=projection();dto.current={nativeUrl:'https://chatgpt.com/c/unknown',refId:'unknown',projectId:null};dto.currentRef={...row('unknown'),available:true,membership:'UNKNOWN'};f.nav.updateFrameProjection(dto);assert.equal(f.pane().querySelectorAll('[data-ref-id="unknown"]').length,1);assert(f.pane().querySelector('[aria-label="当前聊天"]'));f.button('其他已知聊天').click();assert.equal(f.pane().querySelectorAll('[data-ref-id="unknown"]').length,1);assert.equal(f.pane().querySelector('[aria-label="当前聊天"]'),null);
 assert.throws(()=>f.nav.updateFrameProjection({...dto,currentRef:{...dto.currentRef,id:'wrong'}}),/invalid-frame-current-ref/);assert.throws(()=>f.nav.updateFrameProjection({...dto,currentRef:{...dto.currentRef,membership:'NONE',projectId:'P'}}),/invalid-frame-current-ref/);
 f.nav.invalidate();assert.equal(f.nav.currentRef(),undefined);
});

test('frame working-set actions are link siblings, workspace-only, and never add unavailable references',()=>{
 const f=fixture('workspace',()=>null,null,async()=>({ok:true})),dto=projection();dto.entries.unknown.items[0].available=false;f.nav.updateFrameProjection(dto);f.button('其他已知聊天').click();
 const add=f.button('加入工作集');assert(add);assert.equal(add.parentNode.tagName,'div');assert.equal(add.parentNode.querySelector('a').querySelector('button'),null);assert.equal(f.pane().querySelector('[data-ref-id="unknown"]').parentNode.querySelectorAll('[data-working-set-action]').filter(n=>n.getAttribute('data-working-set-ref')==='unknown').length,0);
 const side=fixture('sidebar',()=>null,null,async()=>({ok:true}));side.nav.updateFrameProjection(projection('sidebar'));assert.equal(side.button('加入工作集'),undefined);
});
test('frame working-set action sends only ID/action, blocks duplicates and presents retryable error',async()=>{
 const calls=[];let resolve;const f=fixture('workspace',()=>null,null,args=>{calls.push(args);return new Promise(r=>resolve=r);});f.nav.updateFrameProjection(projection());const add=f.button('加入工作集');add.click();add.click();assert.deepEqual(calls,[{action:'add',refId:'P2_0'}]);assert(f.pane().querySelectorAll('[data-working-set-action]').every(n=>n.disabled));resolve({ok:false,reason:'revision-conflict'});await tick();assert.equal(f.pane().querySelector('[role="alert"]').textContent,'工作集更新失败，请重试。');assert(f.pane().querySelectorAll('[data-working-set-action]').every(n=>!n.disabled));
});
test('unavailable saved rows retain remove/move actions and first row cannot move up',async()=>{
 const calls=[],f=fixture('workspace',()=>workReply([row('first'),{...row('missing'),available:false,nativeUrl:null}]),null,async args=>{calls.push(args);return {ok:true};});f.nav.updateFrameProjection(projection());f.nav.present({kind:'show-working-set'});await tick();const actions=f.pane().querySelectorAll('[data-working-set-action]');assert.equal(actions.length,4);assert.equal(actions.find(n=>n.getAttribute('data-working-set-ref')==='first'&&n.getAttribute('data-working-set-action')==='move-up').disabled,true);const remove=actions.find(n=>n.getAttribute('data-working-set-ref')==='missing'&&n.getAttribute('data-working-set-action')==='remove');remove.click();await tick();assert.deepEqual(calls,[{action:'remove',refId:'missing'}]);assert.equal(f.pane().querySelector('[data-ref-id="missing"]').getAttribute('aria-disabled'),'true');
});
test('late working-set errors after scope switch or stop cannot repaint stale state',async()=>{
 for(const stop of [false,true]){let resolve;const f=fixture('workspace',()=>null,null,()=>new Promise(r=>resolve=r));f.nav.updateFrameProjection(projection());f.button('加入工作集').click();if(stop)f.nav.stop();else f.nav.updateFrameProjection({...projection(),scope:'new_scope'});resolve({ok:false});await tick();if(!stop)assert.equal(f.pane().querySelector('[role="alert"]'),null);else assert.equal(f.nav.status().state,'STOPPED');}
});

test('editing a later working-set page accepts refreshed page zero; failure keeps original page usable',async()=>{for(const ok of [true,false]){let f;f=fixture('workspace',q=>workReply([row(q.workingSet.offset?'later':'first')],50,q.workingSet.offset,24),null,async()=>{if(ok)f.nav.updateFrameProjection(workReply([row('refreshed')],49,0,24));return {ok};});f.nav.updateFrameProjection(projection());f.nav.present({kind:'show-working-set'});await tick();f.button('显示更多工作集聊天').click();await tick();assert(f.pane().querySelector('[data-ref-id="later"]'));f.button('从工作集移除').click();await tick();assert(f.pane().querySelector(ok?'[data-ref-id="refreshed"]':'[data-ref-id="later"]'));}});

for(const mode of ['search','workingSet'])for(const entry of ['recovery','first-mount','new-scope'])test('fresh '+mode+' DTO restores '+entry+' presentation, pagination and original native href',()=>{
 const calls=[],f=fixture('workspace',q=>{calls.push(q);return null;},null,null,{nativeHref:url=>url,navigationPlan:ref=>({plan:{mode:'href',disposition:'new-tab-preserve-current',target:{kind:'resolved',entity:'conversation',nativeId:ref.id,navigationURL:ref.nativeUrl}}})});
 if(entry!=='first-mount'){f.nav.updateFrameProjection(projection());f.nav.present({kind:'search-known'});if(entry==='recovery')f.nav.invalidate('local-recovery');}
 const target=row('restored_original'),dto=mode==='search'?searchReply({query:'Restored query',projectId:'P1',offset:24,limit:24},[target],60):workReply([target],60,24,24);if(entry==='new-scope')dto.scope='new_scope';
 f.nav.updateFrameProjection(dto);const link=f.pane().querySelector('[data-ref-id="restored_original"]');assert(link);assert.equal(link.href,target.nativeUrl);assert.equal(link.target,'_blank');assert.equal(link.getAttribute('aria-disabled'),null);assert.equal(f.pane().querySelector('[data-ref-id="P2_0"]'),null);
 if(mode==='search'){assert.equal(f.pane().querySelector('input').value,'Restored query');assert.equal(f.nav.view().worksetOpen,false);f.button('显示更多查找结果').click();assert.deepEqual(calls.at(-1).search,{query:'Restored query',projectId:'P1',offset:48,limit:24});}
 else{assert.equal(f.pane().querySelector('input'),null);assert.equal(f.nav.view().worksetOpen,true);f.button('显示更多工作集聊天').click();assert.deepEqual(calls.at(-1).workingSet,{offset:48,limit:24});}
 f.nav.stop();
});

test('settings alone owns horizon backup recovery controls and auto mode remains explicit across updates',async()=>{let backup=0,recovery=0;const calls=[],f=fixture('workspace',()=>null,async q=>{calls.push(q);return {ok:true};},null,{}, {onBackupRequest:()=>backup++,onRecoveryRequest:()=>recovery++});f.nav.updateFrameProjection(projection());assert.equal(f.pane().querySelector('select'),null);assert.equal(f.button('备份与导入'),undefined);assert.equal(f.button('本地数据恢复'),undefined);assert.equal(f.button('工作空间设置').getAttribute('aria-expanded'),'false');f.button('工作空间设置').click();f.button('备份与导入').click();f.button('本地数据恢复').click();assert.equal(backup,1);assert.equal(recovery,1);const select=f.pane().querySelector('select');select.value='auto';select.onchange();await tick();assert.deepEqual(calls,[{H:'auto',segment:0,anchorRefId:null}]);f.nav.updateFrameProjection({...projection(),timePolicy:{mode:'auto',H:30,revision:1}});assert.equal(f.pane().querySelector('select').value,'auto');assert(f.button('关闭设置'));f.button('关闭设置').click();assert.equal(f.pane().querySelector('select'),null);f.nav.stop();});
test('settings reset on invalidation and scope changes; invalid optional policies are rejected',()=>{const f=fixture('workspace',()=>null,async()=>({ok:true}));f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();f.nav.invalidate();f.nav.updateFrameProjection(projection());assert.equal(f.pane().querySelector('select'),null);f.button('工作空间设置').click();f.nav.updateFrameProjection({...projection(),scope:'next'});assert.equal(f.pane().querySelector('select'),null);for(const timePolicy of [{mode:'auto',H:31,revision:0},{mode:'guess',H:30,revision:0},{mode:'fixed',H:30,revision:-1}])assert.throws(()=>f.nav.updateFrameProjection({...projection(),timePolicy}),/invalid-frame-time-policy/);f.nav.stop();});
test('settings open/close defers rendering until owned pointer release',async()=>{const f=fixture('workspace',()=>null,async()=>({ok:true}));f.nav.updateFrameProjection(projection());const trigger=f.button('工作空间设置'),owner=f.nav.roots().workspace.n;f.doc.handlers.get('pointerdown')({pointerId:1,composedPath:()=>[trigger,owner]});trigger.click();assert.equal(f.button('工作空间设置'),trigger);assert.equal(f.pane().querySelector('select'),null);f.doc.handlers.get('pointerup')({pointerId:1});await new Promise(r=>setTimeout(r,5));assert(f.pane().querySelector('select'));const close=f.button('关闭设置');f.doc.handlers.get('pointerdown')({pointerId:2,composedPath:()=>[close,owner]});close.click();assert.equal(f.button('关闭设置'),close);f.doc.handlers.get('pointerup')({pointerId:2});await new Promise(r=>setTimeout(r,5));assert.equal(f.pane().querySelector('select'),null);f.nav.stop();});

for(const key of ['Enter',' '])test('closing settings with '+JSON.stringify(key)+' restores trigger focus only after release',async()=>{const f=fixture('workspace',()=>null,async()=>({ok:true}));f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();const close=f.button('关闭设置'),owner=f.nav.roots().workspace.n;close.focus();const event={key,composedPath:()=>[close,owner]};f.doc.handlers.get('keydown')(event);close.click();assert.equal(f.pane().activeElement,close);assert.equal(f.button('关闭设置'),close);f.doc.handlers.get('keyup')(event);await new Promise(r=>setTimeout(r,5));assert.equal(f.pane().querySelector('select'),null);assert.equal(f.pane().activeElement,f.button('工作空间设置'));f.nav.stop();});

const projectHref='https://chatgpt.com/g/g-p-0123456789abcdef0123456789abcdef/project';
function projectPlan(group){return {plan:{mode:'href',disposition:'new-tab-preserve-current',target:{kind:'resolved',entity:'project',nativeId:group.id,navigationURL:group.nativeUrl}}};}
for(const role of ['workspace','sidebar'])test(role+' project create fallback is a browser-only original project anchor with default keyboard/modifier semantics',()=>{let plans=0;const f=fixture(role,()=>assert.fail('click RPC'),null,null,{nativeHref:url=>url===projectHref?url:null,projectNavigationPlan:g=>{plans++;return projectPlan(g);}}),dto=projection(role);dto.groups.items[0].nativeUrl=projectHref;const draft=f.doc.createElement('textarea');draft.value='NATIVE DRAFT';f.doc.body.append(draft);f.nav.updateFrameProjection(dto);const a=f.pane().querySelector('[aria-label="打开项目以新建聊天 Original P2"]');assert(a);assert.equal(a.tagName,'a');assert.equal(a.href,projectHref);assert.equal(a.target,'_blank');assert.equal(a.rel,'noopener noreferrer');assert.equal(a.textContent,'+');assert.match(a.getAttribute('title'),/原生项目/);assert.equal(a.events.keydown,undefined);const count=plans,mode=f.nav.view().mode;let prevented=0;for(const event of [{button:0},{button:0,metaKey:true},{button:0,ctrlKey:true},{button:1}])for(const listener of a.events.click??[])listener({...event,preventDefault(){prevented++;}});assert.equal(prevented,0);a.click();assert.equal(plans,count);assert.equal(f.nav.view().mode,mode);assert.equal(draft.value,'NATIVE DRAFT');assert.equal(draft.isConnected,true);f.nav.stop();});
for(const role of ['workspace','sidebar'])test(role+' project fallback rejects wrong entity ID URL disposition unsafe href and unavailable plans without C/P mixing',()=>{for(const change of [p=>null,p=>({...p,plan:{...p.plan,mode:'native-control'}}),p=>({...p,plan:{...p.plan,disposition:'same-tab'}}),p=>({...p,plan:{...p.plan,target:{...p.plan.target,entity:'conversation'}}}),p=>({...p,plan:{...p.plan,target:{...p.plan.target,nativeId:'other'}}}),p=>({...p,plan:{...p.plan,target:{...p.plan.target,navigationURL:projectHref+'?create=true'}}})]){const f=fixture(role,()=>null,null,null,{nativeHref:u=>u,projectNavigationPlan:g=>change(projectPlan(g)),navigationPlan:ref=>({plan:{mode:'href',disposition:'new-tab-preserve-current',target:{kind:'resolved',entity:'conversation',nativeId:ref.id,navigationURL:ref.nativeUrl}}})}),dto=projection(role);dto.groups.items[0].nativeUrl=projectHref;dto.groups.items[0].lists.current=page([row('P2')]);f.nav.updateFrameProjection(dto);assert.equal(f.pane().querySelector('[aria-label="打开项目以新建聊天 Original P2"]'),null);assert.notEqual(f.button('在项目中新建聊天 Original P2').disabled,true);assert.equal(f.button('在项目中新建聊天 Original P2').getAttribute('aria-disabled'),'true');if(role==='sidebar')f.button('侧栏项目 Original P2').click();assert(f.pane().querySelector('[data-ref-id="P2"]'));f.nav.stop();}for(const safe of [()=>null,()=>projectHref+'/']){const f=fixture(role,()=>null,null,null,{nativeHref:safe,projectNavigationPlan:projectPlan}),dto=projection(role);dto.groups.items[0].nativeUrl=projectHref;f.nav.updateFrameProjection(dto);assert.notEqual(f.button('在项目中新建聊天 Original P2').disabled,true);assert.equal(f.button('在项目中新建聊天 Original P2').getAttribute('aria-disabled'),'true');f.nav.stop();}});
for(const role of ['workspace','sidebar'])test(role+' project href is not synthesized without an independent project plan and disappears across scope invalidation',()=>{const f=fixture(role,()=>null,null,null,{nativeHref:u=>u,projectNavigationPlan:projectPlan}),dto=projection(role);dto.groups.items[0].nativeUrl=projectHref;f.nav.updateFrameProjection(dto);assert(f.pane().querySelector('[aria-label="打开项目以新建聊天 Original P2"]'));f.nav.invalidate();f.nav.updateFrameProjection({...projection(role),scope:'different'});assert.equal(f.pane().querySelector('[aria-label="打开项目以新建聊天 Original P2"]'),null);assert.notEqual(f.button('在项目中新建聊天 Original P2').disabled,true);assert.equal(f.button('在项目中新建聊天 Original P2').getAttribute('aria-disabled'),'true');f.nav.stop();});

const historyProjection=segment=>({...projection(),segment,navigation:{hasNewer:segment>0,hasOlder:segment<8,maxSegment:8}});
test('explicit frame history return calls safe current entry only after current DTO is applied',async()=>{
 let finish;const seen=[],calls=[],f=fixture('workspace',q=>{calls.push(q);return new Promise(r=>finish=r);},null,null,{}, {onCurrentWorkspaceEntry:()=>seen.push(f.nav.view().segment)});
 f.nav.updateFrameProjection(historyProjection(2));f.nav.showWorkspace();f.button('较近的30日').click();finish(historyProjection(1));await tick();assert.deepEqual(seen,[]);
 f.button('较近的30日').click();assert.deepEqual(seen,[]);assert.equal(calls.at(-1).segment,0);assert.equal(calls.at(-1).offset,0);finish(historyProjection(0));await tick();assert.deepEqual(seen,[0]);
 f.nav.updateFrameProjection(historyProjection(0));assert.deepEqual(seen,[0],'ordinary refresh is not user entry');f.nav.stop();
});
test('failed stale stopped invalidated or noncurrent frame response never announces safe current entry',async()=>{
 for(const variant of ['reject','null','scope','stop','invalidate','superseded','older','malformed']){
  let finish,reject,count=0;const f=fixture('workspace',()=>new Promise((r,j)=>{finish=r;reject=j;}),null,null,{}, {onCurrentWorkspaceEntry:()=>count++});
  f.nav.updateFrameProjection(historyProjection(1));f.nav.showWorkspace();f.button('较近的30日').click();
  if(variant==='scope')f.nav.updateFrameProjection({...historyProjection(0),scope:'scopeB'});
  if(variant==='stop')f.nav.stop();if(variant==='invalidate')f.nav.invalidate();
  if(variant==='superseded')f.nav.updateFrameProjection(historyProjection(1));
  if(variant==='reject')reject(Error('unavailable'));else finish(variant==='null'?null:variant==='older'?historyProjection(1):variant==='malformed'?{...historyProjection(0),completeSnapshot:true}:historyProjection(0));
  await tick();assert.equal(count,0,variant);f.nav.stop();
 }
});
test('safe current entry waits for pointer-deferred application and discarded pending page cannot announce',async()=>{
 for(const discard of [false,true]){
  let finish,count=0;const f=fixture('workspace',()=>new Promise(r=>finish=r),null,null,{}, {onCurrentWorkspaceEntry:()=>count++});
  f.nav.updateFrameProjection(historyProjection(1));f.nav.showWorkspace();const up=f.button('较近的30日'),owner=f.nav.roots().workspace.n;
  f.doc.handlers.get('pointerdown')({pointerId:9,composedPath:()=>[up,owner]});up.click();finish(historyProjection(0));await tick();assert.equal(count,0);assert.equal(f.nav.view().segment,1);
  if(discard)f.nav.invalidate();else{f.doc.handlers.get('pointerup')({pointerId:9});await new Promise(r=>setTimeout(r,5));assert.equal(f.nav.view().segment,0);}
  assert.equal(count,discard?0:1);f.nav.stop();
 }
});

const unavailableText=entity=>`当前无法确认${entity==='project'?'项目':'聊天'}入口，请返回原生页面继续。`;
const textTree=n=>n?String(n.textContent??'')+(n.children??[]).map(textTree).join(''):'';
function unavailableFixture(){const calls=[],f=fixture('workspace',()=>null,null,null,{openNative:()=>calls.push('native'),nativeHref:()=>null},{onDispatch:()=>calls.push('dispatch')});f.nav.updateFrameProjection(projection());f.nav.showWorkspace();return {...f,calls};}
function unavailableEntry(f,entity){return entity==='project'?f.button('在项目中新建聊天 Original P2'):f.pane().querySelector('[data-ref-id="P2_0"]');}
for(const entity of ['project','conversation'])test(`unavailable ${entity} explains limitation accessibly without inventing navigation`,async()=>{
 const f=unavailableFixture();try{const entry=unavailableEntry(f,entity);assert(entry);assert.equal(entry.getAttribute('aria-disabled'),'true');assert.notEqual(entry.disabled,true);assert.equal(entry.getAttribute('aria-description'),unavailableText(entity));assert.equal(entry.getAttribute('href'),null);assert.equal(entry.href,undefined);entry.focus();assert.equal(f.pane().activeElement,entry);
 if(entity==='conversation'){assert.equal(entry.getAttribute('role'),'button');assert.equal(entry.tabIndex??Number(entry.getAttribute('tabindex')),0);assert.equal(entry.getAttribute('title'),'Native P2_0');assert.equal(entry.querySelector('.window-title').textContent,'Native P2_0');assert.equal(entry.querySelector('.navigation-unavailable-label'),null);}else assert.equal(entry.getAttribute('aria-label'),'在项目中新建聊天 Original P2');
 const before=f.intents.length;entry.click();await tick();const status=f.pane().querySelector('.navigation-feedback');assert(status);assert.equal(status.getAttribute('role'),'status');assert(textTree(status).includes(unavailableText(entity)));assert.equal(status.querySelector('a'),null);assert.equal(f.nav.view().mode,'workspace');assert.equal(f.intents.length,before);assert.deepEqual(f.calls,[]);
 const back=status.querySelector('button');assert(back);assert.equal(back.getAttribute('aria-label'),'返回原生页面');assert.equal(back.textContent,'返回原生页面');back.click();await tick();assert.equal(f.nav.view().mode,'reading');assert.deepEqual(f.intents.at(-1),{kind:'show-native-page'});assert.deepEqual(f.calls,[]);
 }finally{f.nav.stop();}
});
for(const key of ['Enter',' '])test(`unavailable row ${JSON.stringify(key)} only explains and never navigates`,async()=>{
 const f=unavailableFixture();try{const entry=unavailableEntry(f,'conversation');let prevented=0;assert(entry.events.keydown?.length);for(const listener of entry.events.keydown)listener({key,preventDefault(){prevented++;}});await tick();assert.equal(prevented,1);assert(textTree(f.pane().querySelector('.navigation-feedback')).includes(unavailableText('conversation')));assert.deepEqual(f.calls,[]);assert.equal(f.nav.view().mode,'workspace');}finally{f.nav.stop();}
});
for(const entity of ['project','conversation'])for(const change of ['projection','scope','invalidate','stop'])test(`old unavailable ${entity} closure cannot explain or return after ${change}`,async()=>{
 const f=unavailableFixture();try{const old=unavailableEntry(f,entity);old.click();await tick();const back=f.pane().querySelector('.navigation-feedback').querySelector('button');if(change==='projection')f.nav.updateFrameProjection(projection());if(change==='scope')f.nav.updateFrameProjection({...projection(),scope:'other'});if(change==='invalidate')f.nav.invalidate();if(change==='stop')f.nav.stop();const intents=f.intents.length,mode=f.nav.view()?.mode;old.click();back.click();await tick();assert.equal(f.nav.view()?.mode,mode);assert.equal(f.intents.length,intents);assert.deepEqual(f.calls,[]);
 if(f.nav.roots()?.workspace){const before=textTree(f.pane().querySelector('.navigation-feedback'));old.click();await tick();assert.equal(textTree(f.pane().querySelector('.navigation-feedback')),before);}
 }finally{f.nav.stop();}
});
test('same-context refreshed explanation preserves a usable newly rendered native-return button',async()=>{
 const f=unavailableFixture();try{unavailableEntry(f,'project').click();await tick();const old=f.pane().querySelector('.navigation-feedback').querySelector('button');f.nav.updateFrameProjection(projection());await tick();const current=f.pane().querySelector('.navigation-feedback').querySelector('button');assert.notEqual(current,old);const count=f.intents.length;old.click();assert.equal(f.nav.view().mode,'workspace');assert.equal(f.intents.length,count);current.click();assert.equal(f.nav.view().mode,'reading');assert.deepEqual(f.intents.at(-1),{kind:'show-native-page'});assert.deepEqual(f.calls,[]);}finally{f.nav.stop();}
});

test('framed workspace resize reflows existing cards without fetching, navigation, focus or scroll replacement',()=>{
 const requests=[],f=fixture('workspace',request=>requests.push(request));try{f.nav.updateFrameProjection(projection());f.nav.showWorkspace();const scroller=f.nav.roots().workspace.scroller,container=scroller.querySelector('.cards'),cards=[...container.querySelectorAll(':scope > .card')],first=cards[0].querySelector('[data-ref-id="P2_0"]');assert.equal(cards.length,2);cards[0].getBoundingClientRect=()=>({height:120,width:340});cards[1].getBoundingClientRect=()=>({height:180,width:340});first.focus();scroller.scrollTop=137;const mode=f.nav.view().mode,intents=f.intents.length,resize=[...(f.doc.winHandlers.get('resize')??[])];assert(resize.length>0);
 container.clientWidth=740;for(const fn of resize)fn();assert.equal(cards[0].style.width,'356px');assert.equal(cards[1].style.left,'374px');assert.equal(cards[1].style.top,'0px');assert.equal(container.style.height,'198px');
 container.clientWidth=320;for(const fn of resize)fn();assert.equal(cards[0].style.width,'320px');assert.equal(cards[1].style.left,'0px');assert.equal(cards[1].style.top,'138px');assert.equal(container.style.height,'336px');assert.equal(scroller.scrollTop,137);assert.equal(f.pane().activeElement,first);assert.equal(f.nav.roots().workspace.scroller,scroller);assert.deepEqual(container.querySelectorAll(':scope > .card'),cards);assert.equal(f.nav.view().mode,mode);assert.equal(f.intents.length,intents);assert.deepEqual(requests,[]);
 const style={...cards[0].style};container.clientWidth=0;for(const fn of resize)fn();assert.deepEqual(cards[0].style,style,'hidden or collapsed frame cannot reset card geometry');
 f.nav.stop();assert.equal(f.doc.winHandlers.get('resize')?.size??0,0);container.clientWidth=900;for(const fn of resize)fn();assert.deepEqual(cards[0].style,style,'historical resize callback cannot modify disposed card nodes');
 }finally{f.nav.stop();}
});
test('sidebar resize does not locate current chat or disturb sidebar scroll',()=>{
 const requests=[],f=fixture('sidebar',request=>requests.push(request));try{const dto=projection('sidebar');dto.current={nativeUrl:'https://chatgpt.com/c/P1_0',refId:'P1_0',projectId:'P1'};f.nav.updateFrameProjection(dto);const list=f.pane().querySelector('.themes');list.scrollTop=91;list.clientHeight=200;let measures=0;list.getBoundingClientRect=()=>{measures++;return {top:0,bottom:200,height:200};};const link=list.querySelector('[aria-current="page"]');assert(link);link.getBoundingClientRect=()=>{measures++;return {top:900,bottom:930,height:30};};const intents=f.intents.length;for(const fn of f.doc.winHandlers.get('resize')??[])fn();assert.equal(measures,0);assert.equal(list.scrollTop,91);assert.equal(f.intents.length,intents);assert.deepEqual(requests,[]);}finally{f.nav.stop();}
});

test('sidebar project create is a sibling of disclosure and does not toggle its member list',()=>{
 const calls=[],f=fixture('sidebar',q=>calls.push(q),null,null,{nativeHref:u=>u,projectNavigationPlan:projectPlan}),dto=projection('sidebar');dto.groups.items[0].nativeUrl=projectHref;f.nav.updateFrameProjection(dto);
 const toggle=f.button('侧栏项目 Original P2'),entry=f.pane().querySelector('[aria-label="打开项目以新建聊天 Original P2"]');
 assert(entry);assert.equal(entry.parentNode,toggle.parentNode);assert.notEqual(entry.parentNode,toggle);assert.equal(toggle.getAttribute('aria-expanded'),'false');
 const event=entry.click();assert.equal(event.defaultPrevented,false);assert.equal(toggle.getAttribute('aria-expanded'),'false');assert.equal(calls.length,0);
 toggle.click();assert.equal(f.button('侧栏项目 Original P2').getAttribute('aria-expanded'),'true');assert.equal(calls.length,1);assert.equal(calls[0].groupId,'P2');
 assert(f.pane().querySelector('[aria-label="打开项目以新建聊天 Original P2"]'));f.nav.stop();
});

for(const kind of ['search','workingSet'])test(kind+' paging keeps keyboard position across waiting without duplicate requests',async()=>{
 const calls=[],pending=[],f=fixture('workspace',q=>{calls.push(q);return new Promise(r=>pending.push(r));}),label=kind==='search'?'显示更多查找结果':'显示更多工作集聊天';
 const reply=q=>kind==='search'?searchReply(q.search,Array.from({length:Math.min(24,50-q.search.offset)},(_,i)=>row('ref'+(q.search.offset+i))),50):workReply(Array.from({length:Math.min(24,50-q.workingSet.offset)},(_,i)=>row('ref'+(q.workingSet.offset+i))),50,q.workingSet.offset);
 f.nav.updateFrameProjection(projection());f.nav.present({kind:kind==='search'?'search-known':'show-working-set'});pending.shift()(reply(calls[0]));await tick();
 f.button(label).focus();f.button(label).click();assert.equal(calls.length,2);assert.equal(f.pane().activeElement?.getAttribute('aria-label'),label,'waiting keeps the pager focus');assert.equal(f.button(label).getAttribute('aria-disabled'),'true');f.button(label).click();assert.equal(calls.length,2,'waiting control cannot issue a second page read');
 pending.shift()(reply(calls[1]));await tick();assert.equal(f.pane().activeElement,f.button(label),'second page restores the same usable direction');assert.notEqual(f.button(label).getAttribute('aria-disabled'),'true');f.button(label).click();assert.equal(calls[2][kind].offset,48);
 const back=kind==='search'?'关闭已知查找':'返回工作空间';f.button(back).focus();pending.shift()(reply(calls[2]));await tick();assert.equal(f.pane().activeElement,f.button(back),'completion respects an intervening focus move');f.nav.stop();
});
function sidebarFixture(extra={}){let url='';const f=fixture('sidebar',()=>null,null,null,{currentURL:()=>url},extra);f.setRouteURL=value=>{url=value;};return f;}
function sidebarRoute(f,id,scope='scopeA',ref=id+'_0'){
 const dto=projection('sidebar');dto.scope=scope;dto.current={nativeUrl:'https://chatgpt.com/c/'+ref,refId:ref,projectId:id};f.setRouteURL(dto.current.nativeUrl);f.nav.updateFrameProjection(dto);
}
test('sidebar follows current project without accumulating automatic expansions',()=>{
 const f=sidebarFixture();sidebarRoute(f,'P1');sidebarRoute(f,'P2');
 assert.equal(f.button('侧栏项目 Original P1').getAttribute('aria-expanded'),'false');assert.equal(f.button('侧栏项目 Original P2').getAttribute('aria-expanded'),'true');
 sidebarRoute(f,null,'scopeA','unknown');assert.equal(f.button('侧栏项目 Original P2').getAttribute('aria-expanded'),'false');f.nav.stop();
});
test('sidebar manual open and closed choices survive refresh, current changes and frame return',async()=>{
 let saved;const f=sidebarFixture({onViewChange:v=>{saved=v;}});sidebarRoute(f,'P1');
 f.button('侧栏项目 Original P2').click();await tick();sidebarRoute(f,'P2');assert.equal(f.button('侧栏项目 Original P1').getAttribute('aria-expanded'),'false');
 f.button('侧栏项目 Original P2').click();await tick();sidebarRoute(f,'P1');sidebarRoute(f,'P2','scopeA','P2_other');
 assert.equal(f.button('侧栏项目 Original P2').getAttribute('aria-expanded'),'false');
 const resumed=sidebarFixture();const {freeSession,...layout}=saved;resumed.nav.restoreFrameView(layout);sidebarRoute(resumed,'P2');assert.equal(resumed.button('侧栏项目 Original P2').getAttribute('aria-expanded'),'false');
 sidebarRoute(f,'P2','scopeB');assert.equal(f.button('侧栏项目 Original P2').getAttribute('aria-expanded'),'true','manual preference must not cross scopes');f.nav.stop();resumed.nav.stop();
});
test('sidebar explicitly open choice survives project changes, automatic open does not survive return to another project',async()=>{
 let saved;const f=sidebarFixture({onViewChange:v=>{saved=v;}});sidebarRoute(f,'P1');
 const automatic=saved;const returned=sidebarFixture();const {freeSession,...layout}=automatic;returned.nav.restoreFrameView(layout);sidebarRoute(returned,'P2');
 assert.equal(returned.button('侧栏项目 Original P1').getAttribute('aria-expanded'),'false');
 f.button('侧栏项目 Original P2').click();await tick();sidebarRoute(f,'P1','scopeA','anotherP1');
 assert.equal(f.button('侧栏项目 Original P2').getAttribute('aria-expanded'),'true');sidebarRoute(f,null,'scopeA','unknown');assert.equal(f.button('侧栏项目 Original P2').getAttribute('aria-expanded'),'true');
 f.nav.stop();returned.nav.stop();
});
test('full sidebar choice admission preserves the last valid saved layout and offers explicit reset',()=>{
 let saved;const f=sidebarFixture({onViewChange:v=>{saved=v;}}),layout={segment:0,oldOpen:[],sidebarOpen:[],sidebarChoices:Array.from({length:256},(_,i)=>['closed'+i,false]),capacities:[],scroll:0,sidebarScroll:0,sidebarVisible:true};
 f.nav.restoreFrameView(layout);sidebarRoute(f,'P1');f.button('侧栏项目 Original P1').click();
 assert.equal(f.button('侧栏项目 Original P1').getAttribute('aria-expanded'),'true','over-capacity choice is not silently applied');assert.deepEqual(saved.sidebarChoices,layout.sidebarChoices);assert.equal(saved.sidebarOpen.length,1);assert(f.button('重置本次侧栏开合'));
 f.button('重置本次侧栏开合').click();assert.deepEqual(saved.sidebarChoices,[]);assert.equal(f.button('重置本次侧栏开合'),undefined);f.button('侧栏项目 Original P1').click();assert.deepEqual(saved.sidebarChoices,[['P1',false]]);f.nav.stop();
});
test('legacy full and near-byte-limit sidebar layouts survive metadata migration without eviction or invalid SAVE',()=>{
 for(const length of [8,110]){let saved;const f=sidebarFixture({onViewChange:v=>{saved=v;}}),ids=Array.from({length:256},(_,i)=>'legacy'+i+'x'.repeat(length));const layout={segment:0,oldOpen:[],sidebarOpen:ids,capacities:[],scroll:0,sidebarScroll:0,sidebarVisible:true};
 f.nav.restoreFrameView(layout);sidebarRoute(f,'P1');assert.deepEqual(saved.sidebarOpen,ids);assert(f.button('重置本次侧栏开合'));const {freeSession,...returned}=saved;assert.equal(f.nav.restoreFrameView(returned),true,'emitted fallback is still valid');if(length===110)assert.equal(Object.hasOwn(saved,'sidebarChoices'),false);f.nav.stop();}
});
test('new-format byte overflow on scrolling never silently discards explicit closed choices',()=>{
 let saved;const f=sidebarFixture({onViewChange:v=>{saved=v;}}),layout={segment:0,oldOpen:[],sidebarOpen:[],sidebarChoices:[['P1',false]],inventoryChoices:[['side',false]],capacities:[],scroll:0,sidebarScroll:0,sidebarVisible:true};
 for(let i=0;i<64;i++)layout.oldOpen.push(String(i)+'x'.repeat(498));
 const spare=32766-new TextEncoder().encode(JSON.stringify(layout)).length;
 layout.oldOpen.push('y'.repeat(spare-3));
 assert.equal(new TextEncoder().encode(JSON.stringify(layout)).length,32766);
 assert.equal(f.nav.restoreFrameView(layout),true);sidebarRoute(f,'P1');const before=saved;
 const list=f.pane().querySelector('.themes');list.scrollTop=100000000;for(const listener of list.events.scroll??[])listener({});
 assert.equal(saved,before,'oversized new-format save must not replace the prior valid layout');assert.deepEqual(saved.sidebarChoices,[['P1',false]]);assert(f.button('重置本次侧栏开合'));
 const returned=sidebarFixture();const {freeSession,...restore}=saved;assert.equal(returned.nav.restoreFrameView(restore),true);sidebarRoute(returned,'P1');assert.equal(returned.button('侧栏项目 Original P1').getAttribute('aria-expanded'),'false');f.nav.stop();returned.nav.stop();
});
// Match Chromium capture followed by the target's registered listeners.
// Detached fields must still reject a late compositionend at the target.
function dispatchComposition(f,input,type,attached=true){
 const event={type,target:input,currentTarget:input,composedPath:()=>[input,f.nav.roots().workspace.n]};
 if(attached)f.doc.handlers.get(type)(event);
 const handlers=input.events[type]??[];
 if(type==='compositionend')assert.equal(handlers.length,1,'the commit listener must actually run');
 for(const handler of handlers)handler.call(input,event);
}
test('search preserves IME preedit and queries only committed text once',()=>{
 const calls=[],f=fixture('workspace',q=>{calls.push(q);return null;});f.nav.updateFrameProjection(projection());f.nav.present({kind:'search-known'});
 const input=f.pane().querySelector('input'),before=calls.length,preedit='a'.repeat(199)+'中文';
 dispatchComposition(f,input,'compositionstart');input.value=preedit;input.oninput({isComposing:true});
 assert.equal(input.value,preedit,'preedit must not be truncated by the application');assert.equal(calls.length,before,'preedit is not a committed search query');
 dispatchComposition(f,input,'compositionend');assert.equal(input.value.length,200);assert.equal(calls.length,before+1);assert.equal(calls.at(-1).search.query,preedit.slice(0,200));
 input.oninput({isComposing:false});assert.equal(calls.length,before+1,'post-composition input cannot duplicate the request');f.nav.stop();
});
test('detached search input cannot commit after closing search or switching scope',()=>{
 for(const action of ['close','scope','stop']){const calls=[],f=fixture('workspace',q=>{calls.push(q);return null;});f.nav.updateFrameProjection(projection());f.nav.present({kind:'search-known'});const old=f.pane().querySelector('input');dispatchComposition(f,old,'compositionstart');
 if(action==='close')f.button('关闭已知查找').click();else if(action==='scope')f.nav.updateFrameProjection({...projection(),scope:'other'});else f.nav.stop();
 const count=calls.length;old.value='stale';dispatchComposition(f,old,'compositionend',false);old.oninput({isComposing:false});assert.equal(calls.length,count,action);f.nav.stop();}
});
for(const kind of ['search','workingSet'])test(kind+' scrolling cannot overwrite main return layout and transient position survives refresh',()=>{
 let saved;const f=fixture('workspace',()=>null,null,null,{}, {onViewChange:v=>{saved=v;}});f.nav.updateFrameProjection(projection());f.nav.showWorkspace();f.nav.roots().workspace.scroller.scrollTop=900;
 f.nav.present({kind:kind==='search'?'search-known':'show-working-set'});let page=f.nav.roots().workspace.scroller;assert.equal(page.scrollTop,0);page.scrollTop=75;for(const fn of page.events.scroll??[])fn({});assert.equal(saved.scroll,900);
 const dto=kind==='search'?searchReply({query:'',projectId:null,offset:0,limit:24},[],0):{...projection(),workingSet:{items:[],offset:0,limit:24,total:0,hasMore:false,currentRefId:null}};
 f.nav.updateFrameProjection(dto);assert.equal(f.nav.roots().workspace.scroller.scrollTop,75);assert.equal(saved.scroll,900);
 const {freeSession,...layout}=saved;f.nav.enterReading();f.nav.showWorkspace();assert.equal(f.nav.roots().workspace.scroller.scrollTop,900);
 const restored=fixture();restored.nav.restoreFrameView(layout);restored.nav.updateFrameProjection(projection());restored.nav.showWorkspace();assert.equal(restored.nav.roots().workspace.scroller.scrollTop,900);
 f.nav.updateFrameProjection({...projection(),scope:'other'});assert.equal(f.nav.roots().workspace.scroller.scrollTop,0);f.nav.stop();restored.nav.stop();
});
for(const kind of ['main','search','workingSet'])test('new frame initializes visible-mode bookkeeping without discarding '+kind+' query',()=>{
 const calls=[],f=fixture('workspace',q=>{calls.push(q);return null;});
 const dto=kind==='search'?searchReply({query:'kept',projectId:null,offset:0,limit:24},[],0):kind==='workingSet'?{...projection(),workingSet:{items:[],offset:0,limit:24,total:0,hasMore:false,currentRefId:null}}:projection();
 f.nav.updateFrameProjection(dto);assert.equal(f.nav.view().mode,'workspace');assert.deepEqual(calls,[]);assert.deepEqual(f.intents,[]);
 if(kind==='search')assert.equal(f.pane().querySelector('input').value,'kept');if(kind==='workingSet')assert.equal(f.nav.view().worksetOpen,true);
 f.nav.enterReading(false);f.nav.updateFrameProjection(dto);assert.equal(f.nav.view().mode,'reading');f.nav.stop();
});
test('pending horizon retains focusable select but blocks native mutation and detached replay',async()=>{
 let settle;const calls=[],f=fixture('workspace',()=>null,q=>{calls.push(q);return new Promise(r=>settle=r);});f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();const old=f.pane().querySelector('select');old.value='14';old.onchange();const pending=f.pane().querySelector('select');
 let prevented=0;pending.onpointerdown({preventDefault(){prevented++;}});for(const key of ['ArrowDown','Enter',' ','Home'])pending.onkeydown({key,preventDefault(){prevented++;}});for(const key of ['Tab','Escape'])pending.onkeydown({key,preventDefault(){throw Error('exit blocked');}});for(const event of [{key:'f',metaKey:true},{key:'f',ctrlKey:true},{key:'F6'},{key:'f',altKey:true}])pending.onkeydown({...event,preventDefault(){throw Error('native shortcut blocked');}});assert.equal(prevented,5);
 pending.value='90';pending.onchange();assert.equal(pending.value,'30');assert.equal(calls.length,1);settle({ok:false});await tick();old.value='60';old.onchange();pending.value='7';pending.onchange();assert.equal(calls.length,1);assert.equal(f.pane().querySelector('select').getAttribute('aria-disabled'),'false');f.nav.stop();
});

for(const role of ['workspace','sidebar'])for(const boundary of ['same-scope-refresh','scope-replacement','invalidate','stop'])test(`retired project disclosure cannot mutate/save/query a replacement view: ${role} ${boundary}`,t=>{
 const calls=[],saves=[],f=fixture(role,q=>{calls.push(q);return null;},null,null,{}, {onViewChange:(value,scope)=>saves.push({value,scope})});t.after(()=>f.nav.stop());
 const label=id=>(role==='sidebar'?'侧栏项目 ':'展开旧聊天 ')+'Original '+id,key=id=>role==='sidebar'?id:'home:'+id,open=()=>role==='sidebar'?f.nav.view().sidebarOpen:f.nav.view().oldOpen;
 const positive=id=>{const count=calls.length;f.button(label(id)).click();assert(open().has(key(id)));assert.equal(calls.length,count+1);assert.deepEqual(calls.at(-1),{role,segment:0,offset:0,limit:24,groupId:id,list:role==='sidebar'?'current':'old',rowOffset:0,rowLimit:5});f.button(label(id)).click();assert(!open().has(key(id)));assert.equal(calls.length,count+1);};
 f.nav.updateFrameProjection(projection(role));positive('P2');const retired=f.button(label('P2')),owner=f.nav.view();
 if(boundary==='invalidate'||boundary==='stop')f.nav[boundary]();else{const next=projection(role);next.groups=page(next.groups.items.filter(g=>g.id==='P1'),1,0,24);if(boundary==='scope-replacement')next.scope='scopeB';f.nav.updateFrameProjection(next);}
 const state=v=>JSON.stringify({oldOpen:[...v.oldOpen],sidebarOpen:[...v.sidebarOpen]}),before=state(owner),current=f.nav.view(),currentBefore=current?state(current):null,queries=calls.length,saveCount=saves.length;
 // Retained callback invocation is deterministic renderer-path evidence, not
 // a claim that the browser delivered an event after replacement or stop.
 retired.click();assert.equal(state(owner),before);if(current)assert.equal(state(current),currentBefore);assert.equal(calls.length,queries);assert.equal(saves.length,saveCount);
 if(boundary==='same-scope-refresh'||boundary==='scope-replacement'){positive('P1');assert.equal(saves.at(-1).scope,boundary==='scope-replacement'?'scopeB':'scopeA');}
});

for(const boundary of ['refresh','scope','reopen','invalidate','stop'])test('retired settings entries cannot open panels after '+boundary,()=>{
 const calls=[],f=fixture('workspace',()=>null,null,null,{}, {onSnippetsRequest:()=>calls.push('snippets'),onBackupRequest:()=>calls.push('backup'),onRecoveryRequest:()=>calls.push('recovery')});
 try{
 f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();
 const labels=['已保存片段','备份与导入','本地数据恢复'],retired=labels.map(label=>f.button(label));
 for(const control of retired)control.click();assert.deepEqual(calls,['snippets','backup','recovery']);calls.length=0;
 if(boundary==='refresh')f.nav.updateFrameProjection(projection());
 if(boundary==='scope')f.nav.updateFrameProjection({...projection(),scope:'scopeB'});
 if(boundary==='reopen'){f.button('关闭设置').click();f.button('工作空间设置').click();}
 if(boundary==='invalidate'||boundary==='stop')f.nav[boundary]();
 for(const control of retired)control.click();assert.deepEqual(calls,[]);
 if(boundary==='refresh'||boundary==='scope'||boundary==='reopen'){
 if(!f.button(labels[0]))f.button('工作空间设置').click();
 for(const label of labels){assert(!retired.includes(f.button(label)));f.button(label).click();}
 assert.deepEqual(calls,['snippets','backup','recovery']);
 }
 }finally{f.nav.stop();}
});
for(const label of ['工作空间设置','关闭设置'])test('retired settings toggle cannot change the current panel: '+label,()=>{
 const f=fixture();try{f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();const retired=f.button(label);f.nav.updateFrameProjection(projection());
 assert(f.button('关闭设置'));retired.click();assert(f.button('关闭设置'));
 f.button('关闭设置').click();assert.equal(f.button('关闭设置'),undefined);f.button('工作空间设置').click();assert(f.button('关闭设置'));
 }finally{f.nav.stop();}
});

for(const label of ['隐藏项目导航','当前工作集','查找已知项目与聊天','已保存片段'])test('retired sidebar toolbar cannot act on the next scope: '+label,()=>{
 let snippets=0,exits=0;const f=fixture('sidebar',()=>null,null,null,{}, {onSnippetsRequest:()=>snippets++,onExit:()=>exits++});try{
 f.nav.updateFrameProjection(projection('sidebar'));const retired=f.button(label);assert(retired);f.nav.updateFrameProjection({...projection('sidebar'),scope:'scopeB'});const fresh=f.button(label);assert.notEqual(fresh,retired);
 const before=JSON.stringify(f.nav.view()),intents=f.intents.length;retired.click();assert.equal(JSON.stringify(f.nav.view()),before);assert.equal(f.intents.length,intents);assert.equal(snippets,0);assert.equal(exits,0);assert(f.nav.roots());
 fresh.click();if(label==='隐藏项目导航')assert.equal(f.nav.view().sidebarVisible,false);if(label==='当前工作集'||label==='查找已知项目与聊天')assert.equal(f.intents.length,intents+1);if(label==='已保存片段')assert.equal(snippets,1);
 }finally{f.nav.stop();}
});
test('retired search close cannot replace a newer working-set view',()=>{
 const calls=[],f=fixture('workspace',q=>{calls.push(q);return null;});try{f.nav.updateFrameProjection(projection());f.nav.present({kind:'search-known'});const retired=f.button('关闭已知查找');assert(retired);
 f.nav.present({kind:'show-working-set'});const before=calls.length;retired.click();assert.equal(f.nav.view().worksetOpen,true);assert.equal(calls.length,before);assert(f.button('返回工作空间'));
 f.button('返回工作空间').click();assert.equal(f.nav.view().worksetOpen,false);assert.equal(calls.length,before+1);
 }finally{f.nav.stop();}
});
test('retired project pager cannot request a previous scope group',()=>{
 const calls=[],f=fixture('workspace',q=>{calls.push(q);return null;});try{f.nav.updateFrameProjection(projection());const retired=f.button('显示更多近期聊天');assert(retired);f.nav.updateFrameProjection({...projection(),scope:'scopeB'});const before=calls.length;
 retired.click();assert.equal(calls.length,before);f.button('显示更多近期聊天').click();assert.equal(calls.length,before+1);
 }finally{f.nav.stop();}
});

test('framed density preserves saved spacious preference and defaults older DTOs to compact',t=>{for(const role of ['workspace','sidebar']){const f=fixture(role);t.after(()=>f.nav.stop());f.nav.updateFrameProjection({...projection(role),compactRows:false});assert.equal(f.nav.roots()[role].n.dataset.vaiwlCompact,'false');f.nav.updateFrameProjection({...projection(role),compactRows:true});assert.equal(f.nav.roots()[role].n.dataset.vaiwlCompact,'true');f.nav.updateFrameProjection(projection(role));assert.equal(f.nav.roots()[role].n.dataset.vaiwlCompact,'true');assert.throws(()=>f.nav.updateFrameProjection({...projection(role),compactRows:'false'}),/invalid-frame-compact/);}});

test('density control waits for authoritative DTO, blocks repeat and retired clicks, and clears on scope change',async t=>{
 let resolve;const calls=[],f=fixture('workspace',()=>null,null,null,{}, {onCompactRowsRequest:value=>{calls.push(value);return new Promise(r=>resolve=r);}});t.after(()=>f.nav.stop());f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();const old=f.button('紧凑聊天');old.click();old.click();f.button('紧凑聊天').click();assert.deepEqual(calls,[false]);assert.equal(f.nav.roots().workspace.n.dataset.vaiwlCompact,'true');assert.equal(f.button('紧凑聊天').getAttribute('aria-disabled'),'true');
 f.nav.updateFrameProjection({...projection(),compactRows:false});resolve({ok:true});await Promise.resolve();await Promise.resolve();assert.equal(f.button('紧凑聊天').getAttribute('aria-pressed'),'false');old.click();assert.equal(calls.length,1);
 f.button('紧凑聊天').click();assert.deepEqual(calls,[false,true]);f.nav.updateFrameProjection({...projection(),scope:'next',compactRows:false});resolve({ok:false});await Promise.resolve();await Promise.resolve();assert.equal(f.button('紧凑聊天'),undefined);assert.equal(f.nav.roots().workspace.n.dataset.vaiwlCompact,'false');
});

test('empty known inventories do not leave large panels; a new UNKNOWN row remains reachable',()=>{
 const f=fixture(),dto=projection();dto.entries={noProject:{...page(),inventoryTotal:0},unknown:{...page(),inventoryTotal:0}};
 f.nav.updateFrameProjection(dto);assert.equal(f.pane().querySelectorAll('[data-free-list]').length,0);
 dto.entries.unknown={...page([row('still-unknown')]),inventoryTotal:1};f.nav.updateFrameProjection(dto);
 assert.deepEqual(f.pane().querySelectorAll('[data-free-list]').map(n=>n.getAttribute('data-free-list')),['unknown']);f.button('其他已知聊天').click();assert(f.pane().querySelector('[data-ref-id="still-unknown"]'));f.nav.stop();
});
test('sidebar keeps navigation ahead of persistent manual-asset tools',()=>{
 const f=fixture('sidebar',()=>null,null,null,{}, {onSnippetsRequest(){}});f.nav.updateFrameProjection(projection('sidebar'));
 const panel=f.pane().querySelector('section'),list=f.pane().querySelector('.themes'),footer=f.pane().querySelector('.sidebar-footer');
 assert(panel.children.indexOf(list)<panel.children.indexOf(footer));assert(footer.querySelectorAll('button').includes(f.button('当前工作集')));assert(footer.querySelectorAll('button').includes(f.button('已保存片段')));f.nav.stop();
});
test('approved decorative icons do not change native names or override supplied icons',()=>{
 const f=fixture(),dto=projection();dto.groups.items[0].name='硕士论文';dto.groups.items[1].name='阅读';dto.groups.items[1].icon='code';f.nav.updateFrameProjection(dto);
 assert.deepEqual(f.pane().querySelectorAll('.theme-glyph').slice(0,2).map(n=>n.dataset.icon),['research','code']);assert.equal(dto.groups.items[0].nativeName,'Original P2');f.nav.stop();
});

test('owned workspace becoming visible relayouts cards and disconnects its observer on invalidation',()=>{
 const f=fixture();let notify,observed,disconnected=false;
 f.doc.defaultView.ResizeObserver=class{constructor(fn){notify=fn;}observe(n){observed=n;}disconnect(){disconnected=true;}};
 f.nav.updateFrameProjection(projection());assert.equal(observed,f.nav.roots().workspace.n);
 const grid=f.pane().querySelector('.cards'),cards=grid.querySelectorAll('.card');
 assert.equal(cards[0].style.width,undefined); // Hidden frame had no measurable width.
 grid.clientWidth=573;notify();
 assert.equal(cards[0].style.width,'356px');assert.equal(cards[1].style.left,'0px');
 f.nav.invalidate();assert(disconnected);assert.equal(f.nav.roots(),null);notify();assert.equal(f.nav.roots(),null);f.nav.stop();
});

test('render receipt follows actual projection DOM and carries no row text',()=>{
 const receipts=[],f=fixture('workspace',()=>null,null,null,{}, {onFrameRendered:(dto,counts)=>receipts.push({dto,counts})});
 const dto=projection();f.nav.updateFrameProjection(dto);
 assert.equal(receipts.length,1);assert.equal(receipts[0].dto,dto);
 assert.deepEqual(receipts[0].counts,{cards:f.pane().querySelectorAll('[data-theme-id]').length,rows:f.pane().querySelectorAll('[data-ref-id]').length});
 assert(receipts[0].counts.rows>0);
});

test('frame receipt waits for pointer-deferred rendering rather than acknowledging the queued DTO',async()=>{
 const commits=[],f=fixture('workspace',()=>null,null,null,{}, {onFrameRendered:dto=>commits.push(dto)});
 const first=projection();f.nav.updateFrameProjection(first);
 const control=f.button('工作空间设置'),owner=f.nav.roots().workspace.n;
 f.doc.handlers.get('pointerdown')({pointerId:9,composedPath:()=>[control,owner]});
 const next=projection();f.nav.updateFrameProjection(next);assert.deepEqual(commits,[first]);
 f.doc.handlers.get('pointerup')({pointerId:9});await new Promise(r=>setTimeout(r,5));assert.equal(commits.at(-1),next);f.nav.stop();
});

test('omitted known inventory is not presented as a first empty workspace',()=>{
 for(const omitted of [0,3,null]){
  const f=fixture(),dto=projection();try{
   dto.groups=page();dto.entries={noProject:{...page(),inventoryTotal:0},unknown:{...page(),inventoryTotal:0}};
   dto.inventory={projects:0,refs:0,omittedProjects:omitted,omittedRefs:omitted};
   f.nav.updateFrameProjection(dto);const empty=f.pane().querySelector('.empty');
   assert.equal(empty.querySelector('strong').textContent,omitted===3?'当前没有可显示的已知记录':'从一次聊天开始');
   assert.equal(!!empty.querySelector('button'),omitted===3);
   assert.equal(f.pane().querySelectorAll('[data-ref-id]').length,0);
  }finally{f.nav.stop();}
 }
});

// Independent renderer counterexample; this does not identify the cause of
// the earlier intermittent MV3 settings-click disappearance.
test('source revocation restores only the settings-open intent after a fresh same-scope view',t=>{
 const calls=[],f=fixture('workspace',()=>null,null,null,{}, {onBackupRequest:()=>calls.push('backup')});t.after(()=>f.nav.stop());
 f.doc.hasFocus=()=>true;f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();
 const retiredRoot=f.nav.roots().workspace,ownerView=f.nav.view(),retiredPanel=f.pane().querySelector('[aria-label="工作空间设置"]');
 const retired=[f.button('工作空间设置'),f.button('关闭设置'),f.button('备份与导入')];retired[2].focus();assert.equal(retiredRoot.shadow.activeElement,retired[2]);assert(retiredPanel);
 f.nav.invalidate('source-revoked');assert.equal(f.nav.roots(),null);assert.equal(retiredRoot.n.isConnected,false);assert(!f.doc.body.children.includes(retiredRoot.n));
 for(const control of retired)control.click();assert.deepEqual(calls,[],'source loss must immediately retire the old controls');
 const fresh=projection();fresh.groups.items[0].name='Fresh owner P2';fresh.groups.items[0].nativeName='Fresh owner P2';f.nav.updateFrameProjection(fresh);
 assert.equal(f.nav.view(),ownerView);assert.notEqual(f.nav.roots().workspace,retiredRoot);assert(f.pane().querySelectorAll('.theme-name').some(n=>n.textContent==='Fresh owner P2'),'fresh data, not the retired projection, must render');
 assert.equal(f.button('工作空间设置').getAttribute('aria-expanded'),'true','same-scope source reproof must keep the explicitly opened settings panel');
 assert(f.button('关闭设置'));assert.notEqual(f.pane().querySelector('[aria-label="工作空间设置"]'),retiredPanel);assert.equal(f.pane().activeElement??null,null,'restoring open intent must not restore the retired focus');
 for(const control of retired)control.click();assert.deepEqual(calls,[]);assert(f.button('关闭设置'),'retired close/toggle must not alter the fresh panel');
 const backup=f.button('备份与导入');assert(!retired.includes(backup));backup.click();assert.deepEqual(calls,['backup']);
});

for(const boundary of ['different-scope','binding-invalidated','stop'])test('source-revoked settings intent cannot survive '+boundary,t=>{
 const calls=[],f=fixture('workspace',()=>null,null,null,{}, {onBackupRequest:()=>calls.push('backup')});t.after(()=>f.nav.stop());
 f.doc.hasFocus=()=>true;f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();const retired=f.button('备份与导入');retired.focus();
 f.nav.invalidate('source-revoked');assert.equal(f.nav.roots(),null);
 if(boundary==='binding-invalidated')f.nav.invalidate('binding-invalidated');if(boundary==='stop')f.nav.stop();
 const fresh=projection();if(boundary==='different-scope')fresh.scope='scopeB';f.nav.updateFrameProjection(fresh);retired.click();assert.deepEqual(calls,[]);
 if(boundary==='stop'){assert.equal(f.nav.roots(),null);assert.equal(f.nav.status().state,'STOPPED');return;}
 assert.equal(f.button('工作空间设置').getAttribute('aria-expanded'),'false');assert.equal(f.button('关闭设置'),undefined);assert.equal(f.button('备份与导入'),undefined);assert.equal(f.pane().activeElement??null,null);
 f.button('工作空间设置').click();const backup=f.button('备份与导入');assert.notEqual(backup,retired);backup.click();assert.deepEqual(calls,['backup'],'a new explicit action remains usable after a fresh view');
});

test('source-revoked settings intent expires after six seconds without restoring focus',t=>{
 let now=100;const calls=[],f=fixture('workspace',()=>null,null,null,{}, {onBackupRequest:()=>calls.push('backup')});t.after(()=>f.nav.stop());
 f.doc.defaultView.performance={now:()=>now};f.doc.hasFocus=()=>true;f.nav.updateFrameProjection(projection());f.button('工作空间设置').click();
 const retired=f.button('备份与导入');retired.focus();f.nav.invalidate('source-revoked');assert.equal(f.nav.roots(),null);
 now+=6001;const fresh=projection();fresh.groups.items[0].name='Fresh after expiry';f.nav.updateFrameProjection(fresh);
 assert(f.pane().querySelectorAll('.theme-name').some(n=>n.textContent==='Fresh after expiry'),'the fresh view must still be accepted');
 assert.equal(f.button('工作空间设置').getAttribute('aria-expanded'),'false');assert.equal(f.button('关闭设置'),undefined);assert.equal(f.button('备份与导入'),undefined);assert.equal(f.pane().activeElement??null,null);
 retired.click();assert.deepEqual(calls,[]);f.button('工作空间设置').click();f.button('备份与导入').click();assert.deepEqual(calls,['backup'],'expiry does not block a new explicit settings intent');
});

test('same-scope find restores the committed text, page, fresh hit and relative position without saving search in layout',async t=>{
 const calls=[],layouts=[];let stamp='before',shift=0;
 const f=fixture('workspace',q=>{
  calls.push(q);
  return q.search?searchReply(q.search,[{...row('hit'),displayTitle:stamp}],80):projection();
 },null,null,{}, {onViewChange:v=>layouts.push(structuredClone(v))});t.after(()=>f.nav.stop());
 const make=f.doc.createElement;
 f.doc.createElement=tag=>{
  const item=make(tag);item.getBoundingClientRect=()=>({top:item.getAttribute('data-ref-id')==='hit'?350+shift-(f.nav.roots()?.workspace?.scroller?.scrollTop??0):0,height:35});return item;
 };
 const open=()=>f.nav.present({kind:'search-known',themeId:'P1'});
 f.nav.updateFrameProjection(projection());open();await tick();
 const input=f.pane().querySelector('input');input.value='local only';input.oninput();await tick();
 f.button('显示更多查找结果').click();await tick();
 const results=f.pane().querySelector('.search-results'),hit=results.querySelector('[data-ref-id="hit"]');
 f.nav.roots().workspace.scroller.scrollTop=251;
 for(const activate of results.events.click)activate({button:0,composedPath:()=>[hit,results]});
 assert.equal(hit.getAttribute('data-search-hit'),'true');
 f.nav.enterReading();f.nav.showWorkspace();await tick();
 assert.equal(f.pane().querySelector('input'),null,'return opens the overview');
 stamp='fresh';shift=40;open();await tick();
 assert.deepEqual(calls.at(-1).search,{query:'local only',projectId:'P1',offset:24,limit:24});
 assert.equal(f.pane().querySelector('input').value,'local only');
 const restored=f.pane().querySelector('[data-search-hit]');
 assert.equal(restored.getAttribute('data-ref-id'),'hit');assert.equal(restored.querySelector('.window-title').textContent,stamp);
 assert.equal(f.nav.roots().workspace.scroller.scrollTop,291);
 assert(!JSON.stringify(layouts).includes('local only'));assert(!JSON.stringify(f.intents).includes('local only'));
});
for(const boundary of ['clear','other-project','general','scope','revoke','access'])test('find drops its volatile trail on '+boundary,async t=>{
 const calls=[],f=fixture('workspace',q=>{calls.push(q);return q.search?searchReply(q.search,[row('match')]):projection();});t.after(()=>f.nav.stop());
 const open=themeId=>f.nav.present({kind:'search-known',themeId});
 f.nav.updateFrameProjection(projection());open('P1');await tick();
 const input=f.pane().querySelector('input');input.value='temporary';input.oninput();await tick();
 if(boundary==='clear'){input.value='';input.oninput();await tick();}
 f.button('关闭已知查找').click();await tick();
 if(boundary==='general'||boundary==='other-project'){open(boundary==='general'?null:'P2');await tick();assert.equal(calls.at(-1).search.query,'');f.button('关闭已知查找').click();await tick();}
 if(boundary==='scope'){f.nav.updateFrameProjection({...projection(),scope:'elsewhere'});f.nav.updateFrameProjection(projection());}
 if(boundary==='access')f.nav.updateFrameProjection({...projection(),localAssetAccess:'confirmation-required'});
 if(boundary==='revoke'){f.nav.invalidate('source-revoked');f.nav.updateFrameProjection(projection());}
 open('P1');await tick();assert.equal(calls.at(-1).search.query,'');assert.equal(calls.at(-1).search.offset,0);
});
test('horizon follows the visible sixth row over the old route and restores its relative top',async t=>{
 const calls=[],dto=projection();
 dto.current={nativeUrl:'https://chatgpt.com/c/P1_0',refId:'P1_0',projectId:'P1'};
 const group=dto.groups.items[0];group.lists.current=page(Array.from({length:17},(_,i)=>({...row('P2_'+i),projectId:'P2',membership:'PROJECT'})),17,0,17);
 const f=fixture('workspace',()=>null,async q=>{
  calls.push(q);
  const next=structuredClone(dto);next.viewSession.H=7;next.viewSession.policyRevision=1;next.segment=5;next.navigation.hasNewer=true;
  f.nav.updateFrameProjection(next);return {ok:true};
 });t.after(()=>f.nav.stop());
 const make=f.doc.createElement;
 f.doc.createElement=tag=>{
  const item=make(tag),id=()=>item.getAttribute('data-ref-id');
  item.closest=selector=>selector==='[data-theme-id]'&&id()?.startsWith('P2_')?{getAttribute:()=> 'P2'}:null;
  item.getBoundingClientRect=()=>({top:id()==='P2_5'?(f.nav.view()?.segment===5?530:405)-(f.nav.roots()?.workspace?.scroller?.scrollTop??0):id()?-500:0,height:id()?36:0});
  return item;
 };
 f.nav.updateFrameProjection(dto);f.button('工作空间设置').click();
 f.nav.roots().workspace.scroller.scrollTop=346;
 const select=f.pane().querySelector('select');select.value='7';select.onchange();await tick();
 assert.equal(calls[0].anchorRefId,'P2_5');assert.equal(calls[0].anchorProjectId,'P2');
 assert.deepEqual(calls[0].rowWindows,[{groupId:'P2',list:'current',rowLimit:17,rowOffset:0}]);
 assert.equal(f.nav.view().segment,5);assert.equal(f.nav.roots().workspace.scroller.scrollTop,471);
});

for(const kind of ['search','workingSet'])test('four-grid entry returns to the overview after remount from '+kind,async t=>{
 const calls=[],f=fixture('workspace',q=>{
  calls.push(q);return q.search?searchReply(q.search,[row('fresh')],36):projection();
 },null,null,{},{returnToOverview:true});t.after(()=>f.nav.stop());
 f.nav.restoreFrameView({segment:0,scroll:345,sidebarScroll:0,oldOpen:['home:P1'],sidebarOpen:[],capacities:[],sidebarVisible:true});
 const dto=kind==='search'?searchReply({query:'local',projectId:'P1',offset:24,limit:24},[row('hit')],36):workReply([row('hit')],36,24,24);
 f.nav.updateFrameProjection(dto);
 assert(f.pane().querySelector('[data-ref-id="hit"]'));
 f.nav.enterReading(false);assert.equal(f.nav.workspaceEntered(),true);await tick();
 assert.equal(calls.length,1);assert(!calls[0].search&&!calls[0].workingSet);
 assert.equal(f.pane().querySelector('input'),null);assert.equal(f.nav.view().worksetOpen,false);
 assert(f.pane().querySelector('[data-ref-id="P1_old"]'));assert.equal(f.nav.roots().workspace.scroller.scrollTop,345);
 if(kind==='search'){
  f.nav.present({kind:'search-known',themeId:'P1'});await tick();
  assert.deepEqual(calls.at(-1).search,{query:'local',projectId:'P1',offset:24,limit:24});
  assert(f.pane().querySelector('[data-ref-id="fresh"]'));
 }
});

test('density change preserves a visible row instead of the route covered by the sticky workspace header',t=>{
 const f=fixture(),dto=projection(),make=f.doc.createElement;t.after(()=>f.nav.stop());
 dto.current={nativeUrl:'https://chatgpt.com/c/P1_0',refId:'P1_0',projectId:'P1'};
 dto.compactRows=true;
 f.doc.createElement=tag=>{
  const item=make(tag),set=item.setAttribute.bind(item);
  item.setAttribute=(name,value)=>{
   set(name,value);
   if(name==='class'&&value==='workspace-core'){
    const head=make('div');head.setAttribute('class','ws-header');head.getBoundingClientRect=()=>({top:0,height:66,bottom:66});item.prepend(head);
   }
  };
  item.getBoundingClientRect=()=>{
   const id=item.getAttribute('data-ref-id'),pane=f.nav.roots()?.workspace;
   if(!id)return {top:0,height:0};
   const top=id==='P1_0'?158:id==='P2_0'?(pane.n.dataset.vaiwlCompact==='false'?260:234):950;
   return {top:top-pane.scroller.scrollTop,height:36};
  };
  return item;
 };
 f.nav.updateFrameProjection(dto);f.nav.roots().workspace.scroller.scrollTop=150;
 f.nav.updateFrameProjection({...dto,compactRows:false});
 assert.equal(f.nav.roots().workspace.scroller.scrollTop,176);
 assert.equal(f.pane().querySelector('[data-ref-id="P2_0"]').getBoundingClientRect().top,84);
});
test('column reflow keeps the same visible conversation under the same top edge without changing focus',t=>{
 const f=fixture();t.after(()=>f.nav.stop());f.nav.updateFrameProjection(projection());
 const page=f.nav.roots().workspace.scroller,container=page.querySelector('.cards'),[first,second]=container.querySelectorAll('.card');
 page.getBoundingClientRect=()=>({top:0,height:200});page.scrollTop=120;
 first.getBoundingClientRect=()=>({height:120});second.getBoundingClientRect=()=>({height:180});
 const target=second.querySelector('[data-ref-id="P1_0"]');
 target.getBoundingClientRect=()=>({top:218+(parseInt(second.style.top,10)||0)-page.scrollTop,height:36});target.focus();
 for(const width of [1000,320,1000]){
  page.clientWidth=container.clientWidth=width;
  for(const fn of f.doc.winHandlers.get('resize'))fn();
  assert.equal(target.getBoundingClientRect().top,98);assert.equal(f.pane().activeElement,target);
 }
});
