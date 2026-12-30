// The welcome heading can have an inert animation copy and one native
// title link. Count structural copies, not paint visibility: the active
// workspace deliberately masks this row. No URL is read or replayed.
export function paneWelcomeCurrent(reading){
 if(!reading.querySelector('h1')||reading.querySelector('form,button,input,textarea,select,[tabindex],[contenteditable],[role=button],iframe'))return false;
 const links=reading.querySelectorAll('a[href]');
 if(links.length>2)return false;
 let usable=0;
 for(const link of links){
  if(!link.matches('h1 > span > a[title][href][data-discover]'))return false;
  if(!link.closest('[inert]')&&++usable>1)return false;
 }
 return true;
}

// Package-declared nested home layout only. The native form's containing
// island remains intact; this resolves presentation members, never authority.
export function nestedHomeFlowSeam({document:doc,reading,composer,isOwnedSurface=()=>false,nativePaneFlow=null}){
 try{
  const win=doc.defaultView,style=n=>win.getComputedStyle(n),children=n=>{if(n.children.length>16)throw Error('home-corridor-capacity');return [...n.children].filter(c=>!isOwnedSurface(c));};
  const plain=n=>n?.tagName==='DIV'&&!n.shadowRoot&&!n.matches('[role],[tabindex],[contenteditable],[inert],[hidden],[aria-hidden="true"]');
  const contents=n=>plain(n)&&style(n).display==='contents';
  if(!reading?.isConnected||!composer?.isConnected||composer.tagName!=='FORM'||reading.contains(composer)||composer.contains(reading))return null;
  const pane=nativePaneFlow==='pane-v1'&&reading.closest('main[data-app-shell-main-surface] [data-app-shell-main-pane] [data-app-shell-focus-area] [role="main"]');
  const main=pane||reading.closest('main [data-app-shell-main-content-layout] [role="main"]');
  if(!main?.contains(composer))return null;
  // This exact main -> native contents -> common box relation was observed.
  // Do not widen to arbitrary ancestors or flatten the native scroll region.
  const outer=children(main);if(outer.length!==1||!contents(outer[0]))return null;
  const roots=children(outer[0]);if(roots.length!==1)return null;
  const root=roots[0];if(!plain(root)||!root.contains(reading)||!root.contains(composer))return null;
  const rs=style(root);if(rs.display!=='flex'||rs.flexDirection!=='column'||!['static','relative'].includes(rs.position))return null;
  const externalSeam=[{node:main,parent:main.parentElement,child:outer[0],contents:false},{node:outer[0],parent:main,child:root,contents:true}];
  const inner=children(root);if(inner.length!==1)return null;
  if(pane){
   // The native grid allocates a welcome row, an input row and a separate
   // two-row subgrid of native suggestions. Only the welcome row is lent.
   const grid=inner[0];if(!plain(grid)||style(grid).display!=='grid'||style(grid).gridAutoFlow!=='row')return null;
   const rows=children(grid);
   if(rows.length!==2||rows[0]!==reading||!plain(reading)||!contents(rows[1])||
     style(reading).display!=='flex'||style(reading).flexDirection!=='column'||!paneWelcomeCurrent(reading))return null;
   const rest=children(rows[1]),[member,footer]=rest;
   if(rest.length!==2||!plain(member)||!plain(footer)||!member.contains(composer)||
      style(member).display!=='block'||style(member).gridRowStart!=='2'||style(footer).display!=='grid'||
      style(footer).gridRowStart!=='3'||style(footer).gridRowEnd!=='span 2')return null;
   externalSeam.push({node:root,parent:outer[0],child:grid,contents:false,paneFooter:footer});
   return {root:grid,band:null,composerMember:member,externalSeam};
  }
  if(!contents(inner[0]))return null;
  const corridor=inner[0],parts=children(corridor);if(parts.length!==2)return null;
  const readingPart=parts.find(n=>n===reading||n.contains(reading)),band=parts.find(n=>n.contains(composer));
  if(!readingPart||!band||readingPart===band||!plain(band))return null;
  let node=readingPart,depth=0;
  while(node!==reading){if(++depth>16||!contents(node))return null;const next=children(node);if(next.length!==1)return null;node=next[0];}
  const bs=style(band);if(bs.display!=='flex'||bs.flexDirection!=='column'||!['static','relative'].includes(bs.position)||band.children.length>16)return null;
  let member=composer;depth=0;
  while(member.parentElement!==band){if(++depth>32||!member.parentElement||member.parentElement===root)return null;member=member.parentElement;}
  if(member===composer||!plain(member))return null;
  const ms=style(member);
  if(!['block','flex'].includes(ms.display)||!['static','relative'].includes(ms.position)||ms.transform!=='none')return null;
  return {root,band,composerMember:member,externalSeam};
 }catch{return null;}
}
