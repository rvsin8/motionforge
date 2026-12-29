import type { ValidationResult } from 'gltf-validator';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { SCHEMA_VERSION, RIG_KEYS, type Settings, type Analysis, type RigMapping, type Revision, type PoseOutput } from '../contracts';
import { cloneAsset, loadGLB, sha256, inspectGLB, type LoadedAsset } from '../rig/asset';
import type { Correction } from '../motion/correction';
import { sampleMotion } from '../motion/sampler';
import { summarize } from '../motion/metrics';
import {migrateProject,migratePose} from './project-schema';
import {compareExportMetrics, EXPORT_METRIC_TOLERANCE, requireFixedBoneLengths} from './export-evidence';

export async function prepareExportTools(){await Promise.all([import('three/addons/exporters/GLTFExporter.js'),import('gltf-validator')]);}

export async function sceneToGLB(asset:LoadedAsset,clips=asset.clips):Promise<ArrayBuffer> {
  const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');
  const copy=cloneAsset(asset);
  copy.scene.traverse(n=>{if(typeof n.userData.mfNodeIndex==='number')n.userData.mfOriginNodeIndex=n.userData.mfNodeIndex;});
  const exporter=new GLTFExporter();
  const result=await exporter.parseAsync(copy.scene,{binary:true,animations:clips,trs:true,onlyVisible:false,includeCustomExtensions:false});
  if(!(result instanceof ArrayBuffer))throw new Error('The exporter did not produce a binary GLB.');
  const copyright=asset.bytes.byteLength>=20?inspectGLB(asset.bytes).json.asset?.copyright:undefined;
  return typeof copyright==='string'?retainCopyright(result,copyright):result;
}
export function retainCopyright(bytes:ArrayBuffer,copyright:string):ArrayBuffer {
  const old=new DataView(bytes),length=old.getUint32(12,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)));json.asset.copyright=copyright;
  const content=new TextEncoder().encode(JSON.stringify(json)),padded=Math.ceil(content.length/4)*4,tail=new Uint8Array(bytes,20+length),out=new Uint8Array(20+padded+tail.length),header=new DataView(out.buffer);
  header.setUint32(0,0x46546c67,true);header.setUint32(4,2,true);header.setUint32(8,out.byteLength,true);header.setUint32(12,padded,true);header.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+padded);out.set(content,20);out.set(tail,20+padded);return out.buffer;
}
export async function validateGLB(bytes:ArrayBuffer):Promise<ValidationResult> {
  const {validateBytes}=await import('gltf-validator');
  const result=await validateBytes(new Uint8Array(bytes),{uri:'motionforge.glb',format:'glb',maxIssues:10000});
  if(result.issues.truncated)throw new Error('Validation exceeded the issue limit. Simplify this asset before exporting.');
  return result;
}
export function exportMapping(original:RigMapping,reloaded:LoadedAsset):RigMapping {
  const mapping={} as RigMapping;
  for(const key of RIG_KEYS){const found=Array.from(reloaded.nodes).filter(([,n])=>n.userData.mfOriginNodeIndex===original[key]);if(found.length!==1)throw new Error(`Export reload lost the stable identity for ${key}.`);mapping[key]=found[0][0];}
  return mapping;
}
/** Check both directions: preserving every old track is insufficient if an extra
 * unrelated channel could change the animation when the corrected clip is played. */
function requireUnchangedChannels(asset:LoadedAsset,settings:Settings,original:LoadedAsset['clips'][number],corrected:LoadedAsset['clips'][number]){
  const permitted=new Set(RIG_KEYS.filter(k=>k!=='hips').map(k=>asset.nodes.get(settings.mapping[k]!)?.name).filter((name):name is string=>!!name).map(name=>name+'.quaternion'));
  const index=(clip:typeof original)=>{
    const tracks=new Map(clip.tracks.map(track=>[track.name,track]));
    if(tracks.size!==clip.tracks.length)throw new Error('Duplicate animation channels cannot be verified.');
    return tracks;
  };
  const old=index(original),next=index(corrected);
  const refuse=()=>{throw new Error('An unrelated animation channel changed. Export was blocked.');};
  for(const [name,track] of old){
    if(permitted.has(name))continue;
    const same=next.get(name);
    if(!same||same.getInterpolation()!==track.getInterpolation()||same.times.length!==track.times.length||same.values.length!==track.values.length||!track.times.every((v,i)=>same.times[i]===v)||!track.values.every((v,i)=>same.values[i]===v))refuse();
  }
  for(const name of next.keys())if(!old.has(name)&&!permitted.has(name))refuse();
}
/** glTF animation names need not be unique. Verify ordered clips and the
 * serialized keyframes, not just membership of their display names. Float32
 * serialization can introduce tiny numeric differences, but channel identity,
 * interpolation, sample count and duration must survive the round trip. */
