// Shared semantic changes that can make an observed native boundary current.
// Attribute observation only schedules a new proof; it never admits a region.
export const NATIVE_LAYOUT_ATTRIBUTES=Object.freeze(['class','style','hidden','inert','role','tabindex','data-composer-placement','data-chatgpt-composer','data-thread-find-composer','data-thread-composer-backdrop','data-thread-reading','data-app-shell-active-page','data-app-shell-page-surface','data-app-shell-split','data-sidebar-chatgpt-conversation-key','aria-hidden']);
// Observed navigation boundaries only. A visible sidebar never supplies scope,
// Project membership or native identity; the caller still validates each item.
export const CHATGPT_SIDEBAR_SELECTOR='aside[data-app-shell-left-panel-appearance] [data-sidebar-navigation-root] [data-slate-sidebar-content], div[role="dialog"][aria-modal="true"][data-state="open"] [data-sidebar-navigation-root]';
const projectExcluded='[contenteditable],dialog,[data-thread-scroll-footer],[data-app-action-timeline-scroll],[data-va-owned],[data-vaiwl-owned]';
const excluded='main,[data-app-action-timeline-scroll],[data-thread-scroll-footer],[contenteditable],dialog,[data-va-owned],[data-vaiwl-owned]';
const visible=(document,node)=>{
 if(!node?.isConnected||node.ownerDocument!==document||node.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true})===false||!node.getClientRects().length)return false;
 let depth=0;for(let parent=node;parent;parent=parent.parentElement){
  if(++depth>64||parent.hidden||parent.getAttribute('aria-hidden')==='true')return false;
  const style=document.defaultView.getComputedStyle(parent);
  if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||style.opacity==='0')return false;
 }return true;
};
const oneVisible=(document,root,selector,exclude=null)=>{const nodes=root.querySelectorAll(selector);if(nodes.length>8)return null;const found=[...nodes].filter(node=>visible(document,node)&&(!exclude||!node.closest(exclude)));return found.length===1?found[0]:null;};
// One clipping rule for row discovery, membership witnesses and retained
// title handles. Guard before touching the title text, even on a rescan.
export function navigationVisible(document,node,reject=()=>false){
 if(!node?.isConnected||node.ownerDocument!==document)return reject(2);
 if(!node.getClientRects().length)return reject(1);
 const win=document.defaultView,rect=node.getBoundingClientRect();
 let left=Math.max(0,rect.left),right=Math.min(win.innerWidth,rect.right);
 let top=Math.max(0,rect.top),bottom=Math.min(win.innerHeight,rect.bottom),depth=0;
 if(right<=left||bottom<=top)return reject(0,rect);
 for(let parent=node;parent;parent=parent.parentElement){
  if(++depth>64)return reject(3);
  if(parent.hidden||parent.getAttribute('aria-hidden')==='true')return reject(4);
  const style=win.getComputedStyle(parent);
  if(style.display==='none')return reject(5);
  if(style.visibility!=='visible')return reject(6);
  if(Number(style.opacity)===0)return reject(7);
  if(parent===node)continue;
  const clipX=['hidden','clip','scroll','auto'].includes(style.overflowX);
  const clipY=['hidden','clip','scroll','auto'].includes(style.overflowY);
  if(!clipX&&!clipY)continue;
  const box=parent.getBoundingClientRect();
  if(clipX){left=Math.max(left,box.left);right=Math.min(right,box.right);}
  if(clipY){top=Math.max(top,box.top);bottom=Math.min(bottom,box.bottom);}
  if(right<=left||bottom<=top)return reject(parent===document.body?8:parent===document.documentElement?9:10,box,style);
 }
 return node.checkVisibility?.({contentVisibilityAuto:true})===false?reject(6):true;
}

