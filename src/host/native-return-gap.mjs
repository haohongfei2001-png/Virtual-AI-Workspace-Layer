// A package-selected empty layout marker is neither content nor a mask root.
// Revalidate it on every topology/geometry check; any paint, child or focus
// semantics withdraw the exception. It is never changed or removed.
export function isEmptyViewportMarker(node,viewport,document){
 try{
  if(!node||node.parentElement!==viewport||!node.isConnected||node.ownerDocument!==document||node.tagName!=='DIV'||node.childNodes.length!==0||node.shadowRoot||node.matches('[role],[tabindex],[contenteditable],a,button,input,textarea,select'))return false;
  const win=document.defaultView,s=win.getComputedStyle(node),r=node.getBoundingClientRect();
  if(![r.x,r.y,r.width,r.height].every(Number.isFinite)||r.width<0||r.height<0)return false;
  if(s.display==='none')return true;
  if(r.width!==0&&r.height!==0)return false;
  return ['::before','::after'].every(p=>['none','normal'].includes(win.getComputedStyle(node,p).content))&&['boxShadow','filter','backdropFilter','transform','translate','rotate','scale','offsetPath','borderImageSource'].every(k=>s[k]==='none')&&['none','hidden'].includes(s.outlineStyle)&&s.zoom==='1';
 }catch{return false;}
}
// A package-selected native scroll tab stop is a viewport, not a button or
// editable wrapper. Reuse this exact semantic contract in flow and return
// proofs; neither consumer may turn a generic focusable wrapper into layout.
export function isNativeScrollRegion(node,policy,document){
 try{return policy==='native-scroll-region'&&node?.isConnected&&node.ownerDocument===document&&node.tagName==='DIV'&&!node.shadowRoot&&node.getAttribute('role')==='region'&&node.getAttribute('tabindex')==='0'&&!node.matches('[contenteditable],[hidden],[inert],[aria-hidden="true"]')&&['auto','scroll'].includes(document.defaultView.getComputedStyle(node).overflowY);}catch{return false;}
}
// Explicit presentation variant for the observed pointer-transparent titlebar.
// This proves an empty rectangle; it never supplies account or scope evidence.
export function nativeReturnGapRect({document,header,slot,hitRoot,readingRoot=null,readingViewport=null,viewportFocus=null,viewportMarkers=null,headerLayout=null,gapPolicy=null,onReject=()=>{},isOwnedMask=()=>false,isOwnedSurface=()=>false,button=null,excluded=[],excludedRects=[]}){
 let stage='roots';const reject=()=>{try{onReject(stage);}catch{}return null;};
 try{
  const win=document.defaultView,rect=n=>n.getBoundingClientRect(),overlap=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
  if(!header||!slot||!hitRoot||header===slot||!header.contains(slot)||![header,slot,hitRoot,...excluded].every(n=>n.isConnected&&n.ownerDocument===document))return reject();
  for(const root of [slot,hitRoot]){let n=root,depth=0;for(;n;n=n.parentElement){if(++depth>128)return reject();const s=win.getComputedStyle(n);if(n.hidden||n.inert||n.getAttribute('aria-hidden')==='true'||s.display==='none'||['hidden','collapse'].includes(s.visibility)||Number(s.opacity)===0)return reject();}}
  stage='header-gap';
  const transparentContainer=n=>{
   if(!['transparent-containers','plain-containers'].includes(headerLayout)||n.tagName!=='DIV'||n.shadowRoot||n.matches('[role],[tabindex],[contenteditable]')||[...n.childNodes].some(c=>c.nodeType===3&&c.length>0))return false;
   const s=win.getComputedStyle(n);
   return s.pointerEvents==='none'&&s.opacity==='1'&&(s.backgroundColor==='rgba(0, 0, 0, 0)'||headerLayout==='plain-containers'&&/^rgb\(\d+, \d+, \d+\)$/.test(s.backgroundColor))&&s.backgroundImage==='none'&&s.mixBlendMode==='normal'&&['borderLeftWidth','borderRightWidth','borderTopWidth','borderBottomWidth'].every(k=>s[k]==='0px')&&['none','hidden'].includes(s.outlineStyle)&&['transform','translate','rotate','scale','filter','backdropFilter','boxShadow','textShadow','offsetPath','clipPath','maskImage'].every(k=>s[k]==='none')&&s.zoom==='1'&&['::before','::after'].every(p=>['none','normal'].includes(win.getComputedStyle(n,p).content));
  };
  const h=rect(header),s=rect(slot),r={x:s.x+8,y:h.y+8,width:32,height:32},gapBlocks=[];
  // In the pane layout the transcript scrolls *behind* the titlebar. Keep a
  // single stable return position in its actual side gutter, below the bar.
  // A wide viewport alone is not proof. Require the native transcript rail,
  // the exact viewport bounds and a complete paint/hit proof in that gutter.
  let gutter=false,paddingRail=null,tableShell=null,tablePort=null,railNode=null;
  // A layout-only rail may itself be the hit background in its empty padding.
  // Do not infer this from the width of its first child. Verify the exact
  // wrapper and still check every descendant, text fragment and hit below.
  const untransformedToPane=n=>{
   for(let depth=0;n&&n!==hitRoot;n=n.parentElement){
    if(++depth>128)return false;
    const s=win.getComputedStyle(n);
    if(s.zoom!=='1'||['transform','translate','scale','rotate','perspective','offsetPath','filter'].some(k=>s[k]!=='none'))return false;
   }
   return n===hitRoot;
  };
  const emptyLayout=(n,rail=false)=>{
   if(n.tagName!=='DIV'||n.shadowRoot||n.isContentEditable||n.onclick||n.onpointerdown||n.onpointerup||n.onmousedown||n.onmouseup||n.matches('[role],[tabindex],[contenteditable],[onclick],[draggable],[title],[aria-label],[inert],[hidden]')||
      [...n.childNodes].some(c=>c.nodeType===3&&c.length)||!untransformedToPane(n))return null;
   const s=win.getComputedStyle(n);
   if((s.position!=='relative'&&(rail||s.position!=='static'))||s.cursor!=='auto'||s.opacity!=='1'||s.backgroundColor!=='rgba(0, 0, 0, 0)'||
      s.paddingLeft.slice(-2)!=='px'||s.direction!=='ltr'||s.writingMode!=='horizontal-tb'||
      ['borderLeftWidth','borderRightWidth','borderTopWidth','borderBottomWidth'].some(k=>s[k]!=='0px')||
      !['none','hidden'].includes(s.outlineStyle)||['backgroundImage','borderImageSource','maskImage','boxShadow','backdropFilter','clipPath'].some(k=>s[k]!=='none')||
      ['::before','::after'].some(p=>!['none','normal'].includes(win.getComputedStyle(n,p).content)))return null;
   return s;
  };
  if(gapPolicy==='first-empty-header-gap'&&hitRoot.matches('[data-app-shell-main-pane]')&&
     readingViewport?.matches('[data-app-action-timeline-scroll]')&&readingRoot?.parentElement===readingViewport&&
     isNativeScrollRegion(readingViewport,viewportFocus,document)&&excludedRects.length===1){
   const rails=readingRoot.querySelectorAll(':scope > [data-thread-user-message-navigation-content]');
   const rail=rails.length===1?rect(rails[0]):null,v=rect(readingViewport),area=excludedRects[0];
   const y=h.bottom+8;
   const lead=rail?.left-v.left;
   const padding=lead>=0&&lead<48?Number.parseFloat(emptyLayout(rails[0],true)?.paddingLeft):0;
   const x=v.left+(lead>=60?16:8);
   if(rail?.width>0&&lead+padding>=48&&rail.right<=v.right+1&&v.top<=h.bottom&&
      Math.abs(area.x-v.x)<1&&Math.abs(area.y-h.bottom)<1&&Math.abs(area.width-v.width)<1&&
      area.height>=48&&area.y+area.height<=v.bottom+1&&y+32<=v.bottom){
    gutter=true;railNode=rails[0];r.x=x;r.y=y;
    if(padding>0)paddingRail=rails[0];
    // Never search into the text column or move the button on scroll.
    gapPolicy=null;
   }
  }
  // Some native chat headers contain a Project breadcrumb in the original
  // left gutter. Select an empty gap without moving or covering native controls.
  // The complete paint, hit-test and protected-region proof below still applies.
  if(gapPolicy!==null&&gapPolicy!=='first-empty-header-gap')return reject();
  if(gapPolicy==='first-empty-header-gap'){
   const descendants=[...header.querySelectorAll('*')];if(descendants.length>256)return reject();
   const blocks=gapBlocks;
   for(const n of descendants){
    if(n===slot||n===button||transparentContainer(n))continue;
    const b=rect(n),style=win.getComputedStyle(n);
    if(![b.x,b.y,b.width,b.height].every(Number.isFinite))return reject();
    if(style.display!=='none'&&!['hidden','collapse'].includes(style.visibility)&&b.width>0&&b.height>0&&b.y<r.y+r.height&&r.y<b.y+b.height)blocks.push(b);
   }
   blocks.sort((a,b)=>a.x-b.x);
   for(const b of blocks)if(overlap(r,b))r.x=b.x+b.width+8;
  }
  if(![h.x,h.y,h.width,h.height,s.x,s.y,s.width,s.height,...Object.values(r)].every(Number.isFinite)||r.x<0||r.y<0||r.x+r.width>win.innerWidth||r.y+r.height>win.innerHeight||r.x<h.x||r.x+r.width>h.right||r.x<s.x||r.x+r.width>s.right||!gutter&&(r.y<h.y||r.y+r.height>h.bottom||r.y<s.y||r.y+r.height>s.bottom))return reject();
  stage='button';
  if(button){const style=win.getComputedStyle(button);if(button.hidden||button.inert||button.disabled||style.display==='none'||style.visibility!=='visible'||Number(style.opacity)!==1||style.pointerEvents==='none')return reject();const b=rect(button);if(button.parentElement!==document.body||![b.y-r.y,b.width-r.width,b.height-r.height].every(v=>Math.abs(v)<0.01))return reject();}
  stage='hit-root';
  if(hitRoot.tagName!=='DIV'||hitRoot.matches('[role],[tabindex],[contenteditable]')||[...hitRoot.childNodes].some(c=>c.nodeType===3&&c.textContent.trim()))return reject();
  // When the reading mask opens, its scroll container becomes the native hit
  // background. Keep the original noninteractive parent valid; the profile may
  // additionally admit an exact native scroll region
  // with no other content except geometrically excluded native branches.
  stage='viewport';
  if(viewportFocus!==null&&viewportFocus!=='native-scroll-region')return reject();
  if(viewportMarkers!==null&&(viewportMarkers!=='empty-div-v1'||!readingViewport))return reject();
  if(viewportFocus!==null&&!readingViewport)return reject();
  if(readingViewport){
   // An explicit native scroll region keeps its own tab stop and keyboard
   // behavior. Only the reading child is masked; never the viewport itself.
   const scrollRegion=isNativeScrollRegion(readingViewport,viewportFocus,document);
   if(!readingRoot||readingViewport===hitRoot||readingRoot.parentElement!==readingViewport||!readingViewport.isConnected||readingViewport.ownerDocument!==document||!hitRoot.contains(readingViewport)||readingViewport.tagName!=='DIV'||!scrollRegion&&readingViewport.matches('[role],[tabindex],[contenteditable]')||readingViewport.shadowRoot||[...readingViewport.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||readingViewport.children.length>10||[...readingViewport.children].some(n=>n!==readingRoot&&!excluded.includes(n)&&!(isOwnedSurface(n)&&win.getComputedStyle(n).display==='none')&&!(viewportMarkers==='empty-div-v1'&&isEmptyViewportMarker(n,readingViewport,document))))return reject();
   for(const pseudo of ['::before','::after'])if(!['none','normal'].includes(win.getComputedStyle(readingViewport,pseudo).content))return reject();
   let n=readingViewport,depth=0;for(;n;n=n.parentElement){const style=win.getComputedStyle(n);if(++depth>128||n.hidden||n.inert||n.getAttribute('aria-hidden')==='true'||style.display==='none'||style.visibility!=='visible'||Number(style.opacity)===0)return reject();}
  }
  stage='reading-root';
  if(readingRoot){
   if(readingRoot===hitRoot||!readingRoot.isConnected||readingRoot.ownerDocument!==document||!hitRoot.contains(readingRoot)||readingRoot.tagName!=='DIV'||readingRoot.matches('[role],[tabindex],[contenteditable]'))return reject();
   let ancestor=readingRoot,depth=0;
   while(ancestor){const style=win.getComputedStyle(ancestor);if(++depth>128||ancestor.hidden||ancestor.inert||ancestor.getAttribute('aria-hidden')==='true'||style.display==='none'||style.visibility==='collapse'||style.visibility==='hidden'&&!isOwnedMask(ancestor)||Number(style.opacity)===0)return reject();ancestor=ancestor.parentElement;}
   // The reading container may be the empty background under the transparent
   // titlebar. Prove its gutter empty in BOTH presentation states; inherited
   // mask visibility never exempts descendants from the geometry check.
   // Native scroll clipping applies to normal descendants, but not to fixed
   // or externally-positioned descendants/top-layer content. Preserve the raw
   // geometry check whenever that containment cannot be proven.
   const visibleBox=(node,box)=>{
    // Clipping only shrinks a box. A box already outside the header band
    // cannot block any candidate in that band; still inspect every node and
    // every text rectangle, including fixed/absolute descendants separately.
    if(box.y>=r.y+r.height||box.y+box.height<=r.y)return box;
    if(!readingViewport||!['auto','scroll','hidden','clip'].includes(paintStyle(readingViewport).overflowY))return box;
    let n=node.nodeType===1?node:node.parentElement,depth=0;
    for(;n&&n!==readingViewport;n=n.parentElement){
     if(++depth>128||n.matches(':popover-open,dialog[open]'))return box;
     const style=paintStyle(n);
     if(style.position==='fixed'||style.position==='absolute'&&(!n.offsetParent||n.offsetParent!==readingViewport&&!readingViewport.contains(n.offsetParent)))return box;
    }
    if(n!==readingViewport)return box;
    const clip=rect(readingViewport),top=Math.max(box.y,clip.y),bottom=Math.min(box.y+box.height,clip.bottom);
    return {x:box.x,y:top,width:box.width,height:Math.max(0,bottom-top)};
   };
  stage='reading-paint';
   // Complete this proof in one JS task: never authorize a partially scanned
   // tree or carry geometry across mutations/scrolls. Bound elapsed work rather
   // than document size, so an ordinary long transcript is not itself unsafe.
   // Cache styles only for this synchronous proof, never between inspections.
   const paintStarted=win.performance.now(),styles=new WeakMap(),paintPseudos=['::before','::after'];
   const withinBudget=()=>{const elapsed=win.performance.now()-paintStarted;return Number.isFinite(elapsed)&&elapsed>=0&&elapsed<50;};
   const paintStyle=n=>{let value=styles.get(n);if(!value){value=win.getComputedStyle(n);styles.set(n,value);}return value;};
   // The same package-selected gap policy must consider reading paint as well
   // as titlebar children. Collect every intersecting box before selecting a
   // gap; no occluder is ignored and no partial scan can move the control.
   // A full-bleed table can have two transparent layout boxes that
   // span the pane even when it needs no horizontal scrolling. Admit just
   // those backgrounds for this proof, never the table or its descendants.
   const tableBackground=node=>{
    if(!gutter||node.nodeType!==1||node.tagName!=='DIV')return false;
    if(tableShell)return node===tablePort;
    const port=node.firstElementChild,table=port?.firstElementChild;
    if(node.children.length!==1||port?.tagName!=='DIV'||port.children.length!==1||
       table?.tagName!=='TABLE'||!railNode.contains(node)||node===railNode)return false;
    const outer=emptyLayout(node),inner=emptyLayout(port);
    if(outer?.overflowX!=='visible'||outer.overflowY!=='visible'||inner?.overflowX!=='auto'||
       !['auto','hidden'].includes(inner.overflowY)||port.scrollWidth!==port.clientWidth||
       port.scrollHeight!==port.clientHeight||port.scrollLeft!==0||port.scrollTop!==0||
       node.matches('[aria-labelledby],[aria-haspopup],[aria-controls]')||
       port.matches('[aria-labelledby],[aria-haspopup],[aria-controls]'))return false;
    const a=rect(node),b=rect(port),t=rect(table),v=rect(readingViewport);
    if(![a,b].every(box=>box.width>0&&box.height>0&&Math.abs(box.left-v.left)<1&&Math.abs(box.right-v.right)<1)||
       !(t.width>0&&t.height>0&&t.left>=r.x+r.width+8&&t.right<=b.right&&
         t.top>=b.top&&t.bottom<=b.bottom&&b.top>=a.top&&b.bottom<=a.bottom))return false;
    tableShell=node;tablePort=port;
    return true;
   };
   const paintBlocksGap=(node,rawBox)=>{
    const {x,y,width,height}=rawBox;
    // Clipping only shrinks finite boxes. Most transcript paint is already
    // outside the gap; invalid or intersecting boxes keep the full proof.
    if(Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(width)&&Number.isFinite(height)){
     if(width<=0||height<=0)return false;
     const rawAffectsGap=gapPolicy==='first-empty-header-gap'?y<r.y+r.height&&r.y<y+height:overlap(r,rawBox);
     if(!rawAffectsGap)return false;
    }
    const box=visibleBox(node,rawBox),{x:cx,y:cy,width:cw,height:ch}=box;
    if(!Number.isFinite(cx)||!Number.isFinite(cy)||!Number.isFinite(cw)||!Number.isFinite(ch))return true;
    if(cw<=0||ch<=0)return false;
    const affectsGap=gapPolicy==='first-empty-header-gap'?cy<r.y+r.height&&r.y<cy+ch:overlap(r,box);
    if(!affectsGap||containedLeaf(node.nodeType===1?node:node.parentElement)||tableBackground(node))return false;
    if(gapPolicy==='first-empty-header-gap'){
     gapBlocks.push(box);
     return false;
    }
    return true;
   };
   // A CSS paint-contained branch outside the local header band cannot paint
   // into the return slot, including its fixed/absolute descendants. This is
   // a browser clipping proof, not an assumption that offscreen boxes contain
   // their descendants. Top-layer/opaque content can escape that proof.
   const containedOutsideBand=node=>{
    if(node.nodeType!==1)return false;
    const css=paintStyle(node);
    if(!/(^|\s)(paint|strict|content)(\s|$)/.test(css.contain)||css.display==='contents'||css.overflowClipMargin!=='0px'||['transform','translate','rotate','scale','boxShadow','filter','backdropFilter','offsetPath','borderImageSource'].some(k=>css[k]!=='none')||!['none','hidden'].includes(css.outlineStyle)||css.zoom!=='1')return false;
    const b=rect(node);if(![b.x,b.y,b.width,b.height].every(Number.isFinite)||!(b.bottom<=r.y||b.top>=r.y+r.height))return false;
    for(const n of [node,...node.querySelectorAll('*')]){
     if(!withinBudget()||n.shadowRoot||n.localName?.includes('-')||n.matches(':popover-open,dialog[open]'))return false;
    }
    return true;
   };
   // Ordinary leaves need no normal style merely to try an optional prune.
   // Keep their full pseudo/box/text scan, proving containment only if paint
   // would matter. The reading root never had the descendant prune exception.
   const containedLeaf=node=>node&&node!==readingRoot&&node.nodeType===1&&!node.firstElementChild&&containedOutsideBand(node);
   // Keep the same complete preorder scan without a JS filter callback for
   // every native walker step. Only the already-proven contained subtree may
   // be skipped; advance to its following sibling, ascending at most to root.
   const walker=document.createTreeWalker(readingRoot,5),range=document.createRange();let node=readingRoot;
   const afterSubtree=()=>{let next;while(!(next=walker.nextSibling()))if(!walker.parentNode())return null;return next;};
   // A bounded Range includes every selected text rectangle (CSSOM View §9).
   // Prove a batch wholly outside the candidate band with one native query.
   // Any intersecting/invalid box keeps the original per-text clipping proof.
   // Never include an unvisited or pruned subtree, cache across tasks, or carry
   // an unchecked batch into a successful result.
   // A fixed gutter has no lateral relocation. A union entirely beside it
   // is as conclusive as one above or below it. A header gap can still move
   // across the entire band, so only its vertical exclusion is admissible.
   const outsideGap=({x,y,width,height})=>Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(width)&&Number.isFinite(height)&&width>=0&&height>=0&&
    (y>=r.y+r.height||y+height<=r.y||gutter&&(x>=r.x+r.width||x+width<=r.x));
   const textBatch=[];let batchNodes=0;
   const flushText=()=>{
    if(!textBatch.length)return true;
    range.setStart(textBatch[0],0);const last=textBatch.at(-1);range.setEnd(last,last.length);
    const box=range.getBoundingClientRect();
    if(!withinBudget()){stage='reading-paint-budget';return false;}
    if(!outsideGap(box))for(const text of textBatch){
     range.selectNodeContents(text);
     for(const box of range.getClientRects()){if(!withinBudget()){stage='reading-paint-budget';return false;}if(paintBlocksGap(text,box)){stage='reading-paint-overlap';return false;}}
    }
    textBatch.length=0;batchNodes=0;return true;
   };
   // A transcript often has many adjacent, single-text spans or
   // paragraphs. A Range around whole siblings contains each selected element's
   // border boxes AND each text rectangle (CSSOM View). This avoids one
   // forced element geometry query per token. Never coalesce different
   // parents, descendants, generated paint, shadow hosts or partial leaves.
   // Keep the slow path for all intersecting or uncertain batches.
   const simpleLeaf=n=>(n?.localName==='span'||gutter&&n?.localName==='p')&&!n.shadowRoot&&n.firstChild?.nodeType===3&&n.firstChild===n.lastChild;
   const noGeneratedPaint=n=>{
    const before=win.getComputedStyle(n,'::before').content;
    if(before!=='none'&&before!=='normal')return false;
    const after=win.getComputedStyle(n,'::after').content;
    return after==='none'||after==='normal';
   };
   // A native Range boundary in a long sibling list can itself cost a walk.
   // Combine up to eight groups of short tokens for exclusion only. A wider
   // box touching the band, an uncertain measurement or generated paint
   // falls back to the original 128-leaf proof. Keep every clock and pseudo
   // check inside the transaction; no successful batch outlives this call.
   const outsideBand=(first,last)=>{
    range.setStartBefore(first);range.setEndAfter(last);
    return outsideGap(range.getBoundingClientRect());
   };
   let detailedThrough=null,combineGroups=true;
   const skipTextLeaves=first=>{
    let last=first,count=1;
    while(count<128&&simpleLeaf(last.nextSibling)){last=last.nextSibling;count++;}
    detailedThrough=last;
    if(count<4)return false;
    let end=last;
    if(combineGroups&&count===128){
     while(count<1024){
      if(count%128===0&&!withinBudget())return false;
      const next=end.nextSibling;
      if(!simpleLeaf(next)||next.firstChild.length>16)break;
      end=next;count++;
     }
    }
    if(!outsideBand(first,end)){
     combineGroups=false;
     if(end===last||!withinBudget()||!outsideBand(first,last))return false;
     end=last;
    }
    let firstGroupClear=false;
    for(let leaf=first;;leaf=leaf.nextSibling){
     if(!withinBudget())return false;
     if(!noGeneratedPaint(leaf)){
      combineGroups=false;
      if(!firstGroupClear)return false;
      end=last;break;
     }
     if(leaf===last)firstGroupClear=true;
     if(leaf===end)break;
    }
    detailedThrough=null;
    walker.currentNode=end;
    return true;
   };
   do{
    if(!withinBudget()){stage='reading-paint-budget';return reject();}
    if(!detailedThrough&&node!==readingRoot&&simpleLeaf(node)&&simpleLeaf(node.nextSibling)){
     if(!flushText())return reject();
     if(skipTextLeaves(node)){node=afterSubtree();continue;}
    }
    if(node===detailedThrough)detailedThrough=null;
    if(node!==readingRoot&&node.nodeType===1&&node.firstElementChild&&containedOutsideBand(node)){if(!flushText())return reject();node=afterSubtree();continue;}
    if(node.nodeType===1){
     if(node.shadowRoot||node.localName?.includes('-')){stage='reading-paint-opaque';return reject();}
     for(const pseudo of paintPseudos){
      const style=win.getComputedStyle(node,pseudo),content=style.content;if(content==='none'||content==='normal')continue;
      if(containedLeaf(node))break;
      // Empty native decorations are safe only when their entire border box
      // is proven inside an already-excluded descendant's own padding box.
      const px=value=>/^\d+(?:\.\d+)?px$/.test(value)?Number.parseFloat(value):NaN;
      const host=paintStyle(node),left=px(style.left),top=px(style.top),width=px(style.width),height=px(style.height);
      const paddingWidth=host.boxSizing==='border-box'?px(host.width)-px(host.borderLeftWidth)-px(host.borderRightWidth):px(host.width)+px(host.paddingLeft)+px(host.paddingRight);
      const paddingHeight=host.boxSizing==='border-box'?px(host.height)-px(host.borderTopWidth)-px(host.borderBottomWidth):px(host.height)+px(host.paddingTop)+px(host.paddingBottom);
      // A sticky heading may fade upwards, beyond its own top. Its empty
      // absolute decoration cannot reach the fixed gutter if it is confined
      // horizontally to an untransformed box entirely to the right.
      const risesAbove=()=>gutter&&host.position==='sticky'&&style.pointerEvents==='none'&&
       /^-\d+(?:\.\d+)?px$/.test(style.top)&&style.left==='0px'&&style.right==='0px'&&
       width===paddingWidth&&px(style.bottom)===paddingHeight&&height===-parseFloat(style.top)&&
       rect(node).left>=r.x+r.width&&untransformedToPane(node);
      if(node===readingRoot||style.content!=='""'||host.position==='static'||style.position!=='absolute'||style.boxSizing!=='border-box'||!['left','right','width','height'].every(k=>Number.isFinite(px(style[k])))||![paddingWidth,paddingHeight].every(Number.isFinite)||left+width>paddingWidth||px(style.right)+width>paddingWidth||!(top+height<=paddingHeight&&px(style.bottom)+height<=paddingHeight||risesAbove())||['marginLeft','marginTop','marginRight','marginBottom'].some(k=>px(style[k])!==0)||['transform','translate','rotate','scale','boxShadow','textShadow','filter','backdropFilter','offsetPath','borderImageSource'].some(k=>style[k]!=='none')||!['none','hidden'].includes(style.outlineStyle)||style.zoom!=='1'){stage='reading-paint-decoration';return reject();}
     }
     if(node!==readingRoot&&node!==paddingRail){const box=rect(node);if(paintBlocksGap(node,box)){stage='reading-paint-overlap';return reject();}}
    }else{
     textBatch.push(node);
    }
    if(textBatch.length&&(++batchNodes>=64||textBatch.length>=32)&&!flushText())return reject();
    node=walker.nextNode();
   }while(node);
   if(!flushText())return reject();
   if(gapPolicy==='first-empty-header-gap'){
    gapBlocks.sort((a,b)=>a.x-b.x);
    for(const box of gapBlocks)if(overlap(r,box))r.x=box.x+box.width+8;
    // Recheck both boundaries and an already installed button after relocation.
    if(r.x+r.width>Math.min(h.right,s.right,win.innerWidth)){stage='reading-paint-overlap';return reject();}
   }
   if(!withinBudget()){stage='reading-paint-budget';return reject();}
  }
  stage='button';
  if(button&&Math.abs(rect(button).x-r.x)>=0.01)return reject();
  stage='protected-regions';
  const visual=win.visualViewport;if(visual&&(visual.scale!==1||visual.offsetLeft!==0||visual.offsetTop!==0))return reject();
  for(const box of [...excluded.map(rect),...excludedRects])if(![box.x,box.y,box.width,box.height].every(Number.isFinite)||overlap(r,box)&&!(gutter&&box===excludedRects[0]))return reject();
  // Only these two explicit, pointer-transparent layout wrappers may occupy
  // the gap. Native descendants, even tiny controls between hit points, win.
  stage='header-paint';
  for(const n of [header,slot]){
   const style=win.getComputedStyle(n);
   if(style.pointerEvents!=='none'||n.matches('a,button,input,textarea,select,[contenteditable],[tabindex],[role]')||[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim()))return reject();
   for(const pseudo of ['::before','::after'])if(!['none','normal','""'].includes(win.getComputedStyle(n,pseudo).content))return reject();
  }
  let node=header.firstElementChild,count=0;
  if(headerLayout!==null&&!['transparent-containers','plain-containers'].includes(headerLayout))return reject();

  while(node){
   if(++count>256)return reject();
   if(node!==slot&&node!==button){const b=rect(node),style=win.getComputedStyle(node);if(style.display!=='none'&&!['hidden','collapse'].includes(style.visibility)&&b.width>0&&b.height>0&&overlap(r,b)&&!transparentContainer(node))return reject();}
   if(node.firstElementChild){node=node.firstElementChild;continue;}
   while(node!==header&&!node.nextElementSibling)node=node.parentElement;
   node=node===header?null:node.nextElementSibling;
  }
  // The approved control has 9px rounded corners. Those four outside-curve
  // pixels must still expose the proved empty native background, not another
  // control. Require actual button hits at four additional interior points;
  // do not confuse its transparent corners with a missing/occluded button.
  stage='hit-test';
  const buttonStyle=button&&win.getComputedStyle(button);
  const rounded=buttonStyle&&['borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius'].every(k=>buttonStyle[k]==='9px')&&buttonStyle.clipPath==='none';
  const points=[[1,1,!rounded],[31,1,!rounded],[1,31,!rounded],[31,31,!rounded],[16,16,true],...(rounded?[[10,10,true],[22,10,true],[10,22,true],[22,22,true]]:[])];
  for(const [dx,dy,buttonHit]of points){
   const x=r.x+dx,y=r.y+dy;
   const hits=document.elementsFromPoint(x,y),top=hits[0];
   const background=top===button?hits.find(n=>n!==button):top;
   if(button&&buttonHit&&top!==button||background!==hitRoot&&background!==readingRoot&&background!==readingViewport&&(!paddingRail||background!==paddingRail)&&(!tableShell||background!==tableShell&&background!==tablePort))return reject();
  }
  // Match the observed header layer; never escalate above native dialogs.
  stage='header-layer';
  if(win.getComputedStyle(header).zIndex!=='30')return reject();
  return r;
 }catch{return reject();}
}
