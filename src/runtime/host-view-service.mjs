import {validWorkingSetEdit} from '../host/working-set-edit.mjs';
import {tokenOK} from '../b1/identity.mjs';
import {isCurrentNavigationPlan,isResolvedControlNavigationPlan} from '../host/current-navigation-plan.mjs';
import {locateFreeProject} from './free-project-location.mjs';
import {validateFrameResumeView,validateResumeQuery,queryForFrameResume} from '../host/frame-resume-state.mjs';
import {prepareHostAutoTimePolicy,hostAutoTimePolicyFresh} from './host-auto-time-policy.mjs';
import {localDay} from '../navigation/projection.mjs';
import {FREE_HORIZONS,initialFreeTimePolicy,setFreeHorizon,coolFreeTimePolicy,enableFreeAutoTimePolicy,relocateFreeSegment} from '../data/free-time-policy.mjs';
import {projectFreeWorkingSet} from './free-working-set-projection.mjs';
import {projectFreeSearch} from './free-search-projection.mjs';
import {createURLPolicy} from '../host/url-policy.mjs';
import {exactHostRecord} from '../host/contract.mjs';
import {createFreeViewOwner} from './free-view-owner.mjs';
import {projectFreeFrame,freeFrameRowDTO} from './free-frame-projection.mjs';
import {withRequestDeadline} from '../data/request-deadline.mjs';
/** One privileged replica per mount, shared by its two granted UI documents.
 * Preparation is polled in bounded RPCs; a pending read is never an empty view. */
