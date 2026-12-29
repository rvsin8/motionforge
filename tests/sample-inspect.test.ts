import {it,expect,beforeAll} from 'vitest';
import * as THREE from 'three';
import type {Analysis,MotionSamples} from '../src/contracts';
import {validateGLB,verifiedExport} from '../src/io/export';
import {readFileSync} from 'node:fs';
import {loadGLB,validateRig} from '../src/rig/asset';
import {sampleSettings} from '../src/rig/sample';
import {sampleMotion} from '../src/motion/sampler';
import {correctMotion} from '../src/motion/correction';
import {proposeContacts,summarize,diagnose} from '../src/motion/metrics';
// Texture decode is not under test: retain actual geometry/animation, stub ImageBitmap only.
// GPU rendering and textured export still require a real browser.
beforeAll(()=>{(globalThis as any).self=globalThis;(globalThis as any).createImageBitmap=async()=>({width:1,height:1,close(){}});(globalThis as any).ProgressEvent=class extends Event{};});
it('loads the modeled study, preserves its original walk, and repairs a measured synthetic slide',async()=>{
 const bytes=readFileSync('public/examples/contact-study.glb');const a=await loadGLB(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'CESIUM_CONTACT_STUDY.glb'),s=sampleSettings();expect(a.triangles).toBeGreaterThan(1000);expect(a.clips.map(x=>x.name)).toEqual(['Walking · original','Foot slide · synthetic 10 cm','Foot slide · synthetic 4 cm']);expect(s.calibrated).toBe(false);validateRig(a,s.mapping,s.calibration);
 const before=sampleMotion(a,a.clips[s.clipIndex],s);s.intervals=proposeContacts(before,s.calibration.floorM,s.thresholds);expect(s.intervals.length).toBeGreaterThan(0);expect(s.intervals.every(x=>!x.approved)).toBe(true);s.intervals.forEach(x=>x.approved=true);const c=correctMotion(a,a.clips[s.clipIndex],s,before);expect(c.evidence.refused).toEqual([]);expect(c.evidence.correctedIntervalIds.length).toBeGreaterThan(0);const after=sampleMotion(a,c.clip,s);expect(summarize(after,s.intervals,s.calibration.floorM,.05,before).meanSpeedMps).toBeLessThan(summarize(before,s.intervals,s.calibration.floorM,.05).meanSpeedMps*.2);
});

it('validates the sourced derivative with the official validator and retains stress refusals',async()=>{
 const b=readFileSync('public/examples/contact-study.glb'),bytes=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),validation=await validateGLB(bytes);expect(validation.issues.numErrors).toBe(0);const a=await loadGLB(bytes,'study.glb'),s=sampleSettings();s.clipIndex=1;const before=sampleMotion(a,a.clips[1],s);s.intervals=proposeContacts(before,s.calibration.floorM,s.thresholds).map(x=>({...x,approved:true}));const c=correctMotion(a,a.clips[1],s,before);expect(c.evidence.refused.some(x=>x.foot==='right'&&/reachable/.test(x.reason))).toBe(true);expect(c.evidence.correctedIntervalIds).toContain('left-auto-0');
});

// This is a numerical round trip of the actual sourced mesh and skeleton,
// stripped of its material textures only in memory. It is not a browser
// texture/render test, nor captured human gait ground truth.
it('round-trips the sourced modeled skinned rig and preserves the original animation channels',async()=>{
 class Reader {
   result:ArrayBuffer|string|null=null;
   onloadend:((event:unknown)=>void)|null=null;
   async readAsArrayBuffer(blob:Blob){this.result=await blob.arrayBuffer();this.onloadend?.({target:this});}
   async readAsDataURL(blob:Blob){this.result=`data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;this.onloadend?.({target:this});}
 }
 (globalThis as any).FileReader=Reader;
 const b=readFileSync('public/examples/contact-study.glb'),bytes=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
 const asset=await loadGLB(bytes,'untextured-modeled-study.glb'),settings=sampleSettings();
 asset.scene.traverse(node=>{
   const m=node as THREE.Mesh;
   if(m.isMesh)m.material=new THREE.MeshStandardMaterial({color:0x808080});
 });
 settings.clipIndex=2;settings.calibrated=true;
 const source=sampleMotion(asset,asset.clips[2],settings);
 settings.intervals=proposeContacts(source,settings.calibration.floorM,settings.thresholds).map(x=>({...x,approved:true}));
 const correction=correctMotion(asset,asset.clips[2],settings,source),repaired=sampleMotion(asset,correction.clip,settings);
 const make=(samples:MotionSamples,reference?:MotionSamples):Analysis=>({revision:1,samples,candidates:proposeContacts(samples,settings.calibration.floorM,settings.thresholds),metrics:summarize(samples,settings.intervals,settings.calibration.floorM,0,reference),interior:summarize(samples,settings.intervals,settings.calibration.floorM,settings.blendS,reference),findings:diagnose(samples,settings.intervals,settings.calibration.floorM,settings.thresholds),elapsedMs:0});
 const result=await verifiedExport(asset,settings,correction,make(source),make(repaired,source),1);
 expect(result.validation.issues.numErrors).toBe(0);
 expect(result.reloaded.boneCount).toBe(asset.boneCount);
 expect(result.reloaded.triangles).toBe(asset.triangles);
 expect(result.reloaded.clips[0].name).toBe('Walking · original');
 expect(result.report.export.maxMetricDelta).toBeLessThan(1e-4);
},20000);