// Only a profile with an explicit current-state grammar may enter this path.
// The observed desktop destination menu does not have one. Its ordinary links
// remain reachable as UNKNOWN. Exclude similarly named destinations, pending
// edits and hidden or disabled controls from the reconstructed radio grammar.
export function checkedNoProject(document,profile,menu,conversationId,optionState){
 try{
  if(!menu||!profile.noneLabel||!profile.menuConversationIdAttribute||
     menu.getAttribute(profile.menuConversationIdAttribute)!==conversationId||!visible(document,menu))return false;
  const options=menu.querySelectorAll('input[type="radio"]');
  if(!options.length||options.length>256)return false;
  let choice=null;
  for(const option of options){
   const label=option.parentElement;
   // A second observation of changed .checked cannot certify a committed
   // move even if the page changed that property without an input event.
   if(!optionState.has(option))optionState.set(option,option.checked);
   if(option.name!=='project'||optionState.get(option)!==option.checked||label?.tagName!=='LABEL'||
      label.children.length!==1||label.control!==option)return false;
   if(label.textContent.trim()!==profile.noneLabel){
    if(option.checked)return false;
    continue;
   }
   if(choice||!option.checked||option.matches(':disabled')||option.closest('[inert],[aria-disabled="true"],[contenteditable]'))return false;
   if(!visible(document,label)||!navigationVisible(document,option))return false;
   choice=option;
  }
  return !!choice;
 }catch{return false;}
}

// A route change may retain prior mains as display:none split siblings.
// Inspect the shell, not the reading child's visibility: our own workspace
// can legitimately mask the live transcript. Unknown duplicates fail closed.
function paneThreadNode(document,nodes){
 if(!nodes.length||nodes.length>8)return null;
 let owner=null,current=null;
 for(const node of nodes){
  const main=node.closest('main[data-app-shell-main-surface]');
  const split=main?.closest('[data-app-shell-page-surface][data-app-shell-split]');
  if(!split)return nodes.length===1?node:null;
  const parent=split.parentElement;
  if(!parent?.matches('[data-app-shell-active-page]')||owner&&parent!==owner)return nodes.length===1?node:null;
  owner=parent;
  if(document.defaultView.getComputedStyle(split).display==='none')continue;
  if(current||!visible(document,main))return null;
  current=node;
 }
 return current;
}
export function profileElement(document,profile,selector,route=null,isOwnedSurface=null){
 try{
  let root=document;
  if(profile.sidebarBoundary&&[profile.regions?.projects,profile.regions?.history,profile.nativeLayout?.historyList].includes(selector)){
   const original=document.querySelectorAll(profile.sidebarBoundary);
   // Chat pages may omit the home-only wrapper. Admit only the same visible
   // native navigation with the already-observed conversation-row grammar;
   // an existing hidden/ambiguous wrapper never triggers this fallback.
   const fallback=profile.nativePaneFlow==='pane-v1'&&profile.sidebarBoundaryFallback?
    profile.sidebarBoundaryFallback+',nav:not([data-app-navigation-rail]):has('+paneLink+')':profile.sidebarBoundaryFallback;
   const selected=original.length===0&&fallback?oneVisible(document,document,fallback,excluded):oneVisible(document,document,profile.sidebarBoundary,excluded);
   if(!selected||selected.closest(excluded))return null;
   root=selected;
   if(root.matches(selector))return root;
  }
  if(profile.projectListBoundary&&selector===profile.regions?.members){
   // Route selects a candidate region only. A separate relationship witness
   // is required for membership; this never supplies scope or completeness.
   if(route?.kind!=='project')return null;
   const selected=oneVisible(document,document,profile.projectListBoundary);
   if(!selected||selected.closest(projectExcluded))return null;
   return oneVisible(document,selected,selector,projectExcluded);
  }
  // Native SPA routing retains hidden prior surfaces. They are not current
  // layout targets. Require exactly one visible candidate; never take the first
  // match or treat an invisible cached node as a usable return region.
  if(profile.visibleLayoutBoundary===true&&['nativeLayout','nativeHomeLayout'].some(name=>['header','navigationSlot','returnHitRoot'].some(key=>profile[name]?.[key]===selector)))return oneVisible(document,root,selector);
  let nodes=root.querySelectorAll(selector);
  if(isOwnedSurface)nodes=[...nodes].filter(n=>!isOwnedSurface(n));
  if(profile.nativePaneFlow==='pane-v1'&&route?.kind==='conversation'&&
     ['reading','readingViewport','composer'].some(k=>profile.nativeLayout?.[k]===selector))return paneThreadNode(document,nodes);
  return nodes.length===1?nodes[0]:null;
 }catch{return null;}
}

