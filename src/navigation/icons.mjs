/** Approved monochrome vocabulary. Human choices always take precedence. */
export const iconPaths={collection:'M4 7l8-4 8 4-8 4zM4 11l8 4 8-4M4 15l8 4 8-4',research:'M9 3h6M10 3v6l-6 10a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2L14 9V3M8 14h8',briefcase:'M3 7h18v13H3zM8 7V4h8v3M3 12c5 3 13 3 18 0M10 13h4v3h-4z',keyboard:'M3 6h18v13H3zM6 10h1M10 10h1M14 10h1M18 10h.1M6 14h1M10 14h8',book:'M4 4h6l2 2 2-2h6v15h-6l-2 2-2-2H4zM12 6v15',pen:'M5 16 16 5l3 3L8 19H5zM14 7l3 3M4 22h16',globe:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18',code:'M8 6 2 12l6 6M16 6l6 6-6 6M14 3l-4 18',layout:'M3 4h18v16H3zM3 9h18M9 9v11'};
export const iconNames={collection:'集合',research:'研究',briefcase:'工作',keyboard:'输入',book:'阅读',pen:'写作',globe:'探索',code:'开发',layout:'界面'};
export function defaultIcon(name){return /论文|研究|数值|科研/.test(name)?'research':/秋招|面试|岗位|工作|协作/.test(name)?'briefcase':/输入法/.test(name)?'keyboard':/阅读|书|课程/.test(name)?'book':/写作|创作/.test(name)?'pen':/旅行|英语/.test(name)?'globe':/界面|网站|作品|设计/.test(name)?'layout':/算法|编程/.test(name)?'code':'collection';}
export function svgIcon(kind){return '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+iconPaths[kind]+'"/></svg>';}

/** The approved v2.7 reading-to-workspace control, shared by both transports. */
export const workspaceReturnIcon='<svg aria-hidden="true" focusable="false" style="pointer-events:none" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/></svg>';

// Only vetted path data can enter the SVG. Native labels and project names
// are text, never markup. A missing glyph stays a neutral folder.
const projectShapes={
  folder:'<path d="M3 7.2a3 3 0 0 1 3-3h3.4l2.9 3H18a3 3 0 0 1 3 3v6.6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3ZM3 9.5h17"/>',
  book:'<path d="M12 6c-2.4-2-5.8-2.2-8.1-1.8a1.4 1.4 0 0 0-1.1 1.4v11.7a.9.9 0 0 0 1.1.9c2.5-.4 5.5-.1 8.1 1.7 2.6-1.8 5.6-2.1 8.1-1.7a.9.9 0 0 0 1.1-.9V5.6a1.4 1.4 0 0 0-1.1-1.4C17.8 3.8 14.4 4 12 6Zm0 0v13.6"/>',
  feather:'<path d="M4 20 15.6 8.4M7.3 16.7l.1-5a4 4 0 0 1 1.2-2.9l4-4a4.4 4.4 0 0 1 6.3 6.2l-2 2H14m1.3 1.7-1 .9a3.6 3.6 0 0 1-2.6 1.1H7.3Z"/>',
  case:'<path d="M8.4 7V5.6A2.1 2.1 0 0 1 10.5 3.5h3a2.1 2.1 0 0 1 2.1 2.1V7M6 7h12a3.2 3.2 0 0 1 3.2 3.2v6.7A3.1 3.1 0 0 1 18 20H6a3.1 3.1 0 0 1-3.2-3.1v-6.7A3.2 3.2 0 0 1 6 7ZM3 11c5.3 3.7 12.7 3.7 18 0m-9 1.5v2.2"/>',
  layers:'<path d="m3 8 8-4a2.2 2.2 0 0 1 2 0l8 4-8 4a2.2 2.2 0 0 1-2 0L3 8Zm0 4.2 8 4a2.2 2.2 0 0 0 2 0l8-4M3 16.4l8 4a2.2 2.2 0 0 0 2 0l8-4"/>',
  atom:'<ellipse cx="12" cy="12" rx="4.1" ry="10.75" transform="rotate(43 12 12)"/><ellipse cx="12" cy="12" rx="4.1" ry="10.75" transform="rotate(-43 12 12)"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  globe:'<circle cx="12" cy="12" r="9.1"/><ellipse cx="12" cy="12" rx="4.2" ry="9.1"/><path d="M3 12h18"/>',
  plus:'<path d="M4.5 12h15M12 4.5v15"/>',
  down:'<path d="m5.8 9 6.2 6.2L18.2 9"/>',
  more:'<g fill="currentColor" stroke="none"><circle cx="4.5" cy="12" r="1.55"/><circle cx="12" cy="12" r="1.55"/><circle cx="19.5" cy="12" r="1.55"/></g>',
};
export function projectIcon(kind){
  const aliases={pen:'feather',briefcase:'case',collection:'layers',research:'atom'};
  const key=Object.hasOwn(aliases,kind)?aliases[kind]:kind;
  const shape=Object.hasOwn(projectShapes,key)?projectShapes[key]:null;
  if(!shape&&Object.hasOwn(iconPaths,key))return svgIcon(key);
  return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">'+(shape??projectShapes.folder)+'</svg>';
}
