import {nativeHistoryPresentation} from './native-history-list.mjs';
import {inspectNativeProjectSurface} from './native-project-surface.mjs';
import {CHATGPT_SIDEBAR_SELECTOR,NATIVE_LAYOUT_ATTRIBUTES,profileElement,sidebarBoundaryFailure} from './native-surface-boundary.mjs';
import {CHATGPT_SELECTION_CURRENT_BODY} from './current-body-discovery.mjs';
import {nativeReturnGapRect} from './native-return-gap.mjs';
import {createURLPolicy} from './url-policy.mjs';
import {LEGACY_SURFACE_PROFILE} from './surface-discovery.mjs';
// Package-owned layout seams, not permission selectors. Only these observed
// semantic corridors may lose their own layout box. Native display:contents
// corridors need no override. Unknown wrappers retain their layout ownership.
const projectFlowContent='[data-chatgpt-project-conversation-drop-target] > div > div:has(> div > h1 > button):has(> div form[data-chatgpt-composer]):has(> div > [role="tabpanel"])';
const nativeFlowSeam=Object.freeze({version:'native-flow-seam-v1',rootSelectors:Object.freeze([
 'main [data-app-shell-main-content-layout]',
 'main [data-app-shell-main-content-layout] > [role="main"]',
]),homeComposerBand:'direct-grid-under-native-contents-v1',homeComposerContainer:'nested-native-contents-v1',shellSelectors:Object.freeze([
 'main [data-app-shell-main-content-layout] > [role="main"]',
 projectFlowContent,
 projectFlowContent+' > div:has(> [role="tabpanel"]):has(> div > [role="tablist"])',
 projectFlowContent+' > div > div:has(> form[data-chatgpt-composer])',
 projectFlowContent+' > div > div:has(> [role="tablist"])',
])});
// A streamed home uses the thread-find editor inside its own grid row.
// Require the complete row relationship. The suggestions, editor and native
// controls are not part of the welcome row. Neither marker conveys authority.
const homeForm='form[data-thread-find-composer][data-composer-placement=home]';
const streamedEntry='main [data-anchor-first-row]>div>[data-streamed-home-composer] [data-home-feed-composer] ';
// The observed Chinese desktop surface is a candidate, not an authority profile.
// Unsupported membership/send/risk grammars stay absent; no synthetic NONE/ACK.
export const CHATGPT_OBSERVED_PROFILE=Object.freeze({
 id:'chatgpt-zh-desktop-observed-20261018',revision:14,reconstruction:false,liveVerified:false,
 memberAssociation:'route-linked-project-panel-v1',
 nativeProjectLayout:'panel-after-composer',
 nativeFlowSeam,nativePaneFlow:'pane-v1',
 visibleLayoutBoundary:true,
 sidebarComposition:'partitioned-flow-v1',
 sidebarBoundary:CHATGPT_SIDEBAR_SELECTOR,
 sidebarBoundaryFallback:'nav:not([data-app-navigation-rail]):has([data-app-action-sidebar-section] [data-sidebar-chatgpt-conversation-key])',
 projectListBoundary:'main[data-app-shell-main-surface] :is([data-app-shell-main-content-layout],[data-app-shell-main-pane]) [role="main"]:has(h1 > button):has([role="tabpanel"])',
 regions:Object.freeze({projects:'nav:not([data-app-navigation-rail])',history:'nav:not([data-app-navigation-rail])',members:'[role="tabpanel"]',moveMenu:':not(*)'}),
 controls:'a[href]',conversationControls:'a[href]',maxCandidates:256,
 currentBody:CHATGPT_SELECTION_CURRENT_BODY,
 // Positive draft/file guards only; this does not certify complete input risk.
 inputPresence:Object.freeze({formSelector:'form[data-chatgpt-composer],form[data-thread-find-composer]'}),
 // The return slot must already be a strict descendant of its titlebar.
 // Scope selection to that relation; unrelated native titlebars are not
 // candidates. Multiple slot-bearing titlebars still fail the unique check.
 nativeLayout:Object.freeze({
  header:'[data-app-shell-titlebar]:has([data-app-shell-main-titlebar])',navigationSlot:'[data-app-shell-main-titlebar]',
  readingViewport:'[data-app-action-timeline-scroll]',viewportFocus:'native-scroll-region',viewportMarkers:'empty-div-v1',
  reading:'[data-app-action-timeline-scroll] > :not([data-thread-scroll-footer]):not(div:has(> [data-thread-scroll-footer])):not(div:empty)',
  composer:'[data-app-action-timeline-scroll] > :is([data-thread-scroll-footer],div:has(> [data-thread-scroll-footer]:only-child))',
  historyList:'nav:not([data-app-navigation-rail]) [data-app-action-sidebar-section] > div > div[aria-hidden]:has([data-sidebar-chatgpt-conversation-key])',
  returnPlacement:'header-gap',returnHitRoot:':is([data-app-shell-main-content-layout],[data-app-shell-main-pane])',
  headerLayout:'plain-containers',gapPolicy:'first-empty-header-gap',
 }),
 // The native home composer is centered, outside the welcome region. Never
 // use the whole home main/scroll container: it also owns input and tools.
 nativeHomeLayout:Object.freeze({
  header:'[data-app-shell-titlebar]:has([data-app-shell-main-titlebar])',navigationSlot:'[data-app-shell-main-titlebar]',
  reading:'main [role="main"] .home-composer-anchor, main [data-app-shell-main-pane] [role="main"] > div > div > div > div:has(h1):not(:has(form)):has(+ div form[data-chatgpt-composer],+ div '+homeForm+')',
  composer:'main form[data-chatgpt-composer][data-composer-placement=home],'+streamedEntry+homeForm+':has([contenteditable=true][role=textbox])',
  historyList:'nav:not([data-app-navigation-rail]) [data-app-action-sidebar-section] > div > div[aria-hidden]:has([data-sidebar-chatgpt-conversation-key])',
  returnPlacement:'header-gap',returnHitRoot:':is([data-app-shell-main-content-layout],[data-app-shell-main-pane])',
  headerLayout:'transparent-containers',
 }),
});
export function selectHostSurfaceProfile(id){
 if(id===undefined)return LEGACY_SURFACE_PROFILE;
 if(id===CHATGPT_OBSERVED_PROFILE.id)return CHATGPT_OBSERVED_PROFILE;
 throw Error('unsupported-host-surface-profile');
}