// The pane's native project control only expands a group. Its label and
// identity must agree with the small visible button, never a menu or a
// container-wide text read. No URL or actionable project handle is supplied.
const paneContainer='[data-sidebar-project-container-id]';
const paneRow='div[data-sidebar-drop-disabled][role="listitem"]';
const paneArchive='div[data-sidebar-archive-chatgpt-id][data-sidebar-cycle-item][role="group"][data-sidebar-indicator]';
const archiveSlot='div[data-sidebar-archive-key][data-sidebar-archive-motion]';
const archiveList='div[role="list"][data-sidebar-archive-list]';
const titlePath=' > '+paneArchive+' > div > div > div[data-thread-title-trigger] > a[data-interactive-row-link][data-discover][href][aria-label]';
const paneLink=paneRow+' > '+archiveSlot+' > div[data-sidebar-active-conversation]'+titlePath;
const nestedLink=archiveList+' > '+paneRow+' > '+archiveSlot+' > div'+titlePath;
const paneGroup='div[role="group"][data-sidebar-project-mode="chatgpt"][data-app-action-sidebar-project-id][data-app-action-sidebar-project-label][data-app-action-sidebar-project-row]';
const paneExcluded=excluded+',[inert],[aria-disabled="true"]';
export function paneProjectHeader(document,profile,nav,group){
 try{
  if(profile.nativePaneFlow!=='pane-v1'||!group?.matches(paneGroup)||!nav?.matches('nav:not([data-app-navigation-rail])')||
     group.closest('nav')!==nav||group.closest(paneExcluded))return null;
  const header=group.parentElement,drop=header?.parentElement,container=drop?.parentElement;
  if(header?.tagName!=='DIV'||!drop?.matches('div[data-chatgpt-project-conversation-drop-target]')||
     !container?.matches(paneContainer)||container.firstElementChild!==drop||drop.firstElementChild!==header||
     !nav.contains(container)||group.closest(paneContainer)!==container||
     header.querySelectorAll(':scope > [data-app-action-sidebar-project-row]').length!==1)return null;
  const projectId=group.getAttribute('data-app-action-sidebar-project-id');
  if(!/^g-p-[0-9a-f]{32}$/.test(projectId))return null;
  const buttons=group.querySelectorAll('button[data-sidebar-row-label][aria-expanded]'),button=buttons[0];
  if(buttons.length!==1||button.matches(':disabled')||button.closest(paneExcluded)||
     button.closest('[data-app-action-sidebar-project-row]')!==group||!navigationVisible(document,button))return null;
  const expanded=button.getAttribute('aria-expanded'),nativeTitle=group.getAttribute('data-app-action-sidebar-project-label');
  if(!['true','false'].includes(expanded)||!nativeTitle||nativeTitle.length>200||nativeTitle.trim()!==nativeTitle||
     button.textContent.trim()!==nativeTitle)return null;
  return {projectId,nativeTitle,container,drop,header,control:button,expanded:expanded==='true'};
 }catch{return null;}
}

