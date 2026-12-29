import {exactHostRecord} from './contract.mjs';

// Never import an SVG, path, URL, class or arbitrary CSS from a native page.
// The only outputs are a known glyph name and/or an opaque RGB value.
const names=new Map(Object.entries({
 folder:'folder','folder-open':'folder',atom:'atom',book:'book','book-open':'book',feather:'feather',
 briefcase:'briefcase',layers:'layers',globe:'globe',code:'code',keyboard:'keyboard',layout:'layout',pen:'pen'
}));
function rgb(value){
 if(typeof value!=='string'||value.length>40)return null;
 const text=value.toLowerCase().trim();
 if(/^#[a-f0-9]{6}$/.test(text))return text;
 if(/^#[a-f0-9]{3}$/.test(text))return '#'+[...text.slice(1)].map(x=>x+x).join('');
 const parts=text.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/)?.slice(1).map(Number);
 return parts&&parts.every(n=>n<256)?'#'+parts.map(n=>n.toString(16).padStart(2,'0')).join(''):null;
}
export function validProjectAppearance(value){
 return exactHostRecord(value,['icon','color'])&&(value.icon!==null||value.color!==null)&&
  (value.icon===null||names.get(value.icon)===value.icon&&typeof value.icon==='string')&&
  (value.color===null||typeof value.color==='string'&&/^#[a-f0-9]{6}$/.test(value.color));
}
// Called only with an already identified, visible project label/control.
// A second glyph can be a caret, action, status marker or custom control.
// Do not guess. Inherited theme colors are not user project colors either.
export function projectAppearance(control){
 try{
  const marks=control.querySelectorAll('svg');
  let glyph=marks.length===1?marks[0]:null;
  if(glyph?.closest('[hidden],[inert],button[disabled]')||glyph&&!glyph.getClientRects().length)glyph=null;
  const label=control.getAttribute('data-project-icon')??glyph?.getAttribute('data-project-icon')??
   glyph?.getAttribute('data-icon')??glyph?.getAttribute('data-lucide');
  const icon=names.get(label)??null;
  const color=rgb(control.getAttribute('data-project-color'))??rgb(glyph?.getAttribute('data-project-color'))??
   rgb(glyph?.style?.color)??rgb(glyph?.getAttribute('color'))??rgb(glyph?.style?.stroke)??rgb(glyph?.style?.fill);
  return icon||color?{projectAppearance:{icon,color}}:{};
 }catch{return {};}
}
