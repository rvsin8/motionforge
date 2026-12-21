import type { BundleProject } from './export';
import type { PoseOutput } from '../contracts';
import {migrateProject,migratePose} from './project-schema';
export interface SavedProject {
  id:'current';source:ArrayBuffer;project:BundleProject;workState:string;savedAt:string;reference?:Blob;pose:PoseOutput|null;storageGeneration?:string;
}
const generationPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type StorageStamp={kind:'missing'|'legacy'|'invalid'}|{kind:'versioned';generation:string};
export function storageStamp(value:unknown):StorageStamp{
 if(value===undefined||value===null)return {kind:'missing'};
 if(typeof value!=='object'||(value as {id?:unknown}).id!=='current')return {kind:'invalid'};
 const generation=(value as {storageGeneration?:unknown}).storageGeneration;
 if(generation===undefined)return {kind:'legacy'};
 return typeof generation==='string'&&generationPattern.test(generation)?{kind:'versioned',generation}:{kind:'invalid'};
}
export function sameStorageStamp(a:StorageStamp,b:StorageStamp){return a.kind!=='invalid'&&a.kind===b.kind&&(a.kind!=='versioned'||b.kind==='versioned'&&a.generation===b.generation);}
export class StorageConflictError extends Error{constructor(){super('Another tab saved a newer project. Automatic saving is paused. Back up this session before reloading.');this.name='StorageConflictError';}}
export function migrateSavedProject(input:unknown):SavedProject{
 const data=input as SavedProject;
 if(!data||storageStamp(data).kind==='invalid'||!(data.source instanceof ArrayBuffer)||data.source.byteLength<20||data.source.byteLength>30*1024*1024||typeof data.workState!=='string'||data.workState.length>40||typeof data.savedAt!=='string'||!Number.isFinite(Date.parse(data.savedAt))||data.reference!==undefined&&(!(data.reference instanceof Blob)||data.reference.size>100*1024*1024))throw new Error('The saved project record is invalid. Import a project backup; the original stored record has not been deleted.');
 return {...data,project:migrateProject(data.project),pose:migratePose(data.pose)};
}
export function orderedWriter<T>(write:(data:T)=>Promise<void>){
 let tail=Promise.resolve();return(data:T)=>{const task=tail.then(()=>write(data));tail=task.catch(()=>{});return task;};
}
function openDB():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{if(!globalThis.indexedDB){reject(new Error('Local project storage is unavailable in this browser.'));return;}const req=indexedDB.open('motionforge-lab',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('projects'))req.result.createObjectStore('projects',{keyPath:'id'});};req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Close other Motionforge tabs to allow local storage to open.'));req.onsuccess=()=>resolve(req.result);});}
type SessionContent={project:string;source:ArrayBuffer;reference:Blob|undefined;pose:PoseOutput|null};
const contentOf=(data:SavedProject,original:SavedProject):SessionContent=>({project:JSON.stringify(data.project),source:data.source,reference:original.reference,pose:original.pose});
function sameContent(a:SessionContent|null,b:SessionContent){
 if(!a||a.project!==b.project||a.source.byteLength!==b.source.byteLength||a.reference!==b.reference||a.pose!==b.pose)return false;
 if(a.source===b.source)return true;
 const left=new Uint8Array(a.source),right=new Uint8Array(b.source);for(let i=0;i<left.length;i++)if(left[i]!==right[i])return false;return true;
}
let observed:StorageStamp|null=null,lastContent:SessionContent|null=null;
const write=orderedWriter(async({data,content}:{data:SavedProject;content:SessionContent})=>{
 if(!observed)throw new Error('Local project storage has not finished opening.');
 const db=await openDB();
 try{await new Promise<void>((resolve,reject)=>{
  const expected=observed!,generation=crypto.randomUUID(),tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects'),request=store.get('current');let conflict=false,wrote=false;
  request.onsuccess=()=>{
   if(!sameStorageStamp(expected,storageStamp(request.result))){conflict=true;tx.abort();return;}
   if(sameContent(lastContent,content)){store.put({...request.result,workState:data.workState,savedAt:data.savedAt});return;}
   store.put({...data,storageGeneration:generation});wrote=true;
  };
  tx.oncomplete=()=>{if(wrote)observed={kind:'versioned',generation};lastContent=content;resolve();};
  tx.onerror=()=>reject(tx.error??new Error('Local project saving failed.'));
  tx.onabort=()=>reject(conflict?new StorageConflictError():tx.error??new Error('Local project saving was interrupted.'));
 });}finally{db.close();}
});
export function saveProject(data:SavedProject){try{const validated=migrateSavedProject(data);return write({data:validated,content:contentOf(validated,data)});}catch(e){return Promise.reject(e);}}
export async function restoreProject():Promise<SavedProject|null>{const db=await openDB();try{return await new Promise((resolve,reject)=>{const req=db.transaction('projects','readonly').objectStore('projects').get('current');req.onsuccess=()=>{try{const data=req.result?migrateSavedProject(req.result):null;observed=storageStamp(req.result);lastContent=data?contentOf(data,data):null;resolve(data);}catch(e){reject(e);}};req.onerror=()=>reject(req.error);});}finally{db.close();}}
