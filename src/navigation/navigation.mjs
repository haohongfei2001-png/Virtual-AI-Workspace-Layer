import {sidebarSettingsStyle} from './styles.mjs';
import {validateFrameRowWindows,frameRowWindowKey} from '../host/frame-row-windows.mjs';
import {isResolvedControlNavigationPlan} from '../host/current-navigation-plan.mjs';
import {validateFrameResumeView} from '../host/frame-resume-state.mjs';
import { freeNavigationSnapshot, freeListRows, assertPreparedFreeSnapshot } from './free-view.mjs';
import { currentIndex } from './current-index.mjs';
import { knownMatches,knownProjectMatches,searchProjectMap } from './search.mjs';
import { defaultIcon, iconPaths, projectIcon, svgIcon, workspaceReturnIcon as gridIcon } from './icons.mjs';
import { project, initialView } from './projection.mjs';
import { css } from './styles.mjs';
const frameGroups=dto=>[...(dto.currentProject?[dto.currentProject]:[]),...dto.groups.items];
function node(doc,tag,attrs={},text=''){const n=doc.createElement(tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);n.textContent=text;return n;}
/** Navigation owns only its roots and reversible view masking; never renders chat/composer. */
export function createNavigation({document:doc, adapter, onExit=()=>{}, onManage=null, onViewChange=()=>{},onFrameRendered=()=>{},onSidebarLayout=()=>{},onSidebarReveal=()=>{},onSidebarRestore=()=>{},onCurrentWorkspaceEntry=()=>{},onCalibrationEntry=()=>{},surface=null,onPresentationRequest=()=>{},onDispatch=null,onNativeInteractionStart=null,onProjectionRequest=null,onHorizonRequest=null,onCompactRowsRequest=null,onWorkingSetRequest=null,onRecoveryRequest=null,onBackupRequest=null,onLocalDataRequest=null,onSnippetsRequest=null,onSnippetLocateRequest=null,onUndoTimePolicyRequest=null,returnToOverview=surface?.design==='workspace-2026'}) {
  const refined=surface?.design==='workspace-2026';
  const chromeUI=refined?surface.tools(doc,()=>{
    sidebarDirty=true;
    if(!stopped&&view&&roots&&surface.role==='sidebar')requestRender();
  }):null;
  const framed=surface!==null,nativeSidebar=surface?.role==='sidebar'&&surface.scrollOwner==='native-nav';
  const nativeScrollRestored=new WeakSet();
  let nativeManagement=new Map();
  const managedMember=(projectId,refId)=>nativeSidebar&&nativeManagement.get(projectId)?.has(refId);
  // Keep explicit choices separate from the current project's derived expansion.
  // Legacy restored open rows remain explicit; do not guess away user layout.
  const sidebarChoices=new WeakMap(),sidebarLimited=new WeakSet(),sidebarLegacy=new WeakSet(),restoredScroll=new WeakMap(),restoredSidebarScroll=new WeakMap();
  function choices(){if(!sidebarChoices.has(view))sidebarChoices.set(view,new Map([...view.sidebarOpen].map(id=>[id,true])));return sidebarChoices.get(view);}
  // A first-use default is a saved presentation choice, never an activity or
  // membership fact. Older layouts already represent an explicit open/closed state.
  function restoreInventoryChoice(target,layout){
    if(nativeSidebar){target.sidebarViewport=layout.sidebarViewport?{...layout.sidebarViewport}:undefined;nativeScrollRestored.delete(target);}
    target.inventoryChoices=new Map(layout.inventoryChoices??['home','side'].map(owner=>[owner,layout.oldOpen.includes(owner+':inventory:unknown')]));
  }
  function sidebarLayout(open=view.sidebarOpen){return {segment:view.segment,oldOpen:[...view.oldOpen],sidebarOpen:[...open],inventoryChoices:[...(view.inventoryChoices??[])],capacities:[...view.capacities],scroll:view.scroll,sidebarScroll:view.sidebarScroll??0,sidebarVisible:view.sidebarVisible,...(nativeSidebar&&view.sidebarViewport?{sidebarViewport:view.sidebarViewport}:{})};}
  function applySidebarChoices(manual){
    const open=new Set([...manual].filter(([,value])=>value).map(([id])=>id)),selected=current().selected;
    if(selected&&manual.get(selected.id)!==false&&(chromeUI?.follow()!==false||manual.has(selected.id)))open.add(selected.id);
    try{validateFrameResumeView({...sidebarLayout(open),sidebarChoices:[...manual]});}catch{sidebarLimited.add(view);return false;}
    sidebarChoices.set(view,manual);sidebarLegacy.delete(view);view.sidebarOpen=open;return true;
  }
  function chooseSidebar(id,open){const manual=new Map(choices());manual.set(id,open);return applySidebarChoices(manual);}
  function sidebarChoiceMetadata(){try{validateFrameResumeView({...sidebarLayout(),sidebarChoices:[...choices()]});return {sidebarChoices:[...choices()]};}catch{return sidebarLegacy.has(view)?{}:null;}}

  if(framed&&(!['workspace','sidebar'].includes(surface.role)||surface.root?.ownerDocument!==doc))throw Error('invalid-navigation-surface');
  const token='vaiwl-'+Math.random().toString(36).slice(2), views=new Map();let snapshot=null,view=null,groups=[],roots=null,stopped=false,mask=null,searchQuery=null,searchTheme=null,searchCapacity=24,frameSearchOffset=0,frameSearchWaiting=false,frameWorkingSetOffset=0,frameWorkingSetWaiting=false,lastSelected=null,menu=null,selectionPending=false,pendingAnchor=null,anchorFeedback=null;
  let navigationIntent=0,presentationGeneration=0,navigationFeedback=null,nativeNavigationPending=false;
  const plannedLinks=new WeakMap();
  // Capabilities arrive independently from the data. Update the existing links
  // without replacing rows, closing menus or publishing another layout snapshot.
  const planAppearance=plan=>JSON.stringify(plan?{...plan,planRevision:0,bodyProofId:null,control:null,...(plan.target?{target:{...plan.target,liveHandle:null}}:{})}:null);
  function refreshNavigationPlans(){
    if(stopped||!frameProjection||interacting()||updateTimer!==null)return false;
    const updates=[];
    for(const pane of [roots?.workspace,roots?.sidebar])for(const a of pane?.shadow.querySelectorAll('a')??[]){const prepare=plannedLinks.get(a);if(prepare){const update=prepare();if(!update)return false;updates.push(update);}}
    for(const update of updates)update();return true;
  }
  function setNativeNavigationPending(value){nativeNavigationPending=value===true;for(const pane of [roots?.workspace,roots?.sidebar])for(const control of pane?.shadow.querySelectorAll('[data-native-plan-control]')??[]){if(nativeNavigationPending)control.setAttribute('aria-disabled','true');else control.removeAttribute('aria-disabled');}}
  function clearNavigationFeedback(){navigationFeedback=null;for(const pane of [roots?.workspace,roots?.sidebar])pane?.shadow.querySelector('.navigation-feedback')?.remove();}
  function advanceNavigationIntent(preserveFeedback=false,passiveEntry=false){navigationIntent++;if(!passiveEntry)presentationGeneration++;if(preserveFeedback&&navigationFeedback&&navigationFeedback.scope===snapshot?.scope&&navigationFeedback.url===adapter.currentURL())navigationFeedback.intent=navigationIntent;else clearNavigationFeedback();return navigationIntent;}
  function renderNavigationFeedback(parent){
    if(!navigationFeedback||navigationFeedback.scope!==snapshot?.scope||navigationFeedback.intent!==navigationIntent)return;
    const notice=node(doc,'div',{class:'navigation-feedback toolbar',role:'status','aria-live':'polite'});notice.append(node(doc,'span',{},navigationFeedback.message??(navigationFeedback.state==='blocked'?'暂时无法打开，请使用原生入口继续。':'打开结果未确认，请先查看原生页面。')));
    if(navigationFeedback.href){const link=node(doc,'a',{},'保留当前内容，在新标签打开');link.href=navigationFeedback.href;link.target='_blank';link.rel='noopener noreferrer';notice.append(link);}
    if(navigationFeedback.nativeReturn){const feedback=navigationFeedback,source=frameProjection,control=node(doc,'button',{type:'button','aria-label':'返回原生页面'},'返回原生页面');control.dataset.focusKey='navigation-native-return';control.addEventListener('click',()=>{if(!stopped&&frameProjection===source&&navigationFeedback===feedback&&snapshot?.scope===feedback.scope&&adapter.currentURL()===feedback.url){enterReading(false);onPresentationRequest({kind:'show-native-page'});}});notice.append(control);}parent.append(notice);
  }
  let settingsOpen=false,settingsFocus=null,withdrawnSettings=null,timePolicyNotice=null,timePolicyNoticeTimer=null,lastTimePolicyNotice=null;
  let index=null,sidebarDirty=true,sidebarKey=null,frameProjection=null,frameRowPaging=null,frameWindowsSuspended=false,projectionRequest=0,horizonPending=null,horizonError=null,compactPending=null,compactError=null,workingSetPending=null,workingSetError=null,snippetLocatePending=null,resumeLayout=null,frameSearchPaint=null;
  // Member facts can change while typing. These rows and inventory are off
  // screen in search, but every fresh DTO still replaces their backing data.
  // Keep scope, route, selection, policy, grants and unknown fields in the key.
  const searchContext=value=>{
    const {search,groups,entries,inventory,revision,workspaceRevision,evidenceRevision,viewRevision,...context}=value;
    return JSON.stringify(context);
  };
  function confirmsOpenSearch(paint,dto){
    // Opening search locally precedes the owner's acknowledgement. The
    // initial search VIEW may still describe the workspace. Only its exact
    // next-revision acknowledgement of this search can keep the same editor.
    const previous=frameProjection.presentation,revision=previous?.revision;
    return Number.isSafeInteger(revision)&&revision>=0&&Number.isSafeInteger(revision+1)&&
      JSON.stringify(previous)===JSON.stringify({revision,intent:{kind:'show-workspace'}})&&
      JSON.stringify(dto.presentation)===JSON.stringify({revision:revision+1,intent:{kind:'search-known',themeId:searchTheme}})&&
      paint.context===searchContext({...dto,presentation:previous});
  }
  function bindFrameGroups(dto){
    groups=frameGroups(dto).map(g=>({...g,current:g.lists.current.items,old:g.lists.old.items,unknown:g.lists.unknown.items}));index=null;
  }
  // Keep the original event target alive until its click, drop, or composition
  // completes. Coalesce updates instead of extending a debounce on each change.
  const pointers=new Set(),keys=new Set(),win=doc.defaultView??globalThis;
  let composing=false,dragging=false,pendingUpdate=null,pendingRender=false,updateTimer=null,pendingPresentation=null;
  let nativeInteraction=null;
  function endNativeInteraction(expected=nativeInteraction){
    if(!expected||nativeInteraction!==expected)return;
    nativeInteraction=null;if(expected.timer!==null)win.clearTimeout(expected.timer);
    try{expected.release();}finally{finishInteraction();}
  }
  const owned=e=>e.composedPath().some(n=>n?.getAttribute?.('data-vaiwl-owned')===token);
  // A browser can run a promise callback between beforeinput and its native
  // edit. Treat this small gap as an interaction too. A cancelled insertion
  // (including maxlength) may never emit input, so release at task end.
  let searchEditTimer=null;
  function protectSearchEdit(event){
    if(!event.isTrusted||composing||searchEditTimer!==null||event.currentTarget!==frameSearchPaint?.input)return;
    searchEditTimer=win.setTimeout(endSearchEdit,0);
  }
  function endSearchEdit(){
    if(searchEditTimer===null)return;
    win.clearTimeout(searchEditTimer);searchEditTimer=null;finishInteraction();
  }
  const interacting=()=>nativeInteraction!==null||searchEditTimer!==null||pointers.size>0||keys.size>0||composing||dragging;
  const clearUpdateTimer=()=>{if(updateTimer!==null){win.clearTimeout(updateTimer);updateTimer=null;}};
  let renderRevision=0,pendingOwnedFocus=null,requestedFocus=null,hiddenLayoutFrame=null;
  function cancelHiddenLayout(){if(hiddenLayoutFrame!==null)win.cancelAnimationFrame?.(hiddenLayoutFrame);hiddenLayoutFrame=null;}
  function restoreHiddenLayout(page,ownerView){
    cancelHiddenLayout();if(!win.requestAnimationFrame)return;
    hiddenLayoutFrame=win.requestAnimationFrame(()=>{hiddenLayoutFrame=null;if(!stopped&&view===ownerView&&roots?.workspace?.scroller===page){layoutCards();resumeOwnedFocus();}});
  }
  const focusNow=()=>win.performance?.now?.()??Date.now();
  // A queued shortcut owns only its original target. A blur, native input,
  // newly focused control or replacement presentation wins immediately.
  function requestWorkspaceFocus(selector,options){
    const target=roots?.workspace?.shadow.querySelector(selector);if(!target)return;
    const request={generation:presentationGeneration};requestedFocus=request;
    queueMicrotask(()=>{
      if(requestedFocus!==request)return;
      requestedFocus=null;
      if(stopped||presentationGeneration!==request.generation||view?.mode!=='workspace'||doc.visibilityState==='hidden'||target.isConnected===false||roots?.workspace?.shadow.querySelector(selector)!==target)return;
      target.focus(options);
    });
  }
  function cancelOwnedFocus(){requestedFocus=null;const pending=pendingOwnedFocus;pendingOwnedFocus=null;if(pending?.raf!=null)win.cancelAnimationFrame?.(pending.raf);}
  function ownedFocusCurrent(p){return !!p&&!stopped&&snapshot?.scope===p.scope&&view===p.view&&view?.mode===p.mode&&view?.segment===p.segment&&presentationGeneration===p.generation&&JSON.stringify(frameProjection?.viewSession)===p.session&&searchQuery===p.query&&searchTheme===p.theme&&view?.worksetOpen===p.workset&&roots?.[surface?.role]===p.focus.root&&p.focus.root.n.isConnected===true&&doc.hasFocus?.()===true&&doc.visibilityState!=='hidden'&&focusNow()<=p.expires;}
  function resumeOwnedFocus(){
    const pending=pendingOwnedFocus;if(!pending)return;
    if(!ownedFocusCurrent(pending)||pending.focus.root.shadow.activeElement){cancelOwnedFocus();return;}
    const box=pending.focus.root.n.getBoundingClientRect();if(!(box.width>0&&box.height>0))return;
    if(applyOwnedFocus(pending.focus))cancelOwnedFocus();
  }
  function flushUpdate(){
    clearUpdateTimer();if(interacting()||stopped)return;
    const paintedBefore=renderRevision;
    const presentation=pendingPresentation;pendingPresentation=null;
    let args=pendingUpdate;pendingUpdate=null;
    // An older deferred paint must not cancel a request made by the click that
    // ended this interaction. Scope/session/segment changes still fence it.
    if(args?.[4]==='frame'&&args[7]!==projectionRequest&&args[0].scope===frameProjection?.scope&&args[0].segment===frameProjection?.segment&&JSON.stringify(args[0].viewSession)===JSON.stringify(frameProjection?.viewSession))args=null;
    const paint=pendingRender;pendingRender=false;
    if(args){const [value,now,timeZone,preparedIndex,alreadyPrepared,currentEntry,requestContext]=args;if(alreadyPrepared==='frame')applyFrameProjection(value,currentEntry,requestContext);else if(alreadyPrepared)updatePreparedFree(value,now,timeZone,preparedIndex);else update(value,now,timeZone,preparedIndex);}
    // A queued presentation predates any input/click made while it waited.
    // Passive workspace entry still cancels old native dispatches, not this UI intent.
    if(presentation&&!stopped&&snapshot?.scope===presentation.scope&&presentation.generation===presentationGeneration)present(presentation.intent);
    // Reading-only presentation changes layout without consuming a queued paint.
    // Conversely, an update or workspace presentation that rendered already owns it.
    if(paint&&renderRevision===paintedBefore)requestRender();
  }
  function requestRender(){if(stopped)return;if(interacting()||updateTimer!==null){pendingRender=true;finishInteraction();return;}render();}
  function clearTimePolicyNotice(paint=true){
    if(timePolicyNoticeTimer!==null){win.clearTimeout(timePolicyNoticeTimer);timePolicyNoticeTimer=null;}
    const existed=!!timePolicyNotice;timePolicyNotice=null;if(paint&&existed&&!stopped)requestRender();
  }
  function showTimePolicyNotice(value){
    if(stopped||!framed||surface.role!=='workspace'||!frameProjection||view?.mode!=='workspace'||typeof onUndoTimePolicyRequest!=='function')return false;
    if(!value||Object.keys(value).sort().join(',')!=='expiresAt,id'||typeof value.id!=='string'||!value.id.length||value.id.length>128||typeof value.expiresAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(value.expiresAt))return false;
    const expires=Date.parse(value.expiresAt),remaining=expires-Date.now();if(!Number.isFinite(expires)||remaining<=0||remaining>15000)return false;
    // A repeated delivery never resets its deadline or enables an already used button.
    if(lastTimePolicyNotice?.id===value.id)return timePolicyNotice?.id===value.id;
    clearTimePolicyNotice(false);lastTimePolicyNotice={id:value.id,expires};
    timePolicyNotice={id:value.id,expires,scope:frameProjection.scope,busy:false,error:false};
    timePolicyNoticeTimer=win.setTimeout(()=>{timePolicyNoticeTimer=null;clearTimePolicyNotice();},remaining);requestRender();return true;
  }
  async function undoTimePolicy(notice){
    if(stopped||timePolicyNotice!==notice||notice.busy||notice.error||Date.now()>=notice.expires||frameProjection?.scope!==notice.scope||view?.mode!=='workspace')return;
    notice.busy=true;requestRender();
    try{const result=await onUndoTimePolicyRequest({id:notice.id});if(timePolicyNotice!==notice||stopped)return;if(result?.ok!==true)throw Error('unconfirmed');clearTimePolicyNotice();}
    catch{if(timePolicyNotice===notice&&!stopped){notice.error=true;notice.busy=false;requestRender();}}
  }
  function finishInteraction(){if(!interacting()&&(pendingUpdate||pendingRender||pendingPresentation)&&updateTimer===null)updateTimer=win.setTimeout(flushUpdate,0);}
  function resetInteraction(discard=false){endNativeInteraction();endSearchEdit();pointers.clear();keys.clear();composing=false;dragging=false;if(discard){pendingUpdate=null;pendingRender=false;pendingPresentation=null;clearUpdateTimer();}else finishInteraction();}
  const interactionHandlers={
    pointerdown:e=>{cancelOwnedFocus();if(owned(e)){releaseRestoredScroll();pointers.add(e.pointerId);}},
    wheel:e=>{cancelOwnedFocus();if(owned(e))releaseRestoredScroll();},
    pointerup:e=>{pointers.delete(e.pointerId);finishInteraction();},
    pointercancel:e=>{pointers.delete(e.pointerId);if(nativeInteraction?.pointerId===e.pointerId)endNativeInteraction();finishInteraction();},
    lostpointercapture:e=>{pointers.delete(e.pointerId);finishInteraction();},
    keydown:e=>{cancelOwnedFocus();if(owned(e)){releaseRestoredScroll();if([' ','Enter'].includes(e.key))keys.add(e.key);}},
    beforeinput:cancelOwnedFocus,
    focusin:cancelOwnedFocus,
    keyup:e=>{keys.delete(e.key);finishInteraction();},
    compositionstart:e=>{cancelOwnedFocus();if(owned(e))composing=true;},
    compositionend:()=>{composing=false;finishInteraction();},
    dragstart:e=>{if(owned(e))dragging=true;},
    dragend:()=>{dragging=false;pointers.clear();finishInteraction();},
    drop:()=>{dragging=false;pointers.clear();finishInteraction();},
    visibilitychange:()=>{if(doc.visibilityState==='hidden'){cancelOwnedFocus();resetInteraction(true);}}
  };
  for(const [type,handler]of Object.entries(interactionHandlers))doc.addEventListener(type,handler,true);
  const windowBlur=()=>{cancelOwnedFocus();resetInteraction();};win.addEventListener?.('blur',windowBlur);
  let surfaceResize=null;
  const windowResize=()=>{if(!stopped&&framed){if(surface.role==='workspace')resizeWorkspace();else{applyRestoredSidebarScroll(roots?.sidebar?.shadow.querySelector('.themes'));try{onSidebarLayout();}catch{}}resumeOwnedFocus();}};win.addEventListener?.('resize',windowResize);
  const free=()=>snapshot?.viewMode==='free';
  const entryName=()=>free()?'聊天':'窗口';
  const span=()=>snapshot?.policy?.h??snapshot?.viewSession?.H??30;
  const current=()=>{
    if(!frameProjection)return index?.at(adapter.currentURL())??{};
    const route=frameProjection.current;if(!route)return {};
    const selected=groups.find(g=>g.id===route.projectId);
    const lists=[...groups.flatMap(g=>['current','old','unknown'].map(k=>frameRows(g.id,k))),frameRows(null,'noProject'),frameRows(null,'unknown')];
    const ref=lists.flatMap(p=>p?.items??[]).find(r=>r.id===route.refId)??frameProjection.currentRef??undefined;
    return {ref,selected,independent:ref&&ref.projectId===null?ref:null,inGroup:g=>g.id===route.projectId?ref:null};
  };
  let status={state:'WAITING',reason:'no-verified-snapshot'},lastNativeFocus=null;
  const trackFocus=e=>{const n=e.composedPath()[0];if((n?.tagName==='TEXTAREA'||n?.tagName==='INPUT')&&!e.composedPath().some(x=>x?.hasAttribute?.('data-vaiwl-owned')))lastNativeFocus={node:n,start:n.selectionStart,end:n.selectionEnd};};
  if(!framed)doc.addEventListener('focusin',trackFocus);
  const captureFocus=()=>{const n=doc.activeElement;if(n===lastNativeFocus?.node){lastNativeFocus.start=n.selectionStart;lastNativeFocus.end=n.selectionEnd;}};
  const restoreFocus=()=>{const f=lastNativeFocus;if(f?.node.isConnected){f.node.focus({preventScroll:true});if(typeof f.start==='number'&&f.node.setSelectionRange)f.node.setSelectionRange(f.start,f.end);}};
  // Root membership applies to every action, including menus and pagination.
  // The native return button is persistent across views; do not bind it to one view.
  function belongsToPane(pane,control){
    if(!pane?.shadow||pane.n.isConnected===false)return false;
    return control.getRootNode?control.getRootNode()===pane.shadow:[...pane.shadow.querySelectorAll('button')].includes(control);
  }
  const ownsButton=control=>!stopped&&!!snapshot&&(control===roots?.back&&control.isConnected!==false||belongsToPane(roots?.workspace,control)||belongsToPane(roots?.sidebar,control));
  const button=(label,fn,text='',cls='square',isCurrent=null)=>{const b=node(doc,'button',{type:'button','aria-label':label,title:label,class:cls},text);b.dataset.focusKey=label;b.addEventListener('click',event=>{if(!ownsButton(b)||isCurrent&&!isCurrent())return;advanceNavigationIntent();fn(event);});return b;};
  const currentProjectControl=(control,ownerView,role)=>!stopped&&view===ownerView&&belongsToPane(roots?.[role],control);
  function own(tag='div'){const n=node(doc,tag,{'data-vaiwl-owned':token});const shadow=n.attachShadow({mode:'open'});shadow.append(node(doc,'style',{},css));chromeUI?.attach(n);return {n,shadow};}
  function restoreMask(){if(!mask)return;for(const[name,prior,expected]of mask.attrs){if(mask.node.getAttribute(name)===expected){if(prior===null)mask.node.removeAttribute(name);else mask.node.setAttribute(name,prior);}}mask=null;}
  function setMask(n,enabled){if(!enabled){restoreMask();return;}if(mask?.node===n)return;restoreMask();const attrs=[['data-vaiwl-mask',n.getAttribute('data-vaiwl-mask'),token],['inert',n.getAttribute('inert'),'']];for(const[k,,v]of attrs)n.setAttribute(k,v);mask={node:n,attrs};}
  function detach(){chromeUI?.detach();frameSearchPaint=null;cancelHiddenLayout();cancelOwnedFocus();surfaceResize?.disconnect();surfaceResize=null;sidebarDirty=true;sidebarKey=null;closeMenu(false);restoreMask();if(roots){roots.sidebar?.n.remove();roots.workspace?.n.remove();roots.back?.remove();roots.maskStyle?.remove();roots=null;}}
  function layout(){
    if(stopped||!snapshot)return;
    if(framed){
      if(!surface.root.isConnected){detach();status={state:'WAITING',reason:'frame-surface-detached'};adapter.status?.(status);return;}
      if(!roots){const pane=own();pane.n.setAttribute('data-vaiwl-frame-role',surface.role);if(surface.role==='sidebar')pane.shadow.append(node(doc,'style',{},nativeSidebar?':host>section{height:auto;display:flex;flex-direction:column}.toolbar{flex:none;flex-wrap:wrap}.themes{max-height:none;overflow:visible;min-height:0;flex:none}.sidebar-footer{margin-top:0}':':host>section{height:100%;display:flex;flex-direction:column}.toolbar{flex:none;flex-wrap:wrap}.themes{max-height:none;min-height:44px;flex:1}'));pane.n.style.cssText='display:block;width:100%;height:'+(nativeSidebar?'auto':'100%')+';min-height:0';surface.root.append(pane.n);roots={sidebar:surface.role==='sidebar'?pane:null,workspace:surface.role==='workspace'?pane:null};if(typeof win.ResizeObserver==='function'){surfaceResize=new win.ResizeObserver(windowResize);surfaceResize.observe(pane.n);}render();}
      const pane=roots[surface.role];pane.n.dataset.vaiwlCompact=String(snapshot.preferences?.compactRows?.value!==false);
      if(surface.role==='workspace')layoutCards();else locateCurrent();
      status={state:'ACTIVE',mode:view.mode,scope:snapshot.scope};adapter.status?.(status);return;
    }
    const host=adapter.inspect();
    if(!host.ok){detach();status={state:'NATIVE_ONLY',reason:host.reason};adapter.status(status);return;}
    if(roots&&(!roots.sidebar.n.isConnected||roots.host.history!==host.history||roots.host.header!==host.header)){detach();}
    if(!roots){
      const side=own(),workspace=own(),back=button('返回工作区',()=>showWorkspace());back.addEventListener('pointerdown',captureFocus);back.innerHTML=gridIcon;back.setAttribute('data-vaiwl-owned',token);back.setAttribute('data-vaiwl-return','');back.style.cssText='width:34px;height:34px;flex:none;display:inline-grid;place-items:center;border:0;border-radius:9px;background:transparent;color:inherit;cursor:pointer';
      (host.navigationSlot??host.history).before(side.n);doc.body.append(workspace.n);host.header.insertBefore(back,host.header.firstChild);
      workspace.n.style.cssText='position:fixed;z-index:10;display:none';
      const maskStyle=node(doc,'style',{'data-vaiwl-owned':token},`[data-vaiwl-mask="${token}"]{visibility:hidden!important}`);doc.head.append(maskStyle);
      roots={sidebar:side,workspace,back,maskStyle,host};render();
    }
    roots.sidebar.n.dataset.vaiwlCompact=String(snapshot.preferences?.compactRows?.value!==false);roots.workspace.n.dataset.vaiwlCompact=String(snapshot.preferences?.compactRows?.value!==false);
    const suspended=adapter.hasNativeLayer();
    const show=view.mode==='workspace'&&!suspended;
    const r=host.reading.getBoundingClientRect();
    const style=`position:fixed;z-index:10;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;display:${show?'block':'none'}`;
    const wasVisible=roots.workspace.n.style.display==='block';
    if(roots.workspace.n.style.cssText!==style)roots.workspace.n.style.cssText=style;
    if(show&&!wasVisible&&roots.workspace.scroller)roots.workspace.scroller.scrollTop=view.scroll;
    roots.sidebar.n.style.visibility=suspended?'hidden':'';if(!suspended)locateCurrent();
    roots.back.hidden=view.mode==='workspace'||suspended;
    // The original conversation tree remains attached; only this reversible view mask changes.
    setMask(host.reading,show);
    if(show)layoutCards();
    status={state:suspended?'NATIVE_LAYER':'ACTIVE',mode:view.mode,scope:snapshot.scope};adapter.status(status);
  }
  function locateCurrent(){
    const list=roots?.sidebar?.shadow.querySelector('.themes');
    if(!selectionPending||!list?.clientHeight||roots.sidebar.n.style.visibility==='hidden')return;
    if(nativeSidebar){if(!nativeScrollRestored.has(view)){nativeScrollRestored.add(view);onSidebarRestore(view.sidebarViewport?.scroll??null);selectionPending=false;return;}const link=list.querySelector('[aria-current="page"]');if(link){onSidebarReveal(link.getBoundingClientRect());selectionPending=false;}return;}
    // The first restored paint keeps the saved position, not automatic current-row centering.
    if(restoredSidebarScroll.has(view)){applyRestoredSidebarScroll(list);selectionPending=false;return;}
    const link=list.querySelector('[aria-current="page"]');if(!link)return;
    const box=link.getBoundingClientRect(),nav=list.getBoundingClientRect();
    if(box.top<nav.top||box.bottom>nav.bottom)list.scrollTop+=box.top-nav.top-(nav.height-box.height)/2;
    view.sidebarScroll=list.scrollTop;selectionPending=false;
  }
  // Keep DOM/keyboard order from the repository; expanding one card grows its
  // own column only. Native layout and nodes are untouched.
  function layoutCards(){
    const container=roots?.workspace?.scroller?.querySelector('.cards'),cards=container?[...container.querySelectorAll(':scope > .card')]:[];
    if(!cards.length||container.clientWidth<100){finishWorkspaceLayout(roots?.workspace?.scroller);return;}
    const scroller=roots.workspace.scroller,scroll=scroller.scrollTop;
    const available=scroller.clientWidth||container.clientWidth;
    const gap=!refined||available>1100?18:available>720?16:14;
    const count=refined?(available>=1004?3:available>=652?2:1):Math.max(1,Math.min(3,Math.floor((container.clientWidth+gap)/346)));
    const columns=Math.min(cards.length,count),gutters=gap*(columns-1);
    const limit=refined?[0,580,920,1256][columns]:columns*356+gutters;
    const extent=refined?container.getBoundingClientRect().width:container.clientWidth;
    const width=(Math.min(extent||container.clientWidth,limit)-gutters)/columns;
    if(refined){
      const inventory=container.parentNode?.querySelector('.free-inventory');
      if(inventory)inventory.style.maxWidth=limit+'px';
    }
    for(const card of cards){card.style.position='absolute';card.style.width=width+'px';}
    const heights=cards.map(card=>card.getBoundingClientRect().height),tops=Array(columns).fill(0);
    cards.forEach((card,i)=>{const column=i%columns;card.style.left=column*(width+gap)+'px';card.style.top=tops[column]+'px';tops[column]+=heights[i]+gap;});
    container.style.position='relative';container.style.display='block';container.style.height=(Math.max(...tops)-(refined?gap:0))+'px';scroller.scrollTop=scroll;finishWorkspaceLayout(scroller);
  }
  function emitView(){const metadata=framed&&view?sidebarChoiceMetadata():{};if(metadata===null){const notify=!sidebarLimited.has(view);sidebarLimited.add(view);if(notify)render();return;}if(view&&snapshot)onViewChange({segment:view.segment,oldOpen:[...view.oldOpen],sidebarOpen:[...view.sidebarOpen],...metadata,inventoryChoices:[...(view.inventoryChoices??[])],capacities:[...view.capacities],scroll:view.scroll,sidebarScroll:view.sidebarScroll??0,sidebarVisible:view.sidebarVisible,...(nativeSidebar&&view.sidebarViewport?{sidebarViewport:view.sidebarViewport}:{}),...(free()&&snapshot.viewSession?{freeSession:snapshot.viewSession}:{})},snapshot.scope,...(framed?[{role:surface.role}]:[]));}
  // Main-list return layout must not be overwritten by a short search/workset.
  // Special scrolling is bounded to one transient presentation per scoped view.
  const workspacePages=new WeakMap(),specialScroll=new WeakMap();
  // One ephemeral search per live workspace. Never put its text, hit or
  // offset in emitView(), the owner's resume layout or a presentation intent.
  let searchTrail=null;
  const searchKey=()=>JSON.stringify(['search',searchQuery,searchTheme,frameSearchOffset]);
  function startSearchTrail(){
    searchTrail={scope:frameProjection.scope,theme:searchTheme,query:searchQuery,offset:frameSearchOffset,
      key:searchKey(),scroll:0,hit:null,restore:false};
  }
  function forgetSearch(){
    searchTrail=null;
    if(view&&specialScroll.get(view)?.key?.startsWith('["search",'))specialScroll.delete(view);
  }
  const hitPosition=(item,page)=>item.getBoundingClientRect().top-page.getBoundingClientRect().top+page.scrollTop;
  function markSearchHit(results,item){
    const prior=results.querySelector('[data-search-hit]');
    if(prior){
      prior.removeAttribute('data-search-hit');
      if(prior.getAttribute('aria-current')==='true')prior.removeAttribute('aria-current');
    }
    item.setAttribute('data-search-hit','true');
    if(!item.hasAttribute('aria-current'))item.setAttribute('aria-current','true');
  }
  function rememberSearchHit(event,page,results){
    if(stopped||frameSearchWaiting||roots?.workspace?.scroller!==page||!searchTrail||
       searchTrail.key!==workspacePages.get(page)?.specialKey||event.button!==0||
       event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    for(const item of event.composedPath()){
      if(item===results)break;
      for(const name of ['data-ref-id','data-project-id','data-snippet-id']){
        const id=item.getAttribute?.(name);if(!id)continue;
        // Retain just a typed identity. A subsequent VIEW must authorize
        // and supply the row anew before it can be marked again.
        searchTrail.hit={name,id,position:hitPosition(item,page)};markSearchHit(results,item);
        rememberWorkspaceScroll(page);return;
      }
    }
  }
  function restoreSearchResults(page,results){
    if(!searchTrail||searchTrail.key!==searchKey())return;
    const {hit,key,scroll,restore}=searchTrail;
    if(hit){
      const row=[...results.querySelectorAll('['+hit.name+']')].find(n=>n.getAttribute(hit.name)===hit.id);
      if(row)markSearchHit(results,row);
      else searchTrail.hit=null;
    }
    if(!restore)return;
    searchTrail.restore=false;
    specialScroll.set(view,{key,scroll,pending:true,applied:null,align:!!searchTrail.hit});
    // The fast editor path already has an attached page. A full replacement
    // uses finishWorkspaceLayout after the new page enters the shadow root.
    if(page.isConnected)applyRestoredScroll(page);
  }
  // Flow hiding keeps a rect entry while its frame has zero width/height.
  // That is still browser clamping, not a real scroll position or user choice.
  const workspaceBoxAbsent=page=>page?.getClientRects?.().length===0||page?.clientWidth===0||page?.clientHeight===0;
  // A restored document can initially have a taller frame, then settle after
  // native layout arrives. Its browser-clamped scroll is not a new user choice.
  function applyRestoredScroll(page){
    const state=page&&workspacePages.get(page);if(!view||state?.view!==view)return;
    const special=state.specialKey!==null,held=special?specialScroll.get(view):restoredScroll.get(view);
    if(!held||special&&(held.key!==state.specialKey||!held.pending))return;
    if(special&&held.align&&searchTrail?.hit&&!workspaceBoxAbsent(page)){
      const item=page.querySelector('[data-search-hit]');
      if(item){
        const position=hitPosition(item,page),delta=position-searchTrail.hit.position;
        if(Number.isFinite(delta)){held.scroll=searchTrail.scroll=Math.max(0,held.scroll+delta);searchTrail.hit.position=position;}
      }
      held.align=false;
    }
    page.scrollTop=special?held.scroll:held.target;held.applied=page.scrollTop;
  }
  // A route can be older than the page the user has scrolled to. Measure
  // only owned rows, only on a layout transition, never while scrolling.
  function workspaceInset(core,pageTop){
    const bottom=core.querySelector('.ws-header')?.getBoundingClientRect().bottom;
    return Number.isFinite(bottom)?Math.max(0,bottom-pageTop):0;
  }
  function workspaceAnchor(){
    const page=roots?.workspace?.scroller,core=page?.querySelector('.workspace-core');
    if(!frameProjection||view.mode!=='workspace'||!core||workspaceBoxAbsent(page)||frameWindowsSuspended)return null;
    const bounds=page.getBoundingClientRect(),route=frameProjection.current,focused=roots.workspace.shadow.activeElement;
    // Before the first measured layout only an actually loaded row is usable.
    if(!Number.isFinite(bounds.top))return {refId:current().ref?.id??null};
    const inset=workspaceInset(core,bounds.top);
    let best=null,rank=Infinity;
    const consider=(item,refId,projectId)=>{
      const rect=item.getBoundingClientRect(),top=rect.top-bounds.top;
      if(!(rect.height>0&&top<page.clientHeight&&top+rect.height>inset))return;
      const active=item===focused||item.contains?.(focused);
      const selected=refId?refId===route?.refId:!route?.refId&&projectId===route?.projectId;
      const clipped=top<inset||top+rect.height>page.clientHeight;
      const score=active?-2:selected?-1:Math.abs(top-inset)+(clipped?page.clientHeight:0)+(refId?0:page.clientHeight);
      if(score<rank){rank=score;best={refId,projectId,top};}
    };
    for(const item of core.querySelectorAll('[data-ref-id]')){
      if(item.closest?.('.current-slot'))continue;
      consider(item,item.getAttribute('data-ref-id'),item.closest?.('[data-theme-id]')?.getAttribute('data-theme-id')??null);
    }
    for(const card of core.querySelectorAll('[data-theme-id]')){
      consider(card.querySelector('.theme-name')??card,null,card.getAttribute('data-theme-id'));
    }
    return best;
  }
  function restoreWorkspaceAnchor(anchor){
    if(!anchor||!Number.isFinite(anchor.top)||view.mode!=='workspace')return;
    const page=roots?.workspace?.scroller,core=page?.querySelector('.workspace-core');
    if(!core||workspaceBoxAbsent(page)||frameWindowsSuspended)return;
    const byId=(name,id)=>id&&[...core.querySelectorAll('['+name+']')].find(item=>item.getAttribute(name)===id);
    const found=byId('data-ref-id',anchor.refId),row=found?.closest?.('.current-slot')?null:found,card=!row&&byId('data-theme-id',anchor.projectId);
    const item=row||card?.querySelector?.('.theme-name')||card;if(!item)return;
    const rect=item.getBoundingClientRect();if(!(rect.height>0))return;
    const pageTop=page.getBoundingClientRect().top,inset=workspaceInset(core,pageTop);
    const target=Math.min(Math.max(inset,anchor.top),Math.max(inset,page.clientHeight-rect.height));
    const delta=rect.top-pageTop-target;
    if(!Number.isFinite(delta)||Math.abs(delta)<0.5)return;
    restoredScroll.delete(view);page.scrollTop+=delta;view.scroll=page.scrollTop;
  }
  function resizeWorkspace(){
    const page=roots?.workspace?.scroller,state=page&&workspacePages.get(page);
    const anchor=state?.width>0&&state.width!==page.clientWidth?workspaceAnchor():null;
    layoutCards();restoreWorkspaceAnchor(anchor);
  }
  function finishWorkspaceLayout(page){
    applyRestoredScroll(page);const state=page&&workspacePages.get(page);
    if(state)state.width=page.clientWidth;
    if(state?.layoutPending&&!workspaceBoxAbsent(page)){state.layoutPending=false;page.style.visibility='';}
  }
  function releaseRestoredScroll(){
    if(!nativeSidebar&&view&&restoredSidebarScroll.has(view)){
      const list=roots?.sidebar?.shadow.querySelector('.themes');
      // Clicking the disclosure is not a scroll choice in its hidden list.
      // Keep the durable target until expansion creates a real scrollbox.
      if(list&&!list.hidden&&list.clientHeight>0){view.sidebarScroll=list.scrollTop;restoredSidebarScroll.delete(view);}
    }
    if(!view)return;
    const page=roots?.workspace?.scroller;if(workspaceBoxAbsent(page))return;
    const state=page&&workspacePages.get(page);
    if(state&&state.specialKey!==null){
      const held=specialScroll.get(view);
      if(held?.key===state.specialKey&&held.pending){held.scroll=page.scrollTop;held.pending=false;}
      return;
    }
    if(!restoredScroll.has(view))return;
    if(page&&workspacePages.get(page)?.specialKey===null)view.scroll=page.scrollTop;
    restoredScroll.delete(view);
  }
  function rememberWorkspaceScroll(page){
    // An owner-hidden frame has no scrollbox. Its zero is browser clamping,
    // not a new user position, even if presentation arrived before visibility.
    if(workspaceBoxAbsent(page))return;
    const state=workspacePages.get(page);if(state&&state.view!==view)return;
    const held=view&&restoredScroll.get(view);
    if(held&&state?.specialKey===null){const clamped=Math.min(held.target,Math.max(0,page.scrollHeight-page.clientHeight));if(page.scrollTop===held.applied||page.scrollTop===clamped)return;restoredScroll.delete(view);}
    if(state&&state.specialKey!==null){
      const special=specialScroll.get(view);
      if(special?.key===state.specialKey&&special.pending){const clamped=Math.min(special.scroll,Math.max(0,page.scrollHeight-page.clientHeight));if(page.scrollTop===special.applied||page.scrollTop===clamped)return;}
      specialScroll.set(view,{key:state.specialKey,scroll:page.scrollTop});
      if(!frameSearchWaiting&&searchTrail?.key===state.specialKey)searchTrail.scroll=page.scrollTop;
    }
    // A returning main page still contains the short special DTO until its
    // owner VIEW arrives. Browser clamping here is not a user scroll choice.
    else if(view&&!(frameProjection&&frameWindowsSuspended))view.scroll=page.scrollTop;
  }
  function applyRestoredSidebarScroll(list){
    if(nativeSidebar)return;
    const held=view&&restoredSidebarScroll.get(view);if(!held||!list)return;
    list.scrollTop=held.target;held.applied=list.scrollTop;
  }
  function rememberSidebarScroll(list){
    if(nativeSidebar)return;
    // Folding or temporarily hiding the owned frame removes its scrollbox.
    // The browser's clamped zero is not a user choice and must never overwrite
    // the position saved for expanding/returning to the continuous sidebar.
    if(!view||!list||list.hidden||list.clientHeight===0)return;
    const held=restoredSidebarScroll.get(view);
    // A newly supplied layout has not painted yet; the previous DOM still
    // belongs to the old layout and cannot replace that restoration target.
    if(held?.applied===null)return;
    if(held){const clamped=Math.min(held.target,Math.max(0,list.scrollHeight-list.clientHeight));if(list.scrollTop===held.applied||list.scrollTop===clamped)return;restoredSidebarScroll.delete(view);}
    view.sidebarScroll=list.scrollTop;
  }
  // A click, surface switch or pagehide may precede the browser's next scroll
  // event. Use ordinary scroll guards, including hidden and transient lists.
  function remember(checkpoint=false){
    const scroll=view?.scroll,sidebarScroll=view?.sidebarScroll;
    rememberSidebarScroll(roots?.sidebar?.shadow.querySelector('.themes'));
    if(view?.mode==='workspace'&&roots?.workspace?.scroller&&roots.workspace.n.style.display!=='none')rememberWorkspaceScroll(roots.workspace.scroller);
    if(checkpoint&&frameProjection&&!pendingUpdate&&view&&(scroll!==view.scroll||sidebarScroll!==view.sidebarScroll))emitView();
  }
  function captureFrameScroll(){
    if(!stopped&&frameProjection&&!pendingUpdate&&view&&roots&&!nativeSidebar)remember(true);
  }
  function calibrationEntry(){if(!free()||!roots)return;const objectIds=view.segment===0?['inventory']:[...new Set([...(roots.workspace?.shadow.querySelectorAll('[data-ref-id]')??[])].map(n=>n.dataset.refId))].slice(0,64);onCalibrationEntry({kind:view.segment===0?'foreground':'history',objectIds:objectIds.length?objectIds:['inventory']});}
  function showWorkspace(notify=true){if(!view)return;advanceNavigationIntent(true);if(!framed)captureFocus();remember();const resetFrame=frameProjection&&(view.worksetOpen||searchQuery!==null||frameWindowsSuspended);view.mode='workspace';view.worksetOpen=false;searchQuery=null;searchTheme=null;if(resetFrame){projectionRequest++;requestFrame();}render();layout();requestWorkspaceFocus('.workspace',{preventScroll:true});if(view.segment===0)onCurrentWorkspaceEntry();calibrationEntry();if(framed&&notify)onPresentationRequest({kind:'show-workspace'});}
  function enterReading(notify=true){if(!view)return;chromeUI?.reset();advanceNavigationIntent();remember(true);clearTimePolicyNotice();view.mode='reading';if(!framed){searchQuery=null;searchTheme=null;}layout();if(framed&&notify)onPresentationRequest({kind:'enter-reading'});}
  function openRef(ref,event){if(ref.available===false){event.preventDefault();return;}if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;remember();if(ref.anchor)pendingAnchor={scope:snapshot.scope,ref,anchor:ref.anchor};clearTimePolicyNotice();view.mode='reading';searchQuery=null;searchTheme=null;layout();const same=adapter.isCurrent(ref.nativeUrl);adapter.openNative(ref.nativeUrl,event);if(same){restoreFocus();locateAnchor();}}
  function explainUnavailable(control,message,{label=false}={}){
    const source=frameProjection,scope=snapshot?.scope;control.setAttribute('aria-disabled','true');control.setAttribute('aria-description',[control.getAttribute('aria-description'),message].filter(Boolean).join(' '));
    if(control.tagName.toLowerCase()==='a'){control.setAttribute('role','button');control.tabIndex=0;control.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();control.click();}});}
    // Capability resolution is independent from the data projection. Keep a
    // temporary action limitation accessible without repeating transport state
    // after every real title; activation still gives the explicit explanation.
    if(label&&!control.getAttribute('title'))control.setAttribute('title',message);
    control.addEventListener('click',event=>{event.preventDefault();if(stopped||frameProjection!==source||snapshot?.scope!==scope)return;
      const intent=advanceNavigationIntent();navigationFeedback={scope,url:adapter.currentURL(),intent,message,nativeReturn:true,href:null};sidebarDirty=true;requestRender();
    });
  }
  // Frame plans are supplied synchronously before activation. Never fetch a plan in a click handler.
  function bindPlannedLink(a,ref,entity='conversation',projectCreate=false){
    const ownerView=view;
    let issued;try{issued=structuredClone(entity==='project'?adapter.projectNavigationPlan?.(ref):adapter.navigationPlan?.(ref));}catch{}
    let plan,safeHref,resolvedOK,delegation,valid,notice=null,keyboardBound=false;
    function keyboardActivate(event){if((!valid||!safeHref)&&(event.key==='Enter'||event.key===' ')){event.preventDefault();a.click();}}
    const baseAttributes=new Map(['href','target','rel','role','tabindex','aria-disabled','aria-description','title','data-native-plan-control','data-navigation-reason'].map(name=>[name,a.getAttribute(name)]));
    const unavailableMessage=ref.anchor?'该片段暂不能直接定位，请返回原生页面使用搜索。':(entity==='project'?'当前无法确认项目入口，请返回原生页面继续。':'当前无法确认聊天入口，请返回原生页面继续。');
    const applyPlan=(next,initial=false)=>{
      const repaint=initial||planAppearance(next?.plan)!==planAppearance(plan);
      issued=next;plan=next?.plan;
      safeHref=plan?.target?.kind==='resolved'?adapter.nativeHref?.(plan.target.navigationURL):null;
      resolvedOK=plan?.target?.kind==='resolved'&&plan.target.entity===entity&&plan.target.nativeId===ref.id&&safeHref;
      delegation=['native-control','same-target'].includes(plan?.mode)&&typeof onDispatch==='function'&&['targetKey','uiGrantId','mountId'].every(key=>typeof issued?.[key]==='string'&&issued[key])&&Number.isSafeInteger(plan.planRevision);
      valid=ref.available!==false&&!ref.anchor&&((plan?.mode==='href'&&resolvedOK&&['same-tab','new-tab-preserve-current'].includes(plan.disposition))||(delegation&&(resolvedOK||plan.target?.kind==='live-control')));
      if(projectCreate)valid=valid&&typeof ref.nativeUrl==='string'&&!!ref.nativeUrl&&(isResolvedControlNavigationPlan(plan)||plan?.mode==='href'&&plan.disposition==='new-tab-preserve-current')&&plan.target?.kind==='resolved'&&plan.target.navigationURL===ref.nativeUrl&&typeof safeHref==='string'&&safeHref===ref.nativeUrl;
      const keyboard=!valid||!safeHref;if(keyboard!==keyboardBound){a[keyboard?'addEventListener':'removeEventListener']('keydown',keyboardActivate);keyboardBound=keyboard;}
      if(!repaint)return;
      // Keep the focused anchor focusable throughout a capability transition:
      // install its href before removing button tabindex, or vice versa.
      if(valid&&safeHref)a.href=safeHref;else a.tabIndex=0;
      if(!initial)for(const [name,value]of baseAttributes){if(name==='tabindex'||name==='href'&&valid&&safeHref)continue;if(value===null)a.removeAttribute(name);else a.setAttribute(name,value);}
      notice?.remove();notice=null;
      if(projectCreate)a.setAttribute('aria-label',(valid?'打开项目以新建聊天 ':'在项目中新建聊天 ')+ref.name);
      if(!valid){
        a.dataset.navigationReason=projectCreate?'native-create-plan-unavailable':ref.anchor?'snippet-frame-controller-unavailable':'native-plan-unavailable';
        a.setAttribute('aria-disabled','true');a.setAttribute('role','button');a.tabIndex=0;
        a.setAttribute('aria-description',[baseAttributes.get('aria-description'),unavailableMessage].filter(Boolean).join(' '));
        if(!a.getAttribute('title'))a.setAttribute('title',unavailableMessage);return;
      }
      if(plan.mode==='href'&&plan.disposition==='new-tab-preserve-current'){
        const description='保留当前页面，在新标签打开';notice=node(doc,'span',{class:'new-tab-notice','aria-hidden':'true'});
        notice.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M14 3h7v7M21 3 10 14M10 3H3v18h18v-7"/></svg>';
        if(!a.getAttribute('class')?.split(/\s+/).includes('square'))a.append(notice);a.setAttribute('aria-description',description);a.setAttribute('title',[a.getAttribute('title'),description].filter(Boolean).join(' · '));
      }
      if(delegation){a.setAttribute('data-native-plan-control','');if(nativeNavigationPending)a.setAttribute('aria-disabled','true');}
      if(safeHref){a.href=safeHref;a.target=plan.mode==='href'&&plan.disposition==='same-tab'?'_top':'_blank';a.rel='noopener noreferrer';if(!initial){const value=baseAttributes.get('tabindex');if(value===null)a.removeAttribute('tabindex');else a.setAttribute('tabindex',value);}}
      else{a.setAttribute('role','button');a.tabIndex=0;}
    };
    applyPlan(issued,true);
    plannedLinks.set(a,()=>{
      let next;try{next=structuredClone(entity==='project'?adapter.projectNavigationPlan?.(ref):adapter.navigationPlan?.(ref));}catch{return null;}
      return ()=>applyPlan(next);
    });
    const currentLink=()=>!stopped&&!!snapshot&&view===ownerView&&a.isConnected!==false&&[roots?.workspace,roots?.sidebar].some(pane=>[...(pane?.shadow.querySelectorAll('a')??[])].includes(a));
    if(typeof onNativeInteractionStart==='function')a.addEventListener('pointerdown',event=>{
      if(!valid||!delegation||nativeInteraction||nativeNavigationPending||!currentLink()||event.isTrusted!==true||event.isPrimary!==true||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      const release=onNativeInteractionStart();if(typeof release==='function'){
        const held={control:a,pointerId:event.pointerId,release,timer:null};nativeInteraction=held;
        // pointerup and implicit lost-capture may precede click by a task.
        // Keep the same fixed ceiling as the client, including no-click gestures.
        held.timer=win.setTimeout(()=>endNativeInteraction(held),1000);
      }
    });
    a.addEventListener('click',event=>{try{
      // Detached callbacks must not dispatch or cancel a newer navigation intent.
      if(!currentLink()){event.preventDefault();return;}
      if(!valid){event.preventDefault();const intent=advanceNavigationIntent();navigationFeedback={scope:snapshot.scope,url:adapter.currentURL(),intent,message:unavailableMessage,nativeReturn:true,href:null};sidebarDirty=true;requestRender();return;}
      // A pending native RPC blocks only delegation, not the browser's
      // verified-href modifier behavior. Retired plans were rejected above.
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0){if(!resolvedOK)event.preventDefault();return;}
      if(delegation&&nativeNavigationPending){event.preventDefault();return;}
      const dispatchIntent=advanceNavigationIntent(),dispatchProjection=frameProjection,dispatchScope=snapshot?.scope,dispatchURL=adapter.currentURL(),dispatchMode=plan.mode,dispatchHref=safeHref;
      if(plan.mode==='href')return; // Browser default only; no duplicate RPC or fallback.
      event.preventDefault();
      const dto={actionId:'ui_'+win.crypto.randomUUID().replaceAll('-',''),uiGrantId:issued.uiGrantId,mountId:issued.mountId,planRevision:plan.planRevision,targetKey:issued.targetKey};
      const showResult=result=>{if(stopped||navigationIntent!==dispatchIntent||snapshot?.scope!==dispatchScope||frameProjection!==dispatchProjection||adapter.currentURL()!==dispatchURL)return;
        if(dispatchMode==='same-target'&&result?.state==='already-current'||dispatchMode==='native-control'&&result?.state==='dispatched'){enterReading(false);return;}
        navigationFeedback={scope:dispatchScope,url:dispatchURL,intent:dispatchIntent,state:result?.state==='blocked'?'blocked':'unconfirmed',href:dispatchHref??null};sidebarDirty=true;requestRender();
      };
      try{Promise.resolve(onDispatch(dto)).then(showResult,()=>showResult({state:'unconfirmed'}));}catch{showResult({state:'unconfirmed'});} // Only an explicit later link click navigates; never retry here.
    }finally{if(nativeInteraction?.control===a)endNativeInteraction();}});
  }
  function projectTitle(group){
    const link=node(doc,'a',{class:'project-title','aria-label':'打开项目 '+group.name,title:group.name});
    link.dataset.focusKey='project-title:'+group.id;
    link.append(themeGlyph(group),node(doc,'span',{class:'theme-name'},group.name));
    appendFreshness(link,group);bindPlannedLink(link,{...group,displayTitle:group.name},'project');
    return link;
  }
  function projectCreateEntry(group){
    const a=node(doc,'a',{class:'square project-create','aria-label':'打开项目以新建聊天 '+group.name,title:'打开原生项目后，继续使用原生控件新建聊天'},'+');if(refined)a.innerHTML=projectIcon('plus');bindPlannedLink(a,{...group,displayTitle:group.name},'project',true);a.dataset.focusKey='project-create:'+group.id;return a;
  }
  const backIcon='<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4m7-7-7 7 7 7"/></svg>';
  const windowGlyph=node(doc,'span',{class:'window-glyph','aria-hidden':'true'});windowGlyph.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M4 5h16v12H9l-5 4z"/></svg>';
  function appendFreshness(parent,value){if(value.freshness==='last-known'||value.membershipFreshness==='last-known'){parent.setAttribute('data-freshness','last-known');parent.setAttribute('aria-description','此前已知的信息，将随正常使用更新。');parent.setAttribute('title',[(parent.getAttribute('title')??''),'此前已知的信息，将随正常使用更新。'].filter(Boolean).join(' — '));}}
  function row(ref,context=''){const a=node(doc,'a',{class:'row','data-ref-id':ref.id,title:ref.displayTitle});const text=node(doc,'span',{class:'window-title'},ref.displayTitle??ref.nativeTitle);if(!refined||!context.startsWith('home:')&&!context.startsWith('side:'))a.append(windowGlyph.cloneNode(true));a.append(text);appendFreshness(a,ref);a.dataset.focusKey='ref:'+context+':'+ref.id;if(frameProjection?frameProjection.current?.refId===ref.id:(index?.matches(ref.nativeUrl,adapter.currentURL())??adapter.isCurrent(ref.nativeUrl)))a.setAttribute('aria-current','page');if(ref.available===false)a.setAttribute('aria-disabled','true');if(framed)bindPlannedLink(a,ref);else{const href=adapter.nativeHref?.(ref.nativeUrl);if(href)a.setAttribute('href',href);else a.setAttribute('aria-disabled','true');a.addEventListener('click',e=>{if(!href){e.preventDefault();return;}openRef(ref,e);});}return workingSetRow(a,ref,context);}
  function projectSearchRow(project){
    const title=project.nativeName??'名称暂不可用',a=node(doc,'a',{class:'row','data-project-id':project.id,title});
    a.dataset.focusKey='project:search:'+project.id;a.append(themeGlyph((refined&&groups.find(g=>g.id===project.id&&g.nativeUrl===project.nativeUrl))||{name:title}),node(doc,'span',{class:'window-title'},title),node(doc,'small',{},'项目'));appendFreshness(a,project);
    if(framed)bindPlannedLink(a,project,'project');
    else{const href=project.available!==false?adapter.nativeHref?.(project.nativeUrl):null;if(href){a.href=href;a.addEventListener('click',e=>openRef(project,e));}else explainUnavailable(a,'当前无法确认项目入口，请返回原生页面继续。');}
    return a;
  }
  // One listener set per workspace page. A touch gesture may end a full
  // browser task before its synthesized click, even after the menu closes.
  const gesturePages=new WeakSet();
  function installRowGestures(page){
    if(!page||gesturePages.has(page))return;
    gesturePages.add(page);
    let press=null,spent=null;
    const show=p=>{
      if(!p||p!==press||p.shown||!p.link.isConnected||p.trigger.disabled)return;
      if(menu?.trigger!==p.trigger)p.trigger.click();
      p.shown=menu?.trigger===p.trigger;
    };
    const finish=cancel=>{
      const p=press;if(!p)return;
      press=null;win.clearTimeout(p.timer);p.off.abort();
      if(cancel||p.shown)spent=p;
      if(cancel&&p.shown&&menu?.trigger===p.trigger)closeMenu(false);
      if((cancel||p.shown)&&nativeInteraction?.control===p.link)endNativeInteraction();
    };
    const move=e=>{if(press?.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)finish(true);};
    page.addEventListener('pointerdown',e=>{
      finish(true);spent=null;
      if(e.pointerType!=='touch'||!e.isPrimary||e.button!==0)return;
      const link=e.target.closest?.('.working-set-inline>.row'),trigger=link?.parentNode.querySelector('.working-set-add');
      if(!trigger||trigger.disabled||workingSetPending)return;
      const p=press={link,trigger,id:e.pointerId,x:e.clientX,y:e.clientY,shown:false,off:new AbortController()};
      const cancel=()=>finish(true),opts={capture:true,signal:p.off.signal};
      for(const type of ['blur','pagehide','resize'])win.addEventListener(type,cancel,{signal:p.off.signal});
      doc.addEventListener('visibilitychange',cancel,opts);
      page.addEventListener('scroll',e=>{if(!menu?.n.contains(e.target))cancel();},opts);
      p.timer=win.setTimeout(()=>show(p),460);
    },true);
    page.addEventListener('pointermove',move,true);
    for(const type of ['lostpointercapture','pointercancel'])page.addEventListener(type,e=>{if(press?.id===e.pointerId)finish(true);},true);
    page.addEventListener('pointerup',e=>{
      if(press?.id!==e.pointerId)return;
      move(e);if(press?.shown&&e.cancelable)e.preventDefault();finish(false);
    },true);
    page.addEventListener('contextmenu',e=>{
      if(press?.link.contains(e.target)){e.preventDefault();show(press);}
      else if(spent?.link.contains(e.target)&&e.pointerType==='touch')e.preventDefault();
    },true);
    page.addEventListener('click',e=>{
      if(!spent||!(e.pointerType==='touch'&&e.pointerId===spent.id||e.detail>0&&spent.link.contains(e.target)))return;
      e.preventDefault();e.stopImmediatePropagation();
      // Chrome can move focus to the link on pointer release, immediately
      // before sending the compatibility click. Keep Escape on the open menu.
      if(spent.shown&&menu?.trigger===spent.trigger)menu.n.querySelector('[role="menuitem"]')?.focus({preventScroll:true});
      spent=null;
    },true);
  }

  function fitCardMenu(popup){
    const box=popup.parentElement.getBoundingClientRect(),header=roots.workspace.scroller.querySelector('.ws-header');
    const above=box.top-(header?.getBoundingClientRect().bottom??0)-8,below=win.innerHeight-box.bottom-8;
    if(below<popup.offsetHeight&&above>below){popup.style.top='auto';popup.style.bottom='100%';}
    else popup.style.top='100%';
    popup.style.maxHeight=Math.max(40,above,below)+'px';
  }
  function rowWithActions(link,ref,context,saved,ownerScope){
    const title=ref.displayTitle??ref.nativeTitle??'已保存的聊天';
    const wrap=node(doc,'div',{class:'working-set-row '+(saved?'working-set-saved':'working-set-inline'),role:'group','aria-label':title});
    wrap.append(link);
    const actionButton=(action,label,icon=null)=>{
      const b=button(label,()=>{
        if(b.disabled||workingSetPending||frameProjection?.scope!==ownerScope)return;
        if(!saved)closeMenu();void requestWorkingSet(action,ref.id);
      },label,icon?'square':'');
      if(icon)graphic(b,icon);
      b.setAttribute('data-working-set-action',action);b.setAttribute('data-working-set-ref',ref.id);
      b.dataset.focusKey='workset:'+context+':'+action+':'+ref.id;
      b.disabled=!!workingSetPending;return b;
    };
    if(saved){
      if(frameProjection.workingSet?.offset!==0||frameProjection.workingSet.items[0]?.id!==ref.id){
        const top=actionButton('move-top','移到顶部','up');
        top.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14M6 14l6-6 6 6M12 8v12"/></svg>';
        wrap.append(top,actionButton('move-up','在工作集中前移','up'));
      }
      wrap.append(actionButton('remove','从工作集移除','close'));return wrap;
    }
    const trigger=button('聊天操作 '+title,()=>{
      if(trigger.disabled||workingSetPending||frameProjection?.scope!==ownerScope)return;
      if(menu?.trigger===trigger){closeMenu();return;}
      closeMenu(false);
      const popup=node(doc,'div',{class:'menu row-menu',role:'menu','aria-label':'聊天操作 '+title});
      const text=link.querySelector('.window-title');
      if(text&&text.scrollWidth>text.clientWidth+1)popup.append(node(doc,'div',{class:'menu-title'},title));
      const included=ref.inWorkingSet===true||frameProjection.workingSet?.items?.some(item=>item.id===ref.id);
      const action=included?actionButton('remove','从工作集移除'):actionButton('add','加入工作集');
      action.setAttribute('role','menuitem');popup.append(action);
      popup.addEventListener('keydown',e=>{
        if(e.isComposing)return;
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeMenu();}
        else if(e.key==='Tab'){closeMenu();if(e.shiftKey)e.preventDefault();}
        else if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();action.focus();}
      });
      const outside=e=>{if(!e.composedPath().includes(popup)&&!e.composedPath().includes(trigger))closeMenu(false);};
      menu={n:popup,trigger,outside};trigger.setAttribute('aria-expanded','true');wrap.append(popup);
      doc.addEventListener('pointerdown',outside,true);
      fitCardMenu(popup);
      action.focus({preventScroll:true});
    },'','square working-set-add');
    trigger.dataset.focusKey='workset:'+context+':menu:'+ref.id;if(workingSetPending)trigger.setAttribute('aria-disabled','true');
    trigger.innerHTML=projectIcon('more');trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');
    wrap.append(trigger);installRowGestures(roots.workspace?.scroller);return wrap;
  }
  function workingSetRow(link,ref,context){
    if(!frameProjection||surface.role!=='workspace'||typeof onWorkingSetRequest!=='function')return link;
    const ownerScope=frameProjection.scope;
    const saved=context==='workset';if(!saved&&(ref.available===false||typeof ref.nativeUrl!=='string'||!ref.nativeUrl))return link;
    if(refined)return rowWithActions(link,ref,context,saved,ownerScope);
    const wrap=node(doc,'div',{class:'working-set-row'+(saved?'':' working-set-inline'),role:'group','aria-label':ref.displayTitle??ref.nativeTitle??'已保存的聊天',style:'display:flex;align-items:center;flex-wrap:wrap;gap:4px'});link.style.flex='1 1 140px';link.style.minWidth='0';wrap.append(link);
    for(const action of saved?['remove','move-up']:['add']){
      const label=action==='add'?'加入工作集':action==='remove'?'从工作集移除':'在工作集中前移';
      const control=button(label,()=>{if(control.disabled||frameProjection?.scope!==ownerScope||![...(roots?.workspace?.scroller?.querySelectorAll('[data-working-set-action]')??[])].includes(control))return;void requestWorkingSet(action,ref.id);},label,'more');if(!saved){control.className='square working-set-add';control.innerHTML=svgIcon('collection');}control.setAttribute('data-working-set-action',action);control.setAttribute('data-working-set-ref',ref.id);control.dataset.focusKey='workset:'+context+':'+action+':'+ref.id;
      const first=action==='move-up'&&frameProjection.workingSet?.offset===0&&frameProjection.workingSet.items[0]?.id===ref.id;control.disabled=!!workingSetPending||first;wrap.append(control);
    }return wrap;
  }
  function openProjectSet(group){
    if(!frameProjection||!chromeUI||workingSetPending)return;
    const rows=['current','old','unknown'].flatMap(key=>frameRows(group.id,key)?.items??[]);
    chromeUI.openProjectSet(group,rows,(changes,revision)=>requestWorkingSet('batch',changes,revision));
  }
  // A write may resolve inside Enter/keyup. Replacing the page merely to
  // toggle busy state would also discard the next menu and its focused row.
  // A changed projection still owns membership, order and accessibility.
  function paintWorkingSetBusy(){
    const pane=roots?.workspace?.scroller;
    if(!pane)return;
    for(const button of pane.querySelectorAll('.working-set-add')){
      if(workingSetPending)button.setAttribute('aria-disabled','true');
      else button.removeAttribute('aria-disabled');
    }
    for(const button of pane.querySelectorAll('[data-working-set-action]'))button.disabled=!!workingSetPending;
  }
  async function requestWorkingSet(action,refId,revision=null){
    if(revision!==null&&frameProjection?.workspaceRevision!==revision){chromeUI?.notice('工作集已更新，请重新选择');return;}
    if(!frameProjection||surface.role!=='workspace'||typeof onWorkingSetRequest!=='function'||workingSetPending||stopped)return;
    const attempt={scope:frameProjection.scope,offset:frameWorkingSetOffset};
    const repaint=!refined||workingSetError!==null||view.worksetOpen&&attempt.offset!==0;
    workingSetPending=attempt;workingSetError=null;if(view.worksetOpen)frameWorkingSetOffset=0;
    if(repaint)requestRender();else paintWorkingSetBusy();
    try{
      const result=await onWorkingSetRequest(action==='batch'?{action,changes:refId}:{action,refId});
      if(workingSetPending!==attempt||stopped||frameProjection?.scope!==attempt.scope)return;
      if(result?.ok!==true)throw Error('working-set-unavailable');
      if(action==='remove'||action==='add'){
        chromeUI?.notice(action==='remove'?'已移出工作集':'已加入工作集',()=>requestWorkingSet('undo',refId,result.workspaceRevision));
      }else if(action==='undo'||action==='batch')chromeUI?.notice(action==='undo'?'已撤销':'工作集已更新');
    }
    catch{if(workingSetPending===attempt&&!stopped&&frameProjection?.scope===attempt.scope){workingSetError='工作集更新失败，请重试。';if(view.worksetOpen&&frameProjection.workingSet?.offset===attempt.offset)frameWorkingSetOffset=attempt.offset;}}
    finally{
      if(workingSetPending===attempt){
        workingSetPending=null;
        if(!stopped&&frameProjection?.scope===attempt.scope){
          if(repaint||workingSetError)requestRender();else paintWorkingSetBusy();
        }
      }
    }
  }
  const chevron='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
  const symbols={search:'M20 20l-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',up:'M6 15l6-6 6 6',down:'M6 9l6 6 6-6',more:'M5 12h.01 M12 12h.01 M19 12h.01',minus:'M5 12h14',plus:'M5 12h14 M12 5v14',close:'m6 6 12 12 M18 6 6 18'};
  function graphic(b,kind){if(kind==='more'){b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>';return b;}b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[kind]+'"/></svg>';return b;}
  const windowPrefix='frame-row:';
  function rememberedWindows(pageOffset){
    // The owner keeps the current sidebar theme outside ordinary Project pages.
    // Keep that theme's window too; only descriptors cross pages, never cached
    // rows. Collapsed lists are still excluded by visibleWindows below.
    const pinnedId=surface.role==='sidebar'?current().selected?.id:null;
    const values=[];for(const [key,rowLimit]of view?.capacities??[]){if(!key.startsWith(windowPrefix))continue;try{const [groupId,list,rowOffset,paged,groupOffset]=JSON.parse(key.slice(windowPrefix.length));if(groupId!==null&&groupOffset!==pageOffset&&groupId!==pinnedId)continue;values.push(...validateFrameRowWindows([{groupId,list,rowOffset,rowLimit,...(paged?{paged:true}:{})}]));}catch{}}
    return values;
  }
  function reopenFrameWindow(groupId,list){
    const saved=rememberedWindows(frameProjection.groups.offset).find(w=>w.groupId===groupId&&w.list===list);
    requestFrame({groupId,list,rowOffset:saved?.rowOffset??0,rowLimit:saved?.rowLimit??5});
  }
  function visibleWindows(partial){
    if(partial.search||partial.workingSet||partial.segment!==undefined&&partial.segment!==view.segment)return [];
    const primary=partial.list?frameRowWindowKey({groupId:partial.groupId??null,list:partial.list}):null,ids=new Set(frameGroups(frameProjection).map(g=>g.id));
    const pageOffset=partial.offset??frameProjection.groups.offset,pageChanged=pageOffset!==frameProjection.groups.offset;
    return rememberedWindows(pageOffset).flatMap(w=>{
      if(frameRowWindowKey(w)===primary)return w.paged?[{...w,rowOffset:partial.rowOffset??0,rowLimit:partial.rowLimit??5}]:[];
      if(w.groupId===null)return [w];
      if(!pageChanged&&!ids.has(w.groupId)||surface.role==='sidebar'&&!view.sidebarOpen.has(w.groupId))return [];
      return w.list!=='old'||view.oldOpen.has((surface.role==='sidebar'?'side:':'home:')+w.groupId)?[w]:[];
    }).slice(0,74);
  }
  function rememberWindowPages(dto){
    if(dto.search||dto.workingSet||frameWindowsSuspended)return;
    const pages=new Map();for(const g of frameGroups(dto))for(const [list,page]of Object.entries(g.lists))pages.set(frameRowWindowKey({groupId:g.id,list}),{groupId:g.id,list,page});
    for(const [list,page]of Object.entries(dto.entries))pages.set(frameRowWindowKey({groupId:null,list}),{groupId:null,list,page});
    if(dto.selection)pages.set(frameRowWindowKey(dto.selection),{...dto.selection,page:dto.selection});
    for(const {groupId,list,page}of pages.values()){
      const identity=frameRowWindowKey({groupId,list});
      // A closed list's default preview is not a new user capacity choice.
      // Keep only the bounded window descriptor; reopening reads fresh rows.
      const selected=dto.selection&&frameRowWindowKey(dto.selection)===identity;
      const folded=groupId!==null&&(surface.role==='sidebar'&&!view.sidebarOpen.has(groupId)||list==='old'&&!view.oldOpen.has((surface.role==='sidebar'?'side:':'home:')+groupId));
      if(folded&&!selected)continue;
      for(const key of [...view.capacities.keys()])if(key.startsWith(windowPrefix)){try{const [g,l]=JSON.parse(key.slice(windowPrefix.length));if(frameRowWindowKey({groupId:g,list:l})===identity)view.capacities.delete(key);}catch{view.capacities.delete(key);}}
      const paged=page.paged===true||frameRowPaging?.key===rowPagingKey(dto,groupId,list)&&page.limit>=frameRowPaging.limit;
      if(page.limit>5||page.offset>0||paged)view.capacities.set(windowPrefix+JSON.stringify([groupId,list,page.offset,paged?1:0,dto.groups.offset]),page.limit);
    }
    // Presentation descriptors share the existing resume cap, never retained rows.
    while(view.capacities.size>256)view.capacities.delete(view.capacities.keys().next().value);
  }
  function requestFrame(partial={},safeCurrentEntry=false,resetScroll=false,trigger=null){
    if(!frameProjection||typeof onProjectionRequest!=='function')return;
    const scope=frameProjection.scope,run=++projectionRequest;
    const rowWindows=visibleWindows(partial);
    const query={role:surface.role,segment:view.segment,offset:frameProjection.groups.offset,limit:frameProjection.groups.limit,...(rowWindows.length?{rowWindows}:{}),...partial};
    const requestContext={scope,run,session:JSON.stringify(frameProjection.viewSession),segment:frameProjection.segment,query,resetScroll};
    try{Promise.resolve(onProjectionRequest(query,trigger)).then(dto=>{if(dto&&run===projectionRequest&&!stopped&&frameProjection?.scope===scope&&dto.scope===scope){applyFrameProjection(dto,safeCurrentEntry?{scope,run}:null,requestContext);if(Object.hasOwn(partial,'segment'))calibrationEntry();}}).catch(()=>{});}catch{}
  }
  async function requestCompactRows(){
    if(stopped||compactPending||!frameProjection||surface.role!=='workspace'||typeof onCompactRowsRequest!=='function')return;
    const attempt={scope:frameProjection.scope};compactPending=attempt;compactError=null;const value=frameProjection.compactRows===false;requestRender();
    try{const result=await onCompactRowsRequest(value);if(compactPending!==attempt||stopped||frameProjection?.scope!==attempt.scope)return;if(result?.ok!==true)throw Error('unconfirmed');}
    catch{if(compactPending===attempt&&!stopped&&frameProjection?.scope===attempt.scope)compactError='显示设置更新未确认，请重新查看当前设置。';}
    finally{if(compactPending===attempt){compactPending=null;if(!stopped&&frameProjection?.scope===attempt.scope)requestRender();}}
  }
  async function requestHorizon(value){
    const H=value==='auto'?'auto':Number(value);if(!frameProjection||surface.role!=='workspace'||typeof onHorizonRequest!=='function'||horizonPending||H!=='auto'&&![7,14,30,60,90].includes(H))return;
    const anchor=workspaceAnchor(),attempt={scope:frameProjection.scope,anchor};horizonPending=attempt;horizonError=null;
    const windows=anchor?visibleWindows({}):[];
    const args={H,segment:view.segment,anchorRefId:anchor?.refId??null,...(anchor?.projectId?{anchorProjectId:anchor.projectId}:{}),...(windows.length?{rowWindows:windows}:{})};requestRender();
    try{const result=await onHorizonRequest(args);if(horizonPending!==attempt||stopped||frameProjection?.scope!==attempt.scope)return;if(result?.reason==='horizon-refresh-unavailable'){horizonError='时间范围已保存，当前页面尚未确认更新。';return;}if(result?.ok!==true)throw Error('horizon-unavailable');}
    catch{if(horizonPending===attempt&&!stopped&&frameProjection?.scope===attempt.scope)horizonError='时间范围更新失败，请重试。';}
    finally{if(horizonPending===attempt){horizonPending=null;if(!stopped&&frameProjection?.scope===attempt.scope)requestRender();}}
  }
  function appendCurrentContext(parent){
    const ref=current().ref;if(!ref||Array.from(parent.querySelectorAll('[data-ref-id]')).some(n=>n.getAttribute('data-ref-id')===ref.id))return;
    const section=node(doc,'section',{class:'current-context','aria-label':'当前聊天','data-current-membership':ref.membership});
    section.append(node(doc,'h2',{},'当前聊天'),row(ref,'current-context'));parent.append(section);
  }
  // Retain the same focusable paging controls while rows are being replaced.
  // aria-disabled plus the handler guard prevents repeat requests without the
  // browser dropping keyboard focus as it does for a disabled/removed button.
  function frameListPager(parent,kind,found,waiting=false){
    if(!found)return;
    const search=kind==='search',label=search?'查找结果':'工作集'+entryName();
    const add=(previous)=>{const control=button((previous?'返回前页':'显示更多')+label,()=>{
      if(waiting||(search?frameSearchWaiting:frameWorkingSetWaiting))return;
      const offset=previous?Math.max(0,found.offset-found.limit):found.offset+found.limit;
      if(search)requestFrameSearch(offset);else requestFrameWorkingSet(offset);render();
    },previous?'上一页':'显示更多','more');if(waiting)control.setAttribute('aria-disabled','true');parent.append(control);};
    if(found.hasMore)add(false);if(found.offset>0)add(true);
  }
  function requestFrameSearch(offset=0,trigger=null){
    frameSearchOffset=offset;frameSearchWaiting=true;
    if(!searchQuery.trim())forgetSearch();
    else if(searchTrail?.key!==searchKey()){forgetSearch();startSearchTrail();}
    requestFrame({search:{query:searchQuery,projectId:searchTheme,offset,limit:24}},false,false,trigger);
  }
  function closeFrameSearch(){remember();searchQuery=null;searchTheme=null;frameSearchWaiting=false;projectionRequest++;render();requestFrame();onPresentationRequest({kind:'show-workspace'});}
  function requestFrameWorkingSet(offset=0){frameWorkingSetOffset=offset;frameWorkingSetWaiting=true;requestFrame({workingSet:{offset,limit:24}});}
  function closeFrameWorkingSet(){remember();view.worksetOpen=false;frameWorkingSetWaiting=false;projectionRequest++;render();requestFrame();onPresentationRequest({kind:'show-workspace'});}
  function frameRows(groupId,list){const selected=frameProjection.selection;if(selected&&selected.groupId===groupId&&selected.list===list)return selected;return groupId===null?frameProjection.entries[list]:frameGroups(frameProjection).find(g=>g.id===groupId)?.lists[list];}
  // A successful byte-limited response establishes only a presentation cap.
  // Keep one context-bound cap in RAM; it conveys no inventory or authority.
  function rowPagingKey(dto,groupId,list){return JSON.stringify([dto.scope,dto.viewSession,dto.segment,groupId,list]);}
  function frameIsPaged(page,groupId,list){return page.paged===true||page.limit>=Math.min(200,frameRowPaging?.key===rowPagingKey(frameProjection,groupId,list)?frameRowPaging.limit:200);}
  function moreFrame(page,groupId,list){const paged=frameIsPaged(page,groupId,list);requestFrame({...(groupId===null?{}:{groupId}),list,rowOffset:paged?page.offset+page.items.length:page.offset,rowLimit:paged?page.limit:Math.min(200,page.limit+12)});}

  function moreLabel(page,groupId,kind){
    if(frameIsPaged(page,groupId,kind))return '下一页';
    if(!refined)return '显示更多';
    const next=Math.min(12,200-page.limit,page.total-page.offset-page.items.length);
    return Number.isSafeInteger(next)&&next>0?'再显示 '+next+' 条':kind==='current'?'更多近期聊天':'更多聊天';
  }
  // Tie the continuation to the actual focused pager. When a delayed result
  // arrives after focus has moved elsewhere it must not steal focus back.
  const loadIntents=new WeakMap();
  function trackMore(control,page,groupId,kind,key){
    loadIntents.set(control,{scope:frameProjection.scope,groupId,kind,key,seen:new Set(page.items.map(ref=>ref.id))});
  }
  function loadedRowFocus(control){
    const intent=loadIntents.get(control);
    if(intent&&intent.scope===frameProjection?.scope){
      const page=frameRows(intent.groupId,intent.kind);
      if(page&&!page.hasMore){
        const first=page.items.find(ref=>!intent.seen.has(ref.id)&&!(surface.role==='sidebar'&&intent.groupId&&managedMember(intent.groupId,ref.id)));
        if(first)return 'ref:'+intent.key+':'+first.id;
      }
    }
    return control.dataset.focusKey;
  }
  // Read the currently painted positions (including a partly reversed
  // animation), then animate only displaced cards in the same column.
  const shifts=new WeakMap(),reveals=new WeakMap();
  function measureDisclosure(toggle,side){
    const root=side?roots.sidebar:roots.workspace;
    const key=toggle.dataset.focusKey,box=toggle.getBoundingClientRect();
    if(!Number.isFinite(box.top))return null;
    remember();
    const motion=!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const card=toggle.closest?.('.card'),positions=new Map();
    if(motion&&card)for(const child of card.parentNode.children){
      if(child.style.left!==card.style.left||child.offsetTop<=card.offsetTop)continue;
      positions.set(child.getAttribute('data-theme-id'),child.getBoundingClientRect().top);
    }
    const caret=toggle.querySelector('svg');
    const rotation=motion&&caret?win.getComputedStyle(caret).transform:null;
    const oldHeight=card?.offsetHeight??0;
    // Read animated positions first, then remove the obsolete clip BEFORE
    // the card shrinks. A stale inset can occlude the disclosure itself.
    if(card){
      reveals.get(card)?.cancel();
      for(const child of card.parentNode.children){
        if(positions.has(child.getAttribute('data-theme-id')))shifts.get(child)?.cancel();
      }
    }
    return ()=>{
      const fresh=toggle.isConnected?toggle:[...root.shadow.querySelectorAll('.old')].find(n=>n.dataset.focusKey===key);
      if(!fresh)return;
      const scroller=side?root.shadow.querySelector('.themes'):root.scroller;
      if(scroller&&!(side&&nativeSidebar)){
        const change=fresh.getBoundingClientRect().top-box.top;
        if(Math.abs(change)>.5){scroller.scrollTop+=change;remember();}
      }
      if(!motion)return;
      const nextCard=fresh.closest('.card'),step=Math.abs((nextCard?.offsetHeight??0)-oldHeight);
      const easing='cubic-bezier(.2,.76,.24,1)';
      let duration=175;
      if(nextCard&&positions.size){
        const shifted=[];
        for(const child of nextCard.parentNode.children){
          const before=positions.get(child.getAttribute('data-theme-id'));if(before===undefined)continue;
          const after=child.getBoundingClientRect().top;
          if(Math.min(before,after)>=win.innerHeight)continue;
          const dy=before-after;
          if(Math.abs(dy)>.5)shifted.push([child,dy]);
        }
        if(shifted.length&&step>0)duration*=Math.min(1,Math.abs(shifted[0][1])/step);
        for(const [child,dy] of shifted)shifts.set(child,child.animate?.([{transform:'translateY('+dy+'px)'},{transform:'none'}],{duration,easing}));
      }
      if(nextCard&&nextCard.offsetHeight>oldHeight){
        reveals.set(nextCard,nextCard.animate?.([{clipPath:'inset(0 0 '+step+'px 0 round 18px)'},{clipPath:'inset(0 round 18px)'}],{duration,easing}));
      }
      const icon=fresh.querySelector('svg');
      if(icon&&rotation){
        reveals.get(icon)?.cancel();
        reveals.set(icon,icon.animate?.([{transform:rotation},{transform:win.getComputedStyle(icon).transform}],{duration,easing}));
      }
      const body=fresh.nextElementSibling;
      if(body){
        reveals.get(body)?.cancel();
        if(!body.hidden)reveals.set(body,body.animate?.([{opacity:.2},{opacity:1}],{duration,easing}));
      }
    };
  }
  function frameMembers(group,parent,side){
    const key=(side?'side:':'home:')+group.id;
    // The owner's total describes known members, independently of the current
    // page, time projection, collapsed old rows or native-management deduping.
    const emptyPage=page=>page?.total===0&&page.offset===0&&page.items.length===0&&!page.hasMore;
    if(!side&&group.memberCount===0&&['current','old','unknown'].every(kind=>emptyPage(group.lists[kind])&&emptyPage(frameRows(group.id,kind)))&&!(frameProjection.current?.projectId===group.id&&frameProjection.current.refId)){
      parent.append(node(doc,'p',{class:'members-empty'},'尚未发现可显示的成员'));
    }
    // Native names are presentation, never focus identity: two projects may
    // have the same name, and each list can expose the same paging action.
    const focusKey=(kind,action)=>JSON.stringify(['free-member',frameProjection.scope,side?'sidebar':'workspace',group.id,kind,action]);
    for(const kind of ['current','old','unknown']){
      const page=frameRows(group.id,kind);if(!page||page.total===0)continue;let list=parent;
      const appendRows=()=>{
        for(const ref of page.items)if(!side||!managedMember(group.id,ref.id))list.append(row(ref,key));
        if(page.hasMore){const more=button(kind==='old'?'显示更多旧'+entryName()+' '+group.name:kind==='unknown'?'显示更多已知'+entryName():'显示更多近期'+entryName(),()=>{if(refined)trackMore(more,page,group.id,kind,key);moreFrame(page,group.id,kind);},moreLabel(page,group.id,kind),'more');more.dataset.focusKey=focusKey(kind,'more');list.append(more);}
        if(page.offset>0){const previous=button('返回前页 '+group.name,()=>requestFrame({groupId:group.id,list:kind,rowOffset:Math.max(0,page.offset-page.limit),rowLimit:page.limit}),'上一页','more');previous.dataset.focusKey=focusKey(kind,'previous');list.append(previous);}
      };
      if(kind==='old'){
        const ownerView=view,open=view.oldOpen.has(key);
        const label=refined?'更早的聊天 '+group.name:'展开旧'+entryName()+' '+group.name;
        const toggle=button(label,()=>{
          const paint=refined?measureDisclosure(toggle,side):null;
          view.oldOpen.has(key)?view.oldOpen.delete(key):view.oldOpen.add(key);
          // Repaint only this member list. If the current context would
          // enter or leave the card, let the page reconcile its extra row.
          if(refined&&!side&&!page.items.some(r=>r.id===frameProjection.current?.refId)){
            closeMenu(false);
            const expanded=view.oldOpen.has(key);
            toggle.setAttribute('aria-expanded',String(expanded));list.hidden=!expanded;
            if(expanded)appendRows();else list.replaceChildren();
            layoutCards();emitView();
          }else render();
          paint?.();
          if(view.oldOpen.has(key))reopenFrameWindow(group.id,'old');
        },'','square old',()=>currentProjectControl(toggle,ownerView,side?'sidebar':'workspace'));
        toggle.dataset.focusKey=focusKey(kind,'toggle');toggle.setAttribute('aria-expanded',String(open));
        if(refined){
          toggle.innerHTML=projectIcon('down');toggle.append(node(doc,'span',{},'更早的聊天'));
          toggle.setAttribute('aria-controls',token+'-old-'+encodeURIComponent(key));
          if(!open&&page.items.some(ref=>ref.id===frameProjection.current?.refId)){
            toggle.setAttribute('data-contains-current','true');toggle.setAttribute('aria-description','包含当前聊天');
          }
        }else toggle.innerHTML=chevron;
        parent.append(toggle);
        if(!open&&!refined)continue;
        list=node(doc,'div',{class:'old-list'});
        if(refined){list.id=toggle.getAttribute('aria-controls');list.hidden=!open;}
        parent.append(list);if(!open)continue;
      }
      if(kind==='unknown'){const undated=node(doc,'div',{class:'undated-members','aria-label':'活动时间未确定的'+entryName(),title:'项目归属已知，活动时间尚未确定。'});list.append(undated);list=undated;}
      appendRows();
    }
  }
  function members(group,parent,side=false){
    if(frameProjection){frameMembers(group,parent,side);const active=side&&current().ref;if(active&&frameProjection.current?.projectId===group.id&&!Array.from(parent.querySelectorAll('[data-ref-id]')).some(n=>n.getAttribute('data-ref-id')===active.id)){const context=node(doc,'div',{class:'current-context','aria-label':'正在查看'});context.append(row(active,(side?'side:':'home:')+group.id));if(!managedMember(group.id,active.id))parent.append(context);}return;}
    const key=(side?'side:':'home:')+group.id,cap=view.capacities.get(key)??5;
    for(const r of group.current.slice(0,cap))parent.append(row(r,key));
    if(cap<group.current.length){const more=button('显示更多近期'+entryName(),()=>{remember();view.capacities.set(key,cap+12);render();},'显示更多','more');more.dataset.focusKey='more:'+key;parent.append(more);}
    if(group.old.length){
      const b=button('展开旧'+entryName()+' '+group.name,()=>{remember();view.oldOpen.has(key)?view.oldOpen.delete(key):view.oldOpen.add(key);render();},'','square old');b.innerHTML=chevron;b.setAttribute('aria-expanded',String(view.oldOpen.has(key)));b.dataset.focusKey='old:'+key;b.setAttribute('aria-controls',token+'-'+key.replace(':','-')+'-old');parent.append(b);
      if(view.oldOpen.has(key)){const list=node(doc,'div',{class:'old-list',id:b.getAttribute('aria-controls')}),oldCap=view.capacities.get('old:'+key)??12;
        for(const r of group.old.slice(0,oldCap))list.append(row(r,key));
        if(oldCap<group.old.length)list.append(button('显示更多旧'+entryName()+' '+group.name,()=>{remember();view.capacities.set('old:'+key,oldCap+12);render();},'显示更多','more'));parent.append(list);
      }else parent.append(node(doc,'div',{class:'old-list',hidden:'',id:b.getAttribute('aria-controls')}));
    }
    if(free()&&group.unknown.length){const keyUnknown='unknown:'+key,limit=view.capacities.get(keyUnknown)??5;for(const r of group.unknown.slice(0,limit))parent.append(row(r,keyUnknown));if(group.unknown.length>limit)parent.append(button('显示更多已知'+entryName(),()=>{view.capacities.set(keyUnknown,limit+12);render();},'显示更多','more'));}
    if(side){const active=current().inGroup?.(group);if(active&&!parent.querySelector('[data-ref-id="'+active.id+'"]')){const context=node(doc,'div',{class:'current-context'});context.append(row(active,key));parent.append(context);}}
  }
  function appendFreeList(parent,kind,segment,side=false){
    const rows=frameProjection?null:freeListRows(snapshot,kind,segment),page=frameProjection?frameRows(null,kind):null;
    const total=page?.total??rows.length,inventoryTotal=frameProjection?frameProjection.entries[kind].inventoryTotal:total;
    if(!total&&!inventoryTotal)return;
    const standaloneCurrent=side&&frameProjection&&!current().selected?current().ref:null;
    if(standaloneCurrent&&total===1&&inventoryTotal===1&&page?.items[0]?.id===standaloneCurrent.id)return;
    const key=(side?'side:':'home:')+'inventory:'+kind,label=refined?(kind==='noProject'?'未加入项目':'归属待确认'):(kind==='noProject'?'无项目聊天':'其他已知聊天');
    // UNKNOWN remains a separate fact. The disclosure is presentation, never
    // membership approval; the same references remain in known search.
    const compact=kind==='unknown',owner=side?'side':'home';
    view.inventoryChoices??=new Map();
    if(compact&&!view.inventoryChoices.has(owner)&&segment===0){
      const projectCount=frameProjection?frameProjection.groups.total:groups.filter(g=>g.segment===0||g.segment===null).length;
      const initial=view.oldOpen.has(key)||(!side&&projectCount<=1);
      view.inventoryChoices.set(owner,initial);if(initial)view.oldOpen.add(key);
    }
    const open=!compact||(view.inventoryChoices.get(owner)??view.oldOpen.has(key));
    const list=node(doc,'section',{class:'free-list'+(!total?' empty-inventory':''),'data-free-list':kind,'aria-label':label});
    if(compact){
      const heading=node(doc,'h2'),ownerView=view;
      const toggle=button(label,()=>{remember();view.inventoryChoices.set(owner,!open);open?view.oldOpen.delete(key):view.oldOpen.add(key);render();},'','inventory-toggle',()=>view===ownerView&&!stopped);
      toggle.innerHTML=chevron;toggle.append(node(doc,'span',{},label));toggle.dataset.focusKey='inventory:'+key;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-controls',token+'-'+key.replaceAll(':','-'));heading.append(toggle);list.append(heading);
    }else list.append(node(doc,'h2',{},label));
    if(kind==='unknown')list.setAttribute('title','这些已知聊天的项目归属尚未确定；正常打开即可继续使用。');
    const body=node(doc,'div',{class:'inventory-rows',id:token+'-'+key.replaceAll(':','-')});body.hidden=!open;
    if(open){
      const cap=view.capacities.get(key)??5;
      for(const ref of page?.items??rows.slice(0,cap))if(ref.id!==standaloneCurrent?.id)body.append(row(ref,key));
      if(!total)body.append(node(doc,'p',{},'此区间没有记录；仍可查找其他已知聊天。'));
      if(page?.hasMore||!page&&total>cap){
        const more=button('显示更多'+label,()=>{if(page){if(refined)trackMore(more,page,null,kind,key);moreFrame(page,null,kind);}else{remember();view.capacities.set(key,cap+12);render();}},page?moreLabel(page,null,kind):'显示更多','more');
        body.append(more);
      }
      if(page?.offset>0)body.append(button('返回前页'+label,()=>requestFrame({list:kind,rowOffset:Math.max(0,page.offset-page.limit),rowLimit:page.limit}),'上一页','more'));
    }
    list.append(body);
    if(refined&&!side){
      let inventory=parent.querySelector('.free-inventory');
      if(!inventory){inventory=node(doc,'div',{class:'free-inventory'});parent.append(inventory);}
      inventory.append(list);
    }else parent.append(list);
  }
  function themeGlyph(g){
    if(refined){
      const kind=g.icon&&g.icon!=='◇'?g.icon:'folder';
      const glyph=node(doc,'span',{class:'theme-glyph','aria-hidden':'true'});
      glyph.dataset.icon=kind;glyph.innerHTML=projectIcon(kind);
      if(typeof g.color==='string'&&/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(g.color))glyph.style.color=g.color;
      return glyph;
    }
    const n=node(doc,'span',{class:'theme-glyph','aria-hidden':'true'}),kind=g.icon==null||g.icon==='◇'?defaultIcon(g.name):g.icon;n.dataset.icon=kind??'collection';if(iconPaths[kind])n.innerHTML=svgIcon(kind);else n.textContent=kind??'◇';return n;}
  function locateAnchor(){if(!pendingAnchor||!snapshot||!roots)return;if(pendingAnchor.scope!==snapshot.scope){pendingAnchor=null;return;}if(!adapter.isCurrent(pendingAnchor.ref.nativeUrl))return;const result=adapter.restoreSnippet?.(pendingAnchor.ref,pendingAnchor.anchor);pendingAnchor=null;anchorFeedback=result?.ok?null:'无法唯一定位已保存片段。消息可能已变化，请使用原生搜索。';if(anchorFeedback){roots.sidebar.shadow.querySelector('.anchor-feedback')?.remove();roots.sidebar.shadow.append(node(doc,'p',{class:'anchor-feedback',role:'status'},anchorFeedback));}}
  function showWorkingSet(notify=true){if(!view)return;if(frameProjection&&surface.role==='sidebar'){if(notify)onPresentationRequest({kind:'show-working-set'});return;}remember();if(frameProjection)frameWindowsSuspended=true;view.mode='workspace';view.worksetOpen=true;searchQuery=null;searchTheme=null;frameWorkingSetOffset=0;frameWorkingSetWaiting=!!frameProjection;render();layout();if(frameProjection)requestFrameWorkingSet();if(framed&&notify)onPresentationRequest({kind:'show-working-set'});}
  function findKnown(theme=null,notify=true){
    if(!view)return;
    if(frameProjection&&surface.role==='sidebar'){if(notify)onPresentationRequest({kind:'search-known',themeId:theme});return;}
    remember();
    if(frameProjection)frameWindowsSuspended=true;
    if(!frameProjection||searchTrail?.scope!==frameProjection.scope||searchTrail?.theme!==theme)forgetSearch();
    if(searchTrail)searchTrail.restore=true;
    view.mode='workspace';view.worksetOpen=false;searchQuery=searchTrail?.query??'';searchTheme=theme;
    searchCapacity=24;frameSearchOffset=searchTrail?.offset??0;frameSearchWaiting=!!frameProjection;
    render();layout();requestWorkspaceFocus('input',{preventScroll:true});
    if(frameProjection)requestFrameSearch(frameSearchOffset);
    if(framed&&notify)onPresentationRequest({kind:'search-known',themeId:theme});
  }
  function closeMenu(focus=true){if(!menu)return;const prior=menu;menu=null;prior.n.remove();prior.trigger.setAttribute('aria-expanded','false');doc.removeEventListener('pointerdown',prior.outside,true);if(focus&&prior.trigger.isConnected)prior.trigger.focus({preventScroll:true});}
  function themeActions(g,head){const trigger=graphic(button((free()?'项目操作 ':'主题操作 ')+g.name,()=>{
      if(menu?.trigger===trigger){closeMenu();return;}closeMenu(false);const popup=node(doc,'div',{class:'menu',role:'menu','aria-label':(free()?'项目操作 ':'主题操作 ')+g.name});
      const item=(label,fn)=>{const b=button(label,()=>{if(menu?.n!==popup)return;closeMenu(false);fn();},label,'');b.setAttribute('role','menuitem');popup.append(b);};
      if(refined)popup.append(node(doc,'div',{class:'menu-title'},g.name));
      if(onManage&&!free())item('编辑主题',()=>onManage({workspaceId:g.id}));item(free()?'查找此项目':'查找此主题',()=>findKnown(g.id));if(refined)item('编辑工作集',()=>openProjectSet(g));
      // Tab exits the menu: backward to its trigger, forward to the next control.
      popup.addEventListener('keydown',e=>{if(e.isComposing)return;const items=[...popup.querySelectorAll('button')],i=items.indexOf(doc.activeElement?.shadowRoot?.activeElement??popup.getRootNode().activeElement);if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeMenu();}else if(e.key==='Tab'){if(refined&&(e.shiftKey?i>0:i<items.length-1))return;closeMenu();if(e.shiftKey)e.preventDefault();}else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:items.length-1))%items.length]?.focus();}});
      const outside=e=>{if(!e.composedPath().includes(popup)&&!e.composedPath().includes(trigger))closeMenu(false);};menu={n:popup,trigger,outside};trigger.setAttribute('aria-expanded','true');head.append(popup);doc.addEventListener('pointerdown',outside,true);if(refined)fitCardMenu(popup);popup.querySelector('button')?.focus({preventScroll:refined});
    },'','square card-actions'),'more');if(refined)trigger.innerHTML=projectIcon('more');trigger.dataset.focusKey='actions:'+g.id;trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');head.append(trigger);}
  function focusState(){
    if(framed&&doc.hasFocus?.()===false)return null;
    for(const root of [roots?.sidebar,roots?.workspace]){
      const n=root?.shadow?.activeElement;
      // A render retires the menu; restore its focus to the surviving control.
      if(n&&menu?.n.contains(n))return {root,key:menu.trigger.dataset.focusKey};
      if(n?.dataset.focusKey)return {root,key:refined?loadedRowFocus(n):n.dataset.focusKey,start:n.selectionStart,end:n.selectionEnd};
    }
    return ownedFocusCurrent(pendingOwnedFocus)&&!pendingOwnedFocus.focus.root.shadow.activeElement?{...pendingOwnedFocus.focus,restoration:pendingOwnedFocus}:null;
  }
  function applyOwnedFocus(f){
    if(!f||framed&&doc.hasFocus?.()===false)return false;
    const key=f.key==='关闭设置'&&!settingsOpen&&!refined?'workspace-settings':f.key,shadow=f.root.shadow;
    const n=[...shadow.querySelectorAll('[data-focus-key]')].find(n=>n.dataset.focusKey===key);
    // A retained key (or the history fallback) may now be disabled. Browser
    // focus() silently ignores that element, so confirm focus before returning.
    // A sidebar has no workspace: keep keyboard focus in its owned
    // navigation landmark when the last paging control disappears.
    for(const target of [n,shadow.querySelector('[aria-label="较早的'+span()+'日"]'),shadow.querySelector('.workspace'),shadow.querySelector('.themes')]){
      if(!target||target.disabled)continue;
      target.focus({preventScroll:true});if(shadow.activeElement!==target)continue;
      if(target===n&&n.setSelectionRange&&typeof f.start==='number')n.setSelectionRange(f.start,f.end);
      return true;
    }
    return false;
  }
  function restoreOwnedFocus(f){
    const inherited=f?.restoration;
    // Rendering may cross the deadline or cancel the intent after capture.
    // A borrowed focus state must never become a fresh restoration request.
    if(inherited&&(pendingOwnedFocus!==inherited||!ownedFocusCurrent(inherited))){if(pendingOwnedFocus===inherited)cancelOwnedFocus();return;}
    const expires=inherited?inherited.expires:focusNow()+1000;cancelOwnedFocus();
    if(applyOwnedFocus(f)||!f||!framed||doc.hasFocus?.()!==true||!win.requestAnimationFrame)return;
    // A synchronous parent reading probe can retain this iframe's focus while
    // giving it zero size. A concurrent VIEW then replaces the focused node,
    // and focus() is refused until the frame is visible again. Keep only this
    // existing intent for one second; input, blur, context changes and detach
    // retire it. Paint/resize resumes it without focusing the parent iframe.
    const pending={focus:{root:f.root,key:f.key,start:f.start,end:f.end},scope:snapshot?.scope,view,mode:view?.mode,segment:view?.segment,generation:presentationGeneration,session:JSON.stringify(frameProjection?.viewSession),query:searchQuery,theme:searchTheme,workset:view?.worksetOpen,expires,raf:null};pendingOwnedFocus=pending;
    pending.raf=win.requestAnimationFrame(()=>{pending.raf=null;if(pendingOwnedFocus===pending)resumeOwnedFocus();});
  }
  function render(){if(!roots||!view)return;frameSearchPaint=null;cancelHiddenLayout();renderRevision++;const focused=focusState();rememberSidebarScroll(roots.sidebar?.shadow.querySelector('.themes'));closeMenu(false);
    const selected=current().selected;
    if(framed)applySidebarChoices(choices());
    if(selected&&lastSelected!==adapter.currentURL()){if(lastSelected!==null)restoredSidebarScroll.delete(view);if(!framed)view.sidebarOpen.add(selected.id);lastSelected=adapter.currentURL();selectionPending=true;}
    // Snapshot updates always invalidate closures; local history changes keep the
    // unchanged sidebar DOM, scroll and focus instead of rebuilding every card.
    const nextSidebarKey=JSON.stringify([snapshot.scope,adapter.currentURL(),view.sidebarVisible,sidebarLimited.has(view),[...view.sidebarOpen],[...view.oldOpen].filter(k=>k.startsWith('side:')),[...view.capacities].filter(([k])=>k.startsWith('side:')||k.includes(':side:'))]);
    const side=roots.sidebar?.shadow;
    if(side&&(sidebarDirty||sidebarKey!==nextSidebarKey||!side.querySelector('section'))){
    side.querySelector('section')?.remove();const panel=node(doc,'section');const tools=node(doc,'div',{class:'toolbar'});tools.append(node(doc,'strong',{},free()?'项目导航':'主题导航'),graphic(button(free()?'查找已知项目与聊天':'查找主题与派生名称',()=>findKnown()),'search'));if(!framed)tools.append(graphic(button(free()?'折叠项目导航':'折叠主题导航',()=>{remember();view.sidebarVisible=!view.sidebarVisible;render();}),view.sidebarVisible?'minus':'plus'));if(!framed)tools.append(graphic(button('退出测试增强',()=>{stop();onExit();}),'close'));if(onManage)tools.append(graphic(button('管理工作空间',()=>onManage()),'more'));const footer=node(doc,'div',{class:'toolbar sidebar-footer',...(framed?{'aria-label':'VAIWL 工作空间工具'}:{})});
    // The approved sidebar puts topics first and extension tools in a quiet
    // lower bar. Keep the same actions; do not add another plugin heading.
    if(framed){footer.append(node(doc,'span',{class:'extension-label'},'VAIWL'));footer.append(...[...tools.children].filter(n=>n.tagName!=='STRONG'));}else panel.append(tools);
    if(framed){const settings=node(doc,'details',{class:'sidebar-settings'}),summary=node(doc,'summary',{'aria-label':'项目导航设置',title:'项目导航设置',class:'square'});graphic(summary,'more');settings.append(summary,button(view.sidebarVisible?'隐藏项目导航':'显示项目导航',()=>{remember();view.sidebarVisible=!view.sidebarVisible;sidebarDirty=true;render();},view.sidebarVisible?'隐藏项目导航':'显示项目导航','more'));if(typeof onLocalDataRequest==='function'){const local=button('本地资料',async()=>{if(local.disabled)return;local.disabled=true;try{const result=await onLocalDataRequest();if(result?.ok!==true&&local.isConnected){const note=node(doc,'p',{role:'status'},'请点击浏览器工具栏中的 VAIWL，管理本地资料。');settings.querySelector('[role="status"]')?.remove();settings.append(note);onSidebarLayout();}}finally{local.disabled=false;}},'查看本地资料状态与恢复入口','more');settings.append(local);}settings.addEventListener('toggle',()=>onSidebarLayout());footer.append(settings);}
    const workset=button('当前工作集',()=>showWorkingSet(),'','square');workset.innerHTML=svgIcon('collection');footer.append(workset);
    if(frameProjection&&typeof onSnippetsRequest==='function'){const snippets=button('已保存片段',()=>{if(!stopped&&frameProjection&&frameProjection.localAssetAccess!=='confirmation-required')onSnippetsRequest();},'','square');if(frameProjection.localAssetAccess==='confirmation-required'){snippets.disabled=true;snippets.setAttribute('title','确认本地空间后可查看片段');}snippets.innerHTML=svgIcon('book');footer.append(snippets);}renderNavigationFeedback(panel);if(framed&&sidebarLimited.has(view)){panel.append(node(doc,'p',{role:'status'},'侧栏开合记录已达本次布局容量，现有选择已保留。'),button('重置本次侧栏开合',()=>{if(applySidebarChoices(new Map()))sidebarLimited.delete(view);render();},'仅清除本次侧栏开合选择，不修改项目或聊天','more'));}
    const list=node(doc,'nav',{class:'themes','aria-label':free()?'VAIWL 项目导航':'VAIWL 主题导航',tabindex:'-1','data-focus-key':'sidebar-navigation'});list.hidden=!view.sidebarVisible;
    if(frameProjection&&!selected)appendCurrentContext(list);
    const eligibleGroups=frameProjection?groups:groups.filter(g=>g.segment===0||(free()&&g.segment===null)||g===selected);
    // Current context leads navigation; the owner's inventory/page order stays intact.
    const sideGroups=selected?[selected,...eligibleGroups.filter(g=>g.id!==selected.id)]:eligibleGroups;
    for(const g of sideGroups){
      if(nativeSidebar&&nativeManagement.has(g.id)){
       const block=node(doc,'section',{class:'group native-management-context','aria-label':'原生项目管理已展开'});
       // Duplicate navigation pauses only for this exact project and members
       // actually exposed by its native panel. No model/choice is deleted.
       const context=node(doc,'div',{class:'theme-toggle'});context.append(themeGlyph(g),node(doc,'span',{class:'theme-name'},g.name),node(doc,'small',{},'原生管理'));block.append(context);
       const active=current().ref;if(active&&managedMember(g.id,active.id))block.append(node(doc,'div',{class:'current-context','data-ref-id':active.id,'aria-current':'page'},active.displayTitle??active.nativeTitle??'当前聊天'));
       const children=node(doc,'div',{class:'children'});members(g,children,true);block.append(children);list.append(block);continue;
      }
      const block=node(doc,'section',{class:'group'}),ownerView=view;const toggle=button((free()?'侧栏项目 ':'侧栏主题 ')+g.name,()=>{if(framed){if(!chooseSidebar(g.id,!view.sidebarOpen.has(g.id))){render();return;}}else view.sidebarOpen.has(g.id)?view.sidebarOpen.delete(g.id):view.sidebarOpen.add(g.id);render();if(frameProjection&&view.sidebarOpen.has(g.id))reopenFrameWindow(g.id,'current');},'','theme-toggle',()=>currentProjectControl(toggle,ownerView,'sidebar'));toggle.dataset.focusKey='theme:'+g.id;toggle.setAttribute('data-current-project',String(g.id===selected?.id));if(!refined){toggle.append(themeGlyph(g),node(doc,'span',{class:'theme-name',title:g.name},g.name));appendFreshness(toggle,g);}const disclosure=node(doc,'span',{class:'theme-disclosure','aria-hidden':'true'});disclosure.innerHTML=refined?projectIcon('down'):chevron;toggle.append(disclosure);toggle.setAttribute('aria-expanded',String(view.sidebarOpen.has(g.id)));if(framed&&free()){const head=node(doc,'div',{class:'project-group-head'});if(refined)head.append(projectTitle(g),projectCreateEntry(g),toggle);else head.append(toggle,projectCreateEntry(g));block.append(head);}else block.append(toggle);
      if(view.sidebarOpen.has(g.id)){const children=node(doc,'div',{class:'children'});members(g,children,true);block.append(children);}list.append(block);}
    if(frameProjection){if(frameProjection.groups.offset>0)list.append(button('返回前页项目',()=>requestFrame({offset:Math.max(0,frameProjection.groups.offset-frameProjection.groups.limit)}),'上一页项目','more'));if(frameProjection.groups.hasMore)list.append(button('显示更多项目',()=>requestFrame({offset:frameProjection.groups.offset+frameProjection.groups.limit}),'显示更多项目','more'));}
    const independent=current().independent;if(independent&&!frameProjection){const context=node(doc,'div',{class:'current-context'});context.append(row(independent));list.append(context);}if(free()){appendFreeList(list,'noProject',0,true);appendFreeList(list,'unknown',0,true);}if(frameProjection&&selected)appendCurrentContext(list);panel.append(list);if(framed)panel.append(node(doc,'slot',{name:'native-candidates'}));panel.append(footer);const settingsStyle=node(doc,'style');settingsStyle.textContent=sidebarSettingsStyle;panel.append(settingsStyle);side.append(panel);if(!nativeSidebar)list.scrollTop=view.sidebarScroll??0;if(nativeSidebar&&!nativeScrollRestored.has(view)){nativeScrollRestored.add(view);onSidebarRestore(view.sidebarViewport?.scroll??null);selectionPending=false;}applyRestoredSidebarScroll(list);list.addEventListener('scroll',()=>{if(!stopped&&view&&roots?.sidebar?.shadow.querySelector('.themes')===list){rememberSidebarScroll(list);emitView();}},{passive:true});sidebarKey=nextSidebarKey;sidebarDirty=false;locateCurrent();
    }
    if(!roots.workspace){restoreOwnedFocus(focused);emitView();try{onSidebarLayout();}catch{}return;}
    const shadow=roots.workspace.shadow;const prior=shadow.querySelector('.workspace');if(prior)prior.remove();const page=node(doc,'div',{class:'workspace',tabindex:'-1','aria-label':free()?'工作空间':'主题工作区','data-focus-key':'workspace','data-segment':String(view.segment)});roots.workspace.scroller=page;const specialKey=frameProjection?(searchQuery!==null?searchKey():view.worksetOpen?JSON.stringify(['workingSet',frameWorkingSetOffset]):null):null;workspacePages.set(page,{view,specialKey});page.addEventListener('scroll',()=>{if(roots?.workspace?.scroller===page&&view.mode==='workspace'&&roots.workspace.n.style.display!=='none'){rememberWorkspaceScroll(page);emitView();}},{passive:true});
    renderNavigationFeedback(page);
    const currentSlot=frameProjection&&searchQuery===null&&!view.worksetOpen?node(doc,'div',{class:'current-slot'}):null;
    let workspaceSettingsTrigger=null;
    if(!refined&&frameProjection&&surface.role==='workspace'){
      const settingsScope=frameProjection.scope,settingsView=view,settingsLive=()=>!stopped&&frameProjection?.scope===settingsScope;
      // Reject retired controls before they can advance the navigation intent.
      const settingsButton=(label,fn,text='',cls='square')=>{const control=button(label,fn,text,cls,()=>settingsLive()&&roots?.workspace?.scroller===page&&currentProjectControl(control,settingsView,'workspace'));return control;};
      const focusSettings=key=>{settingsFocus={scope:settingsScope,view:settingsView,key};};
      const closeSettings=()=>{if(!settingsLive()||roots?.workspace?.scroller!==page||view!==settingsView)return;settingsOpen=false;focusSettings('workspace-settings');requestRender();};
      const trigger=graphic(settingsButton('工作空间设置',()=>{if(!settingsLive())return;settingsOpen=!settingsOpen;focusSettings(settingsOpen?'查找已知项目与聊天':'workspace-settings');requestRender();}),'more');trigger.setAttribute('aria-expanded',String(settingsOpen));trigger.dataset.focusKey='workspace-settings';trigger.setAttribute('class','square workspace-settings-trigger');
      // Keep the original control in the existing reserved pager rail on home.
      // Other views have no pager, so retain their inline settings entry.
      if(searchQuery===null&&!view.worksetOpen)workspaceSettingsTrigger=trigger;else page.append(trigger);
      if(settingsOpen){
        // The settings trigger stays visible while the list scrolls. Keep its
        // panel in the same viewport without displacing cards or main scroll.
        const settingsLayer=node(doc,'div',{class:'workspace-settings-layer'+(workspaceSettingsTrigger?'':' workspace-settings-inline')}),settings=node(doc,'section',{'aria-label':'工作空间设置',class:'toolbar workspace-settings-panel'});settings.append(node(doc,'strong',{},'工作空间设置'));
        settings.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.defaultPrevented&&event.target?.tagName!=='SELECT'){event.preventDefault();event.stopPropagation();closeSettings();}});
        settings.append(settingsButton('查找已知项目与聊天',()=>{settingsOpen=false;findKnown();},'查找已知项目与聊天','more'),settingsButton('当前工作集',()=>{settingsOpen=false;showWorkingSet();},'当前工作集','more'));
        if(typeof onHorizonRequest==='function'){
          const label=node(doc,'label',{},'时间范围 '),select=node(doc,'select',{'aria-label':'工作空间时间范围','data-focus-key':'free-horizon'}),policy=frameProjection.timePolicy;
          select.append(node(doc,'option',{value:'auto'},'自动'));
          for(const H of [7,14,30,60,90])select.append(node(doc,'option',{value:String(H)},H+'天'));
          const committed=policy?.mode==='auto'?'auto':String(policy?.H??frameProjection.viewSession.H);select.value=committed;select.disabled=false;select.setAttribute('aria-disabled',String(!!horizonPending));
          // Keep the keyboard focus target during the single pending write.
          // Native option changes are blocked; only the owner DTO commits H.
          select.onpointerdown=event=>{if(horizonPending)event.preventDefault();};
          select.onkeydown=event=>{if(horizonPending&&!event.metaKey&&!event.ctrlKey&&(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End','PageDown','PageUp',' ','Enter'].includes(event.key)||event.key?.length===1&&!event.altKey))event.preventDefault();};
          select.onchange=()=>{if(horizonPending){select.value=committed;return;}if(settingsLive()&&settingsOpen&&roots?.workspace?.scroller===page){advanceNavigationIntent();void requestHorizon(select.value);}};label.append(select);settings.append(label,node(doc,'span',{},'当前范围：'+String(frameProjection.viewSession.H)+'天'));
          if(horizonPending||horizonError)settings.append(node(doc,'span',{role:'status'},horizonPending?'正在更新时间范围…':horizonError));
        }
        if(typeof onCompactRowsRequest==='function'){
          const compact=settingsButton('紧凑聊天',()=>{if(settingsLive()&&settingsOpen&&!compactPending)void requestCompactRows();},'紧凑聊天：'+(frameProjection.compactRows===false?'关':'开'),'more');
          compact.dataset.focusKey='compact-rows';compact.setAttribute('aria-pressed',String(frameProjection.compactRows!==false));compact.setAttribute('aria-disabled',String(!!compactPending));settings.append(compact);
          if(compactPending||compactError)settings.append(node(doc,'span',{role:'status'},compactPending?'正在保存显示设置…':compactError));
        }
        const localAssetsLocked=frameProjection.localAssetAccess==='confirmation-required';
        for(const [label,action]of [['已保存片段',onSnippetsRequest],['备份与导入',onBackupRequest],['本地数据恢复',onRecoveryRequest]])if(typeof action==='function'){
          const control=settingsButton(label,()=>{if(settingsLive()&&settingsOpen&&!localAssetsLocked)action();},label,'more');
          if(localAssetsLocked){control.disabled=true;control.setAttribute('aria-describedby','vaiwl-local-assets-note');}settings.append(control);
        }
        if(localAssetsLocked)settings.append(node(doc,'p',{id:'vaiwl-local-assets-note'},'请在浏览器工具栏打开 VAIWL，确认本地空间后再管理片段、备份或恢复。'));
        settings.append(settingsButton('退出工作空间增强',()=>{stop();onExit();},'退出增强','more'));
        settings.append(settingsButton('关闭设置',closeSettings,'关闭设置','more'));settingsLayer.append(settings);page.prepend(settingsLayer);
      }
    }
    if(timePolicyNotice&&Date.now()<timePolicyNotice.expires&&view.mode==='workspace'){const notice=timePolicyNotice,section=node(doc,'div',{class:'toolbar',role:'status','aria-label':'自动时间范围调整'});section.append(node(doc,'span',{},notice.error?'撤销结果未确认，可在设置中手动选择范围。':'已根据已核验项目调整时间范围。'));if(!notice.error){const undo=button('撤销自动时间范围调整',()=>void undoTimePolicy(notice),'撤销');undo.disabled=notice.busy;undo.dataset.focusKey='undo-time-policy';section.append(undo);}page.append(section);}
    if(frameProjection&&workingSetError)page.append(node(doc,'p',{role:'alert'},workingSetError));
    if(frameProjection&&searchQuery!==null){
      const section=node(doc,'section',{class:'search'}),top=node(doc,'div',{class:'search-top'}),title=node(doc,'strong');
      const close=graphic(button(free()?'关闭已知查找':'关闭派生查找',closeFrameSearch),'close');
      const flowHead=refined?node(doc,'div',{class:'flow-head'}):section;
      if(refined){section.append(flowHead);close.innerHTML=backIcon;close.title='返回工作空间';top.append(close,title);}
      else top.append(title,close);
      flowHead.append(top);
      const input=node(doc,'input',{'aria-label':'已知聊天查找输入',placeholder:'输入项目、聊天名称或已保存片段','data-focus-key':'search-input',type:'search',maxlength:'200'});input.value=searchQuery;
      const results=node(doc,'div',{class:'search-results'}),loading=node(doc,'p',{role:'status'},'正在查找已知记录…');
      results.addEventListener('click',event=>rememberSearchHit(event,page,results),true);
      section.addEventListener('keydown',event=>{
        if(!event.isTrusted||event.defaultPrevented||event.isComposing||composing||event.keyCode===229||
           event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||roots?.workspace?.scroller!==page||
           view.mode!=='workspace'||searchQuery===null)return;
        if(event.key==='Escape'){event.preventDefault();advanceNavigationIntent();closeFrameSearch();return;}
        if(frameSearchWaiting||!['ArrowDown','ArrowUp','Enter'].includes(event.key))return;
        const rows=[...results.querySelectorAll('a')],i=rows.indexOf(event.target);
        if(!rows.length||i<0&&event.target!==input)return;
        const first=rows.find(n=>n.hasAttribute('data-search-hit'))??rows[0];
        if(event.key==='Enter'){
          if(event.target===input&&searchQuery.trim()&&!event.repeat&&first.getAttribute('aria-disabled')!=='true'){
            event.preventDefault();first.click();
          }
          return;
        }
        const target=event.key==='ArrowUp'?rows[i-1]??input:i<0?first:rows[i+1]??rows[i];
        event.preventDefault();target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
      });
      const display=()=>{
        const name=groups.find(g=>g.id===searchTheme)?.name;
        const label=refined?(name?'在「'+name+'」中查找':'查找工作空间'):name??'查找已知项目与聊天';
        if(title.title!==label)title.textContent=title.title=label;
        const found=frameProjection.search;
        if(frameSearchWaiting||!found||found.query!==searchQuery||found.projectId!==searchTheme||found.offset!==frameSearchOffset){
          // Remove stale controls on the first edit. The rest of the burst
          // should not rebuild the same status node or repeat live announcements.
          const paging=found?.query===searchQuery&&found.projectId===searchTheme;
          if(!paging&&results.firstChild===loading&&results.lastChild===loading)return;
          results.replaceChildren(loading);if(paging)frameListPager(results,'search',found,true);return;
        }
        results.replaceChildren();
        for(const ref of found.items){
          if(ref.kind==='project'){results.append(projectSearchRow(ref));continue;}
          results.append(row(ref,'search'));
          for(const snippet of ref.snippetMatches??[]){
            const detail=node(doc,'section',{'data-snippet-id':snippet.id,class:'snippet-match'}),feedback=node(doc,'span',{role:'status'});detail.append(node(doc,'p',{},snippet.preview));
            if(frameProjection.nativeSelectionAvailable===false)detail.append(node(doc,'p',{},'当前页面暂不支持片段定位，可查看原聊天。'));
            else if(frameProjection.current?.refId===ref.id&&typeof onSnippetLocateRequest==='function'){
              const locate=button('定位片段',async()=>{
                if(stopped||frameProjection?.nativeSelectionAvailable===false||snippetLocatePending)return;const attempt={projection:frameProjection,query:searchQuery,theme:searchTheme,offset:frameSearchOffset,run:projectionRequest};snippetLocatePending=attempt;locate.disabled=true;feedback.textContent='正在定位…';
                const valid=()=>!stopped&&snippetLocatePending===attempt&&frameProjection===attempt.projection&&searchQuery===attempt.query&&searchTheme===attempt.theme&&frameSearchOffset===attempt.offset&&projectionRequest===attempt.run;
                try{const result=await onSnippetLocateRequest({id:snippet.id});if(valid())feedback.textContent=result?.ok===true?'已定位片段。':'定位未确认，可使用原生搜索。';}catch{if(valid())feedback.textContent='定位未确认，可使用原生搜索。';}finally{if(snippetLocatePending===attempt){const active=valid();snippetLocatePending=null;if(active)locate.disabled=false;}}
              },'定位片段','more');locate.dataset.focusKey=JSON.stringify(['free-snippet',frameProjection.scope,ref.id,snippet.id]);detail.append(locate,feedback);
            }else detail.append(node(doc,'p',{},'打开原聊天后，可从已保存片段定位。'));
            results.append(detail);
          }
        }
        if(!found.total)results.append(node(doc,'p',{role:'status'},'未找到已知记录。可以继续使用原生搜索。'));
        frameListPager(results,'search',found);restoreSearchResults(page,results);
      };
      const commitSearch=()=>{
        if(stopped||roots?.workspace?.scroller!==page||view.mode!=='workspace'||searchQuery===null)return;
        const query=input.value.slice(0,200);if(input.value!==query)input.value=query;
        if(query===searchQuery&&frameSearchOffset===0)return;
        advanceNavigationIntent();searchQuery=query;requestFrameSearch(0,'search-edit');display();
      };
      input.addEventListener('keydown',protectSearchEdit);
      input.addEventListener('beforeinput',protectSearchEdit);
      // IME can end with an isComposing input and no further input event.
      // Read only the native value. A trailing identical input is a no-op.
      input.addEventListener('compositionend',commitSearch);
      input.oninput=event=>{
        try{if(!event?.isComposing&&!composing)commitSearch();}
        finally{endSearchEdit();}
      };
      flowHead.append(input,node(doc,'p',{},refined?'查找已知项目、聊天与已保存片段':'仅查找已知项目、聊天与已保存片段。更多记录请使用 ChatGPT 搜索聊天。'));
      section.append(results);display();page.append(section);
      frameSearchPaint={page,input,display,context:searchContext(frameProjection)};
    }else if(frameProjection&&view.worksetOpen){
      const section=node(doc,'section',{class:'search working-set','aria-label':'当前工作集'}),found=frameProjection.workingSet;
      if(refined){
        const head=node(doc,'div',{class:'flow-head'}),bar=node(doc,'div',{class:'search-top'}),back=button('返回工作空间',closeFrameWorkingSet);
        back.innerHTML=backIcon;
        bar.append(back,node(doc,'strong',{},'当前工作集'));head.append(bar);section.append(head);
        section.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!composing&&!menu&&roots.workspace.scroller===page){e.preventDefault();closeFrameWorkingSet();}});
      }else section.append(node(doc,'strong',{},'当前工作集'),button('返回工作空间',closeFrameWorkingSet,'返回工作空间','more'),node(doc,'p',{},'按已保存的人工顺序显示聊天引用。草稿由原生页面保留。'));
      if(frameWorkingSetWaiting||!found||found.offset!==frameWorkingSetOffset){section.append(node(doc,'p',{role:'status'},'正在读取当前工作集…'));frameListPager(section,'workingSet',found,true);}
      else{
        for(const ref of found.items){const link=row(ref,'workset');if(ref.id===found.currentRefId)(link.querySelector('a')??link).setAttribute('data-working-set-current','true');section.append(link);}
        if(!found.total)section.append(node(doc,'p',{role:'status'},'当前工作集尚未保存聊天。'));
        frameListPager(section,'workingSet',found);
      }page.append(section);
    }else if(searchQuery!==null){
      const search=node(doc,'section',{class:'search'}),top=node(doc,'div',{class:'search-top'}),theme=groups.find(g=>g.id===searchTheme);
      top.append(node(doc,'strong',{title:theme?.name??(free()?'查找已知项目与聊天':'查找主题与派生名称')},theme?.name??(free()?'查找已知项目与聊天':'查找主题与派生名称')),graphic(button(free()?'关闭已知查找':'关闭派生查找',()=>{searchQuery=null;searchTheme=null;render();requestWorkspaceFocus('.workspace',{preventScroll:true});}),'close'));search.append(top);
      const input=node(doc,'input',{'aria-label':free()?'已知聊天查找输入':'派生查找输入',placeholder:free()?'输入项目或聊天名称':'输入主题或窗口名称','data-focus-key':'search-input',type:'search'});input.value=searchQuery;
      search.append(input,node(doc,'p',{},free()?'仅查找已知项目与聊天。更多记录请使用 ChatGPT 搜索聊天。':'仅查找已知主题与窗口，包含时间尚未确认的记录。原生搜索独立保留。'));
      const results=node(doc,'div',{class:'search-results'});
      const update=()=>{searchQuery=input.value;results.replaceChildren();const found=[...knownMatches(snapshot,searchQuery,searchTheme),...knownProjectMatches(snapshot,searchQuery,searchTheme).map(g=>({...g,kind:'project'}))];
        for(const r of found.slice(0,searchCapacity)){if(r.kind==='project'){results.append(projectSearchRow(r));continue;}const link=row(r,r.anchor?'snippet:'+r.anchor.id:'search');if(r.anchor){link.dataset.snippetId=r.anchor.id;link.setAttribute('aria-label','定位片段 '+r.displayTitle);link.append(node(doc,'span',{class:'snippet-preview'},r.anchor.text));}results.append(link);}
        if(!found.length)results.append(node(doc,'div',{class:'no-results',role:'status'},'未找到已知记录。可以继续使用原生搜索。'));
        if(found.length>searchCapacity)results.append(button('显示更多查找结果',()=>{searchCapacity+=24;update();},'显示更多','more'));
      };input.oninput=()=>{searchCapacity=24;update();};update();search.append(results);page.append(search);
    }else if(view.worksetOpen){
      const workset=node(doc,'section',{class:'search working-set','aria-label':'当前工作集'}),top=node(doc,'div',{class:'search-top'});top.append(node(doc,'strong',{},'当前工作集'),button(free()?'返回工作空间':'返回主题视图',()=>{view.worksetOpen=false;render();},free()?'返回工作空间':'返回主题','more'));workset.append(top,node(doc,'p',{},'只保存'+entryName()+'引用与人工顺序，点击后打开。草稿与任务运行状态由原生页面保留。'));const saved=snapshot.preferences?.workingSet?.value??{refs:[],current:null};for(const id of saved.refs){const ref=index.byId(id);if(ref)workset.append(row(ref,'workset'));else workset.append(node(doc,'p',{class:'failed-ref'},'暂时无法打开的引用 '+id));}if(!saved.refs.length)workset.append(node(doc,'p',{},'还没有'+entryName()+'。可在工作空间管理中加入'+entryName()+'。'));if(onManage)workset.append(button('编辑当前工作集',()=>onManage(), '整理工作集','more'));page.append(workset);
    }else{
      const board=node(doc,'div',{class:'workspace-layout'}),core=node(doc,'div',{class:'workspace-core'});
      board.append(core);
      if(!refined){
      const arrows=node(doc,'div',{class:'arrows','aria-label':free()?'工作空间区间导航':'主题区间导航'});
      if(view.segment>0)arrows.append(graphic(button('较近的'+span()+'日',()=>{if(frameProjection){requestFrame({segment:view.segment-1,offset:0},view.segment===1,true);return;}view.segment--;view.scroll=0;render();if(view.segment===0)onCurrentWorkspaceEntry();calibrationEntry();}),'up'));
      const down=graphic(button('较早的'+span()+'日',()=>{if(frameProjection){requestFrame({segment:view.segment+1,offset:0},false,true);return;}view.segment++;view.scroll=0;render();calibrationEntry();}),'down');down.disabled=frameProjection?!frameProjection.navigation.hasOlder:view.segment>=Math.max(groups.reduce((max,g)=>Math.max(max,g.segment??0),0),free()?snapshot.refs.reduce((max,r)=>Math.max(max,(r.activityDecision??r.activity)?.segment??0),0):0);arrows.append(down);if(workspaceSettingsTrigger)arrows.append(workspaceSettingsTrigger);board.append(arrows);
      }
      page.append(board);if(currentSlot)core.append(currentSlot);
      const cards=node(doc,'div',{class:'cards'});
      for(const g of (frameProjection?groups:groups.filter(g=>g.segment===view.segment||(free()&&g.segment===null&&view.segment===0)))){
        const card=node(doc,'section',{class:'card','data-theme-id':g.id,...(frameProjection?{tabindex:'-1','data-focus-key':'project:'+g.id}:{})}),head=node(doc,'div',{class:'card-head'}),title=node(doc,'h2'),list=node(doc,'div',{class:'members'});
        if(refined)title.append(projectTitle(g));
        else{title.append(themeGlyph(g),node(doc,'span',{class:'theme-name',title:g.name},g.name));appendFreshness(title,g);}
        head.append(title);if(refined)themeActions(g,head);
        if(framed&&free())head.append(projectCreateEntry(g));if(!framed&&free()&&adapter.projectCreateHref?.(g)){const a=node(doc,'a',{href:adapter.projectCreateHref(g),class:'square project-create','aria-label':'在项目中新建聊天 '+g.name,title:'在项目中新建聊天 '+g.name},'+');a.addEventListener('click',e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){clearTimePolicyNotice();view.mode='reading';layout();adapter.openNative(a.href,e);}});head.append(a);}if(!refined)themeActions(g,head);card.append(head);members(g,list);card.append(list);cards.append(card);
      }
      if(!cards.children.length&&(frameProjection?!['noProject','unknown'].some(kind=>frameRows(null,kind).total>0):!free()||!freeListRows(snapshot,'noProject',view.segment).length&&!freeListRows(snapshot,'unknown',view.segment).length)){const empty=node(doc,'div',{class:'empty'});empty.innerHTML=gridIcon;const inventory=frameProjection?.inventory,zero=inventory?.projects===0&&inventory?.refs===0,omitted=zero&&[inventory?.omittedProjects,inventory?.omittedRefs].some(n=>Number.isSafeInteger(n)&&n>0),noKnown=zero&&!omitted;empty.append(node(doc,'strong',{},noKnown?'从一次聊天开始':omitted?'当前没有可显示的已知记录':(free()?'这个区间还没有活跃项目':'这个区间还没有活跃主题')),node(doc,'p',{},noKnown?'使用原生聊天与项目，已知聊天会逐渐出现在这里。':omitted?'可查找已知聊天，或继续使用原生聊天与项目。':'可切换区间，或查找已有'+entryName()+'。'));if(!noKnown)empty.append(button(free()?'查找已知项目与聊天':'查找已知主题与窗口',()=>findKnown(),free()?'查找已知项目与聊天':'查找窗口','more'));cards.append(empty);}core.append(cards);if(frameProjection){if(frameProjection.groups.offset>0)core.append(button('返回前页项目',()=>requestFrame({offset:Math.max(0,frameProjection.groups.offset-frameProjection.groups.limit)}),'上一页项目','more'));if(frameProjection.groups.hasMore)core.append(button('显示更多项目',()=>requestFrame({offset:frameProjection.groups.offset+frameProjection.groups.limit}),'显示更多项目','more'));}if(free()){appendFreeList(core,'noProject',view.segment);appendFreeList(core,'unknown',view.segment);}
    }
    if(currentSlot){const ref=current().ref;if(ref&&!Array.from(page.querySelectorAll('[data-ref-id]')).some(n=>n.getAttribute('data-ref-id')===ref.id))appendCurrentContext(currentSlot);else currentSlot.remove();}
    if(framed&&searchQuery===null&&!view.worksetOpen)(page.querySelector('.workspace-core')??page).append(node(doc,'slot',{name:'native-candidates'}));
    shadow.append(page);
    if(chromeUI&&frameProjection){
      const active=current();
      chromeUI.paint({
        page,scope:frameProjection.scope,b:button,span:span(),segment:view.segment,dto:frameProjection,
        current:active.ref?.displayTitle??active.selected?.name??null,
        errors:[compactError,horizonError],changingTime:!!horizonPending,changingRows:!!compactPending,
        live:()=>!stopped&&roots?.workspace?.scroller===page,composing:()=>composing,
        actions:{search:()=>findKnown(),workset:()=>showWorkingSet(),snippets:()=>onSnippetsRequest?.(),
          backup:()=>onBackupRequest?.(),recovery:()=>onRecoveryRequest?.(),
          turn:by=>requestFrame({segment:view.segment+by,offset:0},view.segment+by===0,true),
          read:()=>enterReading(),exit:()=>{stop();onExit();},horizon:requestHorizon,compact:requestCompactRows}
      });
    }
    // VIEW updates continue while native reading hides the workspace frame.
    // Retain each page's position until the owner's resize creates a scrollbox.
    // Search/workset targets remain transient and never replace durable main scroll.
    const hiddenPage=workspaceBoxAbsent(page);
    if(hiddenPage){
      // Publish a new owned page only after its layout and scroll are coherent.
      // A parent probe may reopen before this frame's first layout callback.
      if(framed){workspacePages.get(page).layoutPending=true;page.style.visibility='hidden';}
      if(specialKey===null&&!restoredScroll.has(view))restoredScroll.set(view,{target:view.scroll,applied:null});
      else if(specialKey!==null){const held=specialScroll.get(view);if(held?.key===specialKey){held.pending=true;held.applied=null;}}
    }
    layoutCards();page.scrollTop=specialKey===null?view.scroll:specialScroll.get(view)?.key===specialKey?specialScroll.get(view).scroll:0;applyRestoredScroll(page);
    // A close/reopen within one parent task may leave the observed size
    // unchanged, so ResizeObserver alone cannot restore this new scrollbox.
    if(hiddenPage&&framed)restoreHiddenLayout(page,view);
    const requestedSettingsFocus=settingsFocus;settingsFocus=null;
    restoreOwnedFocus(requestedSettingsFocus?.scope===frameProjection?.scope&&requestedSettingsFocus?.view===view?{root:roots.workspace,key:requestedSettingsFocus.key}:focused);emitView();
  }
  function applyUpdate(value,now,timeZone,preparedIndex=null,alreadyPrepared=false){
    if(stopped)return;
    withdrawnSettings=null;
    if(snapshot?.scope===value.scope&&(interacting()||updateTimer!==null)){pendingUpdate=[value,now,timeZone,preparedIndex,alreadyPrepared];return;}
    if(snapshot?.scope!==value.scope){settingsOpen=false;settingsFocus=null;}frameProjection=null;frameRowPaging=null;frameWindowsSuspended=false;projectionRequest++;resetInteraction(true);sidebarDirty=true;remember();const priorSession=snapshot?.scope===value.scope?snapshot?.viewSession:null;if(value.viewMode==='free'&&!alreadyPrepared)value=freeNavigationSnapshot(value);snapshot=value;
    if(!views.has(value.scope)){
      const initial=initialView(),v=value.view;
      if(v)Object.assign(initial,{segment:v.segment,oldOpen:new Set(v.oldOpen),sidebarOpen:new Set(v.sidebarOpen),capacities:new Map(v.capacities),scroll:v.scroll,sidebarVisible:v.sidebarVisible});
      if(v)restoreInventoryChoice(initial,v);
      views.set(value.scope,initial);
    }
    view=views.get(value.scope);if(priorSession&&value.viewSession&&priorSession.H!==value.viewSession.H){const anchorDay=priorSession.T-view.segment*priorSession.H;view.segment=Math.max(0,Math.floor((value.viewSession.T-anchorDay)/value.viewSession.H));}groups=value.groups??project(value,now,timeZone);index=preparedIndex??currentIndex(value,groups);
    if(value.preferences?.sidebarVisible)view.sidebarVisible=value.preferences.sidebarVisible.value;
    layout();render();layout();locateAnchor();
  }
  function updateFrameProjection(dto){return applyFrameProjection(dto);}
  function applyFrameProjection(dto,currentEntry=null,requestContext=null){
    if(requestContext&&(requestContext.run!==projectionRequest||frameProjection?.scope!==requestContext.scope||JSON.stringify(frameProjection?.viewSession)!==requestContext.session||frameProjection?.segment!==requestContext.segment))return;
    if(currentEntry&&(currentEntry.run!==projectionRequest||frameProjection?.scope!==currentEntry.scope))return;
    if(stopped)return;if(!framed||dto?.protocol!=='vaiwl-free-frame/1'||dto.role!==surface.role||dto.completeSnapshot!==false||typeof dto.scope!=='string'||!dto.navigation||!Number.isSafeInteger(dto.segment)||dto.segment<0)throw Error('invalid-frame-projection');
    if(dto.compactRows!==undefined&&typeof dto.compactRows!=='boolean')throw Error('invalid-frame-compact');
    if(Object.hasOwn(dto,'nativeSelectionAvailable')&&dto.nativeSelectionAvailable!==false)throw Error('invalid-frame-native-selection');
    if(dto.localAssetAccess!==undefined&&!['available','confirmation-required'].includes(dto.localAssetAccess))throw Error('invalid-frame-local-assets');
    const policy=dto.timePolicy;if(policy!==undefined&&(!policy||typeof policy!=='object'||Array.isArray(policy)||Object.keys(policy).sort().join(',')!=='H,mode,revision'||!['fixed','auto'].includes(policy.mode)||![7,14,30,60,90].includes(policy.H)||!Number.isSafeInteger(policy.revision)||policy.revision<0))throw Error('invalid-frame-time-policy');
    const c=dto.current;
    if(c!==undefined&&(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).sort().join(',')!=='nativeUrl,projectId,refId'||typeof c.nativeUrl!=='string'||!c.nativeUrl.length||c.nativeUrl.length>2048||!['refId','projectId'].every(k=>c[k]===null||typeof c[k]==='string'&&c[k].length>0&&c[k].length<=128&&!/[\s\x00-\x1f]/.test(c[k]))))throw Error('invalid-frame-current');
    const cr=dto.currentRef;
    if(cr!==undefined&&cr!==null&&(!cr||typeof cr!=='object'||Array.isArray(cr)||!c||cr.id!==c.refId||typeof cr.id!=='string'||typeof cr.displayTitle!=='string'||!(cr.nativeTitle===null||typeof cr.nativeTitle==='string')||!(cr.nativeUrl===null||typeof cr.nativeUrl==='string')||typeof cr.available!=='boolean'||!['PROJECT','NONE','UNKNOWN'].includes(cr.membership)||!(cr.projectId===null||typeof cr.projectId==='string')||(cr.membership==='PROJECT')!==(typeof cr.projectId==='string')||!(cr.segment===null||Number.isSafeInteger(cr.segment)&&cr.segment>=0)))throw Error('invalid-frame-current-ref');
    const pageOK=p=>p&&Array.isArray(p.items)&&Number.isSafeInteger(p.total)&&Number.isSafeInteger(p.offset)&&Number.isSafeInteger(p.limit)&&p.total>=0&&p.offset>=0&&p.limit>0&&p.limit<=200&&p.items.length<=p.limit&&(!Object.hasOwn(p,'paged')||p.paged===true)&&typeof p.hasMore==='boolean'&&p.hasMore===(p.offset+p.items.length<p.total);
    if(!Number.isSafeInteger(dto.navigation.maxSegment)||dto.navigation.maxSegment<0||dto.navigation.hasNewer!==(dto.segment>0)||dto.navigation.hasOlder!==(dto.segment<dto.navigation.maxSegment)||!pageOK(dto.groups)||dto.groups.limit>24||!['noProject','unknown'].every(k=>pageOK(dto.entries?.[k]))||dto.groups.items.some(g=>!['current','old','unknown'].every(k=>pageOK(g.lists?.[k])))||dto.selection&&!pageOK(dto.selection)||new TextEncoder().encode(JSON.stringify(dto)).length>65536)throw Error('invalid-frame-projection');
    if(dto.currentProject!==undefined&&(surface.role!=='sidebar'||!dto.currentProject||dto.currentProject.id!==c?.projectId||dto.groups.items.some(g=>g.id===dto.currentProject.id)||!['current','old','unknown'].every(k=>pageOK(dto.currentProject.lists?.[k]))))throw Error('invalid-frame-current-project');
    if(dto.search!==undefined&&(!pageOK(dto.search)||dto.search.limit>24||typeof dto.search.query!=='string'||dto.search.query.length>200||!(dto.search.projectId===null||typeof dto.search.projectId==='string'&&dto.search.projectId.length>0&&dto.search.projectId.length<=128)))throw Error('invalid-frame-search');
    if(dto.search){searchProjectMap(dto.search.items,dto.groups.items);let count=0;const ids=new Set();for(const ref of dto.search.items){if(ref.kind==='project')continue;if(ref.snippetMatches===undefined)continue;if(!Array.isArray(ref.snippetMatches)||ref.snippetMatches.length<1||ref.snippetMatches.length>100)throw Error('invalid-frame-snippets');for(const value of ref.snippetMatches){if(!value||Object.getPrototypeOf(value)!==Object.prototype||Reflect.ownKeys(value).sort().join(',')!=='id,preview'||typeof value.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(value.id)||['__proto__','constructor','prototype'].includes(value.id)||ids.has(value.id)||typeof value.preview!=='string'||value.preview.length>160||++count>100)throw Error('invalid-frame-snippets');ids.add(value.id);}}}
    if(dto.workingSet!==undefined&&(!pageOK(dto.workingSet)||dto.workingSet.limit>24||!(dto.workingSet.currentRefId===null||typeof dto.workingSet.currentRefId==='string'&&dto.workingSet.currentRefId.length>0&&dto.workingSet.currentRefId.length<=128)))throw Error('invalid-frame-working-set');
    if(dto.search!==undefined&&dto.workingSet!==undefined)throw Error('conflicting-frame-lists');
    if(snapshot?.scope===dto.scope&&dto.workingSet&&(!view.worksetOpen||searchQuery!==null||dto.workingSet.offset!==frameWorkingSetOffset))return;
    if(snapshot?.scope===dto.scope&&dto.search&&(searchQuery===null||dto.search.query!==searchQuery||dto.search.projectId!==searchTheme||dto.search.offset!==frameSearchOffset))return;
    if(snapshot?.scope===dto.scope&&(interacting()||updateTimer!==null)){pendingUpdate=[dto,null,null,null,'frame',currentEntry,requestContext,projectionRequest];return;}
    // A foreground confirmation can arrive during a menu gesture. Refresh
    // capabilities on the exact same owner page without replacing hit targets.
    // Never skip a changed projection, expiry, return intent or pending edit.
    if(refined&&surface.role==='workspace'&&!requestContext&&!currentEntry&&view?.mode==='workspace'&&
       !pendingUpdate&&!pendingRender&&!frameRowPaging&&!workingSetPending&&
       !horizonPending&&!compactPending&&!dto.search&&searchQuery===null&&
       ((!frameWindowsSuspended&&!dto.workingSet&&!view.worksetOpen)||
        (view.worksetOpen&&dto.workingSet&&!frameWorkingSetWaiting&&dto.workingSet.offset===frameWorkingSetOffset))&&
       roots?.workspace?.scroller?.isConnected&&dto.scope===snapshot?.scope&&
       JSON.stringify(dto)===JSON.stringify(frameProjection)&&refreshNavigationPlans()){
      const root=roots.workspace.shadow;
      try{onFrameRendered(dto,{cards:root.querySelectorAll('[data-theme-id]').length,rows:root.querySelectorAll('[data-ref-id]').length});}catch{}
      return;
    }
    // Refresh all search rows and the project label without detaching the
    // typing target. Scope, policy, presentation and route changes still use
    // the full path. Projection validation and stale-query checks run first.
    const searchPaint=frameSearchPaint,nextContext=searchPaint&&dto.search?searchContext(dto):null;
    if(dto.search&&!currentEntry&&!requestContext?.resetScroll&&surface.role==='workspace'&&view?.mode==='workspace'&&
       searchPaint&&searchPaint.page===roots?.workspace?.scroller&&searchPaint.input.isConnected&&searchPaint.input.value===searchQuery&&
       (searchPaint.context===nextContext||confirmsOpenSearch(searchPaint,dto))){
      const focused=focusState();
      frameProjection=structuredClone(dto);bindFrameGroups(frameProjection);projectionRequest++;frameSearchWaiting=false;
      searchPaint.context=nextContext;searchPaint.display();
      // Result controls are replaced even though the typing target survives.
      // Reuse scoped restoration for paging/snippets without refocusing input.
      if(focused&&focused.key!=='search-input')restoreOwnedFocus(focused);
      const state=workspacePages.get(searchPaint.page),key=searchKey();
      if(state&&state.specialKey!==key){state.specialKey=key;specialScroll.delete(view);searchPaint.page.scrollTop=0;}
      try{onFrameRendered(dto,{cards:searchPaint.page.querySelectorAll('[data-theme-id]').length,rows:searchPaint.page.querySelectorAll('[data-ref-id]').length});}catch{}
      return;
    }
    const selection=dto.selection,key=selection?rowPagingKey(dto,selection.groupId,selection.list):null;
    if(frameRowPaging?.key!==key)frameRowPaging=null;
    const query=requestContext?.query;
    if(selection&&query&&dto.scope===requestContext.scope&&JSON.stringify(dto.viewSession)===requestContext.session&&dto.segment===query.segment&&selection.groupId===(query.groupId??null)&&selection.list===query.list&&selection.offset===(query.rowOffset??0)&&Number.isSafeInteger(query.rowLimit)&&selection.limit<query.rowLimit)frameRowPaging={key,limit:selection.limit};
    const windowContextChanged=frameProjection&&(frameProjection.scope!==dto.scope||frameProjection.segment!==dto.segment||JSON.stringify(frameProjection.viewSession)!==JSON.stringify(dto.viewSession));
    const scopeChanged=snapshot?.scope!==dto.scope;if(snapshot&&scopeChanged)nativeManagement=new Map();const copy=structuredClone(dto);if(scopeChanged||navigationFeedback?.url!==adapter.currentURL())clearNavigationFeedback();resetInteraction(true);sidebarDirty=true;remember();
    const rangeAnchor=!scopeChanged&&windowContextChanged&&horizonPending?.scope===copy.scope?horizonPending.anchor:null;
    const layoutAnchor=rangeAnchor??(!scopeChanged&&!windowContextChanged&&frameProjection.compactRows!==copy.compactRows?workspaceAnchor():null);
    if(scopeChanged||frameProjection?.localAssetAccess!==copy.localAssetAccess)forgetSearch();
    if(snapshot?.scope!==copy.scope){horizonPending=null;horizonError=null;detach();searchQuery=null;searchTheme=null;projectionRequest++;}
    if(copy.segment!==0||copy.search||copy.workingSet)clearTimePolicyNotice(false);
    if(scopeChanged){lastSelected=null;selectionPending=false;clearTimePolicyNotice(false);lastTimePolicyNotice=null;settingsOpen=withdrawnSettings?.scope===copy.scope&&withdrawnSettings.view===views.get(copy.scope)&&focusNow()<=withdrawnSettings.expires;settingsFocus=null;compactPending=null;compactError=null;workingSetPending=null;workingSetError=null;}withdrawnSettings=null;projectionRequest++;frameProjection=copy;if(copy.search)frameSearchWaiting=false;if(copy.workingSet)frameWorkingSetWaiting=false;
    // Presentation-only metadata. This intentionally has no complete refs/index
    // and never enters the prepared Free snapshot or full-snapshot update path.
    snapshot={scope:copy.scope,viewMode:'free',viewSession:copy.viewSession,preferences:{compactRows:{value:copy.compactRows!==false}}};
    // A mounted frame is the workspace presentation; the owner controls its visibility.
    // Initialize its mode without replaying revision-zero show-workspace, which
    // would discard an owner-restored search or working-set query.
    if(!views.has(copy.scope))views.set(copy.scope,{...initialView(),mode:'workspace'});view=views.get(copy.scope);if(resumeLayout&&resumeLayout.segment===copy.segment){restoredScroll.set(view,{target:resumeLayout.scroll,applied:null});restoredSidebarScroll.set(view,{target:resumeLayout.sidebarScroll??0,applied:null});Object.assign(view,{...resumeLayout,oldOpen:new Set(resumeLayout.oldOpen),sidebarOpen:new Set(resumeLayout.sidebarOpen),capacities:new Map(resumeLayout.capacities)});restoreInventoryChoice(view,resumeLayout);sidebarChoices.set(view,new Map(resumeLayout.sidebarChoices??resumeLayout.sidebarOpen.map(id=>[id,true])));if(!Object.hasOwn(resumeLayout,'sidebarChoices'))sidebarLegacy.add(view);else sidebarLegacy.delete(view);}resumeLayout=null;view.segment=copy.segment;if(scopeChanged){view.worksetOpen=!!copy.workingSet;if(copy.workingSet)frameWorkingSetOffset=copy.workingSet.offset;if(copy.search){searchQuery=copy.search.query;searchTheme=copy.search.projectId;frameSearchOffset=copy.search.offset;}}
    // A fresh owner-authorized search can arrive on a new mount (e.g. a
    // native route change). Seed only that supplied scope, never the prior one.
    if(scopeChanged&&copy.search&&searchQuery.trim())startSearchTrail();
    // Only a successfully committed explicit period change starts at the top.
    // Background refresh, four-grid return and saved-layout restore keep position.
    if(requestContext?.resetScroll&&copy.segment===query.segment&&copy.segment!==requestContext.segment){restoredScroll.delete(view);view.scroll=0;}
    if(windowContextChanged)specialScroll.delete(view);
    if(windowContextChanged)for(const key of [...view.capacities.keys()])if(key.startsWith(windowPrefix))view.capacities.delete(key);
    // Special-page DTOs omit expanded card rows. Their background reading
    // refresh must not turn those defaults into a new user capacity choice.
    // Resume only from a current explicit owner read, never cached row data.
    if(scopeChanged||windowContextChanged)frameWindowsSuspended=false;
    if(copy.search||copy.workingSet)frameWindowsSuspended=true;
    else if(requestContext&&requestContext.scope===copy.scope&&requestContext.session===JSON.stringify(copy.viewSession)&&query.segment===copy.segment&&!query.search&&!query.workingSet)frameWindowsSuspended=false;
    // A previously visible chat may now be in the older part of the same
    // card. Only reveal that exact row, never expand an unrelated project.
    if(rangeAnchor?.refId&&rangeAnchor.projectId&&copy.groups.items.find(g=>g.id===rangeAnchor.projectId)?.lists.old.items.some(r=>r.id===rangeAnchor.refId))view.oldOpen.add('home:'+rangeAnchor.projectId);
    rememberWindowPages(copy);
    bindFrameGroups(copy);
    layout();render();layout();restoreWorkspaceAnchor(layoutAnchor);
    // Report the committed owned DOM, including a deferred interaction update.
    // No title, ID, URL or private text is included in the numeric receipt.
    const renderedRoot=surface.role==='workspace'?roots?.workspace?.shadow:roots?.sidebar?.shadow;
    try{onFrameRendered(dto,{cards:renderedRoot?.querySelectorAll('[data-theme-id]').length??0,rows:renderedRoot?.querySelectorAll('[data-ref-id]').length??0});}catch{}
    if(currentEntry&&!stopped&&frameProjection?.scope===currentEntry.scope&&view.segment===0&&view.mode==='workspace')onCurrentWorkspaceEntry();
  }
  function update(value,now,timeZone,preparedIndex=null){if(value?.protocol==='vaiwl-free-frame/1')throw Error('frame-projection-requires-explicit-consumer');return applyUpdate(value,now,timeZone,preparedIndex);}
  function updatePreparedFree(value,now,timeZone,preparedIndex=null){assertPreparedFreeSnapshot(value);return applyUpdate(value,now,timeZone,preparedIndex,true);}
  function invalidate(reason='binding-invalidated'){
    // Withdrawal still removes every old row, control, capability and focus.
    // Keep only this non-sensitive open intent for a fresh same-scope VIEW
    // within the existing read window; binding loss and stop always discard it.
    withdrawnSettings=reason==='source-revoked'&&frameProjection&&settingsOpen?{scope:frameProjection.scope,view,expires:focusNow()+6000}:null;
    advanceNavigationIntent();clearTimePolicyNotice(false);lastTimePolicyNotice=null;settingsOpen=false;settingsFocus=null;compactPending=null;compactError=null;workingSetPending=null;workingSetError=null;horizonPending=null;horizonError=null;resetInteraction(true);remember();forgetSearch();searchQuery=null;searchTheme=null;snapshot=null;index=null;frameProjection=null;frameRowPaging=null;frameWindowsSuspended=false;projectionRequest++;detach();status={state:'WAITING',reason};adapter.status(status);
  }
  function stop(){if(stopped)return;stopped=true;invalidate('controlled-exit');doc.removeEventListener('focusin',trackFocus);for(const[type,handler]of Object.entries(interactionHandlers))doc.removeEventListener(type,handler,true);win.removeEventListener?.('blur',windowBlur);win.removeEventListener?.('resize',windowResize);if(!framed)restoreFocus();status={state:'STOPPED'};adapter.status(status);}
  function focusSurface(){
    const pane=roots?.[surface?.role],target=surface?.role==='workspace'?pane?.scroller:pane?.shadow.querySelector('[data-focus-key="已保存片段"]')??pane?.shadow.querySelector('button');
    if(stopped||!framed||!frameProjection||surface.role==='workspace'&&view?.mode!=='workspace'||doc.hasFocus?.()!==true||doc.visibilityState==='hidden'||!target?.isConnected||target.disabled||pane.n.style.display==='none')return false;
    target.focus({preventScroll:true});return pane.shadow.activeElement===target;
  }
  function needsNativeProject(projectId){
    if(stopped||!framed||!frameProjection||!view||view.mode!=='workspace'||searchQuery!==null||view.worksetOpen||interacting()||updateTimer!==null||typeof projectId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(projectId)||['__proto__','prototype','constructor'].includes(projectId)||groups.some(group=>group.id===projectId))return false;
    const pane=roots?.[surface.role],viewport=surface.role==='sidebar'?pane?.shadow.querySelector('.themes'):pane?.scroller;
    return !!viewport&&doc.visibilityState!=='hidden'&&!viewport.hidden&&pane.n.style.visibility!=='hidden'&&pane.n.style.display!=='none'&&viewport.getBoundingClientRect().height>0;
  }
  function revealNativeProject({projectId,focus=false}={}){
    if(stopped||!framed||!frameProjection||!view||searchQuery!==null||view.worksetOpen||typeof projectId!=='string'||typeof focus!=='boolean'||interacting()||updateTimer!==null)return false;
    const group=groups.find(g=>g.id===projectId);if(!group)return false;
    if(focus&&(view.mode!=='workspace'||doc.hasFocus?.()===false))return false;
    const initialPane=roots?.[surface.role],initialViewport=surface.role==='sidebar'?initialPane?.shadow.querySelector('.themes'):initialPane?.scroller;
    if(!initialViewport||doc.visibilityState==='hidden'||initialViewport.hidden||initialPane.n.style.visibility==='hidden'||initialPane.n.style.display==='none'||!(initialViewport.getBoundingClientRect().height>0))return false;
    if(surface.role==='sidebar'&&!view.sidebarOpen.has(projectId)){if(!chooseSidebar(projectId,true)){render();return false;}render();}
    const pane=roots?.[surface.role],viewport=surface.role==='sidebar'?pane?.shadow.querySelector('.themes'):pane?.scroller;
    const target=surface.role==='sidebar'?[...(pane?.shadow.querySelectorAll('[data-focus-key]')??[])].find(n=>n.dataset.focusKey==='theme:'+projectId):[...(pane?.shadow.querySelectorAll('[data-theme-id]')??[])].find(n=>n.getAttribute('data-theme-id')===projectId);
    if(!target||!viewport)return false;
    const box=target.getBoundingClientRect(),bounds=viewport.getBoundingClientRect();
    const visible=doc.visibilityState!=='hidden'&&!viewport.hidden&&pane.n.style.visibility!=='hidden'&&pane.n.style.display!=='none'&&bounds.height>0&&box.height>0;
    if(!visible)return false;
    // Native NAV owns only scrolling. It must not bypass member-page loading
    // or acknowledge a focus transfer that the browser did not perform.
    if(nativeSidebar){onSidebarReveal(box);if(focus){if(doc.hasFocus?.()===false)return false;target.focus({preventScroll:true});if(pane.shadow.activeElement!==target)return false;}}
    else {if(surface.role==='workspace')restoredScroll.delete(view);else restoredSidebarScroll.delete(view);if(box.top<bounds.top)viewport.scrollTop+=box.top-bounds.top;else if(box.bottom>bounds.bottom)viewport.scrollTop+=Math.min(box.top-bounds.top,box.bottom-bounds.bottom);if(surface.role==='sidebar')view.sidebarScroll=viewport.scrollTop;else view.scroll=viewport.scrollTop;if(focus){if(doc.hasFocus?.()===false)return false;target.focus({preventScroll:true});if(pane.shadow.activeElement!==target)return false;}emitView();}
    if(surface.role==='sidebar'&&group.lists.current.total>0&&group.lists.current.items.length===0)requestFrame({groupId:projectId,list:'current',rowOffset:0,rowLimit:5});
    return true;
  }
  function present(intent){
    advanceNavigationIntent(intent?.kind==='show-workspace');
    if(stopped||!snapshot||!['show-workspace','enter-reading','show-native-page','search-known','show-working-set'].includes(intent?.kind))return false;
    if(interacting()||updateTimer!==null){pendingPresentation={scope:snapshot.scope,generation:presentationGeneration,intent:{kind:intent.kind,...(intent.kind==='search-known'?{themeId:intent.themeId??null}:{})}};finishInteraction();return true;}
    if(intent?.kind==='show-workspace')showWorkspace(false);else if(['enter-reading','show-native-page'].includes(intent?.kind))enterReading(false);else if(intent?.kind==='search-known')findKnown(intent.themeId??null,false);else if(intent?.kind==='show-working-set')showWorkingSet(false);else return false;return true;}
  // Keep the existing candidate component in light DOM: its own shadow, focus
  // ownership and action guards stay intact. The named slot makes it part of
  // the formal scroll flow instead of a detached panel after the whole frame.
  function attachNativeCandidates(element){
    const pane=roots?.[surface?.role];
    if(stopped||!framed||!pane||element?.ownerDocument!==doc||element.tagName?.toLowerCase()!=='details'||!element.hasAttribute('data-vaiwl-candidate-root'))return false;
    element.setAttribute('slot','native-candidates');if(element.parentNode!==pane.n)pane.n.append(element);return true;
  }
  return Object.freeze({setNativeManagement(items){
    if(!nativeSidebar||stopped||!Array.isArray(items)||items.length>32)return false;
    const next=new Map();for(const item of items){if(typeof item?.projectId!=='string'||!Array.isArray(item.refIds)||item.refIds.length>200||item.refIds.some(id=>typeof id!=='string'))return false;next.set(item.projectId,new Set(item.refIds));}
    if(JSON.stringify([...nativeManagement].map(([id,refs])=>[id,[...refs]]))===JSON.stringify([...next].map(([id,refs])=>[id,[...refs]])))return true;
    nativeManagement=next;sidebarDirty=true;if(view&&snapshot)requestRender();return true;
  },updateNativeSidebarScroll(scroll){if(!nativeSidebar||!view||stopped||!Number.isSafeInteger(scroll)||scroll<0||scroll>1e8)return false;view.sidebarViewport={owner:'native-nav',scroll};emitView();return true;},captureFrameScroll,attachNativeCandidates,focusSurface,setNativeNavigationPending,refreshNavigationPlans,needsNativeProject,workspaceEntered(){
    if(stopped||!framed||!frameProjection||!view)return false;
    advanceNavigationIntent(true,true);
    // The four-grid control returns to the overview. A visibility hint alone
    // does not call this method and cannot close the current presentation.
    const overview=returnToOverview&&surface.role==='workspace'&&(view.worksetOpen||searchQuery!==null);
    if(overview)remember();
    view.mode='workspace';
    if(overview){
      view.worksetOpen=false;searchQuery=null;searchTheme=null;
      frameSearchWaiting=false;frameWorkingSetWaiting=false;
      projectionRequest++;requestFrame();render();
    }
    layout();return true;
  },revealNativeProject,restoreFrameView(value){if(!framed||stopped)return false;resumeLayout=validateFrameResumeView(value);return true;},showTimePolicyNotice,clearTimePolicyNotice,present,updateFrameProjection,update,updatePreparedFree,layout,invalidate,stop,showWorkspace,enterReading,currentRef:()=>current().ref,status:()=>({...status}),view:()=>view,roots:()=>roots});
}
