import {projectAppearance} from './project-appearance.mjs';
import {profileElement,observedProjectListTitle,observedProjectAssociation,navigationVisible,checkedNoProject,paneProjectMember} from './native-surface-boundary.mjs';
import {createBoundedHandleRegistry} from './bounded-handle-registry.mjs';
import {exactHostRecord} from './contract.mjs';

// Private cross-discovery identity witnesses. Tokens carry neither a handle nor authority.
const candidateIdentities=new WeakMap();

/** DOM proposals only: a locator is never an authenticated receipt or scope grant. */
export const LEGACY_SURFACE_PROFILE = Object.freeze({
  id:'chatgpt-legacy-reconstruction',revision:1,reconstruction:true,liveVerified:false,
  regions:Object.freeze({projects:'aside section[aria-label="Projects"]',history:'aside nav[aria-label="Chat history"]',members:'main #reading nav[aria-label="Project conversations"]',moveMenu:'dialog#move-dialog[open]'}),
  sendIntent:Object.freeze({formSelector:'main > form#composer',editorSelector:'#prompt-textarea',sendButtonSelector:'main > form#composer > button[type="submit"]',enterSends:false}),
  currentBody:Object.freeze({rootSelector:'main > #reading',conversationIdAttribute:'data-conversation-id',messageSelector:'[data-message-id]',messageIdAttribute:'data-message-id'}),
  currentConversationHeader:'main > header > h1',currentConversationReading:'main > #reading',currentConversationIdAttribute:'data-conversation-id',
  currentProjectTitle:'main > #reading > h2',currentProjectHeader:'main > header > h1',
  memberProjectIdAttribute:'data-project-id',menuConversationIdAttribute:'data-conversation-id',
  controls:'a[href],button',conversationControls:'a[href]',noneLabel:'No project',maxCandidates:256,
});

