// No row content, URL, authority fields or complete substitute list from a UI.
const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value)&&!['__proto__','constructor','prototype'].includes(value);
export function validWorkingSetEdit(value){
 if(!value||Object.getPrototypeOf(value)!==Object.prototype)return false;
 const keys=Reflect.ownKeys(value);
 if(keys.length!==2||!keys.includes('action'))return false;
 if(value.action!=='batch')return keys.includes('refId')&&['add','remove','move-up','move-top','undo'].includes(value.action)&&id(value.refId);
 if(!keys.includes('changes')||!Array.isArray(value.changes)||value.changes.length===0||value.changes.length>400)return false;
 const seen=new Set();
 for(const row of value.changes){
  if(!row||Object.getPrototypeOf(row)!==Object.prototype||Reflect.ownKeys(row).length!==2||!Object.hasOwn(row,'id')||!Object.hasOwn(row,'add')||!id(row.id)||seen.has(row.id)||typeof row.add!=='boolean')return false;
  seen.add(row.id);
 }
 return true;
}