/** One bounded DOM-readiness wait before the first handshake. No account read,
 * retry or authority reuse: a changed document/route must start independently. */
export function waitForNativeLayout({document,profile,timeoutMs=6000,signal=null,onFailure=()=>{}}){
 const href=document.location.href,urlPolicy=createURLPolicy({origin:new URL(href).origin,nativeProjectGrammar:profile?.nativePaneFlow}),route=urlPolicy.parse(href);
 // Candidate route is enough for presentation readiness, never for P identity.
 const project=['project','project-candidate'].includes(route.kind)&&profile?.nativeProjectLayout==='panel-after-composer';
 const layout=route.kind==='home'?profile?.nativeHomeLayout:route.kind==='conversation'||project?profile?.nativeLayout:null;
 if(!layout)return Promise.resolve(true);
 const keys=project?['header','navigationSlot','historyList']:['header','reading','composer','navigationSlot','historyList','returnHitRoot',...(layout.readingViewport?['readingViewport']:[])],win=document.defaultView;
 let failure='layout-check-failed',shape=null,historyProof=null,layoutProof=null;
 const geometryReady=nodes=>{
  layoutProof=null;historyProof=null;
  const history=nodes[keys.indexOf('historyList')],source=profileElement(document,profile,profile.regions.history,route);
  const historyPresentation=nativeHistoryPresentation({document,source,root:history,urlPolicy,onFailure:reason=>{failure='layout-history-'+reason;}});
  if(!historyPresentation)return false;
  // Snapshot the proved run, not just its parent. Never pin preferred roots
  // during preparation: hydration may replace/reorder them before mounting.
  historyProof=[source,history,...historyPresentation.maskRoots];layoutProof=historyProof;
  if(project){const [header,slot]=nodes,result=inspectNativeProjectSurface({document,profile,urlPolicy,header,slot,history,historyPresentation,onFailure:(reason,detail)=>{failure='layout-project-'+reason;shape=detail;}});layoutProof=result?[...layoutProof,...result.proofNodes]:null;return !!result;}
  if(layout.returnPlacement!=='header-gap')return true;
  const byKey=Object.fromEntries(keys.map((key,i)=>[key,nodes[i]])),{header,reading,composer,navigationSlot,historyList,returnHitRoot,readingViewport}=byKey;
  const rect=node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
  let readingRect=rect(reading);
  if(readingViewport){const v=rect(readingViewport),h=rect(header),c=rect(composer),x=Math.max(0,v.x),y=Math.max(0,v.y,h.y+h.height);readingRect={x,y,width:Math.min(win.innerWidth,v.x+v.width)-x,height:Math.min(win.innerHeight,v.y+v.height,c.y)-y};}
  if(!readingViewport&&profile.nativePaneFlow==='pane-v1'&&returnHitRoot.matches('[data-app-shell-main-pane]')){
   const top=Math.max(readingRect.y,header.getBoundingClientRect().bottom);
   readingRect={...readingRect,y:top,height:readingRect.y+readingRect.height-top};
  }
  if(readingRect.width<=0||readingRect.height<=0){failure='layout-geometry-empty';return false;}
  return !!nativeReturnGapRect({document,header,slot:navigationSlot,hitRoot:returnHitRoot,onReject:stage=>{failure='layout-geometry-'+stage;},readingRoot:readingViewport?reading:null,readingViewport:readingViewport??null,viewportFocus:layout.viewportFocus??null,viewportMarkers:layout.viewportMarkers??null,headerLayout:layout.headerLayout??null,gapPolicy:layout.gapPolicy??null,excluded:[historyList,composer],excludedRects:[readingRect]});
 };

 return new Promise(resolve=>{
  let settled=false,observer,timer,stableTimer=null,prior=[],priorHistory=[];const started=win.performance.now();
  const finish=value=>{if(settled)return;settled=true;observer?.disconnect();win.clearTimeout(timer);win.clearTimeout(stableTimer);signal?.removeEventListener('abort',leave);win.removeEventListener('pagehide',leave);win.removeEventListener('popstate',check);win.removeEventListener('hashchange',check);if(value===false)try{onFailure(failure,shape);}catch{}resolve(value);};
  const leave=()=>finish(false);
  const check=()=>{
   const elapsed=win.performance.now()-started;
   if(signal?.aborted||document.location.href!==href||!Number.isFinite(elapsed)||elapsed<0||elapsed>=timeoutMs){finish(false);return;}
   try{
    // Presentation readiness only. Adapter inspection still proves purity,
    // geometry and native control protection after a fresh worker handshake.
    const groups=keys.map(k=>document.querySelectorAll(layout[k]));
    try{shape={counts:project?[Math.min(33,groups[0].length),0,0,Math.min(33,groups[1].length),Math.min(33,groups[2].length),0,0]:groups.map(items=>Math.min(33,items.length)),branches:[...document.querySelectorAll(layout.readingViewport??':not(*)')].slice(0,1).flatMap(v=>[...v.children].slice(0,12).map(n=>{const r=n.getBoundingClientRect(),style=win.getComputedStyle(n);return [['DIV','STYLE','SCRIPT','TEMPLATE','FOOTER','BUTTON'].includes(n.tagName)?n.tagName:'OTHER',style.display!=='none'&&style.visibility==='visible'&&r.width>0&&r.height>0,n.hasAttribute('data-thread-scroll-footer'),!!n.querySelector('[data-chatgpt-conversation-selection-target]'),n.matches('[contenteditable],input,textarea')||!!n.querySelector('[contenteditable],input,textarea'),Math.min(33,n.children.length)];}))};
    // A home layout has six keys; keep the fixed count schema independent of route.
    if(shape?.counts.length===6)shape.counts.push(0);}catch{shape=null;}
    const bad=groups.findIndex(items=>items.length!==1);if(bad>=0)failure='layout-'+(groups[bad].length===0?'missing-':'ambiguous-')+keys[bad];
    let nodes=keys.map(key=>profileElement(document,profile,layout[key],route));if(nodes.some(node=>!node))nodes=[];
    if(nodes.length){const mismatch=keys.findIndex((key,i)=>profileElement(document,profile,layout[key],route)!==nodes[i]);if(mismatch>=0){failure=keys[mismatch]==='historyList'?'layout-sidebar-'+sidebarBoundaryFailure(document,profile):'layout-missing-'+keys[mismatch];nodes=[];}}
    if(nodes.length&&!geometryReady(nodes))nodes=[];
    if(nodes.length){
     // Safe rows can keep changing without ever satisfying the stability
     // interval. Preserve that specific late-readiness reason at the deadline.
     if(priorHistory.length&&(historyProof.length!==priorHistory.length||historyProof.some((node,i)=>node!==priorHistory[i])))failure='layout-history-row-unstable';
     nodes.push(...layoutProof);
    }
    priorHistory=nodes.length?historyProof:[];
    if(nodes.length&&nodes.length===prior.length&&nodes.every((node,i)=>node===prior[i]))return;
    win.clearTimeout(stableTimer);stableTimer=null;prior=nodes;
    if(nodes.length)stableTimer=win.setTimeout(()=>{
     const elapsed=win.performance.now()-started;
     const proved=!signal?.aborted&&document.location.href===href&&Number.isFinite(elapsed)&&elapsed>=0&&elapsed<timeoutMs&&geometryReady(nodes)&&layoutProof.length===nodes.length-keys.length&&layoutProof.every((node,i)=>node===nodes[keys.length+i])&&groups.every((_,i)=>profileElement(document,profile,layout[keys[i]],route)===nodes[i]);
     // Synchronous history/paint work can cross the deadline before the timeout
     // task can run. Admission must use the clock after the complete proof.
     const finishedElapsed=win.performance.now()-started;
     if(proved&&!signal?.aborted&&document.location.href===href&&Number.isFinite(finishedElapsed)&&finishedElapsed>=0&&finishedElapsed<timeoutMs)finish(true);else{prior=[];check();}
    },150);
   }catch{finish(false);}
  };
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>6000){finish(false);return;}
  observer=new win.MutationObserver(check);observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:NATIVE_LAYOUT_ATTRIBUTES});
  signal?.addEventListener('abort',leave,{once:true});win.addEventListener('pagehide',leave);win.addEventListener('popstate',check);win.addEventListener('hashchange',check);timer=win.setTimeout(()=>finish(false),timeoutMs);check();
 });
}

// Compatibility for callers of the original home-only readiness helper.
export const waitForNativeHomeLayout=waitForNativeLayout;
