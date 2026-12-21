type Area='workbench'|'render'|'window'|'promise'|'storage';
type Code='conflict'|'quota'|'cancelled'|'type'|'unexpected'|'legacy';
export interface LocalError {area:Area;code:Code;message:string;}
const KEY='motionforge:diagnostics:v2',LEGACY_KEY='motionforge:diagnostics:v1';
const messages:Record<Code,string>={conflict:'A device-save conflict occurred.',quota:'Device storage is full or unavailable.',cancelled:'An operation was cancelled.',type:'A browser operation failed.',unexpected:'An unexpected error occurred.',legacy:'An earlier event was recorded; its details are omitted.'};
const areas:Area[]=['workbench','render','window','promise','storage'];
const safeArea=(value:unknown):Area=>typeof value==='string'&&areas.includes(value as Area)?value as Area:'workbench';
function safeCode(error:unknown):Code{
 let name='';try{if(error instanceof Error)name=error.name;}catch{/* Never copy untrusted error text. */}
 return name==='StorageConflictError'?'conflict':name==='QuotaExceededError'?'quota':name==='AbortError'?'cancelled':name==='TypeError'?'type':'unexpected';
}
function readRows(key:string,legacy=false):LocalError[]{
 try{
  const parsed=JSON.parse(sessionStorage.getItem(key)??'[]');if(!Array.isArray(parsed))return [];
  return parsed.slice(-50).filter(item=>item&&typeof item==='object').map(item=>{
   const candidate=legacy?'legacy':item.code;
   const code:Code=typeof candidate==='string'&&Object.hasOwn(messages,candidate)?candidate as Code:'legacy';
   return {area:safeArea(item.area),code,message:messages[code]};
  });
 }catch{return [];}
}
let recent:LocalError[]|null=null;
export function recordError(error:unknown,area='workbench'){
 const code=safeCode(error),row:LocalError={area:safeArea(area),code,message:messages[code]};
 recent=[...(recent??readRows(KEY)).slice(-49),row];
 try{sessionStorage.setItem(KEY,JSON.stringify(recent));}catch{/* Diagnostics never prevent recovery. */}
 if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('motionforge:error',{detail:row}));
}
export function localDiagnostics(){
 const errors=[...readRows(LEGACY_KEY,true),...(recent??readRows(KEY))].slice(-50);
 return {app:'motionforge',version:'0.3.0',scope:'Fixed local error categories only. Free-form messages, timestamps, source, video, pose and settings are omitted; no network transmission.',errors};
}
