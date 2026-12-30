/** Scoped to VAIWL-owned shadow roots; host components retain their own design. */
export const css=`
:host{font:calc(13px * var(--vaiwl-font-scale,1))/1.55 var(--vaiwl-font-family,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif);color:var(--ink,#202123)}
*{box-sizing:border-box}[hidden]{display:none!important}button,a,input,select{font:inherit;color:inherit}button{cursor:pointer;border:0;background:transparent}button:hover,a:hover{background:var(--hover,#eee)}button:disabled,button.more[aria-disabled=true]{opacity:.35;cursor:default}button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid var(--focus,#3877ba);outline-offset:2px}a{text-decoration:none}svg{display:block;pointer-events:none}button{transition:background .14s ease} .square{width:34px;height:34px;border-radius:9px;display:inline-grid;place-items:center;flex:none}
.toolbar{display:flex;align-items:center;gap:1px;color:var(--muted,#6e6e76);font-size:calc(12px * var(--vaiwl-font-scale,1));padding:12px 4px 8px}.toolbar strong{font-weight:500;margin-right:auto}.themes{max-height:340px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:2px 3px 5px}.group{padding:2px 0}.theme-toggle{display:flex;gap:9px;align-items:center;padding:9px 8px;border-radius:9px;width:100%;text-align:left;font-weight:550;min-width:0}.theme-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.theme-glyph{width:calc(22px * var(--vaiwl-font-scale,1));min-height:calc(22px * var(--vaiwl-font-scale,1));display:inline-grid;place-items:center;flex:none;color:var(--muted,#6e6e76);font-size:calc(18px * var(--vaiwl-font-scale,1));font-weight:400}.children{margin-left:18px;padding-left:7px;border-left:1px solid var(--line,#e8e8e8)}.row{display:block;padding:8px 10px;border-radius:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:calc(12px * var(--vaiwl-font-scale,1))}.row[aria-current=page],.theme-toggle[data-current-project=true]{background:var(--hover,#eee)}.row[aria-disabled=true]{opacity:.5}.old{display:grid;margin:6px 0 0 2px;color:var(--muted,#6e6e76);text-align:left}.old svg{transition:transform .16s ease}.old[aria-expanded=true] svg{transform:rotate(90deg)}.old-list{border-left:1px solid var(--line,#e8e8e8);margin:3px 0 0 18px;padding-left:7px}.more{font-size:calc(12px * var(--vaiwl-font-scale,1));color:var(--muted,#6e6e76);padding:8px 10px;min-height:34px;border-radius:8px;text-align:left}.current-context{margin-top:8px;border-top:1px solid var(--line,#e8e8e8);padding-top:8px}
.project-group-head{display:flex;align-items:center;gap:2px;min-width:0}.project-group-head>.theme-toggle{flex:1;min-width:0;width:auto}.project-group-head>.square{flex:none}
.workspace .toolbar{flex-wrap:wrap;gap:8px}.workspace .toolbar>label{display:flex;align-items:center;flex-wrap:wrap;gap:4px;max-width:100%}.workspace .toolbar select{min-width:0;max-width:100%}
.workspace{height:100%;overflow:auto;padding:32px 56px 36px 32px;background:var(--vaiwl-canvas,var(--surface,#fff));scrollbar-width:thin;position:relative;container-type:inline-size}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:20px;align-items:start;padding-bottom:28px;max-width:1400px;margin:0 auto}.card{border:1px solid var(--line,#e8e8e8);border-radius:18px;padding:16px 12px 12px;background:var(--surface,#fff);min-width:0}.card-head{display:flex;align-items:center;gap:4px;position:relative;padding:0 4px 9px}.card h2{font-size:calc(15px * var(--vaiwl-font-scale,1));line-height:1.5;margin:0;font-weight:600;display:flex;gap:10px;align-items:center;min-width:0;flex:1;letter-spacing:-.015em}.card h2 .theme-glyph{background:var(--bubble,#f4f4f4);width:calc(32px * var(--vaiwl-font-scale,1));height:calc(32px * var(--vaiwl-font-scale,1));border-radius:9px}.card .row{font-size:calc(13px * var(--vaiwl-font-scale,1));padding:9px 12px}.card .members{margin-left:15px;border-left:1px solid var(--line,#e8e8e8);padding-left:8px}.card .old{margin-left:2px}.card .old-list{margin-left:18px}.card .more{padding-left:12px}.card-actions{color:var(--muted,#6e6e76)}.arrows{position:sticky;top:0;float:right;margin-right:-44px;display:grid;gap:6px;z-index:2;background:var(--surface,#fff);border:1px solid var(--line,#e8e8e8);border-radius:12px;padding:2px;box-shadow:0 2px 8px #00000004}.empty{color:var(--muted,#6e6e76);padding:80px 16px;text-align:center;grid-column:1/-1}.empty svg{margin:0 auto 16px}.empty p{margin:6px 0;font-size:calc(13px * var(--vaiwl-font-scale,1))}.empty strong{font-weight:500;color:var(--ink,#202123)}
.search{max-width:780px;margin:0 auto;border:1px solid var(--line,#e8e8e8);border-radius:18px;padding:20px;position:relative}.search-top{display:flex;align-items:center;gap:12px;margin-bottom:14px}.search-top strong{font-size:calc(15px * var(--vaiwl-font-scale,1));font-weight:550;flex:1;min-width:0;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}.search-top>.square{flex-shrink:0}.search input{background:var(--bubble,#f4f4f4);color:inherit;border:1px solid var(--line,#e8e8e8);border-radius:11px;padding:12px 14px;width:100%;outline-offset:2px}.search p{font-size:calc(12px * var(--vaiwl-font-scale,1));color:var(--muted,#6e6e76);margin:12px 0 18px}.snippet-match{min-width:0;overflow-wrap:anywhere}.snippet-match p{white-space:pre-wrap;overflow-wrap:anywhere}.search-results{border-top:1px solid var(--line,#e8e8e8);padding-top:8px}.search .row{font-size:calc(13px * var(--vaiwl-font-scale,1));padding:11px 12px}.search .no-results{padding:28px 12px;text-align:center;color:var(--muted,#6e6e76)}
.menu{position:absolute;right:4px;top:42px;background:var(--surface,#fff);color:var(--ink,#202123);border:1px solid var(--line,#e8e8e8);border-radius:12px;padding:5px;min-width:156px;box-shadow:0 8px 24px #00000018;z-index:4}.menu button{display:block;width:100%;text-align:left;font-size:calc(13px * var(--vaiwl-font-scale,1));padding:9px 12px;border-radius:7px}.card-head > .menu{top:var(--vaiwl-card-menu-top,42px)}.card-head:has(.menu){z-index:3}.card:has(.menu){z-index:3}
:host([data-vaiwl-compact="false"]) .row{padding-top:13px;padding-bottom:13px}@media(max-width:700px){.workspace{padding:20px 48px 24px 16px}.arrows{margin-right:-40px}.cards{gap:14px;grid-template-columns:1fr}.card{border-radius:15px}.search{padding:16px}}@media(prefers-reduced-motion:reduce){button,.old svg{transition:none}}

/* Free inventory lists share the approved heading scale instead of UA h2 sizing.
 * They remain separate from Project cards: UNKNOWN never implies membership. */
.free-list h2{font-size:calc(15px * var(--vaiwl-font-scale,1));line-height:calc(22px * var(--vaiwl-font-scale,1));font-weight:600;margin:0 0 8px;overflow-wrap:anywhere}
.free-list p{font-size:calc(12px * var(--vaiwl-font-scale,1));color:var(--muted,#6e6e76);margin:8px 0}
.workspace .free-list{max-width:356px;margin:0 0 18px;padding:0;border:0}.workspace>.current-slot>.current-context{max-width:356px}
.themes .free-list{margin-top:16px}
.themes .free-list h2{font-size:calc(12px * var(--vaiwl-font-scale,1));line-height:1.5;font-weight:500;color:var(--muted,#6e6e76);margin:0 8px 4px}
.inventory-toggle{display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:8px 4px;border-radius:8px;color:var(--muted,#646464);font-weight:500}.inventory-toggle svg{flex:none;transition:transform .16s ease}.inventory-toggle[aria-expanded=true] svg{transform:rotate(90deg)}.inventory-rows .row{padding:8px}.workspace .free-list h2{font-size:13px;font-weight:500;color:var(--muted,#646464)}.undated-members:not(:first-child){border-top:1px solid var(--line,#e8e8e8);margin-top:6px;padding-top:6px}
/* Match the approved v2.7 core; all rules remain within owned shadow roots. */
:host{font:calc(14px * var(--vaiwl-font-scale,1))/1.5 var(--vaiwl-font-family,-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif)}
.workspace{padding:24px 70px 36px 24px}.cards{gap:18px;max-width:1148px;margin:0}
.card{border-radius:13px;padding:0;overflow:visible}.card-head{background:var(--bubble,#f4f4f4);border-bottom:1px solid var(--line,#e5e5e5);border-radius:12px 12px 0 0;min-height:48px;padding:10px 11px 10px 15px;gap:10px}
.card h2{gap:11px;font-size:calc(15px * var(--vaiwl-font-scale,1));line-height:calc(22px * var(--vaiwl-font-scale,1));letter-spacing:0}.card h2 .theme-glyph{width:calc(25px * var(--vaiwl-font-scale,1));height:calc(25px * var(--vaiwl-font-scale,1));border-radius:7px;background:color-mix(in srgb,var(--bubble,#f4f4f4) 88%,var(--ink,#171717) 12%);color:inherit}.card .members{margin:8px 10px 9px 28px;padding-left:9px;border-color:var(--line,#d8d8d8)}
.card .members-empty{margin:0;padding:7px 6px 7px 9px;color:var(--muted,#646464);font-size:calc(13px * var(--vaiwl-font-scale,1));line-height:calc(22px * var(--vaiwl-font-scale,1))}
.row{display:flex;align-items:center;gap:8px;min-width:0}.window-glyph{display:inline-flex;flex:none;color:var(--muted,#646464)}.window-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.card .row{overflow:visible;position:relative;font-size:calc(14px * var(--vaiwl-font-scale,1));line-height:calc(22px * var(--vaiwl-font-scale,1));min-height:36px;padding:7px 6px 7px 9px;gap:8px}.card .row::before{content:"";position:absolute;left:-10px;top:18px;width:7px;border-top:1px solid var(--line,#d8d8d8);pointer-events:none}
.card h2 .theme-name{white-space:normal;overflow-wrap:anywhere;overflow:visible}.card-head > .project-create{width:28px;height:28px;flex:none}
:host([data-vaiwl-design="workspace-2026"]) .card .theme-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;white-space:normal;overflow-wrap:anywhere}
.card-actions{width:28px;height:28px;opacity:0}.card:hover .card-actions,.card:focus-within .card-actions{opacity:1}.card .old{width:30px;height:30px;margin:3px 0 0 2px}.card .old-list{margin:3px 0 0 -9px;padding:6px 0 0 9px;border-top:1px solid var(--line,#e5e5e5);border-left:0}.card .more{padding:5px 9px}
/* Match the reserved rail to its negative margin: a narrower leading float
   creates negative inline extent and 14px desktop scroll overflow. */
.arrows{width:46px;justify-items:end;margin-right:-46px;background:transparent;border:0;box-shadow:none;padding:0;border-radius:0;top:0}.arrows button{width:32px;height:32px}
.themes{max-height:340px}.theme-toggle{font-size:calc(14px * var(--vaiwl-font-scale,1));min-height:39px;padding:8px}.theme-glyph{width:calc(17px * var(--vaiwl-font-scale,1));min-height:calc(17px * var(--vaiwl-font-scale,1))}.theme-name{flex:1}.theme-disclosure{margin-left:auto}.theme-disclosure svg{width:12px;height:12px}.theme-toggle[aria-expanded=true] .theme-disclosure svg{transform:rotate(90deg)}.children .row{font-size:calc(13px * var(--vaiwl-font-scale,1));min-height:34px;padding:5px;gap:6px}.children .window-glyph svg{width:12px;height:12px}
@media(max-width:760px){.workspace{padding:15px 46px 24px 9px}.arrows{width:32px;margin-right:-32px}.card-head{padding-left:11px}.card h2{gap:8px}.card-actions{opacity:1}.card{border-radius:13px}}
@media(pointer:coarse){.card-head > .project-create{min-width:34px;min-height:34px}.card-actions{opacity:1}.card .row{min-height:44px}.old,.arrows button{min-height:40px}}
.snippet-preview{display:block;font-size:calc(12px * var(--vaiwl-font-scale,1));color:var(--muted,#646464);white-space:normal;max-height:3em;overflow:hidden;margin-left:8px;flex:1}.anchor-feedback{font-size:calc(12px * var(--vaiwl-font-scale,1));color:var(--muted,#646464);padding:8px}.working-set .row{margin:3px 0}.toolbar .square{width:30px;height:32px}

/* Original quiet rows: secondary workset actions keep a reserved square,
   appear on pointer/focus, and never shorten the title by a text-button width. */
.new-tab-notice{margin-left:auto;flex:none;color:var(--muted,#646464)}
.working-set-inline{flex-wrap:nowrap!important;gap:0!important}
.working-set-inline>.row{flex:1 1 0!important}
.working-set-add{width:28px;height:28px;opacity:0;color:var(--muted,#646464)}
.working-set-inline:hover>.working-set-add,.working-set-inline:focus-within>.working-set-add{opacity:1}
.current-context h2{font-size:calc(12px * var(--vaiwl-font-scale,1));font-weight:500;color:var(--muted,#646464);margin:8px}
.sidebar-footer{padding:8px 4px;border-top:1px solid var(--line,#e8e8e8);gap:6px;flex:none}
.sidebar-footer .more{flex:1;text-align:left}
.workspace .empty-inventory{border:0;padding:4px 0;margin:0 0 12px;display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.workspace .empty-inventory h2,.workspace .empty-inventory p{font-size:12px;font-weight:400;color:var(--muted,#646464);margin:0}
.project-group-head>.project-create{opacity:0;width:28px;height:28px}
.project-group-head:hover>.project-create,.project-group-head:focus-within>.project-create{opacity:1}
@media(pointer:coarse){.working-set-add,.project-group-head>.project-create{opacity:1;min-width:34px;min-height:34px}}

/* One host-owned declarative close occupies the reserved edge, not a blank
   full-width row. The sidebar toolbar reserves its exact footprint. */
:host([data-vaiwl-frame-role="sidebar"]) .sidebar-footer{height:40px;min-height:40px;margin-top:auto;padding:6px 34px 6px 8px;gap:2px;flex-wrap:nowrap;border-top:1px solid var(--line,#e8e8e8)}
:host([data-vaiwl-frame-role="sidebar"]) .sidebar-footer .square{width:28px;height:28px;border-radius:7px}
.extension-label{font-size:10px;letter-spacing:.02em;margin-right:auto;color:var(--muted,#646464)}
@media(max-width:219px){.extension-label{display:none}:host([data-vaiwl-frame-role="sidebar"]) .sidebar-footer{justify-content:flex-start}}
.workspace{padding-right:24px}
.workspace-layout{display:grid;grid-template-columns:minmax(0,1fr) 32px;gap:14px;align-items:start;width:100%;max-width:1192px}
.workspace-core{min-width:0}
.workspace-layout>.arrows{float:none;width:32px;margin:0;top:14px;justify-items:center}
:host([data-vaiwl-frame-role="workspace"]) .workspace-layout>.arrows{margin-top:8px;top:32px}
.workspace-core>.current-slot>.current-context{max-width:356px}
.workspace-settings-layer{position:sticky;top:0;width:100%;max-width:1192px;height:0;z-index:3;pointer-events:none}
.workspace-settings-panel{position:absolute;top:8px;right:48px;width:min(420px,calc(100% - 48px));max-height:calc(100dvh - 56px);overflow:auto;overscroll-behavior:contain;flex-wrap:wrap;margin:0;padding:14px;gap:10px;background:var(--surface,#fff);border:1px solid var(--line,#e8e8e8);border-radius:12px;box-shadow:0 8px 24px #0002;pointer-events:auto}
.workspace-settings-inline .workspace-settings-panel{top:44px;right:0;width:min(420px,100%);max-height:calc(100dvh - 92px)}
.workspace-settings-panel>strong{flex-basis:100%}
@media(max-height:240px){
 /* Cancel the top inset without changing the following content's position. */
 .workspace-settings-layer{height:24px;margin-top:-24px}
 .workspace-settings-panel,.workspace-settings-inline .workspace-settings-panel{top:0;max-height:calc(100dvh - 16px);padding:6px 10px}
 .workspace-settings-inline .workspace-settings-panel{width:min(420px,calc(100% - 48px))}
}
@media(max-height:160px){.workspace-settings-panel>strong{display:none}}
@media(max-width:760px){.workspace{padding-right:9px}.workspace-layout{grid-template-columns:minmax(0,1fr) 30px;gap:7px}:host([data-vaiwl-frame-role="workspace"]) .workspace-layout>.arrows{margin-top:16px}}
/* The host may retain its native rail at a narrow viewport. Reflow only our
   owned controls so required titles and actions still get usable inline space. */
@media(max-width:240px){
 .workspace{padding:8px}
 .arrows{float:none;display:flex;position:sticky;flex-wrap:wrap;width:max-content;max-width:100%;margin:0 0 8px auto;gap:4px}
 .workspace-layout{grid-template-columns:minmax(0,1fr);gap:8px}
 .workspace-layout>.arrows{grid-row:1;width:auto;justify-self:end;display:flex;top:0}
 :host([data-vaiwl-frame-role="workspace"]) .workspace-layout>.arrows{margin-top:24px}
 .card-head{flex-wrap:wrap;padding:8px;gap:6px}
 .card h2{flex:1 0 100%;width:100%;gap:6px}
 .card-actions{margin-left:auto;opacity:1}
 .card-head > .menu{min-width:min(156px,calc(100% - 8px));max-width:calc(100% - 8px);overflow-wrap:anywhere}
 .search{padding:6px}
 .search-top{flex-wrap:wrap;gap:4px}
 .search-top strong{flex:1 0 100%;min-width:0;overflow-wrap:anywhere}
 .search .row{padding:8px 4px;gap:4px}
 .card .members{margin-left:10px;margin-right:4px;padding-left:5px}
 .card .row{padding-left:4px;padding-right:4px;gap:4px}
 .working-set-row{min-width:0}
 .working-set-row>.row{flex-basis:100%!important;width:100%}
}
/* The Browser Local workspace opts into these rules explicitly. */
:host([data-vaiwl-design="workspace-2026"]){
  --card-row:36px;
  --card-motion:cubic-bezier(.2,.76,.24,1);
  .cards{max-width:1256px;padding:0;margin:0;overflow-anchor:none}
  .card{border-radius:20px;padding:13px 11px 12px;background:var(--surface,#fff);border:1px solid color-mix(in srgb,var(--ink,#151515) 9%,var(--surface,#fff));box-shadow:0 1px 3px #00000002;transition:border-color 160ms}
  .card .card-head{margin:0 0 5px;padding:0;gap:2px;min-height:38px;background:none;border:0}
  .card h2{font-size:calc(16px * var(--vaiwl-font-scale,1));line-height:calc(23px * var(--vaiwl-font-scale,1));font-weight:600;letter-spacing:-.02em}
  .project-title{display:flex;align-items:center;min-width:0;max-width:100%;gap:9px;padding:6px 9px;color:var(--ink,#151515);border-radius:9px;text-align:left}
  .project-title:hover{background:none;color:var(--vaiwl-row-color,#343434)}
  .project-title .theme-glyph{color:inherit;background:none;border-radius:0;width:19px;height:19px}
  .card .project-title .theme-glyph{width:21px;height:21px}
  .project-title .theme-glyph svg{width:100%;height:100%}
  .project-title .theme-glyph[data-icon=book] svg{transform:scale(.96)}
  .project-title .theme-glyph[data-icon=folder] svg{transform:scale(.94)}
  .project-create,.card .card-actions,.working-set-row>.square{border-radius:50%;padding:0}
  .card .card-head>.square{width:32px;height:32px;color:color-mix(in srgb,var(--ink,#151515) 58%,var(--surface,#fff))}
  .card .card-head .card-actions{color:var(--muted,#646464)}
  .card .project-create svg{width:19px;height:19px;stroke-width:1.65}
  .card .card-head>.square:is(:hover,:focus-visible){color:var(--ink,#151515);background:var(--vaiwl-row-hover,#f4f4f4)}
  .card .card-actions,.project-group-head>.project-create{pointer-events:none;opacity:0}
  .card-head:is(:hover,:focus-within) .card-actions,.project-group-head:is(:hover,:focus-within)>.project-create{pointer-events:auto;opacity:1}
  .card .members,.card .old-list,.themes .old-list{border:0;padding:0;margin:0}
  .card .row::before{content:none}
  .working-set-row{display:flex;position:relative;align-items:center;min-width:0}
  .working-set-row>.row{flex:1 1 0;touch-action:manipulation;-webkit-touch-callout:none}
  .working-set-saved>.square{width:30px;height:30px;color:var(--muted,#646464)}
  :is(.card,.themes,.inventory-rows,.working-set-row) .row{min-height:var(--card-row);padding:0 8px 0 10px;font-size:calc(14px * var(--vaiwl-font-scale,1));line-height:calc(21px * var(--vaiwl-font-scale,1));font-weight:400;color:var(--vaiwl-row-color,#343434);margin:0;background:none;outline-offset:-2px}
  :is(.card,.themes,.inventory-rows,.working-set-row) .row[aria-current=page]{color:var(--ink,#151515);font-weight:500}
  .working-set-row,:is(.card,.themes,.inventory-rows) .row{border-radius:10px;position:relative;isolation:isolate}
  .working-set-row::before,:is(.card,.themes,.inventory-rows) .row::before{content:"";position:absolute;inset:1px 0;width:auto;border:0;border-radius:10px;pointer-events:none;z-index:-1;transition:background-color 120ms}
  .working-set-row>.row::before{content:none}
  .working-set-row:has(>.row[aria-current=page],>.working-set-add[aria-expanded=true])::before,:is(.card,.themes,.inventory-rows) .row[aria-current=page]::before{background:var(--vaiwl-row-current,#ededed)}
  .working-set-row>.working-set-add{width:28px;height:28px;color:var(--muted,#646464);margin-right:3px;pointer-events:none;opacity:0}
  .working-set-row:is(:hover,:focus-within)>.working-set-add,.working-set-add[aria-expanded=true]{pointer-events:auto;opacity:1}
  .working-set-add svg{height:17px;width:17px}
  .working-set-row:has(.menu){z-index:4}
  .row-menu,.card-head>.menu{background:var(--popup,var(--surface,#fff));min-width:0;width:min(240px,100%);max-width:100%;padding:6px;border-radius:16px;overflow:auto;overscroll-behavior:contain;animation:vaiwl-menu-enter 165ms var(--card-motion)}
  .row-menu{top:100%;right:0}
  .card:has(.menu){z-index:5}
  .card-head:has(.menu){z-index:5;position:relative}
  .card-head .menu button,.row-menu button{min-height:38px;padding:8px 11px;font-size:14px;border-radius:10px}
  .menu-title{border-bottom:1px solid var(--line);margin-block-end:4px}
  .card-head .menu button:active,.row-menu button:active{background:var(--vaiwl-row-current)}
  .working-set-saved>.row{min-width:0}
  .working-set-saved .square{flex-shrink:0}
  .menu-title{color:var(--muted,#646464);font-size:13px;line-height:1.5;max-height:94px;overflow:auto;overflow-wrap:anywhere;padding:7px 11px;white-space:normal}
  .menu button:focus-visible{outline-offset:-2px;background:var(--vaiwl-row-hover,#f4f4f4)}
  :is(.card,.children,.free-list) :is(.old,.more){display:flex;width:max-content;max-width:100%;height:auto;min-height:34px;margin:0;align-items:center;justify-content:flex-start;gap:5px;padding:0 10px;letter-spacing:0;font-variant-numeric:tabular-nums;font-size:calc(13px * var(--vaiwl-font-scale,1));font-weight:400;color:var(--muted,#646464)}
  :is(.card,.children) .old{position:relative;flex-direction:row-reverse;margin-top:2px}
  :is(.card,.children) .old svg{width:15px;height:15px;stroke-width:1.75;transition:none;flex:none}
  :is(.card,.children) .old[aria-expanded=true]{color:var(--ink,#151515)}
  :is(.card,.children) .old[aria-expanded=true] svg{transform:rotate(180deg)}
  :is(.card,.children) .old[data-contains-current]{color:var(--ink,#151515);font-weight:600}
  .old[data-contains-current]::after{content:"";width:5px;height:5px;border-radius:50%;background:currentColor;position:absolute;right:1px}
  .themes .group{padding:0}
  .themes .project-group-head{gap:1px;padding:0 3px 0 0;height:36px;border-radius:10px}
  .themes .project-group-head:is(:hover,:focus-within){background:var(--vaiwl-row-hover,#f4f4f4)}
  .themes .project-title{flex:1;height:100%;padding:0 0 0 10px;gap:10px;font-weight:400}
  .themes .project-group-head:has([aria-expanded=true]) .project-title{font-weight:550}
  .project-group-head>.theme-toggle,.project-group-head>.project-create{display:flex;flex:none;justify-content:center;align-items:center;height:28px;width:28px;min-height:0;padding:0;color:var(--muted,#646464);background:none;border-radius:50%}
  .project-group-head>:is(.theme-toggle,.project-create):is(:hover,:focus-visible){color:var(--ink,#151515);background:color-mix(in srgb,var(--ink,#151515) 8%,transparent)}
  .theme-toggle .theme-disclosure{margin:0}
  .theme-toggle .theme-disclosure svg{height:16px;width:16px;transform:rotate(-90deg)}
  .theme-toggle[aria-expanded=true] .theme-disclosure svg{transform:none}
  .themes .children{margin-left:27px;padding:0;border:0}
  .themes .children .row{font-size:calc(13.5px * var(--vaiwl-font-scale,1))}
  .free-inventory{margin-top:23px;border-top:1px solid var(--line,#e8e8e8);padding-top:18px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:20px}
  .workspace .free-list{margin:0;min-width:0;max-width:none}
  .workspace .free-list h2,.workspace .inventory-toggle{font-size:calc(14px * var(--vaiwl-font-scale,1));font-weight:500;min-height:32px;padding:0 10px;margin:0 0 6px}
  .workspace .free-list h2{display:flex;align-items:center}
  .workspace .free-list h2:has(.inventory-toggle){padding:0}
  .workspace .inventory-toggle{margin:0;color:var(--muted,#646464)}
  @media(hover:hover){
    .working-set-row:hover:not(:has(>.row[aria-current=page],>.working-set-add[aria-expanded=true]))::before,:is(.card,.themes,.inventory-rows) .row:hover:not([aria-current=page])::before{background:var(--vaiwl-row-hover,#f4f4f4)}
    .working-set-add:hover{background:color-mix(in srgb,var(--surface,#fff) 78%,transparent)}
    .card:has(.card-head:hover){border-color:color-mix(in srgb,var(--ink,#151515) 14%,var(--surface,#fff))}
  }
  @media(max-width:745px){.card{border-radius:17px}}
  @media(max-width:600px){
    .card h2{font-size:calc(15.5px * var(--vaiwl-font-scale,1))}
    .card .project-title{padding-inline:8px;gap:8px}
    .card .project-title .theme-glyph{width:20px;height:20px}
  }
  @media(max-width:520px){.card{padding:9px 9px 11px}}
  @media(max-width:240px){
    .working-set-saved{flex-wrap:wrap}
    .working-set-saved>.row{flex-basis:100%}
    .themes .children{margin-left:12px}
    .card .card-actions{opacity:1;pointer-events:auto}
  }
  @media(pointer:coarse){
    .card .card-actions,.project-group-head>.project-create,.working-set-row>.working-set-add{opacity:1;pointer-events:auto}
    .themes .project-group-head{height:42px}
    .project-group-head>.theme-toggle,.project-group-head>.project-create{width:36px;height:38px}
    :is(.card,.themes,.inventory-rows,.working-set-row) .row{min-height:max(42px,var(--card-row))}
    :is(.card,.children,.free-list) :is(.old,.more),.workspace .inventory-toggle{min-height:40px}
    .card .card-head>.square,.working-set-row>.working-set-add{width:36px;height:38px}
    .working-set-inline:not(:has(>.row[aria-current=page],>.working-set-add[aria-expanded=true])):not(:focus-within)>.working-set-add{position:absolute;right:0;pointer-events:none;opacity:0}
  }
  @media(prefers-reduced-motion:reduce){
    .row-menu,.card-head>.menu{animation:none}
    .card,button,.working-set-row::before,:is(.card,.themes,.inventory-rows) .row::before{transition:none}
  }
}
:host([data-vaiwl-design="workspace-2026"][data-vaiwl-compact="false"]){--card-row:45px}
@keyframes vaiwl-menu-enter{from{opacity:.1}to{opacity:1}}

`;

export const sidebarSettingsStyle = `:host([data-vaiwl-frame-role="sidebar"]) .sidebar-footer{flex-wrap:wrap;height:auto;min-height:40px;padding-block:5px}.sidebar-settings{margin-left:auto;min-width:32px}.sidebar-settings summary{list-style:none;cursor:pointer}.sidebar-settings summary::-webkit-details-marker{display:none}.sidebar-settings[open]{flex-basis:100%;border-top:1px solid var(--line,#e8e8e8);padding-top:4px}.sidebar-settings[open]>summary{float:right}`;