// In the nested archive, the outer list item is a project, not another
// conversation. The optional secondary hit area is never a second witness.
function nestedMemberRow(row,container,anchor){
 const slot=container?.parentElement,parent=slot?.parentElement,archive=anchor.closest(paneArchive);
 if(!anchor.matches(nestedLink)||!slot?.matches(archiveSlot)||slot.children.length!==1||
    !parent?.matches(paneRow)||!parent.parentElement?.matches(archiveList)||parent.parentElement.closest(paneRow)||
    row.parentElement.closest(paneRow)!==parent||row.closest('[aria-busy="true"]')||
    parent.querySelectorAll('[data-app-action-sidebar-project-row]').length!==1)return false;
 const links=row.querySelectorAll('a[href]');
 if(links.length===1)return true;
 if(links.length!==2)return false;
 const other=links[0]===anchor?links[1]:links[0];
 return other.matches('span > a[aria-hidden="true"][tabindex="-1"][data-interactive-row-link][data-discover]:not([aria-label]):not([download]):not([target])')&&
  other.closest(paneArchive)===archive&&other.getAttribute('href')===anchor.getAttribute('href');
}

// Make a bounded association for this one visible row. The container marker
// alone can also occur on ordinary navigation groups. Neither a bare route
// nor a second project elsewhere in the sidebar can supply the missing proof.
export function paneProjectMember(document,profile,urlPolicy,nav,anchor){
 try{
  if(profile.nativePaneFlow!=='pane-v1'||!anchor?.matches(paneLink+','+nestedLink)||anchor.closest(paneExcluded)||
     anchor.closest('nav')!==nav||!navigationVisible(document,anchor))return null;
  const row=anchor.closest(paneRow),drop=row?.closest('div[data-chatgpt-project-conversation-drop-target]'),container=drop?.parentElement;
  if(!container?.matches(paneContainer)||!nav.contains(container)||row.closest(paneContainer)!==container)return null;
  const nested=!!row.parentElement?.closest(paneRow);
  if(nested?!nestedMemberRow(row,container,anchor):!anchor.matches(paneLink)||row.querySelectorAll('a[href]').length!==1)return null;
  const header=drop.firstElementChild;
  const group=header?.querySelector(':scope > [data-app-action-sidebar-project-row]');
  const project=paneProjectHeader(document,profile,nav,group);
  if(!project?.expanded||project.container!==container||project.drop!==drop||project.header!==header)return null;
  const list=header.nextElementSibling;
  if(!list?.matches('div[aria-hidden="false"]')||!list.contains(row))return null;
  const href=anchor.getAttribute('href'),target=urlPolicy.parse(href);
  if(target.kind!=='conversation'||target.containerHint!==project.projectId||
     !/^\/g\/g-p-[0-9a-f]{32}\/c\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(href)||
     anchor.href!==target.navigationURL)return null;
  const archiveId=anchor.closest(paneArchive)?.getAttribute('data-sidebar-archive-chatgpt-id');
  if((nested||/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(archiveId))&&archiveId!==target.conversationId)return null;
  const title=anchor.getAttribute('aria-label');
  if(!title||title.length>200||title.trim()!==title||anchor.textContent.trim()!==title)return null;
  return {projectId:project.projectId,nativeTitle:project.nativeTitle,conversationId:target.conversationId,control:project.control};
 }catch{return null;}
}

// This observed native row has two separate text fields. Read only the first
// text-only DIV; missing/hidden/changed structure never falls back to preview.
export function observedProjectListTitle(document,node,root,onReject=()=>{},admitted=null){
 let stage=1;try{
  if(node.closest(projectExcluded)||node.tagName!=='A'||node.parentElement?.tagName!=='LI'||node.parentElement.parentElement?.tagName!=='OL'||node.parentElement.parentElement.parentElement?.tagName!=='SECTION'||node.parentElement.parentElement.parentElement.parentElement!==root||node.children.length!==1){onReject(stage);return null;}
  stage=2;const wrapper=node.firstElementChild;if(wrapper.tagName!=='DIV'||wrapper.children.length!==2){onReject(stage);return null;}
  stage=3;const leaf=wrapper.firstElementChild;
  if(leaf.closest(projectExcluded)||leaf.tagName!=='DIV'||wrapper.lastElementChild.tagName!=='DIV'||leaf.children.length){onReject(stage);return null;}
  stage=4;if(admitted?(!admitted(node)||!admitted(leaf)):!visible(document,leaf)){onReject(stage);return null;}
  stage=5;const text=(leaf.textContent??'').trim();if(!text||text.length>200){onReject(stage);return null;}return {nativeTitle:text,titleState:'exact'};
 }catch{onReject(6);return null;}
}

