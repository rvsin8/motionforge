import {describe,it,expect,vi} from 'vitest';
import {defaultSettings,SCHEMA_VERSION} from '../src/contracts';
import {migrateProject,migratePose} from '../src/io/project-schema';
import {migrateSavedProject,orderedWriter,sameStorageStamp,storageStamp} from '../src/io/persistence';
import {fetchAsset,abortableDelay} from '../src/io/requests';
import {numberDraft} from '../src/components/field-value';
import {validateReferenceMetadata} from '../src/pose/reference-media';
const project=()=>{const settings=defaultSettings();return {schemaVersion:SCHEMA_VERSION,name:'Study',assetName:'actor.glb',assetHash:'a'.repeat(64),settings,currentRevision:1,revisions:[{id:1,parent:null,label:'Import',createdAt:'2026-11-08T00:00:00Z',settings}]};};
describe('existing data survives a validated migration',()=>{
 it('copies legacy alignment and keeps source, contacts and ancestry without mutating its input',()=>{const p=project();delete (p.settings as any).referenceAlignment;const raw={id:'current',source:new ArrayBuffer(20),project:p,workState:'repairing',savedAt:'2026-11-08T00:00:00Z',pose:null};const restored=migrateSavedProject(raw);expect(restored.project.settings.referenceAlignment).toEqual({offsetS:0,ratio:1});expect(p.settings.referenceAlignment).toBeUndefined();expect(restored.source).toBe(raw.source);expect(restored.project.revisions[0].label).toBe('Import');});
 it.each(['duplicate','parent','active','settings','hash','date','too-many'])('refuses corrupt %s snapshots without changing the original',kind=>{const p:any=project();if(kind==='duplicate')p.revisions.push({...p.revisions[0]});if(kind==='parent')p.revisions[0].parent=99;if(kind==='active')p.currentRevision=2;if(kind==='settings')p.revisions[0].settings.calibration.floorM=NaN;if(kind==='hash')p.assetHash='javascript:bad';if(kind==='date')p.revisions[0].createdAt='not-a-date';if(kind==='too-many')p.revisions=Array(501).fill(p.revisions[0]);const before=structuredClone(p);expect(()=>migrateProject(p)).toThrow();expect(p).toEqual(before);});
 it('rejects bad record boundaries and malformed pose frames',()=>{expect(()=>migrateSavedProject(null)).toThrow();expect(()=>migratePose({schemaVersion:SCHEMA_VERSION,modelHash:'a'.repeat(64),rateHz:15,durationS:6,frames:[{videoTimeMs:0,inferenceTimeMs:1,landmarks:[{x:0,y:0,z:0,visibility:NaN}]}]})).toThrow();});
 it('serializes slow saves and continues after a rejected write',async()=>{const calls:string[]=[];let release!:()=>void;const gate=new Promise<void>(r=>release=r);const write=orderedWriter(async(s:string)=>{calls.push(s+' start');if(s==='one')await gate;if(s==='bad')throw new Error('disk');calls.push(s+' done');});const a=write('one'),b=write('bad'),c=write('three');const bad=expect(b).rejects.toThrow('disk');await Promise.resolve();expect(calls).toEqual(['one start']);release();await a;await bad;await c;expect(calls).toEqual(['one start','one done','bad start','three start','three done']);});
 it('distinguishes absent, legacy, versioned and malformed storage generations',()=>{
  const a='ae4c290b-7a17-41fd-9a10-270991792acc',b='a3703551-28e4-41bb-abcd-63a2a2bc7645';
  const missing=storageStamp(undefined),legacy=storageStamp({id:'current'}),one=storageStamp({id:'current',storageGeneration:a}),two=storageStamp({id:'current',storageGeneration:b});
  expect(sameStorageStamp(missing,missing)).toBe(true);expect(sameStorageStamp(legacy,legacy)).toBe(true);expect(sameStorageStamp(one,one)).toBe(true);
  expect(sameStorageStamp(missing,legacy)).toBe(false);expect(sameStorageStamp(legacy,one)).toBe(false);expect(sameStorageStamp(one,two)).toBe(false);
  for(const value of [{}, {id:'current',storageGeneration:''},{id:'current',storageGeneration:'<script>'},{id:'current',storageGeneration:null}])expect(sameStorageStamp(storageStamp(value),storageStamp(value))).toBe(false);
 });
 it('accepts legacy saved records and refuses malformed generation metadata without changing input',()=>{
  const raw:any={id:'current',source:new ArrayBuffer(20),project:project(),workState:'ready',savedAt:'2026-11-08T00:00:00Z',pose:null};
  expect(migrateSavedProject(raw).storageGeneration).toBeUndefined();raw.storageGeneration='bad';const before=structuredClone(raw);expect(()=>migrateSavedProject(raw)).toThrow();expect(raw).toEqual(before);
 });
});
describe('request cancellation and bounded transient retries',()=>{
 it('retries transient failures but stops at three attempts',async()=>{const fetcher=vi.fn().mockResolvedValueOnce(new Response('retry',{status:503})).mockResolvedValueOnce(new Response('retry',{status:429})).mockResolvedValueOnce(new Response('ok'));const wait=vi.fn().mockResolvedValue(undefined);expect((await fetchAsset('/sample',undefined,fetcher,wait)).ok).toBe(true);expect(fetcher).toHaveBeenCalledTimes(3);expect(wait.mock.calls.map(c=>c[0])).toEqual([200,400]);});
 it('does not retry permanent failures or an already cancelled request',async()=>{const fetcher=vi.fn().mockResolvedValue(new Response('',{status:404}));expect((await fetchAsset('/sample',undefined,fetcher)).status).toBe(404);expect(fetcher).toHaveBeenCalledTimes(1);const controller=new AbortController();controller.abort();await expect(fetchAsset('/sample',controller.signal,fetcher)).rejects.toThrow();expect(fetcher).toHaveBeenCalledTimes(1);});
 it('rejects an aborted backoff immediately and exhausts network errors honestly',async()=>{const c=new AbortController(),delay=abortableDelay(10000,c.signal);c.abort();await expect(delay).rejects.toThrow();const fetcher=vi.fn().mockRejectedValue(new Error('offline'));await expect(fetchAsset('/sample',undefined,fetcher,async()=>{})).rejects.toThrow('offline');expect(fetcher).toHaveBeenCalledTimes(3);});
});
describe('numeric and reference boundaries',()=>{
 it.each(['',' ','Infinity','NaN','1e999','<script>','0,5','-1','2'])('rejects invalid bounded numeric input %j',v=>expect(numberDraft(v,0,1)).toBeNull());
 it.each(['0','0.5','1','1e-1'])('accepts finite in-range input %j',v=>expect(numberDraft(v,0,1)).toBe(Number(v)));
 it.each([[0,6,640,360],[101*1024*1024,6,640,360],[100,31,640,360],[100,NaN,640,360],[100,6,0,360]])('rejects unsupported reference metadata %j',(size,duration,w,h)=>expect(()=>validateReferenceMetadata(size,duration,w,h)).toThrow());
 it('accepts supported reference metadata',()=>expect(()=>validateReferenceMetadata(1024,6,640,360)).not.toThrow());
});