export function createSurfaceDiscovery({document,binding,urlPolicy,profile=LEGACY_SURFACE_PROFILE,isOwnedMask=()=>false,isOwnedSurface=()=>false,withNativeReading=()=>null,priorityConversationId=()=>null,retainControls=true,elapsedNow=()=>performance.now()}={}) {
  if(!document?.defaultView || typeof binding?.documentToken !== 'string' || !Number.isSafeInteger(binding.routeEpoch) || typeof urlPolicy?.parse !== 'function') throw Error('invalid-surface-discovery-context');
  const instance=document.defaultView.crypto.randomUUID();
  let stopped=false,routeEpoch=binding.routeEpoch,regionEpoch=0,sequence=0;
  let routeURL=document.location.href;
  let byNode=new WeakMap(),lookupComplete=true;const detached=new Set();
  const byId=createBoundedHandleRegistry({now:elapsedNow,onEvict:(_id,entry)=>{const node=entry.node.deref();if(node&&byNode.get(node)===entry)byNode.delete(node);lookupComplete=false;}});
  const roots=new Map(),pages=new WeakMap();let watched=[],summary=null;
  // Unsaved radio edits are intentions only. A freshly rendered native menu
  // supplies new option nodes. Do not carry an editing flag into that menu.
  const optionState=new WeakMap();
  const onMenuEdit=event=>{
    const option=event.target;
    if(option?.closest?.(profile.regions.moveMenu)&&option.type==='radio')optionState.set(option,null);
  };
  const hasMoveMenu=!!(profile.regions.moveMenu&&profile.menuConversationIdAttribute&&profile.noneLabel);
  if(hasMoveMenu)document.addEventListener?.('input',onMenuEdit,true);
  const membershipVisible=profile.visibleNavigationOnly?node=>navigationVisible(document,node):undefined;
  const pane=profile.nativePaneFlow==='pane-v1'&&!document.querySelector('main [data-app-shell-main-content-layout]');
  const unique = selector => profileElement(document,profile,selector,urlPolicy.parse(document.location.href));
  const isProjectList=regionKind=>!!profile.projectListBoundary&&regionKind==='members';
  const hasMemberAssociation=!profile.projectListBoundary&&typeof profile.memberProjectIdAttribute==='string'&&profile.memberProjectIdAttribute.length>0;
  const fingerprint = (node,root,regionKind) => {
    if(pane&&regionKind==='history'&&!navigationVisible(document,node))return null;
    if(isProjectList(regionKind)){const label=observedProjectListTitle(document,node,root,undefined,membershipVisible);return label?JSON.stringify([node.tagName,node.getAttribute('href'),node.getAttribute('role'),label.nativeTitle,node.disabled===true]):null;}
    return JSON.stringify([node.tagName,node.getAttribute('href'),node.getAttribute('aria-label'),node.getAttribute('role'),node.textContent,node.disabled===true]);
  };
  const title = (node) => { const text=(node.textContent??'').trim();return text.length>200?{nativeTitle:null,titleState:'over-limit'}:text?{nativeTitle:text,titleState:'exact'}:{nativeTitle:null,titleState:'unavailable'}; };
  const evidence = (...fieldPaths) => ({profileId:profile.id,profileVersion:profile.revision,sourceKind:'native-dom',regionEpoch,fieldPaths,receiptId:null});
  function clearHandles() { for(const id of byId.keys()) detached.add(id);byId.clear();byNode=new WeakMap();lookupComplete=true;regionEpoch++; }
  function refreshRoute() { if(document.location.href!==routeURL) { routeURL=document.location.href;routeEpoch++;clearHandles();roots.clear(); } }
  function refreshRoots() {
    for(const [kind,selector] of Object.entries(profile.regions)) {
      const root=kind==='moveMenu'&&!hasMoveMenu?null:unique(selector),old=roots.get(kind);
      if(old!==undefined&&old!==root) clearHandles();
      roots.set(kind,root);
    }
  }
  function valid(entry) {
    const node=entry.node.deref(),root=entry.root.deref();
    return node&&root&&node.isConnected&&root.isConnected&&node.ownerDocument===document&&root.contains(node)&&node.parentNode===entry.parent.deref()&&entry.handle.routeEpoch===routeEpoch&&entry.handle.regionEpoch===regionEpoch&&fingerprint(node,root,entry.regionKind)===entry.fingerprint&&roots.get(entry.regionKind)===root;
  }
  function control(node,root,regionKind,controlKind,resolvedKey=null,resolvedTitle=null) {
    // Observation-only candidates never enter the actionable handle registry or
    // retain raw DOM fingerprints. A later authorized start discovers new handles.
    if(!retainControls)return {id:`live-${instance}-${++sequence}`,documentToken:binding.documentToken,routeEpoch,regionEpoch,controlKind};
    let entry=byNode.get(node);
    if(entry&&!valid(entry)) { detached.add(entry.handle.id);byId.delete(entry.handle.id);entry=null; }
    if(!entry) {
      const handle={id:`live-${instance}-${++sequence}`,documentToken:binding.documentToken,routeEpoch,regionEpoch,controlKind};
      entry={handle,node:new WeakRef(node),root:new WeakRef(root),parent:new WeakRef(node.parentNode),regionKind,fingerprint:fingerprint(node,root,regionKind),resolvedKey,resolvedTitle};
      byNode.set(node,entry);byId.set(handle.id,entry);
    }
    return {...entry.handle};
  }
  function scanPageCore(cursor=null,candidateOnly=false) {
    const empty=()=>({candidates:[],membershipClaims:[],coverageClaims:[],detachedHandles:[]});
    if(stopped){if(cursor)throw Error('stale-surface-cursor');return {payload:empty(),cursor:null};}
    refreshRoute();refreshRoots();
    if(!candidateOnly)summary={roots:['projects','history','members'].map(k=>roots.get(k)?1:0),matched:0,visible:0,firstOutside:[],firstClip:[],memberShape:[],headingShape:[],memberReject:Array(7).fill(0),rejected:Array(11).fill(0),titles:0,association:0,candidates:0,claims:0};
    // IDless Project reads do not perform unrelated member cleanup. Ordinary
    // ingestion and every actual handle lookup retain the full live checks.
    if(!cursor)for(const [id,entry] of byId.entries()) if((!candidateOnly||entry.regionKind==='projects')&&!valid(entry)) { byId.delete(id);const node=entry.node.deref();if(node)byNode.delete(node);detached.add(id); }
    const route=urlPolicy.parse(document.location.href),candidates=[],claims=new Map();
    let currentConversationId=null,currentProjectId=null,contextNodes=[],contextValue=null;
    const visible=node=>{
      if(!node?.isConnected||!node.getClientRects().length)return false;
      for(let parent=node;parent;parent=parent.parentElement){const style=document.defaultView.getComputedStyle(parent);if(parent.hidden||parent.getAttribute('aria-hidden')==='true'||style.display==='none'||style.visibility==='hidden'&&isOwnedMask(parent)!==true||style.visibility==='collapse')return false;}
      return true;
    };
    // Reject definite native concealment before a stale hidden control can
    // conflict with a visible renamed record. visibility:hidden alone remains
    // distinct: our own root mask inherits it into otherwise loaded controls.
    const sampleable=node=>{
      const reject=code=>{if(!candidateOnly&&summary)summary.rejected[code]=Math.min(256,summary.rejected[code]+1);return false;};
      if(!node?.isConnected||node.ownerDocument!==document)return reject(2);
      if(!node.getClientRects().length)return reject(1);
      if(profile.visibleNavigationOnly||pane)return navigationVisible(document,node,(code,box,style)=>{
        if(!candidateOnly&&code===0&&!summary.firstOutside.length)summary.firstOutside=[box.x,box.y,box.width,box.height,document.defaultView.innerWidth,document.defaultView.innerHeight].map(v=>Number.isFinite(v)?Math.max(-65536,Math.min(65536,Math.round(v))):0);
        if(!candidateOnly&&code>=8&&!summary.firstClip.length)summary.firstClip=[style.display==='contents'?1:0,Math.round(box.width),Math.round(box.height)].map(v=>Math.max(-65536,Math.min(65536,v)));
        return reject(code);
      });
      let depth=0;for(let parent=node;parent;parent=parent.parentElement){
        if(++depth>64||!parent.isConnected||parent.ownerDocument!==document)return false;
        const style=document.defaultView.getComputedStyle(parent);
        if(parent.hidden||parent.getAttribute('aria-hidden')==='true'||style.display==='none'||style.visibility==='collapse')return false;
      }return true;
    };
    const oneVisible=selector=>{const nodes=selector?[...document.querySelectorAll(selector)].filter(visible):[];return nodes.length===1?nodes[0]:null;};
    if(!candidateOnly&&route.kind==='conversation'&&profile.currentConversationIdAttribute){
      const reading=oneVisible(profile.currentConversationReading),heading=oneVisible(profile.currentConversationHeader);
      const rawReading=unique(profile.currentConversationReading),rawHeading=unique(profile.currentConversationHeader);
      contextNodes=[rawReading,rawHeading,rawReading?.parentElement,rawHeading?.parentElement,rawHeading?.parentElement?.parentElement];
      contextValue=retainControls?JSON.stringify([rawReading?.getAttribute(profile.currentConversationIdAttribute),rawHeading?.textContent]):null;
      // URL alone cannot bind an old reading surface during an SPA transition.
      // This profile requires a native-rendered current-object association.
      if(reading&&heading&&heading.parentElement?.parentElement===reading.parentElement&&reading.getAttribute(profile.currentConversationIdAttribute)===route.conversationId){
        currentConversationId=route.conversationId;const label=title(heading);
        candidates.push({renderKey:`conversation:${route.conversationId}`,entity:'conversation',...label,target:{kind:'resolved',entity:'conversation',nativeId:route.conversationId,navigationURL:route.navigationURL,liveHandle:null},evidence:evidence('current-conversation-route','current-conversation-header','current-conversation-reading-id')});
        claims.set(route.conversationId,{conversationId:route.conversationId,asserted:'UNKNOWN',projectId:null,reason:'membership-not-observed',evidence:evidence('current-conversation-reading-id')});
      }
    }
    const limit=Math.max(1,Math.min(256,Number.isInteger(profile.maxCandidates)?profile.maxCandidates:256));
    const marks=new WeakMap();
    const appearance=control=>{
      if(profile.visibleNavigationOnly!==true||profile.nativePaneFlow!=='pane-v1'||!control)return {};
      if(!marks.has(control))marks.set(control,projectAppearance(control));
      return marks.get(control);
    };
    const paneAliases=new Map(),ambiguousIds=new Set(),preferredAliases=new Map(),projectAliases=new Map();
    // A rename can briefly expose two different links to one project. Isolate
    // that ID even across walker pages, without rejecting unrelated projects
    // or allowing a stored project to authorize the disputed group.
    function ambiguousProject(id){
      if(!pane||!profile.visibleNavigationOnly||!/^g-p-[0-9a-f]{32}$/.test(id))return false;
      if(projectAliases.has(id))return projectAliases.get(id);
      const peers=roots.get('projects')?.querySelectorAll('a[href*="/g/'+id+'"][href$="/project"]');
      if(!peers||peers.length<2||peers.length>8){
        const conflict=(peers?.length??0)>8;
        projectAliases.set(id,conflict);return conflict;
      }
      let first=null;
      for(const peer of peers){
        const parsed=urlPolicy.parse(peer.getAttribute('href'));
        if(parsed.kind!=='project'||parsed.projectId!==id||!navigationVisible(document,peer))continue;
        const label=title(peer);
        if(first&&(first.url!==parsed.navigationURL||first.title!==label.nativeTitle||first.state!==label.titleState)){
          projectAliases.set(id,true);return true;
        }
        first={url:parsed.navigationURL,title:label.nativeTitle,state:label.titleState};
      }
      projectAliases.set(id,false);return false;
    }
    // Query only exact chat IDs, including aliases beyond this walker's page.
    // Container hints can veto a contradictory link but cannot prove a join.
    function ambiguousPaneTarget(id){
      if(!pane||!profile.visibleNavigationOnly||!/^[a-f0-9-]{36}$/i.test(id))return false;
      if(paneAliases.has(id))return paneAliases.get(id);
      let hint=route.kind==='conversation'&&route.conversationId===id?route.containerHint:null;
      for(const root of [roots.get('history'),roots.get('members')]){
        if(!root)continue;
        const peers=root.querySelectorAll('a[href$="/c/'+id+'"]');
        if(peers.length>8)return true;
        let label=null,group=null;
        for(const peer of peers){
          if(!navigationVisible(document,peer))continue;
          const other=urlPolicy.parse(peer.getAttribute('href'));
          if(other.kind!=='conversation'||other.conversationId!==id)continue;
          // Only compare sidebar titles. A Project list's preview is never
          // read as a title. Prefer a verified member over a plain duplicate
          // so a later walker page cannot overwrite its exact route.
          if(peers.length>1&&root===roots.get('history')){
            const peerLabel=title(peer);
            if(label&&(label.titleState!==peerLabel.titleState||label.nativeTitle!==peerLabel.nativeTitle)){
              paneAliases.set(id,true);return true;
            }
            label=peerLabel;
            const member=other.containerHint&&paneProjectMember(document,profile,urlPolicy,root,peer);
            if(member){
              if(group&&group!==member.nativeTitle){paneAliases.set(id,true);return true;}
              group=member.nativeTitle;
              if(!preferredAliases.has(id))preferredAliases.set(id,peer);
            }
          }
          if(!other.containerHint)continue;
          if(hint&&hint!==other.containerHint){paneAliases.set(id,true);return true;}
          hint=other.containerHint;
        }
      }
      paneAliases.set(id,false);return false;
    }
    function candidate(node,root,regionKind,entity,linked=null) {
      // A pane disclosure button only expands a list. It must never be
      // registered as an unresolved project action, even by a broad selector.
      if(pane&&entity==='project'&&node.tagName==='BUTTON')return null;
      const href=node.getAttribute('href'),parsed=href?urlPolicy.parse(href):null;
      if(entity==='conversation'&&parsed?.kind==='conversation'&&parsed.conversationId===currentConversationId)return null;
      if(entity==='project'&&parsed?.kind==='project'&&parsed.projectId===currentProjectId)return null;
      if(parsed?.kind==='unsupported'||parsed&&parsed.kind!==entity&&!(entity==='project'&&parsed.kind==='project-candidate')) return null;
      if(!parsed&&!(entity==='project'&&node.tagName==='BUTTON')) return null;
      const id=parsed?.kind===entity?(entity==='project'?parsed.projectId:parsed.conversationId):null;
      if(candidateOnly&&id)return null;
      if(entity==='project'&&id&&ambiguousProject(id))return null;
      if(entity==='conversation'&&id&&(ambiguousIds.has(id)||ambiguousPaneTarget(id)||
         regionKind==='history'&&preferredAliases.has(id)&&preferredAliases.get(id)!==node))return null;
      const label=isProjectList(regionKind)?observedProjectListTitle(document,node,root,code=>{if(!candidateOnly)summary.memberReject[code]=Math.min(256,summary.memberReject[code]+1);},membershipVisible):title(node);if(!label)return null;
      const handle=control(node,root,regionKind,entity,id?JSON.stringify([entity,id,parsed.navigationURL]):null,label.titleState==='exact'?label.nativeTitle:null);
      const target=id?{kind:'resolved',entity,nativeId:id,navigationURL:parsed.navigationURL,liveHandle:handle}:{kind:'live-control',control:handle,navigationURL:null};
      const result={renderKey:id?`${entity}:${id}`:`candidate:${handle.id}`,entity,...label,target,
        ...(entity==='project'&&id&&regionKind==='projects'&&label.titleState==='exact'?appearance(node):{}),evidence:evidence(regionKind,isProjectList(regionKind)?'title-leaf':'textContent',href?'href':'button')};
      // An exact member anchor can replace an earlier ordinary alias. Carry
      // the entire observed candidate (including its own handle) or neither.
      if(entity==='conversation'&&id){
        const index=candidates.findIndex(row=>row.entity===entity&&row.target.kind==='resolved'&&row.target.nativeId===id);
        const prior=candidates[index];
        if(prior){
          const sameTitle=prior.titleState===label.titleState&&prior.nativeTitle===label.nativeTitle;
          const sameURL=prior.target.navigationURL===parsed.navigationURL;
          const equivalent=sameURL||urlPolicy.sameTarget?.(prior.target.navigationURL,parsed.navigationURL);
          if(pane&&profile.visibleNavigationOnly){
            const oldHint=urlPolicy.parse(prior.target.navigationURL).containerHint;
            if(!sameTitle||!equivalent||oldHint&&parsed.containerHint&&oldHint!==parsed.containerHint){
              ambiguousIds.add(id);candidates.splice(index,1);claims.delete(id);return null;
            }
            if(linked&&parsed.containerHint===linked.projectId){candidates[index]=result;return result;}
            return prior;
          }
          if(sameTitle&&label.titleState==='exact'&&!sameURL&&equivalent)return result;
        }
      }
      candidates.push(result);return result;
    }
    // A canonical current Project needs route identity and the explicitly scoped
    // member surface; an IDless sidebar label never supplies that identity.
    const members=roots.get('members');
    if(!candidateOnly&&members&&profile.projectListBoundary){
      // Only tag/count topology of the bounded navigation/title branches. No
      // text, attributes, IDs, URLs, input or message content enters diagnostics.
      const shape=root=>{if(!root)return [];const rows=[],pending=[[root,-1,0]];while(pending.length&&rows.length<20){const [node,parent,depth]=pending.shift(),index=rows.length;rows.push([parent,['A','BUTTON','DIV','SPAN','SECTION','OL','LI','H1','SVG','PATH'].indexOf(node.tagName.toUpperCase()),Math.min(256,node.children.length)]);if(depth<4)for(const child of [...node.children].slice(0,4))pending.push([child,index,depth+1]);}return rows;};
      // Diagnostics cannot veto the independently validated surface payload.
      try{summary.memberShape=shape(members.querySelector('li > a[href]'));summary.headingShape=shape(members.closest(profile.projectListBoundary)?.querySelector('h1 > button'));}
      catch{summary.memberShape=[];summary.headingShape=[];}
    }
    const panelAssociation=!candidateOnly&&members?observedProjectAssociation(document,profile,urlPolicy,members,membershipVisible,isOwnedSurface):null;
    if(!candidateOnly)summary.association=panelAssociation?1:0;
    if(panelAssociation){
      currentProjectId=panelAssociation.projectId;contextNodes=panelAssociation.nodes;contextValue=panelAssociation.key;
      candidates.push({renderKey:`project:${currentProjectId}`,entity:'project',nativeTitle:panelAssociation.nativeTitle,titleState:'exact',...appearance(panelAssociation.nodes[2]),target:{kind:'resolved',entity:'project',nativeId:currentProjectId,navigationURL:panelAssociation.navigationURL,liveHandle:null},evidence:evidence('current-project-route','current-project-title','members','route-linked-member')});
    }
    if(!candidateOnly&&route.kind==='project'&&hasMemberAssociation&&members&&members.getAttribute(profile.memberProjectIdAttribute)===route.projectId&&profile.currentProjectTitle&&profile.currentProjectHeader){
      const heading=unique(profile.currentProjectTitle),header=unique(profile.currentProjectHeader);
      contextNodes=[members,members.parentNode,heading,heading?.parentNode,header,header?.parentNode];
      contextValue=JSON.stringify([members.getAttribute(profile.memberProjectIdAttribute),heading?.textContent,header?.textContent]);
      if(heading&&header&&visible(heading)&&visible(header)&&visible(members)&&heading.parentNode===members.parentNode&&heading.textContent.trim()===header.textContent.trim()){
        // The confirmed current title wins over a sidebar label that may lag a rename.
        currentProjectId=route.projectId;
        candidates.push({renderKey:`project:${route.projectId}`,entity:'project',...title(heading),target:{kind:'resolved',entity:'project',nativeId:route.projectId,navigationURL:route.navigationURL,liveHandle:null},evidence:evidence('current-project-route','current-project-title','members')});
      }
    }
    // A confirmed open Project must not lose its member evidence to a full sidebar.
    const order=candidateOnly?['projects']:currentProjectId||isProjectList('members')&&members?['members','projects','history']:['projects','history','members'];
    let page=cursor&&pages.get(cursor),prioritizeMembers=!cursor;
    if(cursor){
      pages.delete(cursor);
      if(!page||page.candidateOnly!==candidateOnly||page.routeEpoch!==routeEpoch||page.regionEpoch!==regionEpoch)throw Error('stale-surface-cursor');
      const changed=page.currentProjectId!==currentProjectId||page.currentConversationId!==currentConversationId;
      if(page.presentationChange){
        // This witness preserves traversal only. Every claim below still checks
        // current visibility; old Project/body identity never supplies authority.
        if(page.contextValue!==contextValue||page.contextNodes.length!==contextNodes.length||page.contextNodes.some((node,i)=>node!==contextNodes[i]))throw Error('stale-surface-cursor');
      }else if(changed)throw Error('stale-surface-cursor');
      if(page.presentationChange&&!page.currentProjectId&&currentProjectId){
        // A mask may have started this pass with history first. Fresh visible
        // Project evidence now permits prioritizing its still-unread members;
        // retain every existing walker instead of restarting the directory.
        const memberIndex=page.regions.findIndex((region,index)=>index>=page.region&&region.kind==='members'&&!region.finished);
        if(memberIndex>=page.region){
          const [memberRegion]=page.regions.splice(memberIndex,1);page.regions.splice(page.region,0,memberRegion);prioritizeMembers=true;
        }
      }
      page.presentationChange=false;page.currentProjectId=currentProjectId;page.currentConversationId=currentConversationId;
    }else page={candidateOnly,routeEpoch,regionEpoch,currentProjectId,currentConversationId,contextNodes,contextValue,presentationChange:false,memberIds:new Set(),region:0,regions:order.map(kind=>({kind,root:roots.get(kind),walker:null,finished:false}))};
    // Walk loaded DOM lazily: never allocate a whole-region NodeList. Each page
    // bounds inspected elements, including non-controls, and rechecks identity.
    if(cursor&&candidates.length>=limit){candidates.length=0;claims.clear();}
    let inspected=0;
    // The hint only changes inspection order. Membership still comes from a
    // currently visible link inside the independently confirmed Project root.
    if(prioritizeMembers&&!candidateOnly&&currentProjectId&&candidates.length<limit){
      const id=priorityConversationId();
      if(typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id)&&!page.memberIds.has(id)){
        const node=members.querySelector?.(`a[href$="/c/${id}"]`);
        if(node){
          inspected++;
          const parsed=urlPolicy.parse(node.getAttribute('href'));
          if(parsed.kind==='conversation'&&parsed.conversationId===id&&members.contains(node)&&node.matches(profile.conversationControls)&&sampleable(node)&&visible(node)){
            const item=candidate(node,members,'members','conversation');
            if(item?.target.kind==='resolved'){
              claims.set(id,{conversationId:id,asserted:'PROJECT',projectId:currentProjectId,upstreamRevision:null,evidence:evidence('members','current-project-route')});
              page.memberIds.add(id);(page.priorityNodes??=new WeakSet()).add(node);
            }
          }
        }
      }
    }
    while(page.region<page.regions.length&&candidates.length<limit&&inspected<256&&detached.size<512){
      const region=page.regions[page.region],{kind:regionKind,root}=region;
      if(!root||region.finished){page.region++;continue;}
      if(!region.walker)region.walker=document.createTreeWalker(root,1);
      const node=region.pending??region.walker.nextNode();region.pending=null;
      if(!node){region.finished=true;region.walker=null;page.region++;continue;}
      inspected++;
      if(page.priorityNodes?.has(node))continue;
      if(!node.matches(regionKind==='projects'?profile.controls:profile.conversationControls))continue;
      if(!candidateOnly)summary.matched++;
      if(!root?.contains(node)||!sampleable(node))continue;
      if(!candidateOnly)summary.visible++;
      // Observed panel aliases still pass through candidate conflict checks;
      // a sidebar identity query or conflicting title must not disappear merely
      // because a Project relationship was proposed for the same C.
      if(regionKind==='history'&&!panelAssociation&&page.memberIds.size){const parsed=urlPolicy.parse(node.getAttribute('href'));if(parsed.kind==='conversation'&&page.memberIds.has(parsed.conversationId))continue;}
      const revisit=pane&&profile.visibleNavigationOnly===true&&profile.memberAssociation==='route-linked-project-panel-v1'&&
        (route.kind==='home'||route.kind==='conversation');
      const linked=pane&&(route.kind==='project'||revisit)&&regionKind==='history'&&!candidateOnly?
        paneProjectMember(document,profile,urlPolicy,root,node):null;
      const sameProject=linked&&route.kind==='project'&&linked.projectId===route.projectId;
      const project=sameProject&&candidates.find(c=>c.entity==='project'&&c.target.nativeId===linked.projectId);
      // Keep the verified pair in one bounded observation. On continuation
      // recheck the actual visible node and label, never carry a witness.
      if(sameProject&&!project&&limit>1&&candidates.length+2>limit){region.pending=node;break;}
      const item=candidate(node,root,regionKind,regionKind==='projects'?'project':'conversation',linked);
      if(!candidateOnly&&regionKind==='members'&&item)summary.titles++;
      if(regionKind==='projects'||!item||item.target.kind!=='resolved')continue;
      const conversationId=item.target.nativeId;
      if(regionKind==='members'&&visible(root)&&visible(node)&&route.kind==='project'&&(panelAssociation?.projectId===route.projectId||hasMemberAssociation&&root.getAttribute(profile.memberProjectIdAttribute)===route.projectId)){claims.set(conversationId,{conversationId,asserted:'PROJECT',projectId:route.projectId,upstreamRevision:null,evidence:evidence('members','current-project-route',...(panelAssociation?['route-linked-member']:[]))});if(currentProjectId===route.projectId)page.memberIds.add(conversationId);}
      else if(sameProject&&linked.conversationId===conversationId&&item.titleState==='exact'&&
              (project?project.nativeTitle===linked.nativeTitle:candidates.length<limit)){
        if(!project)candidates.push({renderKey:'project:'+linked.projectId,entity:'project',nativeTitle:linked.nativeTitle,titleState:'exact',...appearance(linked.control),
          target:{kind:'resolved',entity:'project',nativeId:linked.projectId,navigationURL:route.navigationURL,liveHandle:null},
          evidence:evidence('current-project-route','native-sidebar-project','route-linked-member')});
        claims.set(conversationId,{conversationId,asserted:'PROJECT',projectId:linked.projectId,upstreamRevision:null,
          evidence:evidence('members','current-project-route','native-sidebar-project','route-linked-member')});
      }
      // An expanded disclosure has no project destination. Only propose a
      // join to the owner's independently observed, still-live project URL.
      else if(revisit&&linked?.conversationId===conversationId&&item.titleState==='exact'&&!ambiguousProject(linked.projectId)){
        const previous=claims.get(conversationId);
        if(previous?.reason==='ambiguous-pane-member'||previous?.asserted==='PROJECT'&&
            (previous.projectId!==linked.projectId||previous.projectLabel!==linked.nativeTitle)||
            route.conversationId===conversationId&&route.containerHint&&route.containerHint!==linked.projectId){
          claims.set(conversationId,{conversationId,asserted:'UNKNOWN',projectId:null,reason:'ambiguous-pane-member',evidence:evidence(regionKind)});
        }else if(candidates.includes(item)){
          claims.set(conversationId,{conversationId,asserted:'PROJECT',projectId:linked.projectId,projectLabel:linked.nativeTitle,...appearance(linked.control),
            upstreamRevision:null,evidence:evidence('members','native-sidebar-project','expanded-member-link')});
        }
      }
      else if(!claims.has(conversationId)) claims.set(conversationId,{conversationId,asserted:'UNKNOWN',projectId:null,reason:'membership-not-observed',evidence:evidence(regionKind)});
    }

    // Keep the parent alongside actual member observations (including after a
    // failed earlier packet). A continuation that only traversed already-seen
    // history has no new observation to publish; do not rewrite its parent.
    if(cursor&&currentProjectId&&candidates.length===1&&candidates[0].renderKey===`project:${currentProjectId}`&&claims.size===0)candidates.length=0;
    const menu=roots.get('moveMenu');
    // An explicit current selection is evidence only for a current reference
    // in this same observation. A candidate route or a menu of destinations
    // alone never proves NONE, including when the current item is on page two.
    if(!candidateOnly&&hasMoveMenu&&route.kind==='conversation'&&claims.get(route.conversationId)?.asserted==='UNKNOWN'&&
       checkedNoProject(document,profile,menu,route.conversationId,optionState)){
      claims.set(route.conversationId,{conversationId:route.conversationId,asserted:'NONE',projectId:null,upstreamRevision:null,evidence:evidence('moveMenu','checked-no-project')});
    }
    const detachedHandles=[];for(const id of detached){if(detachedHandles.length===512)break;detachedHandles.push(id);detached.delete(id);}
    // A visible DOM slice is not an account-wide or terminal snapshot.
    let next=null;if(page.region<page.regions.length||detached.size){next=Object.freeze(Object.create(null));pages.set(next,page);}
    if(!candidateOnly){summary.candidates=candidates.length;summary.claims=claims.size;}
    return {payload:{candidates,membershipClaims:[...claims.values()],coverageClaims:[],detachedHandles},cursor:next};
  }
  function preservePresentationCursor(cursor){
    const page=cursor&&pages.get(cursor);if(stopped||!page||page.candidateOnly||page.routeEpoch!==routeEpoch||page.regionEpoch!==regionEpoch||document.location.href!==routeURL)return false;
    page.presentationChange=true;return true;
  }
  // Inspect native visibility with only our own workspace mask synchronously
  // closed. Do not treat inherited hidden styles as evidence of native visibility.
  function readSurface(read){
    if(!stopped&&profile.visibleNavigationOnly&&[...document.querySelectorAll('[data-va-mask-workspace],[data-va-mask-sidebar]')].some(isOwnedMask)){
      const result=withNativeReading(()=>({value:read()}));
      if(result===null||result===undefined)throw Error('native-visible-navigation-probe-unavailable');
      return result.value;
    }
    if(!stopped&&profile.nativeProjectLayout==='panel-after-composer'){
      const roots=document.querySelectorAll(profile.regions.members);
      if(roots.length===1&&isOwnedMask(roots[0])===true){
        const result=withNativeReading(()=>({value:read()}));
        if(result===null||result===undefined)throw Error('native-project-reading-probe-unavailable');
        return result.value;
      }
    }
    return read();
  }
  const scanPage=cursor=>readSurface(()=>scanPageCore(cursor,false));
  const scanCandidatePage=cursor=>readSurface(()=>scanPageCore(cursor,true));
  const scan=()=>scanPage().payload;
  function watchSurface(){
    const selectors=[...Object.entries(profile.regions).filter(([kind])=>kind!=='moveMenu'||hasMoveMenu).map(([,selector])=>selector),profile.sidebarBoundary,profile.projectListBoundary,profile.currentConversationHeader,profile.currentProjectTitle,profile.currentProjectHeader].filter(Boolean);
    const watchedMatches=selector=>{
      // A body nav must not invalidate the sidebar on every streamed token.
      // Watch explicit sidebar shells too, so a hidden sibling becoming visible
      // still invalidates the previous unique-root observation and handles.
      if(profile.projectListBoundary&&selector===profile.regions.members){const node=unique(selector);return node?[node]:[];}
      if(profile.sidebarBoundary&&[profile.regions.projects,profile.regions.history].includes(selector)){const node=unique(selector);return node?[node]:[];}
      const nodes=document.querySelectorAll(selector),limit=[profile.sidebarBoundary,profile.projectListBoundary].includes(selector)?9:retainControls?nodes.length:2;
      return Array.from({length:Math.min(limit,nodes.length)},(_,i)=>nodes[i]);
    };
    const next=selectors.flatMap(watchedMatches);
    const reading=profile.currentConversationReading?watchedMatches(profile.currentConversationReading):[];
    const prior=watched;watched=[...next.map(node=>({node,subtree:true})),...reading.map(node=>({node,subtree:false}))];return [...prior,...watched];
  }
  function affectsSurface(records){
    const nodes=watchSurface();
    if(!records?.length)return true;
    const contains=(parent,child)=>parent===child||parent?.contains?.(child)===true;
    return records.some(record=>nodes.some(({node,subtree})=>{
      if(subtree&&(contains(node,record.target)||contains(record.target,node)))return true;
      if(record.type==='attributes'&&contains(record.target,node))return true;
      return record.type==='childList'&&[...record.addedNodes,...record.removedNodes].some(changed=>contains(changed,node));
    }));
  }
  watchSurface();
  function dispatchable(node) {
    if(!node?.getClientRects().length||node.disabled===true||node.matches(':disabled'))return false;
    let depth=0;
    for(let parent=node;parent;parent=parent.parentElement){
      if(++depth>64||parent.hidden||parent.inert||parent.getAttribute('aria-hidden')==='true'||parent.getAttribute('aria-disabled')==='true')return false;
      const style=document.defaultView.getComputedStyle(parent);
      if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse')return false;
    }
    return true;
  }
  function getNode(handle,options={}) {
    if(stopped)return null;refreshRoute();refreshRoots();
    return checkedNode(handle,options);
  }
  // Private synchronous batch helper. Root discovery runs once before the
  // batch; every handle still validates live node, parent and fingerprint.
  function checkedNode(handle,{forDispatch=false}={}) {
    const entry=byId.get(typeof handle==='string'?handle:handle?.id);
    if(!entry)return null;
    if(!valid(entry)){byId.delete(entry.handle.id);const node=entry.node.deref();if(node)byNode.delete(node);detached.add(entry.handle.id);return null;}
    if(typeof handle==='object'&&['documentToken','routeEpoch','regionEpoch','controlKind'].some(key=>handle[key]!==entry.handle[key]))return null;
    const node=entry.node.deref();return forDispatch&&!dispatchable(node)?null:node;
  }
  /** Resolve only already sampled native controls. This is a DOM proposal, not authorization.
   * One walk of the existing registry per batch; auxiliary state is bounded by 200 targets.
   * Exact URLs deliberately do not collapse alternate containers or identity queries.
   */
  function resolveLoadedTargets(targets){
    if(!Array.isArray(targets)||targets.length>200)throw Error('invalid-resolved-targets');
    const wanted=new Map(),keys=[];
    for(let index=0;index<targets.length;index++){
      const descriptor=Object.getOwnPropertyDescriptor(targets,String(index));
      const target=descriptor&&Object.hasOwn(descriptor,'value')?descriptor.value:null;
      if(!exactHostRecord(target,['entity','nativeId','navigationURL'])||!['project','conversation'].includes(target.entity)||typeof target.nativeId!=='string'||typeof target.navigationURL!=='string')throw Error('invalid-resolved-targets');
      const parsed=urlPolicy.parse(target.navigationURL);
      if(parsed.kind!==target.entity||parsed.navigationURL!==target.navigationURL||(target.entity==='project'?parsed.projectId:parsed.conversationId)!==target.nativeId)throw Error('invalid-resolved-targets');
      const key=JSON.stringify([target.entity,target.nativeId,target.navigationURL]);keys.push(key);
      if(!wanted.has(key))wanted.set(key,{count:0,handle:null,members:0,memberHandle:null,title:null,titlesAgree:true});
    }
    if(stopped||!targets.length)return keys.map(()=>null);
    refreshRoute();refreshRoots();
    // Capacity eviction loses complete ambiguity evidence. Never infer unique
    // identity from the remaining cache; resolved href stays the safe fallback.
    if(!lookupComplete)return keys.map(()=>null);
    for(const entry of byId.values()){
      const result=wanted.get(entry.resolvedKey);if(!result)continue;
      // Reuse the ordinary handle gate; no new node/locator lookup or dispatch.
      if(entry.handle.documentToken!==binding.documentToken||!checkedNode(entry.handle))continue;
      if(result.count===0)result.title=entry.resolvedTitle;
      if(!entry.resolvedTitle||entry.resolvedTitle!==result.title)result.titlesAgree=false;
      result.count++;result.handle=result.count===1?entry.handle:null;
      if(entry.regionKind==='members'){result.members++;result.memberHandle=entry.handle;}
    }
    // A Project panel and sidebar may expose the exact same native link. A
    // unique, positively associated member control is the page's specific
    // navigation action, not an arbitrary first duplicate. Recheck that panel
    // now; old observations, conflicting titles and duplicate members cannot
    // create this preference. Dispatch still performs the ordinary risk/handle
    // checks, and never substitutes a different URL or an unseen control.
    let associated=false;
    if([...wanted.values()].some(r=>r.count>1&&r.members===1&&r.titlesAgree)){
      associated=readSurface(()=>!!observedProjectAssociation(document,profile,urlPolicy,roots.get('members'),membershipVisible,isOwnedSurface));
    }
    return keys.map(key=>{const result=wanted.get(key),handle=result.count===1?result.handle:associated&&result.members===1&&result.titlesAgree?result.memberHandle:null;return handle?{...handle}:null;});
  }
  function candidateEntry(handle){
    if(!handle||typeof handle!=='object'||handle.controlKind!=='project'||!getNode(handle))return null;
    const entry=byId.get(handle.id);if(entry?.regionKind!=='projects')return null;
    const node=entry.node.deref(),href=node.getAttribute('href'),parsed=href?urlPolicy.parse(href):null;
    return ((!parsed&&node.tagName==='BUTTON')||parsed?.kind==='project-candidate')?entry:null;
  }
  function captureCandidateIdentity(handle){
    const entry=candidateEntry(handle);if(!entry)return null;
    const token=Object.freeze(Object.create(null));
    candidateIdentities.set(token,{node:entry.node,root:entry.root,parent:entry.parent,document:new WeakRef(document),fingerprint:entry.fingerprint,profileId:profile.id,profileVersion:profile.revision});
    return token;
  }
  function matchesCandidateIdentity(token,handle){
    const identity=token&&typeof token==='object'?candidateIdentities.get(token):null;if(!identity)return false;
    const entry=candidateEntry(handle);if(!entry)return false;
    return identity.document.deref()===document&&identity.profileId===profile.id&&identity.profileVersion===profile.revision&&identity.node.deref()===entry.node.deref()&&identity.root.deref()===entry.root.deref()&&identity.parent.deref()===entry.parent.deref()&&identity.fingerprint===entry.fingerprint;
  }
  return Object.freeze({navigationSummary:()=>summary?structuredClone(summary):null,scan,scanPage,scanCandidatePage,preservePresentationCursor,affectsSurface,getNode:(handle,options={})=>{const node=readSurface(()=>getNode(handle));return options.forDispatch&&!dispatchable(node)?null:node;},resolveLoadedTargets:targets=>readSurface(()=>resolveLoadedTargets(targets)),retainHandles(owner,handles,deadline){return readSurface(()=>{if(stopped||!Array.isArray(handles)||handles.length>256||handles.some(handle=>!getNode(handle)))return false;return byId.retain(owner,handles.map(handle=>handle.id),deadline);});},releaseHandles:owner=>byId.release(owner),handleStats:()=>({...byId.stats(),detached:detached.size,lookupComplete}),captureCandidateIdentity:handle=>readSurface(()=>captureCandidateIdentity(handle)),matchesCandidateIdentity:(...args)=>readSurface(()=>matchesCandidateIdentity(...args)),invalidate({routeEpoch:nextEpoch}={}) {
    if(stopped)return;routeEpoch=Number.isSafeInteger(nextEpoch)&&nextEpoch>routeEpoch?nextEpoch:routeEpoch+1;clearHandles();roots.clear();routeURL=document.location.href;
  },stop() {stopped=true;if(hasMoveMenu)document.removeEventListener?.('input',onMenuEdit,true);clearHandles();roots.clear();}});
}