// In restored native reading the mounted workspace can remain immediately
// before the panel. Both shell and closed switch must still be registered
// objects. A matching ID, marker, hidden sibling or sidebar is not enough.
function closedWorkspaceBefore(document,root,isOwnedSurface){
 const shell=root.previousElementSibling;
 if(shell?.tagName!=='SECTION'||isOwnedSurface(shell)!==true||shell.nextSibling!==root||
    shell.hasAttribute('data-va-sidebar-slot')||document.defaultView.getComputedStyle(shell).display!=='none')return false;
 const token=shell.getAttribute('data-va-owned'),button=shell.firstElementChild;
 if(!token||shell.id!==token+'_workspace'||shell.childNodes.length!==2||button?.tagName!=='BUTTON'||
    shell.lastElementChild?.tagName!=='IFRAME'||button.getAttribute('popovertargetaction')!=='hide')return false;
 const exit=button.popoverTargetElement;
 return !!exit&&exit.id===shell.id+'_exit'&&exit.parentElement===document.body&&isOwnedSurface(exit)===true&&
  exit.getAttribute('popover')==='manual'&&!exit.matches(':popover-open')&&exit.getAttribute('data-va-owned')===token;
}

// A bounded relationship witness inside the observed Project panel. Neither
// the route nor its title alone associates a stale panel with the current P.
// At least one actual member link must repeat that P; conflicting containers,
// ambiguous/hidden panels and non-chat tabs leave all membership UNKNOWN.
// This is a DOM proposal, never an account/Workspace or C2 receipt.
export function observedProjectAssociation(document,profile,urlPolicy,root,admitted=null,isOwnedSurface=()=>false){
 try{
  if(profile.memberAssociation!=='route-linked-project-panel-v1')return null;
  const route=urlPolicy.parse(document.location.href);
  if(route.kind!=='project'||profileElement(document,profile,profile.regions.members,route)!==root||!visible(document,root))return null;
  const main=root.closest(profile.projectListBoundary),titles=main?.querySelectorAll('h1 > button');
  if(!main||main.closest(projectExcluded)||titles?.length!==1)return null;
  const title=titles[0];
  if(!visible(document,title)||title.closest(projectExcluded))return null;
  // Native Project rename button may wrap only its name in one plain SPAN.
  // Reject icons, secondary labels, hidden text and nested controls; never read
  // the complete button as a fallback for an unfamiliar title structure.
  const leaf=title.children.length===0?title:title.children.length===1&&title.firstElementChild.tagName==='SPAN'&&title.firstElementChild.children.length===0&&!title.firstElementChild.matches('[role],[tabindex],[contenteditable]')&&![...title.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())?title.firstElementChild:null;
  if(!leaf||!visible(document,leaf))return null;
  const nativeTitle=(leaf.textContent??'').trim();if(!nativeTitle||nativeTitle.length>200)return null;
  // Chat panels can be the final child or have a single inert layout
  // wrapper of their own. The latter is also the slot used by the renderer.
  // Never ascend past that one wrapper or admit another tab/panel/control.
  const holder=root.parentElement;
  if(holder?.lastElementChild!==root)return null;
  const direct=holder.querySelectorAll('[role="tablist"]');
  const owned=holder.children.length>1&&closedWorkspaceBefore(document,root,isOwnedSurface);
  const count=holder.children.length-(owned?1:0);
  let list=holder,tabs=direct;
  if(!direct.length&&count===1){
   if(holder.tagName!=='DIV'||holder.matches('[role],[inert],[tabindex],[contenteditable],[hidden],[aria-hidden=true],[onclick]')||
      holder.shadowRoot||!visible(document,holder)||[...holder.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))return null;
   list=holder.parentElement;
   if(!list||!main.contains(list)||list.lastElementChild!==holder||list.children.length!==2)return null;
   tabs=list.querySelectorAll('[role="tablist"]');
  }else if(count!==2)return null;
  if(tabs.length!==1||!list.firstElementChild.contains(tabs[0])||!visible(document,tabs[0]))return null;
  const selected=tabs[0].querySelectorAll('[role="tab"][aria-selected="true"]');
  if(selected.length!==1||!visible(document,selected[0]))return null;
  // A selected tab beside a stale panel is not a membership witness. Prove
  // the observed reciprocal IDREFs against the exact unique document nodes.
  // These IDs stay in the local proof; they are never authority or diagnostics.
  const tab=selected[0],panelId=root.id,tabId=tab.id,escape=document.defaultView.CSS?.escape;
  if(typeof escape!=='function'||[panelId,tabId].some(id=>typeof id!=='string'||!id||id.length>256||/\s|[\u0000-\u001f\u007f]/u.test(id))||tab.getAttribute('aria-controls')!==panelId||root.getAttribute('aria-labelledby')!==tabId)return null;
  const panels=document.querySelectorAll('#'+escape(panelId)),labels=document.querySelectorAll('#'+escape(tabId));
  if(panels.length!==1||panels[0]!==root||labels.length!==1||labels[0]!==tab)return null;
  // The observed chats panel is a SECTION/OL of native conversation rows. No
  // tab label, preview, whole-row text or unrelated page content is read.
  const section=root.firstElementChild,ol=section?.firstElementChild;
  if(root.children.length!==1||section?.tagName!=='SECTION'||section.children.length!==1||ol?.tagName!=='OL'||ol.children.length>256)return null;
  let linked=null;
  for(const li of ol.children){
   if(li.tagName!=='LI')return null;
   const anchors=li.querySelectorAll(':scope > a[href]');if(anchors.length!==1)return null;
   const anchor=anchors[0];
   if(admitted&&!admitted(anchor))continue;
   const member=urlPolicy.parse(anchor.getAttribute('href'));
   if(member.kind!=='conversation')return null;
   // Check sampled containers for contradictions, but only read the title of a
   // qualified, visible witness. Each remaining row proves its own title when
   // sampled. One clipped or unavailable sibling cannot erase a valid project.
   if(member.containerHint===null)continue;
   if(member.containerHint!==route.projectId)return null;
   if(!linked&&observedProjectListTitle(document,anchor,root,undefined,admitted))linked=anchor;
  }
  if(!linked)return null;
  return {projectId:route.projectId,nativeTitle,navigationURL:route.navigationURL,nodes:[main,root,holder,list,title,selected[0],linked],key:JSON.stringify([route.projectId,nativeTitle,linked.getAttribute('href')])};
 }catch{return null;}
}