export function createHostViewService({ui,readService,decorateProjects=null,navigationURLPolicy=null,workspaceRepository=null,prepareNavigation=null,readNativeManagement=null,openLocalData=null,registerCurrentNavigation=null,nativeCandidatesEnabled=false,nativeSelectionAvailable=true,presentSurface=null,nativeWritePending=()=>false,clock=()=>new Date().toISOString(),maxViews=32,elapsedNow=()=>performance.now(),schedule=setTimeout,cancel=clearTimeout}={}){
 if(typeof nativeSelectionAvailable!=='boolean'||typeof nativeWritePending!=='function'||typeof ui?.withScope!=='function'||!readService||!Number.isInteger(maxViews)||maxViews<1||maxViews>128)throw Error('invalid-host-view-service');
 const views=new Map(),resumes=new Map(),readWindows=new Map();let stopped=false,refreshes=0,reads=0,scopeWork=0,deliverySequence=0,presentationSequence=0;const layoutWrites=new Map();
 // A cancelled owner refresh can settle before its underlying read does.
 // Count both without changing the original deadlines or cancellation guards.
 const ownerReadService=Object.fromEntries(['freeHeader','freePage','version'].map(name=>[name,async(...args)=>{reads++;try{return await readService[name](...args);}finally{reads--;}}]));
 async function refreshOwner(entry,...args){refreshes++;try{const value=await entry.owner.refresh(...args);delete entry.persistedViewRevision;return value;}finally{refreshes--;}}
 // Keep the entire scoped operation counted after its RPC deadline returns.
 async function withScope(...args){scopeWork++;try{return await ui.withScope(...args);}finally{scopeWork--;}}
 const isIdle=()=>!stopped&&scopeWork===0&&layoutWrites.size===0&&refreshes===0&&reads===0&&![...views.values()].some(entry=>entry.pending||entry.autoReading||entry.retryTimer!=null||entry.deferPreparation!=null);
 // A bounded local scheduling opportunity, never snapshot authority. All mounts
 // of a scope share one deadline; a committed publication must precede renewal.
 function liveWindow(scopeKey){
  const window=readWindows.get(scopeKey);if(!window?.active)return false;
  const at=elapsedNow();
  if(!Number.isFinite(at)||at<window.last||at>=window.until||![...views.values()].some(entry=>entry.scopeKey===scopeKey&&entry.readWindow===window&&entry.isCurrent()&&(entry.pending||entry.awaitingDelivery))){window.active=false;return false;}
  window.last=at;return true;
 }
 function reserveRead(entry){
  let window=readWindows.get(entry.scopeKey);
  if(window?.used&&!liveWindow(entry.scopeKey))return;
  if(!window?.active){if(!window&&readWindows.size>=maxViews)return;const at=elapsedNow();if(!Number.isFinite(at))return;window={used:true,active:true,last:at,until:at+1000};readWindows.set(entry.scopeKey,window);}
  entry.readWindow=window;
 }
 function releaseRead(entry,window=entry.readWindow,generation=entry.prepareGeneration){if(entry.prepareGeneration!==generation||entry.readWindow!==window)return;entry.awaitingDelivery=false;entry.readWindow=null;liveWindow(entry.scopeKey);}

 // Presentation belongs to the authorized document/scope/role, not its SPA route.
 // Every read still obtains a fresh current grant through withScope; no page data or grant is resumed.
 const resumeKey=(context,role=context.role)=>JSON.stringify([context.parentFrame.tabId,context.parentFrame.documentId,context.scope.key,role]);
 function resumeFor(context,role=context.role){
  const time=elapsedNow();for(const [key,value]of resumes)if(time<value.at||time-value.at>=1800000||value.tabId===context.parentFrame.tabId&&value.documentId===context.parentFrame.documentId&&value.scopeKey!==context.scope.key)resumes.delete(key);
  return resumes.get(resumeKey(context,role));
 }
 function rememberResume(context,query,session,view){
  const key=resumeKey(context),prior=resumeFor(context),validatedQuery=validateResumeQuery(query);
  if(!context.isCurrent())return;
  // Search/working-set queries share the workspace layout. A native route can
  // replace the frame before its coalesced SAVE arrives; retain only the last
  // acknowledged presentation, never rows or grants. Late SAVE still requires
  // the exact new query below, and ordinary pagination remains independent.
  const sameSession=prior&&['H','T','Z','policyRevision'].every(k=>prior.session[k]===session[k]);
  const specialTransition=prior&&(prior.query.search||prior.query.workingSet||validatedQuery.search||validatedQuery.workingSet)&&
   [['segment',0],['offset',0],['limit',24]].every(([k,fallback])=>(prior.query[k]??fallback)===(validatedQuery[k]??fallback));
  const sameQuery=prior&&JSON.stringify(prior.query)===JSON.stringify(validatedQuery),retain=sameSession&&(sameQuery||specialTransition);
  // A plain same-query VIEW does not supersede an in-flight layout SAVE.
  // New query/time basis or explicit SAVE does; the token never leaves owner RAM.
  const layoutIntent=view===undefined&&sameSession&&sameQuery?prior.layoutIntent:{};
  const record={tabId:context.parentFrame.tabId,documentId:context.parentFrame.documentId,scopeKey:context.scope.key,at:elapsedNow(),query:validatedQuery,session:structuredClone(session),view:view??(retain?prior.view:null)??null,layoutIntent};
  resumes.delete(key);resumes.set(key,record);while(resumes.size>32)resumes.delete(resumes.keys().next().value);
 }
 const persistent=context=>context.scope.storage!=='session'&&typeof workspaceRepository?.viewOnly==='function'&&typeof workspaceRepository?.saveView==='function';
 function roleLayout(value,role){
  if(!value)return null;const {freeSession,...layout}=value,prefix=role+'|';
  layout.sidebarScroll??=0;
  if(role!=='sidebar')delete layout.sidebarViewport;
  if(layout.inventoryChoices)layout.inventoryChoices=layout.inventoryChoices.filter(([owner])=>owner===(role==='sidebar'?'side':'home'));
  // The sidebar has no historical-segment navigator. Main workspace history
  // and scroll belong only to workspace; restoring them here hides recent
  // projects after a new document even though its own choices survived.
  if(role==='sidebar'){layout.segment=0;layout.scroll=0;}
  layout.oldOpen=(layout.oldOpen??[]).filter(k=>role==='sidebar'?k.startsWith('side:'):!k.startsWith('side:')).slice(-256);
  layout.capacities=(layout.capacities??[]).flatMap(([key,n])=>key.startsWith(prefix)?[[key.slice(prefix.length),n]]:!key.includes('|')&&role==='workspace'?[[key,n]]:[]).slice(-256);
  return validateFrameResumeView(layout);
 }
 async function savePersistentLayout(context,entry,view,session,query,guard){
  const key=context.scope.key,previous=layoutWrites.get(key)??Promise.resolve();
  if(layoutWrites.size>=32&&!layoutWrites.has(key))throw Error('layout-save-capacity');
  const job=previous.catch(()=>{}).then(async()=>{
   if(!guard())throw Error('stale-view-resume');
   const stored=await workspaceRepository.viewOnly(context.scope,{guard});if(!guard())throw Error('stale-view-resume');
   if(stored.diagnostics?.view)throw Error('corrupt-view');
   const prior=stored.view?.value??{segment:0,oldOpen:[],sidebarOpen:[],capacities:[],scroll:0,sidebarScroll:0,sidebarVisible:true};
   const side=context.role==='sidebar',prefix=context.role+'|',ownOld=k=>side?k.startsWith('side:'):!k.startsWith('side:');
   const capacities=view.capacities.filter(([key])=>!key.startsWith('frame-page:'));
   if((query.offset??0)!==0||(query.limit??8)!==8)capacities.push(['frame-page:'+JSON.stringify([query.offset??0,query.limit??8]),1]);
   const merged={...prior,oldOpen:[...prior.oldOpen.filter(k=>!ownOld(k)),...view.oldOpen.filter(ownOld)],capacities:[...prior.capacities.filter(([k])=>!k.startsWith(prefix)&&(side||k.includes('|'))),...capacities.map(([k,n])=>[prefix+k,n])]};
   if(view.inventoryChoices){const owner=side?'side':'home';merged.inventoryChoices=[...(prior.inventoryChoices??[]).filter(([key])=>key!==owner),...view.inventoryChoices.filter(([key])=>key===owner)];}
   if(side)Object.assign(merged,{sidebarScroll:view.sidebarScroll,sidebarOpen:view.sidebarOpen,sidebarVisible:view.sidebarVisible,...(view.sidebarViewport?{sidebarViewport:view.sidebarViewport}:{}),...(view.sidebarChoices?{sidebarChoices:view.sidebarChoices}:{})});
   else Object.assign(merged,{segment:view.segment,scroll:view.scroll,freeSession:session});
   const result=await workspaceRepository.saveView(context.scope,merged,stored.view?.revision??0,{guard});
   if(result?.ok===true&&guard())entry.persistedViewRevision=result.revision;
   return result;
  });layoutWrites.set(key,job);try{return await job;}finally{if(layoutWrites.get(key)===job)layoutWrites.delete(key);}
 }
 async function resume(input,sender){
  let m,active=true;const started=elapsedNow();try{m=structuredClone(input);const write=m?.type==='HOST_UI_SAVE_VIEW';if(!['HOST_UI_RESUME','HOST_UI_SAVE_VIEW'].includes(m?.type)||!exactHostRecord(m,write?['v','type','grantId','mountId','view','expectedQuery']:['v','type','grantId','mountId'])||m.v!==1)throw Error('invalid-view-resume');if(write){m.view=validateFrameResumeView(m.view);m.expectedQuery=validateResumeQuery(m.expectedQuery);}
   return await withRequestDeadline(()=>withScope({sender,grantId:m.grantId,mountId:m.mountId},async context=>{
    if(!active||elapsedNow()-started<0||elapsedNow()-started>=6000)throw Error('expired-view-resume');
    const old=resumeFor(context);if(!context.isCurrent())throw Error('stale-view-resume');
    if(!write){
     if(old)return {ok:true,resume:{query:structuredClone(old.query),view:old.view?structuredClone(old.view):null}};
     if(!persistent(context))return {ok:true,resume:null};
     const guard=()=>active&&elapsedNow()-started<6000&&context.isCurrent();
     const stored=await workspaceRepository.viewOnly(context.scope,{guard});if(!guard())throw Error('stale-view-resume');
     const layout=stored.diagnostics?.view?null:roleLayout(stored.view?.value,context.role);
     if(!layout)return {ok:true,resume:null};
     const query=queryForFrameResume(layout,context.role);layout.capacities=layout.capacities.filter(([key])=>!key.startsWith('frame-page:'));
     // Durable history layout includes its frozen time basis. It is owner-read
     // only after fresh scope authorization; the frame cannot supply a session.
     if(stored.view.value.freeSession)rememberResume(context,query,stored.view.value.freeSession,layout);
     return {ok:true,resume:{query,view:layout}};
    }
    const entry=views.get(m.mountId),current=entry?.owner.current();
    if(!old||JSON.stringify(m.expectedQuery)!==JSON.stringify(old.query)||!current||entry.pending||entry.error||entry.scopeKey!==context.scope.key||entry.scopeGrantId!==context.scopeGrantId||m.view.segment!==(old.query.segment??0))throw Error('stale-view-resume');
    rememberResume(context,old.query,current.snapshot.viewSession,m.view);
    if(persistent(context)){const intent=resumes.get(resumeKey(context)).layoutIntent;const guard=()=>active&&elapsedNow()-started>=0&&elapsedNow()-started<6000&&context.isCurrent()&&views.get(m.mountId)===entry&&resumes.get(resumeKey(context))?.layoutIntent===intent;const saved=await savePersistentLayout(context,entry,m.view,current.snapshot.viewSession,old.query,guard);return saved?.ok===true?{ok:true}:{ok:false,reason:'layout-save-unavailable'};}
    return {ok:true};
   }),{now:elapsedNow,schedule,cancel});
  }catch{return {ok:false,reason:'view-resume-unavailable'};}finally{active=false;}
 }
 const retryableRead=error=>['snapshot-revision-changed','stale-free-page'].includes(error);
 const reason=error=>/^[a-z0-9-]{1,80}$/.test(error?.message)?error.message:'free-view-unavailable';
 function remove(id){const entry=views.get(id);if(entry){entry.prepareGeneration=(entry.prepareGeneration??0)+1;cancel(entry.retryTimer);cancel(entry.prepareTimer);entry.checkPreparation=null;entry.deferPreparation=null;entry.owner.stop();views.delete(id);liveWindow(entry.scopeKey);}}
 function begin(entry){
  cancel(entry.prepareTimer);cancel(entry.retryTimer);entry.retryTimer=null;entry.deferPreparation=null;entry.error=null;entry.retryToken=null;entry.pending=true;entry.awaitingDelivery=false;
  const generation=entry.prepareGeneration=(entry.prepareGeneration??0)+1,started=elapsedNow();let retries=0;
  const current=()=>entry.prepareGeneration===generation&&entry.isCurrent();
  const completed=()=>{cancel(entry.prepareTimer);entry.prepareTimer=null;entry.checkPreparation=null;};
  entry.checkPreparation=()=>{
   const elapsed=elapsedNow()-started;if(Number.isFinite(elapsed)&&elapsed>=0&&elapsed<30000)return false;
   if(current()){entry.prepareGeneration++;cancel(entry.retryTimer);entry.retryTimer=null;entry.deferPreparation=null;entry.pending=false;entry.error='read-budget-exhausted';releaseRead(entry);completed();entry.owner.invalidate();}
   return true;
  };
  entry.prepareTimer=schedule(()=>{if(current())entry.checkPreparation?.();},30000);
  const queueRetry=()=>{
   if(!current()||entry.checkPreparation?.())return;
   cancel(entry.retryTimer);entry.retryTimer=null;
   const elapsed=elapsedNow()-started;
   if(!Number.isFinite(elapsed)||elapsed<0||elapsed>=30000){entry.deferPreparation=null;entry.pending=false;entry.error='read-budget-exhausted';return;}
   // Coalesce real publications into this already-counted retry, never a new
   // attempt or lifetime. An endless stream reaches the same absolute deadline.
   entry.retryTimer=schedule(()=>{
    if(!current())return;
    entry.retryTimer=null;entry.deferPreparation=null;
    const elapsed=elapsedNow()-started;
    if(!Number.isFinite(elapsed)||elapsed<0||elapsed>=30000){entry.pending=false;entry.error='read-budget-exhausted';return;}
    if(nativeWritePending(entry.scopeKey)){reserveRead(entry);entry.deferPreparation=queueRetry;queueRetry();return;}
    run();
   },Math.min(50,30000-elapsed));
  };
  const run=()=>{
   if(!current())return;
   reserveRead(entry);
   refreshOwner(entry).then(()=>{if(!current()||entry.checkPreparation?.())return;completed();entry.pending=false;entry.awaitingDelivery=true;if(elapsedNow()-started>=30000)entry.error='read-budget-exhausted';},error=>{
    if(!current()||entry.checkPreparation?.())return;
    if(['snapshot-revision-changed','stale-free-page'].includes(error?.message)&&retries<2&&elapsedNow()-started<29950){retries++;entry.deferPreparation=queueRetry;queueRetry();return;}
    releaseRead(entry);completed();entry.pending=false;entry.error=reason(error);
   });
  };if(nativeWritePending(entry.scopeKey)===true){
   // Reserve the existing bounded scope window while the accepted write drains.
   // Otherwise each next directory publication can postpone the first read.
   // This does not cancel that write or defer current-body/send observations.
   reserveRead(entry);entry.deferPreparation=queueRetry;queueRetry();
  }else run();
 }
 async function handle(input,sender){
  let message;try{message=structuredClone(input);sender=structuredClone(sender);}catch{return {ok:false,reason:'invalid-ui-view'};}
  if(!exactHostRecord(message,['v','type','grantId','mountId','query',...(Object.hasOwn(message??{},'locateProjectId')?['locateProjectId']:[]),...(Object.hasOwn(message??{},'retryToken')?['retryToken']:[])])||message.v!==1||message.type!=='HOST_UI_VIEW'||!message.query||Object.getPrototypeOf(message.query)!==Object.prototype||Reflect.ownKeys(message.query).some(k=>!['segment','offset','limit','groupId','list','rowOffset','rowLimit','rowWindows','search','workingSet'].includes(k)))return {ok:false,reason:'invalid-ui-view'};
  if(Object.hasOwn(message,'retryToken')&&(!tokenOK(message.retryToken)||Object.hasOwn(message,'locateProjectId')))return {ok:false,reason:'invalid-ui-view'};
  if(Object.hasOwn(message,'locateProjectId')&&(message.query.search!==undefined||message.query.workingSet!==undefined))return {ok:false,reason:'invalid-ui-view'};
  if(message.query.search!==undefined&&message.query.workingSet!==undefined)return {ok:false,reason:'invalid-ui-view'};
  let active=true,delivery=null;const started=elapsedNow();
  const check=()=>{if(!active||elapsedNow()-started>=6000)throw Error('ui-view-expired');};
  try{const result=await withRequestDeadline(()=>withScope({sender,grantId:message.grantId,mountId:message.mountId},async context=>{
   check();for(const [id,entry]of views)if(!entry.isCurrent())remove(id);
   let entry=views.get(message.mountId);
   if(entry&&(entry.scopeKey!==context.scope.key||entry.scopeGrantId!==context.scopeGrantId)){remove(message.mountId);entry=null;}
   if(Object.hasOwn(message,'retryToken')){
    if(!entry||!retryableRead(entry.error)||entry.retryToken!==message.retryToken)return {ok:false,reason:'stale-view-retry'};
    // Consume before starting work: another frame or replay cannot renew this
    // attempt's original 30-second lifetime or its two internal retries.
    begin(entry);
   }
   if(!entry){
    if(views.size>=maxViews)throw Error('free-view-capacity');
    const ownerCurrent=context.isMountCurrent??context.isCurrent;
    entry={scopeKey:context.scope.key,scopeGrantId:context.scopeGrantId,parentFrame:context.parentFrame,isCurrent:ownerCurrent,pending:false,error:null,presentation:{revision:0,intent:{kind:'show-workspace'}},
     owner:createFreeViewOwner({readService:ownerReadService,scope:context.scope,guard:ownerCurrent,clock,elapsedNow,schedule,cancel,initialSession:(resumeFor(context,'workspace')?.query.segment??0)>0?resumeFor(context,'workspace').session:null})};
    views.set(message.mountId,entry);begin(entry);
   }
   entry.pageRequests??=new Map();const requestToken={};entry.pageRequests.set(context.role,requestToken);
   if(entry.currentEntryPending&&context.role==='workspace'&&((message.query.segment??0)!==0||message.query.search!==undefined||message.query.workingSet!==undefined))entry.currentEntryEligible=false;
   entry.checkPreparation?.();
   const withdrawal=entry.owner.projectionWithdrawn()?{clearProjection:true}:{};
   if(entry.pending||entry.autoReading)return {ok:true,state:'preparing',retryAfterMs:50,...withdrawal};
   if(entry.error){if(retryableRead(entry.error)&&!entry.retryToken)entry.retryToken=crypto.randomUUID();return {ok:false,reason:entry.error,...withdrawal,...(retryableRead(entry.error)?{retryToken:entry.retryToken}:{})};}
   delivery={entry,role:context.role,window:entry.readWindow,generation:entry.prepareGeneration};
   const current=entry.owner.current(),generation=entry.prepareGeneration;if(!current)throw Error('stale-free-view');
   const version=await readService.version(context.scope,{guard:()=>active&&context.isCurrent()});check();
   // The other surface may have begun or completed preparation while this
   // version read waited. Its old snapshot cannot restart that preparation.
   if(entry.prepareGeneration!==generation||entry.pending||entry.owner.current()!==current)return {ok:true,state:'preparing',retryAfterMs:50};
   const value=current.snapshot;
   const elapsed=Date.parse(clock()),evaluated=Date.parse(value.evaluatedAt),freshnessChanged=[...(value.calibrationDeadlines??[]),...(value.activityFreshness?.deadlines??[])].some(deadline=>Date.parse(deadline)>evaluated&&Date.parse(deadline)<=elapsed);
   if(freshnessChanged||version.nativeRevision!==value.revision||version.revision!==value.workspaceRevision||version.evidenceRevision!==value.evidenceRevision||version.viewRevision!==(entry.persistedViewRevision??value.viewRevision)){begin(entry);return {ok:true,state:'preparing',retryAfterMs:50};}
   if(entry.pageRequests.get(context.role)!==requestToken)throw Error('stale-view-delivery');
   const {search,workingSet,...frameQuery}=message.query;
   const locating=Object.hasOwn(message,'locateProjectId');if(locating)validateResumeQuery(message.query);
   const location=locating?locateFreeProject(current,{projectId:message.locateProjectId,segment:frameQuery.segment??0,limit:frameQuery.limit??24}):null;
   const effectiveQuery=location?{...message.query,offset:location.offset}:message.query;
   const nativeUrl=context.parentFrame.actualURL,urlPolicy=context.scope.kind==='browser-local'&&navigationURLPolicy?navigationURLPolicy:createURLPolicy({origin:new URL(nativeUrl).origin}),route=urlPolicy.parse(nativeUrl);
   const selected=current.index.at(nativeUrl),ref=selected.ref??(route.kind==='conversation'?current.index.byId(route.conversationId):null);
   const routeProjects=['project','project-candidate'].includes(route.kind)?current.snapshot.groups.filter(group=>typeof group.nativeUrl==='string'&&urlPolicy.sameTarget(group.nativeUrl,nativeUrl)):[];
   const mismatchedContainer=context.scope.kind==='browser-local'&&route.kind==='conversation'&&route.containerHint&&route.containerHint!==ref?.projectId;
   const currentProjectId=ref?.membership==='PROJECT'&&!mismatchedContainer?ref.projectId:routeProjects.length===1?routeProjects[0].id:null;
   const page=projectFreeFrame(current,{...frameQuery,...(location?{offset:location.offset}:{}),role:context.role},{currentProjectId});check();
   if(decorateProjects&&context.scope.kind==='browser-local')decorateProjects(context,page.currentProject?[page.currentProject,...page.groups.items]:page.groups.items);
   if(search!==undefined)page.search=projectFreeSearch(current,search);
   if(workingSet!==undefined)page.workingSet=projectFreeWorkingSet(current,workingSet);
   page.presentation=structuredClone(entry.presentation);
   // Display guidance only; the asset services independently recheck authority.
   if(context.scope.kind==='browser-local')page.localAssetAccess=context.scope.storage==='personal'?'available':'confirmation-required';
   // A false-only restriction is display guidance, never native authority.
   if(!nativeSelectionAvailable)page.nativeSelectionAvailable=false;

   page.current={nativeUrl,refId:ref?.id??null,projectId:currentProjectId};
   page.currentRef=ref?freeFrameRowDTO(ref):null;
   if(context.scope.kind==='browser-local'&&context.role==='workspace'){
    const saved=new Set(current.snapshot.preferences?.workingSet?.value?.refs??[]);
    const mark=row=>{if(row&&row.kind!=='project'&&saved.has(row.id))row.inWorkingSet=true;};
    if(saved.size){
     for(const group of [...page.groups.items,...(page.currentProject?[page.currentProject]:[])]){
      for(const list of Object.values(group.lists))list.items.forEach(mark);
     }
     for(const list of Object.values(page.entries))list.items.forEach(mark);
     page.selection?.items.forEach(mark);page.search?.items.forEach(mark);mark(page.currentRef);
    }
   }
   const navigation=[];
   const result={ok:true,state:'ready',page,navigation,...(locating?{location:{projectId:message.locateProjectId,found:location!==null}}:{}),...(nativeCandidatesEnabled?{nativeCandidates:true}:{})};
   if(new TextEncoder().encode(JSON.stringify(result)).length>65536)throw Error('free-frame-page-too-large');
   if(context.role==='workspace')entry.currentEntryEligible=page.segment===0&&search===undefined&&workingSet===undefined;
   check();if(!context.isCurrent())throw Error('stale-view-resume');if(!locating)rememberResume(context,effectiveQuery,current.snapshot.viewSession);
   // Retire action capabilities for the old page before publishing a new one.
   registerCurrentNavigation?.({context,grantId:message.grantId,mountId:message.mountId,navigation:[]});
   if(!Number.isSafeInteger(deliverySequence+1))throw Error('view-receipt-capacity');
   result.deliveryId=++deliverySequence;
   // The deadline belongs to the evaluated snapshot. If it crosses while
   // projecting/delivering this reply, retain it so the frame can reprepare.
   // Filtering against the send clock would silently erase that obligation.
   const deadlines=[...(value.calibrationDeadlines??[]),...(value.activityFreshness?.deadlines??[])].map(Date.parse).filter(t=>Number.isFinite(t)&&t>evaluated);
   result.refreshAt=deadlines.length?new Date(Math.min(...deadlines)).toISOString():null;
   if(new TextEncoder().encode(JSON.stringify(result)).length>65536)throw Error('free-frame-page-too-large');
   entry.deliveries??=new Map();entry.deliveries.set(context.role,{id:result.deliveryId,grantId:message.grantId,scopeGrantId:context.scopeGrantId,route:context.parentFrame.actualURL,generation:entry.prepareGeneration,requestToken,published:false,page:structuredClone(page)});
   return result;
  }),{now:elapsedNow,schedule,cancel});
   const published=delivery?.entry.deliveries?.get(delivery?.role);if(result?.ok===true&&result.state==='ready'&&published?.id===result.deliveryId)published.published=true;
   // Record only after the final withScope validation succeeds. This means
   // worker delivery, not renderer paint; keep no query, IDs or row content.
   if(delivery?.role==='workspace'&&result?.ok===true&&result.state==='ready'&&delivery.entry.isCurrent()&&delivery.generation===delivery.entry.prepareGeneration){
    const p=result.page,num=n=>Number.isSafeInteger(n)&&n>=0?n:null,evidence=typeof p.evidenceRevision==='string'&&/^\d+:\d+$/.test(p.evidenceRevision)?p.evidenceRevision.split(':').map(numString=>num(Number(numString))):num(p.evidenceRevision);
    if(new TextEncoder().encode(JSON.stringify(result)).length>65536)throw Error('free-frame-page-too-large');
    delivery.entry.workspaceReceipt={deliveryId:result.deliveryId,phase:'sent',cards:null,rows:null};
    delivery.entry.lastWorkspaceDelivery={versions:[num(p.revision),num(p.workspaceRevision),evidence,num(p.viewRevision)],segment:num(p.segment),inventory:[p.inventory?.projects,p.inventory?.refs].map(num),groups:[p.groups.total,p.groups.items.length].map(num),noProject:[p.entries.noProject.total,p.entries.noProject.items.length].map(num),unknown:[p.entries.unknown.total,p.entries.unknown.items.length].map(num)};
   }
   return result;}catch(error){return {ok:false,reason:reason(error)};}finally{active=false;if(delivery)releaseRead(delivery.entry,delivery.window,delivery.generation);}
 }
 // Presentation-only native management evidence uses the exact granted parent
 // document. It is independent of VIEW availability and navigation plan success.
 // Opens the existing extension-owned confirmation UI; never unlocks data.
 async function localData(input,sender){
  if(!exactHostRecord(input,['v','type','grantId','mountId'])||input.v!==1||input.type!=='HOST_UI_LOCAL_DATA')return {ok:false};
  let active=true;
  try{return await withRequestDeadline(()=>withScope({sender,grantId:input.grantId,mountId:input.mountId},async context=>{
   if(context.role!=='sidebar'||typeof openLocalData!=='function')return {ok:false};
   const guard=()=>active&&context.isCurrent();
   return {ok:await openLocalData({parentFrame:context.parentFrame,guard})===true&&guard()};
  }),{timeoutMs:1000,now:elapsedNow,schedule,cancel});}catch{return {ok:false};}finally{active=false;}
 }
 async function nativeManagement(input,sender){
  if(!exactHostRecord(input,['v','type','grantId','mountId'])||input.v!==1||input.type!=='HOST_UI_NATIVE_MANAGEMENT')return {ok:false};
  let active=true;
  try{return await withRequestDeadline(()=>withScope({sender,grantId:input.grantId,mountId:input.mountId},async context=>{
   if(context.role!=='sidebar'||!readNativeManagement)return {ok:true,items:[]};
   const items=await readNativeManagement({parentFrame:context.parentFrame,binding:context.binding});
   if(!active||!context.isCurrent()||!Array.isArray(items)||items.length>32)throw Error('stale-native-management');
   const seen=new Set();for(const item of items){if(!exactHostRecord(item,['projectId','refIds'])||!tokenOK(item.projectId)||seen.has(item.projectId)||!Array.isArray(item.refIds)||item.refIds.length>200||item.refIds.some(id=>!tokenOK(id))||new Set(item.refIds).size!==item.refIds.length)throw Error('invalid-native-management');seen.add(item.projectId);}
   return {ok:true,items};
  }),{timeoutMs:1000,now:elapsedNow,schedule,cancel});}catch{return {ok:false};}finally{active=false;}
 }
 async function navigationPlans(input,sender){
  let m,active=true;const started=elapsedNow();
  try{m=structuredClone(input);if(!exactHostRecord(m,['v','type','grantId','mountId','deliveryId'])||m.v!==1||m.type!=='HOST_UI_NAVIGATION_PLANS'||!Number.isSafeInteger(m.deliveryId)||m.deliveryId<1)throw Error('invalid-navigation-delivery');
   return await withRequestDeadline(()=>withScope({sender,grantId:m.grantId,mountId:m.mountId},async context=>{
    const entry=views.get(m.mountId),delivery=entry?.deliveries?.get(context.role),actionToken={};
    const checkDelivery=()=>{if(!active||elapsedNow()-started>=6000||!context.isCurrent()||views.get(m.mountId)!==entry||entry?.deliveries?.get(context.role)!==delivery||!delivery?.published||delivery.id!==m.deliveryId||delivery.grantId!==m.grantId||delivery.scopeGrantId!==context.scopeGrantId||delivery.route!==context.parentFrame.actualURL||delivery.generation!==entry.prepareGeneration||delivery.requestToken!==entry.pageRequests.get(context.role)||entry.pending||entry.error)throw Error('stale-navigation-delivery');};
    // Repeated preparation of the same delivered page supersedes the old run.
    checkDelivery();delivery.actionToken=actionToken;const check=()=>{checkDelivery();if(delivery.actionToken!==actionToken)throw Error('stale-navigation-delivery');};if(!prepareNavigation)return {ok:true,deliveryId:m.deliveryId,navigation:[]};
    const page=delivery.page,nativeUrl=context.parentFrame.actualURL;
    // Search replaces the workspace grid. Preparing a same-target plan for
    // a hidden card can move the focused frame to prove the native body on
    // every keystroke. Keep the current URL as context, not as an extra row.
    const rows=new Map(),projects=new Map(),searchOnly=context.role==='workspace'&&!!page.search;
    if(!searchOnly){
     for(const group of [...page.groups.items,...(page.currentProject?[page.currentProject]:[])]){
      projects.set(group.id,group);
      for(const list of Object.values(group.lists))for(const row of list.items)rows.set(row.id,row);
     }
     for(const list of Object.values(page.entries))for(const row of list.items)rows.set(row.id,row);
     for(const row of page.selection?.items??[])rows.set(row.id,row);
     for(const row of page.workingSet?.items??[])rows.set(row.id,row);
     if(page.currentRef)rows.set(page.currentRef.id,page.currentRef);
    }
    for(const row of page.search?.items??[])(row.kind==='project'?projects:rows).set(row.id,row);
    const targets=[...rows.values()].filter(row=>row.available!==false&&typeof row.nativeUrl==='string').map(row=>({refId:row.id,navigationURL:row.nativeUrl}));
    for(const group of projects.values())if(group.available!==false&&typeof group.nativeUrl==='string')targets.push({projectId:group.id,navigationURL:group.nativeUrl});
    if(targets.length>200)throw Error('free-frame-page-too-large');
    const navigation=searchOnly&&!targets.length?[]:await prepareNavigation({parentFrame:context.parentFrame,binding:context.binding,targets});check();
    if(!Array.isArray(navigation)||navigation.length>200)throw Error('invalid-native-plans');
    const seen=new Set();for(const item of navigation){const project=Object.hasOwn(item??{},'projectId'),key=project?'projectId':'refId',entity=project?'project':'conversation',id=item?.[key],expected=(project?projects:rows).get(id),target=item?.plan?.target,identity=JSON.stringify([entity,id]);
     if(!expected||seen.has(identity)||!exactHostRecord(item,[key,'plan','targetKey'])||!['href','unavailable','same-target','native-control'].includes(item.plan?.mode)||item.plan?.mode==='native-control'&&(!isResolvedControlNavigationPlan(item.plan)||target.entity!==entity||target.nativeId!==id||target.navigationURL!==expected.nativeUrl||item.plan.control.documentToken!==context.binding.documentToken||item.plan.control.routeEpoch!==context.binding.routeEpoch)||item.plan?.mode==='same-target'&&(!isCurrentNavigationPlan(item.plan)||project||id!==page.current.refId||target.nativeId!==id||target.navigationURL!==expected.nativeUrl||!createURLPolicy({origin:new URL(nativeUrl).origin}).sameTarget(target.navigationURL,nativeUrl))||(item.plan.mode==='href'&&(target?.kind!=='resolved'||target.entity!==entity||target.nativeId!==id||target.navigationURL!==expected.nativeUrl||!['same-tab','new-tab-preserve-current'].includes(item.plan.disposition))))throw Error('invalid-native-plans');
     seen.add(identity);
    }
    if(new TextEncoder().encode(JSON.stringify(navigation)).length>65536)throw Error('free-frame-page-too-large');
    check();registerCurrentNavigation?.({context,grantId:m.grantId,mountId:m.mountId,navigation:navigation.filter(item=>['same-target','native-control'].includes(item.plan.mode))});
    return {ok:true,deliveryId:m.deliveryId,navigation};
   }),{timeoutMs:6000,now:elapsedNow,schedule,cancel});
  }catch{return {ok:false,reason:'navigation-unavailable'};}finally{active=false;}
 }
 // Receipt is local diagnostics only, never a projection or authority input.
 async function receipt(message,sender){
  if(!exactHostRecord(message,['v','type','grantId','mountId','deliveryId','phase','cards','rows'])||message.v!==1||message.type!=='HOST_UI_VIEW_RECEIPT'||!Number.isSafeInteger(message.deliveryId)||message.deliveryId<1||!['received','rendered'].includes(message.phase)||!['cards','rows'].every(k=>message.phase==='received'?message[k]===null:Number.isInteger(message[k])&&message[k]>=0&&message[k]<=4096))return {ok:false,reason:'invalid-view-receipt'};
  let active=true;
  try{return await withRequestDeadline(()=>withScope({sender,grantId:message.grantId,mountId:message.mountId},context=>{
   const entry=views.get(message.mountId),prior=entry?.workspaceReceipt;
   if(!active||!context.isCurrent()||context.role!=='workspace'||entry?.scopeKey!==context.scope.key||entry?.scopeGrantId!==context.scopeGrantId||!entry.isCurrent()||prior?.deliveryId!==message.deliveryId)return {ok:false,reason:'stale-view-receipt'};
   // Out-of-order received ACKs must not erase a completed DOM commit.
   if(prior.phase!=='rendered')entry.workspaceReceipt={deliveryId:message.deliveryId,phase:message.phase,cards:message.cards,rows:message.rows};
   return {ok:true};
  }),{timeoutMs:1000,now:elapsedNow,schedule,cancel});}catch{return {ok:false,reason:'view-receipt-unavailable'};}finally{active=false;}
 }
 async function enterCurrent(input,sender){
  let message;try{message=structuredClone(input);sender=structuredClone(sender);}catch{return {ok:false,reason:'invalid-ui-current-entry'};}
  if(!exactHostRecord(message,['v','type','grantId','mountId','expectedRevision','viewSession'])||message.v!==1||message.type!=='HOST_UI_CURRENT_ENTRY'||!Number.isSafeInteger(message.expectedRevision)||message.expectedRevision<0||!exactHostRecord(message.viewSession,['H','T','Z','policyRevision']))return {ok:false,reason:'invalid-ui-current-entry'};
  let active=true;const started=elapsedNow(),abort=new AbortController();
  try{return await withRequestDeadline(()=>withScope({sender,grantId:message.grantId,mountId:message.mountId},async context=>{
   if(!active||elapsedNow()-started>=6000)throw Error('ui-current-entry-expired');
   const entry=views.get(message.mountId);let current=entry?.owner.current();
   if(context.role!=='workspace'||!current||entry.pending||entry.scopeKey!==context.scope.key||entry.scopeGrantId!==context.scopeGrantId||!entry.currentEntryEligible)throw Error('free-current-entry-unavailable');
   if(entry.horizonPending||entry.workingSetPending||entry.currentEntryPending)throw Error('preference-change-in-progress');
   const old=current.snapshot.viewSession;
   if(current.snapshot.workspaceRevision!==message.expectedRevision||['H','T','Z','policyRevision'].some(key=>message.viewSession[key]!==old[key]))throw Error('revision-conflict');
   entry.currentEntryPending=true;
   const presentationOrder=entry.presentationOrder??0;
   const presentationCurrent=()=>(entry.presentationOrder??0)===presentationOrder;
   const valid=()=>active&&elapsedNow()-started<6000&&context.isCurrent()&&views.get(message.mountId)===entry&&entry.owner.current()===current&&!entry.pending&&entry.currentEntryEligible&&presentationCurrent();
   try{
    if(!presentSurface)throw Error('host-presentation-unavailable');
    // Entry calibration follows a workspace the user already opened. A delayed
    // request must not reopen it after a newer native-reading exit.
    const shown=await presentSurface({parentFrame:context.parentFrame,binding:context.binding,mode:'workspace-current'});
    if(!valid())throw Error('ui-current-entry-expired');
    if(shown?.ok!==true)throw Error('host-presentation-unavailable');
    const version=await readService.version(context.scope,{guard:valid});
    if(!valid())throw Error('ui-current-entry-expired');
    let snapshot=current.snapshot;
    if(version.nativeRevision!==snapshot.revision||version.revision!==snapshot.workspaceRevision||version.evidenceRevision!==snapshot.evidenceRevision||version.viewRevision!==(entry.persistedViewRevision??snapshot.viewRevision))throw Error('snapshot-revision-changed');
    let policyCommit,autoChange;
    if(workspaceRepository&&snapshot.preferences?.freeTimePolicy?.value?.mode==='auto'){
     let fresh;entry.autoReading=true;try{fresh=await refreshOwner(entry,{now:clock()});}finally{entry.autoReading=false;}
     if(!active||elapsedNow()-started>=6000||!context.isCurrent()||views.get(message.mountId)!==entry||entry.pending||!entry.currentEntryEligible||entry.owner.current()!==fresh||!presentationCurrent())throw Error('ui-current-entry-expired');
     current=fresh;snapshot=fresh.snapshot;
     if(snapshot.workspaceRevision!==message.expectedRevision)throw Error('revision-conflict');
     const proposal=prepareHostAutoTimePolicy(snapshot,{now:clock(),timeZone:old.Z});
     if(proposal){
      const commitGuard=()=>valid()&&hostAutoTimePolicyFresh(proposal,{now:clock()});
      const result=await workspaceRepository.command(context.scope,{operationId:'auto_'+globalThis.crypto.randomUUID(),expectedRevision:proposal.expectedRevision,command:{type:'SET_PREFERENCE',id:'freeTimePolicy',value:proposal.policy}},{actor:'human',guard:commitGuard,signal:abort.signal,expectedActivityVersions:proposal.expectedActivityVersions});
      if(!result?.ok)throw Error(result?.reason??'horizon-write-unavailable');
      if(!valid())throw Error('ui-current-entry-expired');
      policyCommit={workspaceRevision:result.revision,policyRevision:proposal.policy.revision};
      if(proposal.policy.H!==proposal.previousPolicy.H){
       autoChange={id:globalThis.crypto.randomUUID(),previousH:proposal.previousPolicy.H,H:proposal.policy.H,policyRevision:proposal.policy.revision,workspaceRevision:result.revision,expiresAt:new Date(Date.parse(clock())+15000).toISOString()};
       entry.autoUndo={...autoChange,policy:proposal.policy,deadline:elapsedNow()+15000};
      }
      let committed;entry.autoReading=true;try{committed=await refreshOwner(entry,{now:clock()});}finally{entry.autoReading=false;}
      if(!active||elapsedNow()-started>=6000||!context.isCurrent()||views.get(message.mountId)!==entry||entry.pending||!entry.currentEntryEligible||entry.owner.current()!==committed||!presentationCurrent())throw Error('ui-current-entry-expired');
      current=committed;snapshot=committed.snapshot;
      if(snapshot.workspaceRevision!==result.revision)throw Error('revision-conflict');
      ui.notifyScope?.(context.scope.key);
     }
    }
    const viewSession=entry.owner.enterCurrentSession();
    const presentationChanged=entry.presentation.intent.kind!=='show-workspace';
    if(presentationChanged)entry.presentation={revision:entry.presentation.revision+1,intent:{kind:'show-workspace'}};
    if(viewSession!==old)begin(entry);
    if(viewSession!==old||presentationChanged)ui.notifyMount?.(message.mountId);
    return {ok:true,segment:0,viewSession,workspaceRevision:snapshot.workspaceRevision,...(policyCommit?{policyCommit}:{}),...(autoChange?{autoChange}:{})};
   }finally{entry.currentEntryPending=false;}
  }),{now:elapsedNow,schedule,cancel});}catch(error){return {ok:false,reason:reason(error)};}finally{active=false;abort.abort();}
 }
 async function undoAutoHorizon(input,sender){
  let message;try{message=structuredClone(input);sender=structuredClone(sender);}catch{return {ok:false,reason:'invalid-ui-auto-undo'};}
  if(!exactHostRecord(message,['v','type','grantId','mountId','operationId','expectedRevision','id'])||message.v!==1||message.type!=='HOST_UI_UNDO_AUTO_HORIZON'||typeof message.operationId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(message.operationId)||typeof message.id!=='string'||message.id.length<1||message.id.length>128||!Number.isSafeInteger(message.expectedRevision)||message.expectedRevision<0)return {ok:false,reason:'invalid-ui-auto-undo'};
  let active=true;const started=elapsedNow(),abort=new AbortController();
  try{return await withRequestDeadline(()=>withScope({sender,grantId:message.grantId,mountId:message.mountId},async context=>{
   const entry=views.get(message.mountId),current=entry?.owner.current(),decision=entry?.autoUndo;
   if(!workspaceRepository||context.role!=='workspace'||!current||entry.pending||!entry.currentEntryEligible||entry.scopeKey!==context.scope.key||entry.scopeGrantId!==context.scopeGrantId||!decision||decision.id!==message.id||decision.workspaceRevision!==message.expectedRevision||current.snapshot.workspaceRevision!==message.expectedRevision)throw Error('auto-undo-unavailable');
   if(entry.horizonPending||entry.workingSetPending||entry.currentEntryPending)throw Error('preference-change-in-progress');
   const valid=()=>active&&elapsedNow()-started<6000&&elapsedNow()<decision.deadline&&Date.parse(clock())<Date.parse(decision.expiresAt)&&context.isCurrent()&&views.get(message.mountId)===entry&&entry.autoUndo===decision&&entry.currentEntryEligible&&!entry.pending;
   if(!valid())throw Error('auto-undo-expired');
   entry.horizonPending=true;
   try{
    const day=localDay(clock(),current.snapshot.viewSession.Z),policy=coolFreeTimePolicy(setFreeHorizon(decision.policy,decision.previousH,day),day);
    const result=await workspaceRepository.command(context.scope,{operationId:message.operationId,expectedRevision:message.expectedRevision,command:{type:'SET_PREFERENCE',id:'freeTimePolicy',value:policy}},{actor:'human',guard:valid,signal:abort.signal});
    if(!result?.ok)throw Error(result?.reason??'horizon-write-unavailable');
    if(!valid())throw Error('auto-undo-expired');
    entry.autoUndo=null;const viewSession=entry.owner.reconfigureSession({H:policy.H,policyRevision:policy.revision});
    begin(entry);ui.notifyScope?.(context.scope.key);return {ok:true,segment:0,viewSession,workspaceRevision:result.revision};
   }finally{entry.horizonPending=false;}
  }),{now:elapsedNow,schedule,cancel});}catch(error){return {ok:false,reason:reason(error)};}finally{active=false;abort.abort();}
 }
 async function setHorizon(input,sender){
  let message;try{message=structuredClone(input);sender=structuredClone(sender);}catch{return {ok:false,reason:'invalid-ui-horizon'};}
  const byProject=Object.hasOwn(message??{},'anchorProjectId');
  if(byProject&&(message.anchorRefId!==null||!tokenOK(message.anchorProjectId)||['__proto__','prototype','constructor'].includes(message.anchorProjectId)))return {ok:false,reason:'invalid-ui-horizon'};
  if(!exactHostRecord(message,['v','type','grantId','mountId','operationId','expectedRevision','H','segment','anchorRefId',...(byProject?['anchorProjectId']:[])])||message.v!==1||message.type!=='HOST_UI_SET_HORIZON'||typeof message.operationId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(message.operationId)||!Number.isSafeInteger(message.expectedRevision)||message.expectedRevision<0||(message.H!=='auto'&&!FREE_HORIZONS.includes(message.H))||!Number.isSafeInteger(message.segment)||message.segment<0||message.segment>1000000||!(message.anchorRefId===null||typeof message.anchorRefId==='string'&&message.anchorRefId.length>0&&message.anchorRefId.length<=128))return {ok:false,reason:'invalid-ui-horizon'};
  let active=true;const started=elapsedNow(),abort=new AbortController();
  try{return await withRequestDeadline(()=>withScope({sender,grantId:message.grantId,mountId:message.mountId},async context=>{
   const entry=views.get(message.mountId),current=entry?.owner.current();
   if(!workspaceRepository||!current||entry.scopeKey!==context.scope.key||entry.scopeGrantId!==context.scopeGrantId)throw Error('free-view-not-ready');
   if(entry.currentEntryPending)throw Error('preference-change-in-progress');
   if(entry.horizonPending)throw Error('horizon-change-in-progress');
   if(entry.workingSetPending)throw Error('preference-change-in-progress');
   if(current.snapshot.workspaceRevision!==message.expectedRevision)throw Error('revision-conflict');
   entry.horizonPending=true;entry.autoUndo=null;
   try{
    const old=current.snapshot.viewSession,anchor=message.anchorRefId===null?null:current.index.byId(message.anchorRefId);
    if(message.anchorRefId!==null&&!anchor)throw Error('horizon-anchor-unavailable');
    // A card is filed by its project's activity, even when a visible member
    // belongs to its older rows. Use only the owner's prepared membership.
    const projectId=byProject?message.anchorProjectId:anchor?.membership==='PROJECT'?anchor.projectId:null;
    const group=projectId?current.snapshot.groups.find(g=>g.id===projectId&&(byProject||g.members.includes(anchor.id))):null;
    if(byProject&&!group)throw Error('horizon-anchor-unavailable');
    const item=group??anchor;
    const candidateDay=item?(item.activityDecision??item.activity)?.candidateDay??null:old.T-old.H*message.segment;
    const day=localDay(clock(),old.Z),prior=current.snapshot.preferences?.freeTimePolicy?.value??{...initialFreeTimePolicy({day}),H:old.H,revision:old.policyRevision};
    const policy=message.H==='auto'?enableFreeAutoTimePolicy({...prior,H:old.H},day):setFreeHorizon(prior,message.H,day);
    const valid=()=>active&&elapsedNow()-started<6000&&context.isCurrent()&&views.get(message.mountId)===entry;
    if(!valid())throw Error('ui-horizon-expired');
    const result=await workspaceRepository.command(context.scope,{operationId:message.operationId,expectedRevision:message.expectedRevision,command:{type:'SET_PREFERENCE',id:'freeTimePolicy',value:policy}},{actor:'human',guard:valid,signal:abort.signal});
    if(!result?.ok)throw Error(result?.reason??'horizon-write-unavailable');
    if(!valid())throw Error('ui-horizon-expired');
    const viewSession=entry.owner.reconfigureSession({H:policy.H,policyRevision:policy.revision});
    const segment=Math.min(1000000,relocateFreeSegment({candidateDay},viewSession));
    begin(entry);ui.notifyScope?.(context.scope.key);
    return {ok:true,segment,viewSession,workspaceRevision:result.revision};
   }finally{entry.horizonPending=false;}
  }),{now:elapsedNow,schedule,cancel});}catch(error){return {ok:false,reason:reason(error)};}finally{active=false;abort.abort();}
 }
 async function setCompactRows(input,sender){
  let message;try{message=structuredClone(input);sender=structuredClone(sender);}catch{return {ok:false,reason:'invalid-ui-compact-rows'};}
  if(!exactHostRecord(message,['v','type','grantId','mountId','operationId','expectedRevision','compactRows'])||message.v!==1||message.type!=='HOST_UI_SET_COMPACT_ROWS'||typeof message.operationId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(message.operationId)||!Number.isSafeInteger(message.expectedRevision)||message.expectedRevision<0||typeof message.compactRows!=='boolean')return {ok:false,reason:'invalid-ui-compact-rows'};
  let active=true;const started=elapsedNow(),abort=new AbortController();
  try{return await withRequestDeadline(()=>withScope({sender,grantId:message.grantId,mountId:message.mountId},async context=>{
   const entry=views.get(message.mountId),current=entry?.owner.current();
   if(!workspaceRepository||!current||entry.scopeKey!==context.scope.key||entry.scopeGrantId!==context.scopeGrantId)throw Error('free-view-not-ready');
   if(entry.currentEntryPending||entry.horizonPending||entry.workingSetPending)throw Error('preference-change-in-progress');
   if(current.snapshot.workspaceRevision!==message.expectedRevision)throw Error('revision-conflict');
   // Share the existing manual-preference write lock with working-set edits.
   entry.workingSetPending=true;
   try{
    const valid=()=>active&&elapsedNow()-started<6000&&context.isCurrent()&&views.get(message.mountId)===entry;
    if(!valid())throw Error('ui-compact-rows-expired');
    const result=await workspaceRepository.command(context.scope,{operationId:message.operationId,expectedRevision:message.expectedRevision,command:{type:'SET_PREFERENCE',id:'compactRows',value:message.compactRows}},{actor:'human',guard:valid,signal:abort.signal});
    if(!result?.ok)throw Error(result?.reason??'compact-rows-write-unavailable');
    if(!valid())throw Error('ui-compact-rows-expired');
    begin(entry);try{ui.notifyScope?.(context.scope.key);}catch{}
    return {ok:true,workspaceRevision:result.revision,compactRows:message.compactRows};
   }finally{entry.workingSetPending=false;}
  }),{now:elapsedNow,schedule,cancel});}catch(error){return {ok:false,reason:reason(error)};}finally{active=false;abort.abort();}
 }
 async function setWorkingSet(input,sender){
  let message;try{message=structuredClone(input);sender=structuredClone(sender);}catch{return {ok:false,reason:'invalid-ui-working-set'};}
  const field=message?.action==='batch'?'changes':'refId';
  if(!exactHostRecord(message,['v','type','grantId','mountId','operationId','expectedRevision','action',field])||message.v!==1||message.type!=='HOST_UI_WORKING_SET'||typeof message.operationId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(message.operationId)||!Number.isSafeInteger(message.expectedRevision)||message.expectedRevision<0||!validWorkingSetEdit({action:message.action,[field]:message[field]}))return {ok:false,reason:'invalid-ui-working-set'};
  let active=true;const started=elapsedNow(),abort=new AbortController();
  try{return await withRequestDeadline(()=>withScope({sender,grantId:message.grantId,mountId:message.mountId},async context=>{
   const entry=views.get(message.mountId),current=entry?.owner.current();
   if(!workspaceRepository||!current||entry.scopeKey!==context.scope.key||entry.scopeGrantId!==context.scopeGrantId)throw Error('free-view-not-ready');
   if(entry.currentEntryPending)throw Error('preference-change-in-progress');
   if(entry.horizonPending)throw Error('horizon-change-in-progress');
   if(entry.workingSetPending)throw Error('preference-change-in-progress');
   if(current.snapshot.workspaceRevision!==message.expectedRevision)throw Error('revision-conflict');
   entry.workingSetPending=true;
   try{
    // Update the complete owner snapshot, never a frame's bounded visible page.
    const saved=current.snapshot.preferences?.workingSet?.value??{refs:[],current:null},refs=[...saved.refs];let selected=saved.current;
    const index=refs.indexOf(message.refId),personal=context.scope.kind==='browser-local';
    if(!personal&&['move-top','undo','batch'].includes(message.action))throw Error('invalid-ui-working-set');
    const requireRef=id=>{
     const ref=current.index.byId(id);
     if(!ref||ref.scope!==current.snapshot.scope||ref.available===false)throw Error('working-set-ref-unavailable');
     return ref;
    };
    if(message.action==='batch'){
     let project=null;
     for(const {id,add} of message.changes){
      const ref=requireRef(id);
      if(!ref.projectId||ref.membership!=='PROJECT'||project!==null&&project!==ref.projectId)throw Error('working-set-project-changed');
      project=ref.projectId;
      const i=refs.indexOf(id);
      if(add&&i<0)refs.push(id);
      if(!add&&i>=0)refs.splice(i,1);
     }
     if(!refs.includes(selected))selected=refs[0]??null;
    }else if(message.action==='undo'){
     const undo=entry.worksetUndo;
     if(!undo||undo.revision!==message.expectedRevision||undo.id!==message.refId||undo.expires<elapsedNow())throw Error('working-set-undo-expired');
     refs.splice(0,refs.length,...undo.refs);selected=undo.current;
    }else if(message.action==='add'){
     requireRef(message.refId);
     if(index<0)refs.push(message.refId);selected=message.refId;
    }else{
     if(index<0)throw Error('working-set-ref-not-saved');
     if(message.action==='remove'){refs.splice(index,1);if(selected===message.refId)selected=refs[0]??null;}
     else if(index===0)throw Error('working-set-cannot-move');
     else if(message.action==='move-top'){refs.splice(index,1);refs.unshift(message.refId);}
     else [refs[index-1],refs[index]]=[refs[index],refs[index-1]];
    }
    if(refs.length>1000)throw Error('working-set-capacity');
    const valid=()=>active&&elapsedNow()-started<6000&&context.isCurrent()&&views.get(message.mountId)===entry;
    if(!valid())throw Error('ui-working-set-expired');
    const result=await workspaceRepository.command(context.scope,{operationId:message.operationId,expectedRevision:message.expectedRevision,command:{type:'SET_PREFERENCE',id:'workingSet',value:{refs,current:selected}}},{actor:'human',guard:valid,signal:abort.signal});
    if(!result?.ok)throw Error(result?.reason??'working-set-write-unavailable');
    if(!valid())throw Error('ui-working-set-expired');
    entry.worksetUndo=personal&&(message.action==='remove'||message.action==='add'&&index<0)?
     {revision:result.revision,id:message.refId,refs:[...saved.refs],current:saved.current,expires:elapsedNow()+15000}:null;
    begin(entry);try{ui.notifyScope?.(context.scope.key);}catch{}
    return {ok:true,workspaceRevision:result.revision,workingSet:{total:refs.length,currentRefId:selected}};
   }finally{entry.workingSetPending=false;}
  }),{now:elapsedNow,schedule,cancel});}catch(error){return {ok:false,reason:reason(error)};}finally{active=false;abort.abort();}
 }
 async function present(input,sender){
  let message;try{message=structuredClone(input);sender=structuredClone(sender);}catch{return {ok:false,reason:'invalid-ui-presentation'};}
  const intent=message?.intent,kind=intent?.kind;
  if(!exactHostRecord(message,['v','type','grantId','mountId','intent'])||message.v!==1||message.type!=='HOST_UI_PRESENT'||!exactHostRecord(intent,kind==='search-known'?['kind','themeId']:['kind'])||!['show-workspace','enter-reading','show-native-page','search-known','show-working-set'].includes(kind)||kind==='search-known'&&intent.themeId!==null&&(typeof intent.themeId!=='string'||intent.themeId.length<1||intent.themeId.length>128))return {ok:false,reason:'invalid-ui-presentation'};
  const order=++presentationSequence;
  let active=true;try{return await withRequestDeadline(()=>withScope({sender,grantId:message.grantId,mountId:message.mountId},async context=>{
   const entry=views.get(message.mountId),current=entry?.owner.current();
   if(!entry||!current||entry.scopeKey!==context.scope.key||entry.scopeGrantId!==context.scopeGrantId)throw Error('free-view-not-ready');
   if(kind==='search-known'&&intent.themeId!==null&&!current.snapshot.groups.some(group=>group.id===intent.themeId))throw Error('free-search-project-unavailable');
   if(!presentSurface)throw Error('host-presentation-unavailable');
   // Order authorized intents by arrival, not by native reply completion.
   // A failed newer intent still retires its predecessor; never replay it.
   if(!active||!context.isCurrent())throw Error('ui-presentation-expired');
   if(order<=(entry.presentationOrder??0))throw Error('ui-presentation-superseded');
   entry.presentationOrder=order;
   const shown=await presentSurface({parentFrame:context.parentFrame,binding:context.binding,mode:kind==='show-native-page'?'native-page':kind==='enter-reading'?'reading':'workspace'});
   if(!active||!context.isCurrent()||views.get(message.mountId)!==entry)throw Error('ui-presentation-expired');
   if(entry.presentationOrder!==order)throw Error('ui-presentation-superseded');
   if(shown?.ok!==true)throw Error('host-presentation-unavailable');
   if(JSON.stringify(entry.presentation.intent)!==JSON.stringify(intent))entry.presentation={revision:entry.presentation.revision+1,intent};
   ui.notifyMount?.(message.mountId);return {ok:true,presentation:structuredClone(entry.presentation)};
  }),{now:elapsedNow,schedule,cancel});}catch(error){return {ok:false,reason:reason(error)};}finally{active=false;}
 }
 // Private owner view; no full snapshot or body proof is sent to an iframe.
 function resolveSnippetView(context,mountId){
  const entry=views.get(mountId),current=entry?.owner.current();
  if(!entry||entry.pending||entry.error||!current||entry.scopeKey!==context.scope.key||entry.scopeGrantId!==context.scopeGrantId||!context.isCurrent())throw Error('free-view-not-ready');
  return {workspaceRevision:current.snapshot.workspaceRevision,preferences:current.snapshot.preferences,index:current.index,
   isCurrent:()=>context.isCurrent()&&views.get(mountId)===entry&&!entry.pending&&!entry.error&&entry.owner.current()===current};
 }
 // Called only after current document and authoritative scope were freshly verified.
 function confirmScope(frame,scopeKey){for(const [key,value]of resumes)if(value.tabId===frame.tabId&&value.documentId===frame.documentId&&value.scopeKey!==scopeKey)resumes.delete(key);}
 function revokeDocument(id){for(const [key,entry]of views)if(entry.parentFrame.documentId===id)remove(key);}
 function revokeTab(tabId,{preserveDocumentId=null}={}){for(const [key,value]of resumes)if(value.tabId===tabId&&(!preserveDocumentId||value.documentId!==preserveDocumentId))resumes.delete(key);for(const [key,entry]of views)if(entry.parentFrame.tabId===tabId)remove(key);}
 function receiptSummary(frame,scopeKey){
  const entries=[...views.values()].filter(e=>e.scopeKey===scopeKey&&e.parentFrame.tabId===frame.tabId&&e.parentFrame.documentId===frame.documentId&&e.parentFrame.actualURL===frame.actualURL&&e.isCurrent());
  return entries.length===1&&entries[0].workspaceReceipt?structuredClone(entries[0].workspaceReceipt):null;
 }
 function deliverySummary(frame,scopeKey){
  const matching=[...views.values()].filter(e=>e.scopeKey===scopeKey&&e.parentFrame.tabId===frame.tabId&&e.parentFrame.documentId===frame.documentId&&e.parentFrame.actualURL===frame.actualURL&&e.isCurrent());
  return matching.length===1&&matching[0].lastWorkspaceDelivery?structuredClone(matching[0].lastWorkspaceDelivery):null;
 }
 return Object.freeze({navigationPlans,nativeManagement,localData,receipt,receiptSummary,deliverySummary,isIdle,handle,resume,present,confirmScope,isForegroundReadPending:liveWindow,nativePublished(scopeKey){const window=readWindows.get(scopeKey);if(window&&!liveWindow(scopeKey)){if([...views.values()].some(entry=>entry.scopeKey===scopeKey))window.used=false;else readWindows.delete(scopeKey);}for(const entry of views.values())if(entry.scopeKey===scopeKey&&entry.pending&&entry.isCurrent())entry.deferPreparation?.();},resolveSnippetView,enterCurrent,undoAutoHorizon,setHorizon,setWorkingSet,setCompactRows,refreshScope(scopeKey){for(const entry of views.values())if(entry.scopeKey===scopeKey&&entry.isCurrent()&&!retryableRead(entry.error))begin(entry);},revokeDocument,revokeTab,revokeMount:remove,stop(){stopped=true;readWindows.clear();resumes.clear();for(const key of [...views.keys()])remove(key);}});
}
