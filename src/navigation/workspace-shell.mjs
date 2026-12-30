// Controls for the personal workspace. All data-bearing actions are provided by
// the owner and rechecked at dispatch. Only two device presentation choices
// are shared between extension documents. No search, account or document IDs.
import {createNavigation} from './navigation.mjs';

const paths={
 down:'m6 9 6 6 6-6',up:'m6 15 6-6 6 6',forward:'m9 6 6 6-6 6',close:'M6 6l12 12M18 6 6 18',
 find:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5 21 21',
 set:'m3 8 9-5 9 5-9 5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5',
 pin:'M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4Z',
 gear:'m9.5 4 .6-2h3.8l.6 2 2.2 1.2 2.1-.4 2 3.4-1.4 1.6v3.9l1.4 1.7-2 3.4-2.2-.3-2 1.2-.7 2.3h-3.8l-.6-2.3-2.2-1.2-2.1.3-2-3.4 1.4-1.7V10L3.2 8.2l2-3.4 2.1.4ZM15.2 12a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0Z',
 back:'M20 12H4m7-7-7 7 7 7',calendar:'M7 3v4m10-4v4M4 10h16M6 5h12q2 0 2 2v12q0 2-2 2H6q-2 0-2-2V7q0-2 2-2Z',
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0Z',
 compact:'M4 6h16M4 12h16M4 18h16',panel:'M6 4h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V7q0-3 3-3ZM9 4v16',
 local:'M3 7a9 4 0 1 0 18 0 9 4 0 1 0-18 0Zm0 0v10a9 4 0 1 0 18 0V7M3 12a9 4 0 1 0 18 0'
};
const css=`
:host([data-vaiwl-design]){--surface:#fff;--ink:#151515;--muted:#646464;--line:#eaeaea;--bubble:#f4f4f4;--vaiwl-canvas:#fafafa;--vaiwl-row-color:#343434;--vaiwl-row-hover:#f4f4f4;--vaiwl-row-current:#ededed;--hover:var(--vaiwl-row-hover);--popup:#fff;color:var(--ink);color-scheme:light}
:host([data-work-theme=dark]){--surface:#212121;--ink:#f5f5f5;--muted:#b4b4b4;--line:#363636;--bubble:#2c2c2c;--vaiwl-canvas:#171717;--vaiwl-row-color:#e2e2e2;--vaiwl-row-hover:#2c2c2c;--vaiwl-row-current:#363636;--popup:#282828;color-scheme:dark}
:host([data-vaiwl-design]) .workspace{padding:0;scroll-padding-block:72px 20px;scrollbar-gutter:stable;overflow-anchor:none;background:var(--vaiwl-canvas)}
.workspace .workspace-layout{display:block;width:100%;max-width:1256px;margin-inline:auto;padding:0 clamp(24px,4.6cqw,72px) 36px}
.workspace .workspace-core{min-width:0;width:100%}
.ws-header{position:sticky;inset-block-start:0;z-index:8;display:flex;align-items:center;background:var(--vaiwl-canvas);padding:18px 0 10px;margin:0 0 6px}
.ws-caption,.ws-line,.ws-time,.ws-step,.ws-setting,.ws-heading,.ws-end,.ws-dialog button,.ws-toast,.ws-batch{display:flex;align-items:center}
.ws-caption{height:38px;padding:0 9px;margin-inline-start:-8px;gap:7px;letter-spacing:-.55px;font-size:20px;font-weight:600;border-radius:12px}
.ws-caption small{font-size:13px;color:var(--muted);font-weight:400;letter-spacing:0}
.ws-caption[aria-expanded=true],.ws-caption:hover,.ws-pop button:hover,.ws-pop button:focus-visible,.ws-dialog select:hover,.ws-dialog .ws-icon-btn:hover{background:var(--vaiwl-row-hover)}
.ws-pop,.ws-dialog{font-size:14px;color:var(--ink);background:var(--popup);border:1px solid color-mix(in srgb,var(--ink) 9%,var(--popup));box-shadow:0 6px 28px #0001,0 1px 6px #00000006;overscroll-behavior:contain;scrollbar-width:thin}
:host([data-work-theme=dark]) :is(.ws-pop,.ws-dialog){box-shadow:0 8px 34px #0004}
.ws-pop{position:absolute;top:calc(100% - 4px);inset-inline-start:-8px;width:min(288px,calc(100vw - 24px));max-height:calc(100dvh - 76px);overflow:auto;z-index:10;padding:6px;transform-origin:top left;border-radius:18px;animation:ws-fade 160ms cubic-bezier(.2,.76,.24,1)}
.ws-pop .ws-line{width:100%;min-height:39px;gap:11px;font-size:14px;font-weight:400;line-height:1.4;text-align:start;padding:8px 11px;border-radius:11px}
.ws-line>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ws-pop svg,.ws-caption svg,.ws-dialog svg{flex:none}
.ws-line:disabled{opacity:.52;cursor:default}.ws-pop hr{border:0;border-block-start:1px solid var(--line);margin:5px 9px}
.ws-time{min-height:39px;padding:3px 4px 3px 11px;gap:3px}
.ws-time span{display:flex;align-items:center;gap:9px;margin-inline-end:auto;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
.ws-end-gap{flex:0 0 52px;margin:0!important}
.ws-step{flex:0 0 52px;padding:0 5px;height:32px;border-radius:9px;gap:2px;font-size:13px}
.ws-dialog{position:fixed;margin:auto;padding:20px 24px 18px;width:min(492px,calc(100vw - 24px));max-height:calc(100dvh - 24px);border-radius:24px;animation:ws-arrive 175ms cubic-bezier(.2,.76,.24,1)}
.ws-dialog::backdrop{background:#0003}
.ws-heading{margin-bottom:10px;gap:6px;font-size:18px;font-weight:600;letter-spacing:-.35px}
.ws-heading strong{margin-inline-end:auto;font-weight:600}
.ws-dialog .ws-icon-btn{width:30px;height:30px;justify-content:center;border-radius:50%;padding:0}
.ws-dialog .ws-setting{gap:12px;width:100%;padding:0;min-height:53px;text-align:start;line-height:1.45;font-weight:400}
.ws-setting+.ws-setting,.ws-end{border-top:1px solid var(--line)}
.ws-dialog .ws-setting:hover{background:none}
.ws-setting>span:first-of-type{margin-inline-end:auto}
.ws-setting span small,.ws-end small,.ws-dialog p{display:block;font-size:12px;color:var(--muted);font-weight:400;line-height:1.6}
.ws-setting select{max-width:56%;appearance:none;min-height:32px;padding:4px 23px 4px 8px;border:0;border-radius:9px;background:transparent;text-align-last:right;font-size:14px}
.ws-setting select+svg{margin-inline-start:-32px;margin-inline-end:4px;pointer-events:none}
.ws-toggle{height:20px;width:32px;flex:none;background:color-mix(in srgb,var(--ink) 23%,var(--surface));display:flex;border-radius:18px;padding:2px;align-items:center}
.ws-toggle::before{content:'';background:white;display:block;width:16px;height:16px;border-radius:50%;box-shadow:0 1px 4px #0002}
[aria-pressed=true]>.ws-toggle{background:#0d86ff;justify-content:flex-end}
.ws-end{min-height:60px;padding-top:12px;justify-content:space-between;gap:8px}
.ws-end span{font-size:14px;font-weight:500}
.ws-exit,.ws-dialog .ws-confirm,.ws-batch{border-radius:24px;border:1px solid var(--line);padding:7px 13px;font-size:13px;flex:none}
.ws-batch{gap:6px;margin-inline-start:auto}
.ws-dialog .ws-confirm{background:var(--ink);color:var(--surface)}
.ws-dialog input[type=search]{border:1px solid var(--line);border-radius:12px;padding:9px 12px;width:100%;background:var(--vaiwl-canvas);color:inherit}
.ws-choice[hidden]{display:none}
.ws-dialog.ws-picker[open]{display:flex;flex-direction:column;overflow:hidden;padding:16px 20px 12px}
.ws-picker .ws-heading{margin:0}.ws-picker p{margin:3px 0 10px;overflow-wrap:anywhere}
.ws-filters{display:flex;gap:8px;padding-bottom:12px;border-bottom:1px solid var(--line);align-items:center}
.ws-filters input{min-width:0;flex:1;height:40px}
.ws-picked{flex:none;padding:7px 12px;border-radius:20px;background:var(--bubble);font-size:13px;font-variant-numeric:tabular-nums}
.ws-picked[aria-pressed=true]{background:var(--vaiwl-row-current);box-shadow:inset 0 0 0 1px var(--muted)}
.ws-options{height:clamp(120px,42dvh,348px);min-height:54px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:6px 0}
.ws-choice{min-height:44px;display:flex;gap:12px;padding:8px;align-items:center;overflow-wrap:anywhere;cursor:pointer;border-radius:11px}
.ws-choice:hover{background:var(--vaiwl-row-hover)}.ws-choice input{accent-color:var(--ink);flex:none;width:17px;height:17px;margin:0}
.ws-picker .ws-none{text-align:center;margin:25px auto}
.ws-picker .ws-bottom{position:static;padding:12px 0 0;border-top:1px solid var(--line)}
.ws-picker .ws-confirm:disabled{opacity:.4}
@media(max-height:310px){.ws-dialog.ws-picker[open]{display:block;overflow:auto}.ws-options{height:95px}}

.ws-bottom{display:flex;gap:8px;align-items:center;justify-content:end;position:sticky;bottom:-18px;padding:12px 0;background:var(--popup)}
.ws-bottom span{margin-inline-end:auto}
.ws-toast{position:fixed;z-index:11;bottom:12px;inset-inline-start:50%;transform:translateX(-50%);background:var(--ink);color:var(--surface);border-radius:16px;padding:7px 14px;gap:10px;max-width:calc(100% - 16px);font-size:13px}
.ws-toast button:hover{color:inherit;background:transparent;text-decoration:underline}
.workspace .search{margin:0 auto;max-width:748px;border:none;background:transparent;padding:0 clamp(14px,4cqw,24px) 20px}
.workspace:has(.flow-head){scroll-padding-top:90px}
.workspace:has(.flow-head input){scroll-padding-top:180px}
.flow-head{position:sticky;top:0;z-index:7;padding:26px 0 12px;background:var(--vaiwl-canvas)}
.flow-head::after{position:absolute;content:'';top:100%;left:0;right:0;height:8px;pointer-events:none;background:linear-gradient(var(--vaiwl-canvas),transparent)}
.flow-head .search-top{margin:0 0 0 -5px;display:flex;gap:10px;flex-wrap:nowrap;align-items:center}
.flow-head .search-top strong{line-height:1.45;flex:1;-webkit-line-clamp:2}
.flow-head .square{width:32px;height:32px;place-items:center;display:grid;border-radius:50%}
.workspace .flow-head input{margin-top:16px;height:48px;padding-inline:16px 8px}
.workspace .flow-head p{margin:10px 5px 0;font-size:12.5px}
.workspace .search-results{border:none;padding:0}
.workspace .search .working-set-row>.row,.workspace .search-results>.row{min-height:48px;padding:12px;gap:13px;border-radius:13px}
.workspace .working-set .working-set-saved{min-height:68px;border-bottom:1px solid var(--line);border-radius:0}
.workspace .search .snippet-match{margin-inline:10px;padding:4px 14px;border-inline-start:2px solid var(--line)}
.workspace .search .snippet-match p{margin:6px 0;line-height:1.65;font-size:14px}
.workspace .search p[role=status]{text-align:center;padding:22px 0}
@media(max-height:360px){.flow-head{position:relative;padding:8px 0}.workspace:has(.flow-head){scroll-padding-top:10px}}

.workspace .search-top strong,.workspace .working-set>strong{font-size:20px;font-weight:600;letter-spacing:-.5px}
.workspace .search input{border:1px solid var(--line);background:var(--surface);border-radius:14px;padding:11px 14px}
.workspace .search-results [data-search-hit=true]{background:var(--vaiwl-row-current);font-weight:500}
@keyframes ws-fade{from{opacity:.15}}
@keyframes ws-arrive{from{opacity:.1}}
@container(max-width:470px){.workspace .workspace-layout{padding:0 14px 22px}.ws-header{padding:9px 0 8px;margin:0 0 3px 4px}.ws-caption{font-size:18px}.ws-pop{max-height:calc(100dvh - 66px)}}
@media(max-height:480px){.ws-header{padding:4px 0 3px}.ws-pop{max-height:calc(100dvh - 56px)}}
@media(max-width:500px){.ws-dialog{padding:16px 18px}.ws-dialog .ws-setting{min-height:50px;gap:8px}.ws-setting select{font-size:13px}}
@media(prefers-reduced-motion:reduce){.ws-dialog,.ws-pop{animation:none}}
`;