export function requireReloadedClips(expected:LoadedAsset['clips'],actual:LoadedAsset['clips']){
  const refuse=()=>{throw new Error('Export reload changed clip order, duration or animation channels.');};
  const close=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(a));
  if(expected.length!==actual.length)refuse();
  for(let i=0;i<expected.length;i++){
    const a=expected[i],b=actual[i];
    if(a.name!==b.name||!close(a.duration,b.duration)||a.tracks.length!==b.tracks.length)refuse();
    const tracks=new Map(b.tracks.map(t=>[t.name,t]));
    if(tracks.size!==b.tracks.length||new Set(a.tracks.map(t=>t.name)).size!==a.tracks.length)refuse();
    for(const x of a.tracks){
      const y=tracks.get(x.name);
      if(!y||x.ValueTypeName!==y.ValueTypeName||x.getInterpolation()!==y.getInterpolation()||
        x.times.length!==y.times.length||x.values.length!==y.values.length||
        !x.times.every((v,j)=>close(v,y.times[j]))||!x.values.every((v,j)=>close(v,y.values[j])))refuse();
    }
  }
}
export async function verifiedExport(asset:LoadedAsset,settings:Settings,correction:Correction,before:Analysis,after:Analysis,revision:number) {
  if(!Number.isSafeInteger(revision)||revision<1||before.revision!==revision||after.revision!==revision)throw new Error('The preview is from a different project revision. Run the repair again before exporting.');
  requireFixedBoneLengths(before.samples.boneLengthMaxRelativeError,after.samples.boneLengthMaxRelativeError);
  const original=asset.clips[settings.clipIndex];
  if(!original)throw new Error('The source clip no longer exists.');
  requireUnchangedChannels(asset,settings,original,correction.clip);
  const untouched=true;
  const clips=asset.clips.map((c,i)=>i===settings.clipIndex?correction.clip:c);
  const bytes=await sceneToGLB(asset,clips),validation=await validateGLB(bytes);
  if(validation.issues.numErrors>0)throw new Error(`Export blocked: the Khronos validator reported ${validation.issues.numErrors} error(s). ${validation.issues.messages.filter(m=>m.severity===0).slice(0,2).map(m=>m.message).join(' ')}`);
  const reloaded=await loadGLB(bytes,'Corrected export verification'),mapped=exportMapping(settings.mapping,reloaded),reloadSettings={...settings,mapping:mapped};
  requireReloadedClips(clips,reloaded.clips);
  const clip=reloaded.clips[settings.clipIndex];
  const samples=sampleMotion(reloaded,clip,reloadSettings);
  requireFixedBoneLengths(samples.boneLengthMaxRelativeError);
  const reloadFull=summarize(samples,settings.intervals,settings.calibration.floorM,0,before.samples);
  const reloadInterior=summarize(samples,settings.intervals,settings.calibration.floorM,settings.blendS,before.samples);
  const metricDelta=Math.max(compareExportMetrics(reloadFull,after.metrics),compareExportMetrics(reloadInterior,after.interior));
  const report={
    schemaVersion:SCHEMA_VERSION,generatedAt:new Date().toISOString(),sourceRevision:revision,
    asset:{name:asset.name,sourceSha256:asset.hash,sizeBytes:asset.bytes.byteLength,bones:asset.boneCount,triangles:asset.triangles},
    clip:{name:original.name,durationS:original.duration,index:settings.clipIndex},
    units:{world:'meters',upAxis:'+Y',animationTime:'seconds',videoTime:'milliseconds'},
    settings,approvedContactMask:settings.intervals.filter(x=>x.approved),
    before:{full:before.metrics,interior:before.interior},after:{full:after.metrics,interior:after.interior},
    diagnostics:{before:before.findings,after:after.findings},
    correction:{...correction.evidence,rootTracksUnchanged:untouched},
    export:{sha256:await sha256(bytes),sizeBytes:bytes.byteLength,clipCount:reloaded.clips.length,validator:validation,reloadedMetrics:reloadFull,reloadedInterior:reloadInterior,maxMetricDelta:metricDelta,remappedRig:mapped},
    acceptanceChecks:{validatorZeroErrors:validation.issues.numErrors===0,roundTripWithinTolerance:metricDelta<=EXPORT_METRIC_TOLERANCE,otherClipsRetained:true,unrelatedChannelsUnchanged:untouched,boneLengthWithinPointOnePercent:samples.boneLengthMaxRelativeError<=.001},
    interpretation:'Synthetic fixtures establish numerical correctness only. This report does not establish performance on arbitrary production characters or infer calibrated 3D motion from video.',
  };
  return {bytes,report,validation,reloaded};
}
export function downloadFile(name:string,data:ArrayBuffer|Uint8Array|string,type='application/octet-stream') {
  const blob=new Blob([data as BlobPart],{type}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
export interface BundleProject {
  schemaVersion:typeof SCHEMA_VERSION;name:string;assetName:string;assetHash:string;currentRevision:number;revisions:Revision[];settings:Settings;
  referenceType?:string;
}
export function makeBundle(asset:LoadedAsset,project:BundleProject,report:unknown,pose:PoseOutput|null,modelManifest:unknown,video?:Uint8Array,corrected?:ArrayBuffer) {
  const files:Record<string,Uint8Array>={'source.glb':new Uint8Array(asset.bytes),'project.json':strToU8(JSON.stringify(project,null,2)),'report.json':strToU8(JSON.stringify(report??{status:'not_exported'},null,2)),'model_manifest.json':strToU8(JSON.stringify(modelManifest??{status:'unavailable'},null,2))};
  const sourceCredit=asset.bytes.byteLength>=20?inspectGLB(asset.bytes).json.asset?.copyright:undefined;
  files['sample_credits.txt']=strToU8((typeof sourceCredit==='string'?`Source asset copyright: ${sourceCredit}\n`:'')+'Cesium Man sample (when used): © 2017 Cesium, CC BY 4.0. https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan ; https://creativecommons.org/licenses/by/4.0/ . Motionforge adds explicitly synthetic study clips; original mesh, texture and walk retained.\n'+'MOTIONFORGE example footage credits (applicable when included footage is an application sample):\nBeach walk / induced occlusion: Walking in the sands, sgu18ify, CC BY 3.0, https://commons.wikimedia.org/wiki/File:Walking_in_the_sands.webm ; https://creativecommons.org/licenses/by/3.0/ . Muted, resized 0–6 s excerpt. Occlusion variant adds a black lower-body mask at 1.8–3.2 s.\nPark walk: Fit walking, Msrmesa, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Fit_walking.webmhd.webm ; https://creativecommons.org/licenses/by-sa/3.0/ . Muted, resized 29–35 s excerpt. This derived clip retains CC BY-SA 3.0.\nImported personal footage retains its original rights.\nFORGE-01 character and numerical animations are original procedural assets.');
  if(pose)files['pose.json']=strToU8(JSON.stringify(pose));
  if(video)files['reference.video']=video;
  if(corrected)files['corrected.glb']=new Uint8Array(corrected);
  return zipSync(files,{level:4});
}
export function readBundle(bytes:Uint8Array):{source:ArrayBuffer;project:BundleProject;pose:PoseOutput|null;video?:Uint8Array} {
  if(bytes.byteLength>150*1024*1024)throw new Error('Project bundle exceeds 150 MB.');
  let total=0,oversize=false,duplicate=false;
  const seen=new Set<string>();
  const permitted=new Set(['source.glb','project.json','report.json','model_manifest.json','pose.json','reference.video','corrected.glb','sample_credits.txt']);
  let files:Record<string,Uint8Array>;
  try{files=unzipSync(bytes,{filter:entry=>{total+=entry.originalSize;if(total>250*1024*1024||entry.originalSize>110*1024*1024||entry.name==='project.json'&&entry.originalSize>10*1024*1024){oversize=true;return false;}if(!permitted.has(entry.name))return false;if(seen.has(entry.name)){duplicate=true;return false;}seen.add(entry.name);return true;}});}catch{throw new Error('This project ZIP could not be read. Choose a complete Motionforge backup; your current work is unchanged.');}
  if(duplicate)throw new Error('The project ZIP contains duplicate backup files. Choose an unambiguous backup.');
  if(oversize)throw new Error('The expanded project exceeds the safe bundle size limit.');
  if(!files['source.glb']||!files['project.json'])throw new Error('The bundle must contain source.glb and project.json.');
  if(files['source.glb'].byteLength>30*1024*1024)throw new Error('The bundled GLB exceeds 30 MB.');
  const project=migrateProject(JSON.parse(strFromU8(files['project.json'])));
  const pose=migratePose(files['pose.json']?JSON.parse(strFromU8(files['pose.json'])):null);
  return {source:files['source.glb'].buffer.slice(files['source.glb'].byteOffset,files['source.glb'].byteOffset+files['source.glb'].byteLength) as ArrayBuffer,project,pose,video:files['reference.video']};
}