/** Fixed structural failure category; no page text or attribute values leave it. */
export function sidebarBoundaryFailure(document,profile){
 try{
  const nodes=[...document.querySelectorAll(profile.sidebarBoundary)];if(!nodes.length)return 'missing';if(nodes.length>8)return 'capacity';
  const allowed=nodes.filter(n=>visible(document,n)&&!n.closest(excluded));
  if(allowed.length>1)return 'ambiguous';if(allowed.length===1)return allowed[0].querySelectorAll(profile.nativeLayout.historyList).length===1?'changed':'list-not-in-boundary';
  if(nodes.length!==1)return 'no-unique-visible';const node=nodes[0];
  if(node.closest(excluded))return 'excluded-branch';if(!node.getClientRects().length)return 'no-rect';
  let depth=0;for(let p=node;p;p=p.parentElement){if(++depth>64)return 'ancestor-limit';if(p.hidden)return 'hidden-attribute';if(p.getAttribute('aria-hidden')==='true')return 'aria-hidden';const c=document.defaultView.getComputedStyle(p);if(c.display==='none')return 'display-none';if(['hidden','collapse'].includes(c.visibility))return 'visibility';if(c.opacity==='0')return 'opacity-zero';}
  return node.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true})===false?'check-visibility':'unavailable';
 }catch{return 'unavailable';}
}