export function createWorkspaceNavigation(options){
 return createNavigation({...options,surface:{...options.surface,design:'workspace-2026',tools:createWorkspaceTools}});
}
export function createWorkspaceTools(doc,refresh){
 const win=doc.defaultView,root=doc.documentElement;
 const make=(tag,cls='',text='')=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
 const icon=(name,size=18)=>{
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width',size);svg.setAttribute('height',size);
  svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.75');
  svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');
  const path=doc.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]);svg.append(path);return svg;
 };
 const prefs={theme:'auto',follow:true};
 let host=null,disposer=null,active=null,modal=null,opened=false,lastKey=null,toast=null,toastTimer=null,edit=null;
 const system=win.matchMedia('(prefers-color-scheme: dark)');
 const appearance=()=>{if(!host)return;const native=root.getAttribute('data-vaiwl-theme');
  host.dataset.workTheme=prefs.theme==='auto'?(['dark','light'].includes(native)?native:system.matches?'dark':'light'):prefs.theme;
  if(root.dataset.workTheme!==host.dataset.workTheme)root.dataset.workTheme=host.dataset.workTheme;};
 const storage=win.chrome?.storage?.local,themeKey='workspace2026.theme',followKey='workspace2026.follow';
 function changed(choices){
  const follow=prefs.follow;
  if(['auto','light','dark'].includes(choices?.[themeKey]))prefs.theme=choices[themeKey];
  if(typeof choices?.[followKey]==='boolean')prefs.follow=choices[followKey];
  appearance();if(host&&follow!==prefs.follow)refresh();
 }
 let cycle=0;
 function attach(n){
  if(host===n)return;
  detach();host=n;const serial=++cycle;n.dataset.vaiwlDesign='workspace-2026';appearance();
  n.shadowRoot.append(make('style','',css));
  const observer=new win.MutationObserver(appearance);
  observer.observe(root,{attributes:true,attributeFilter:['data-vaiwl-theme']});system.addEventListener('change',appearance);
  const listen=updates=>{if(serial===cycle)changed({[themeKey]:updates[themeKey]?.newValue,[followKey]:updates[followKey]?.newValue});};
  storage?.onChanged?.addListener(listen);
  storage?.get([themeKey,followKey]).then(res=>{if(serial===cycle)changed(res);}).catch(()=>{});
  disposer=()=>{observer.disconnect();system.removeEventListener('change',appearance);storage?.onChanged?.removeListener(listen);};
 }
 function save(key,value){changed({[key]:value});storage?.set({[key]:value}).catch(()=>{if(active)notice('偏好未保存到此浏览器');});}
 function reset(){
  active?.page.querySelector('.ws-dialog')?.close();
  active?.page.querySelector('.ws-pop')?.remove();
  active?.page.querySelector('.ws-toast')?.remove();
  active?.abort.abort();active=null;modal=null;opened=false;lastKey=null;edit=null;
  toast=null;win.clearTimeout(toastTimer);
 }
 function detach(){cycle++;reset();disposer?.();disposer=null;if(host)delete root.dataset.workTheme;host=null;}
 function notice(message,undo=null){
  if(!active)return;
  const owner=active.scope;
  toast={message,undo,owner};showToast();win.clearTimeout(toastTimer);
  toastTimer=win.setTimeout(()=>{toast=null;active?.page.querySelector('.ws-toast')?.remove();},5500);
 }
 function showToast(){
  if(!active)return;
  const {page,scope,b}=active;page.querySelector('.ws-toast')?.remove();
  if(!toast||scope!==toast.owner)return;
  const n=make('div','ws-toast',toast.message);n.setAttribute('role','status');
  const ticket=toast;
  if(ticket.undo)n.append(b('撤销',()=>{if(ticket!==toast)return;toast=null;n.remove();ticket.undo();},'撤销','ws-undo'));
  page.append(n);
 }
 // A passive refresh may change membership without advancing the preference
 // revision. In that case close the draft instead of applying a stale choice.
 function editorCurrent(draft,dto){
  if(draft.revision!==dto.workspaceRevision)return false;
  const g=dto.groups.items.find(item=>item.id===draft.id);
  if(!g||g.name!==draft.name)return false;
  const rows=new Map(['current','old','unknown'].flatMap(k=>{
   const p=dto.selection?.groupId===g.id&&dto.selection.list===k?dto.selection:g.lists[k];
   return p.items.map(r=>[r.id,r]);
  }));
  return draft.rows.every(r=>{
   const next=rows.get(r.id);
   return next&&next.available!==false&&next.projectId===draft.id&&next.nativeUrl===r.nativeUrl&&
    (next.displayTitle??next.nativeTitle)===(r.displayTitle??r.nativeTitle)&&!!next.inWorkingSet===!!r.inWorkingSet;
  });
 }
 function openProjectSet(group,rows,commit){
  if(!active||modal)return;
  const unique=new Map(rows.filter(r=>r.available!==false&&r.nativeUrl&&r.projectId===group.id).map(r=>[r.id,r]));
  edit={id:group.id,name:group.name,rows:[...unique.values()],revision:active.dto.workspaceRevision,query:'',picked:false,selected:new Set([...unique.values()].filter(r=>r.inWorkingSet).map(r=>r.id)),commit};
  modal='set';active.present(true);
 }
 function paint(ctx){
  if(active?.scope!==ctx.scope)reset();
  active?.abort.abort();
  const abort=new AbortController(),signal=abort.signal;
  const {page,dto,scope,b,span,segment,current,actions,errors}=ctx;
  const ui=active={...ctx,abort,present};
  const valid=()=>active===ui&&page.isConnected&&ctx.live();
  const act=fn=>()=>{if(valid())fn();};
  const time=segment?String(segment*span+1)+'–'+(segment+1)*span+' 天前':'最近 '+span+' 天';
  const header=make('div','ws-header');
  const trigger=b('工作空间菜单',()=>opened?hide(true):show(true),'工作空间','ws-caption');
  trigger.append(icon('down'));if(segment)trigger.append(make('small','',time));
  trigger.setAttribute('aria-haspopup','true');trigger.setAttribute('aria-expanded','false');
  trigger.dataset.focusKey='workspace-settings';header.append(trigger);
  page.querySelector('.workspace-core')?.prepend(header);
  if(!header.parentElement){opened=false;modal=null;edit=null;showToast();return;}
  const locked=dto.localAssetAccess==='confirmation-required';
  const focus=n=>n?.focus({preventScroll:true});
  const unlockHint='请在浏览器工具栏打开 VAIWL，确认本地空间后再管理片段、备份或恢复。';
  let pop=null,dialog=null;
  function hide(restore=false){
   opened=false;pop?.remove();pop=null;trigger.setAttribute('aria-expanded','false');if(restore)focus(trigger);
  }
  function close(restore=true){
   const origin=edit?.id;
   dialog?.close();dialog?.remove();dialog=null;modal=null;edit=null;
   if(restore)focus((origin&&[...page.querySelectorAll('.card')].find(n=>n.dataset.themeId===origin)?.querySelector('.card-actions'))||trigger);
  }
  function go(target){hide();modal=target;present(true);}
  function show(autofocus){
   if(pop)return;opened=true;pop=make('div','ws-pop');pop.setAttribute('role','group');pop.setAttribute('aria-label','工作空间操作');
   trigger.setAttribute('aria-expanded','true');
   function line(label,name,run,lock=false){
    const item=b(label,()=>{if(!lock){hide();run();}},'','ws-line');
    item.append(icon(name),make('span','',label));pop.append(item);
    if(lock){item.title=unlockHint;item.disabled=true;}
   }
   line('查找工作空间','find',actions.search);line('当前工作集','set',actions.workset);
   line('已保存片段','pin',actions.snippets,locked);pop.append(make('hr'));
   const bar=make('div','ws-time'),when=make('span');
   when.setAttribute('aria-live','polite');when.append(icon('calendar'),doc.createTextNode(time));bar.append(when);
   const step=(by,label,which)=>{
    const key='turn-'+which,item=b(label+'的 '+span+' 天',()=>{lastKey=key;actions.turn(by);},label==='较早'?'更早':label,'ws-step');
    item.dataset.focusKey=key;item.append(icon(which,14));bar.append(item);
   };
   if(segment>0)step(-1,'较近','up');
   if(dto.navigation.hasOlder)step(1,'较早','down');
   else if(segment>0){const gap=make('span','ws-end-gap');gap.setAttribute('aria-hidden','true');bar.append(gap);}
   pop.append(bar,make('hr'));line('工作空间设置','gear',()=>go('settings'));
   line(current?'回到「'+current+'」':'回到 ChatGPT','back',actions.read);
   pop.addEventListener('keydown',e=>{
    if(e.isComposing||e.defaultPrevented)return;
    const items=[...pop.querySelectorAll('button:not(:disabled)')],i=items.indexOf(e.target);
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hide(true);}
    else if(e.key==='Tab'&&(e.shiftKey?i===0:i===items.length-1)){if(e.shiftKey)e.preventDefault();hide(true);}
    else if(['Home','End','ArrowUp','ArrowDown'].includes(e.key)){
     e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowUp'?-1:1)+items.length)%items.length;
     items[j].focus();
    }
   });
   header.append(pop);if(autofocus)focus(pop.querySelector('button'));
  }
  function present(autofocus=false){
   if(!modal||!valid())return;
   if(modal==='set'&&(!edit||!editorCurrent(edit,dto))){close();notice('工作集已更新，请重新选择');return;}
   const data=modal==='data',batch=modal==='set';
   if(!dialog){
    dialog=make('dialog','ws-dialog');page.append(dialog);
    dialog.addEventListener('cancel',e=>{e.preventDefault();if(!ctx.composing())close();});
    dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();});
   }
   const title=data?'本地数据':batch?'编辑工作集':'工作空间设置';
   dialog.setAttribute('aria-label',title);dialog.replaceChildren();
   const heading=make('div','ws-heading');
   if(data){const back=b('返回设置',()=>go('settings'),'','ws-icon-btn');back.append(icon('back'));heading.append(back);}
   const done=b(batch?'关闭工作集编辑':'关闭设置',()=>close(),'','ws-icon-btn');done.append(icon('close'));heading.append(make('strong','',title),done);dialog.append(heading);
   const option=(n,name,label)=>{n.className='ws-setting';n.append(icon(name),make('span','',label));dialog.append(n);return n;};
   const setting=(name,label,choices,value,fn,pending=false)=>{
    const n=option(make('label'),name,label),select=make('select');select.setAttribute('aria-label',label);select.dataset.focusKey='setting:'+name;
    for(const [key,text] of choices){const o=make('option','',text);o.value=key;select.append(o);}
    select.value=value;select.disabled=pending;
    select.addEventListener('change',act(()=>{if(select.isConnected&&!pending)fn(select.value);}));n.append(select,icon('down',15));
   };
   const toggle=(name,label,pressed,fn,pending=false)=>{
    const n=option(b(label,fn),name,label);n.setAttribute('aria-pressed',String(pressed));n.disabled=pending;n.append(make('span','ws-toggle'));
   };
   if(data){
    if(locked)dialog.append(make('p','',unlockHint));
    for(const [name,label,fn]of [['local','备份与导入',actions.backup],['back','本地数据恢复',actions.recovery]]){
     const n=option(b(label,()=>{if(!locked){close(false);fn();}}),name,label);n.disabled=locked;n.append(icon('forward',15));
    }
   }else if(batch){
    const draft=edit;
    const filter=make('input');filter.type='search';filter.setAttribute('aria-label','筛选当前项目聊天');filter.placeholder='筛选当前项目聊天';filter.value=draft.query;
    dialog.classList.add('ws-picker');
    dialog.setAttribute('aria-labelledby','ws-picker-heading');
    heading.querySelector('strong').id='ws-picker-heading';
    filter.maxLength=200;filter.autocomplete='off';filter.dataset.focusKey='set-filter';
    const filters=make('div','ws-filters'),list=make('div','ws-options');
    const selected=b('仅看已选',()=>{draft.picked=!draft.picked;apply();},'','ws-picked');
    filters.append(filter,selected);
    dialog.append(make('p','',draft.name+' · 仅编辑已加载的聊天'),filters,list);
    const bottom=make('div','ws-bottom'),commit=b('完成编辑',()=>{
     if(draft!==edit||!valid()||!editorCurrent(draft,dto))return;
     const changes=draft.rows.filter(r=>draft.selected.has(r.id)!==!!r.inWorkingSet).map(r=>({id:r.id,add:draft.selected.has(r.id)}));
     close();if(changes.length)draft.commit(changes,draft.revision);
    },'完成','ws-confirm');
    const sync=()=>{selected.textContent='已选 '+draft.selected.size;selected.setAttribute('aria-pressed',String(draft.picked));
     commit.disabled=!draft.rows.some(r=>draft.selected.has(r.id)!==!!r.inWorkingSet);};
    const nodes=draft.rows.map(r=>{
     const n=make('label','ws-choice'),input=make('input');input.type='checkbox';input.checked=draft.selected.has(r.id);
     input.dataset.focusKey='pick:'+r.id;
     input.onchange=act(()=>{if(draft!==edit)return;if(input.checked)draft.selected.add(r.id);else draft.selected.delete(r.id);apply();
      if(n.hidden)focus(list.querySelector('label:not([hidden]) input')??filter);
     });
     n.append(input,make('span','',r.displayTitle??r.nativeTitle));list.append(n);return n;
    });
    const empty=make('p','ws-none');empty.setAttribute('role','status');list.append(empty);
    const apply=()=>{
     draft.query=filter.value;
     const q=draft.query.trim().toLowerCase();
     let visible=0;
     for(const n of nodes){
      n.hidden=(draft.picked&&!n.firstChild.checked)||!n.textContent.toLowerCase().includes(q);
      if(!n.hidden)visible++;
     }
     empty.hidden=visible>0;
     if(!visible)empty.textContent=!nodes.length?'当前项目暂无可选聊天':q?'没有匹配的聊天':'还没有选择聊天';
     sync();
    };
    filter.oninput=apply;apply();bottom.append(b('取消编辑',()=>close(),'取消','ws-batch'),commit);dialog.append(bottom);
   }else{
    setting('sun','工作空间外观',[['auto','跟随 ChatGPT'],['light','浅色'],['dark','深色']],prefs.theme,v=>save(themeKey,v));
    setting('calendar','时间跨度',[['auto','自动'+(dto.timePolicy?.mode==='auto'?' · '+span+' 天':'')],...[7,14,30,60,90].map(n=>[String(n),n+' 天'])],dto.timePolicy?.mode==='auto'?'auto':String(dto.timePolicy?.H??span),actions.horizon,ctx.changingTime);
    toggle('compact','紧凑行距',dto.compactRows!==false,actions.compact,ctx.changingRows);
    toggle('panel','阅读时展开当前项目',prefs.follow,()=>{save(followKey,!prefs.follow);if(dialog?.isConnected)present(true);});
    const manage=option(b('本地数据',()=>go('data')),'local','本地数据');manage.append(make('span','ws-detail','备份、导入与恢复'),icon('forward',15));
    for(const error of errors)if(error)dialog.append(make('p','',error));
    const end=make('div','ws-end'),stamp=make('span','','VAIWL Free');
    stamp.append(make('small','','可从浏览器扩展图标重新开启'));end.append(stamp,b('退出工作空间增强',()=>{close(false);actions.exit();},'退出增强','ws-exit'));dialog.append(end);
   }
   if(!dialog.open){if(!autofocus)dialog.style.animation='none';dialog.showModal();}
   if(autofocus)focus(batch?dialog.querySelector('input'):done);
  }
  doc.addEventListener('pointerdown',e=>{if(pop&&!e.composedPath().includes(header))hide();},{signal,capture:true});
  trigger.addEventListener('keydown',e=>{if(!e.isComposing&&e.key==='ArrowDown'){e.preventDefault();show(true);}});
  if(opened){show(false);if(pop)pop.style.animation="none";}
  if(modal)present(false);
  if(lastKey){const key=lastKey;lastKey=null;queueMicrotask(()=>{if(valid()&&pop)focus(pop.querySelector('[data-focus-key="'+key+'"]')??pop.querySelector('.ws-step')??trigger);});}
  showToast();
 }
 return {attach,detach,reset,paint,notice,openProjectSet,follow:()=>prefs.follow};
}
