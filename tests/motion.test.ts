import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {zipSync,strToU8} from 'fflate';
import { mkdir, writeFile } from 'node:fs/promises';
import { DEFAULT_THRESHOLDS, defaultSettings, type Analysis, type MotionSamples, type Settings } from '../src/contracts';
import { createDemoAsset } from '../src/rig/demo';
import { cloneAsset, inspectGLB, loadGLB, suggestMapping, validateRig } from '../src/rig/asset';
import { sampleMotion, Evaluator } from '../src/motion/sampler';
import { correctMotion, blendWeight } from '../src/motion/correction';
import { diagnose, proposeContacts, summarize, validateIntervals } from '../src/motion/metrics';
import { solveTwoBone } from '../src/motion/ik';
import { retainCopyright, exportMapping, makeBundle, readBundle, sceneToGLB, validateGLB, verifiedExport, requireReloadedClips } from '../src/io/export';

// GLTFExporter uses browser FileReader only to assemble the GLB container.
class TestFileReader {
  result:ArrayBuffer|string|null=null;
  onloadend:((event:unknown)=>void)|null=null;
  async readAsArrayBuffer(blob:Blob){this.result=await blob.arrayBuffer();this.onloadend?.({target:this});}
  async readAsDataURL(blob:Blob){this.result=`data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;this.onloadend?.({target:this});}
}
beforeAll(()=>{(globalThis as any).FileReader=TestFileReader;if(!globalThis.ProgressEvent)(globalThis as any).ProgressEvent=class extends Event{constructor(type:string,public data?:unknown){super(type);}};});
function fixture(index=1){const asset=createDemoAsset(),settings=defaultSettings();settings.mapping=suggestMapping(asset);settings.clipIndex=index;settings.calibrated=true;settings.intervals=['left','right'].map(foot=>({id:`${foot}-contact`,foot:foot as 'left'|'right',start:0,end:1,origin:'manual',approved:true}));return {asset,settings,clip:asset.clips[index]};}
function analysis(samples:MotionSamples,settings:Settings):Analysis{return {revision:1,samples,candidates:proposeContacts(samples,settings.calibration.floorM,settings.thresholds),metrics:summarize(samples,settings.intervals,settings.calibration.floorM),interior:summarize(samples,settings.intervals,settings.calibration.floorM,settings.blendS),findings:diagnose(samples,settings.intervals,settings.calibration.floorM,settings.thresholds),elapsedMs:0};}

describe('MF02 metric contract',()=>{
  it('measures 10 cm over 1 second exactly on the fixed approved mask',()=>{
    const base=fixture(),template=sampleMotion(base.asset,base.clip,base.settings);
    const samples={...template,times:Float64Array.from([0,.5,1]),soles:{left:Float64Array.from([0,0,0,.05,0,0,.1,0,0]),right:Float64Array.from([0,0,0,0,0,0,0,0,0])}};
    const m=summarize(samples,[base.settings.intervals[0]],0);
    expect(m.totalTravelM).toBeCloseTo(.1,10);expect(m.meanSpeedMps).toBeCloseTo(.1,10);
  });
  it('does not use horizontal velocity to hide sliding contact',()=>{
    const {asset,clip,settings}=fixture();const samples=sampleMotion(asset,clip,settings);
    const candidates=proposeContacts(samples,0,DEFAULT_THRESHOLDS);expect(candidates).toHaveLength(2);expect(candidates[0].end-candidates[0].start).toBe(1);
    expect(diagnose(samples,settings.intervals,0,settings.thresholds).filter(f=>f.kind==='sliding')).toHaveLength(2);
  });
  it('never scores excluded contacts, even after correction',()=>{
    const {asset,clip,settings}=fixture();settings.intervals[0].approved=false;
    const s=sampleMotion(asset,clip,settings),c=correctMotion(asset,clip,settings,s);
    expect(c.evidence.correctedIntervalIds).toEqual(['right-contact']);expect(summarize(s,settings.intervals,0).intervals.map(m=>m.foot)).toEqual(['right']);
  });
  it('rejects overlapping approved intervals and invalid time ranges',()=>{
    const {settings}=fixture();expect(()=>validateIntervals([...settings.intervals,{...settings.intervals[0],id:'overlap',start:.2}],1)).toThrow(/overlap/);
    expect(()=>validateIntervals([{...settings.intervals[0],end:2}],1)).toThrow(/range/);
  });
});
describe('MF01 world coordinates and MF05 rig validation',()=>{
  it('preserves root motion in the measured world frame',()=>{
    const {asset,clip,settings}=fixture();const samples=sampleMotion(asset,clip,settings);
    expect(samples.soles.left[180]-samples.soles.left[0]).toBeCloseTo(.1,6);
  });
  it('converts asset units to meters and transforms local sole offsets',()=>{
    const {asset,clip,settings}=fixture();settings.calibration.metersPerUnit=2;
    const s=sampleMotion(asset,clip,settings);expect(s.soles.left[180]-s.soles.left[0]).toBeCloseTo(.2,6);expect(s.soles.left[1]).toBeCloseTo(0,6);
    settings.calibration.sole.left[1]=-.09;expect(sampleMotion(asset,clip,settings).soles.left[1]).toBeCloseTo(-.02,6);
  });
  it('refuses invalid ancestry, duplicate mappings, nonuniform and negative scale',()=>{
    const {asset,settings}=fixture();settings.mapping.left_knee=settings.mapping.right_knee;expect(()=>validateRig(asset,settings.mapping,settings.calibration)).toThrow();
    settings.mapping=suggestMapping(asset);asset.nodes.get(settings.mapping.left_hip!)!.scale.set(1,2,1);asset.pose=cloneAsset(asset).pose;
    // Capture the intentionally invalid source pose.
    asset.pose.get(settings.mapping.left_hip!)!.s.set(1,2,1);expect(()=>validateRig(asset,settings.mapping,settings.calibration)).toThrow(/uniform/);
    asset.pose.get(settings.mapping.left_hip!)!.s.set(-1,-1,-1);expect(()=>validateRig(asset,settings.mapping,settings.calibration)).toThrow(/positive/);
  });
  it('seeks endpoints and seeks backward without holding the last pose',()=>{
    const {asset,clip}=fixture(),e=new Evaluator(asset,clip,1);
    e.at(1);const a=e.asset.nodes.get(suggestMapping(asset).hips!)!.position.x;e.at(.5);const b=e.asset.nodes.get(suggestMapping(asset).hips!)!.position.x;
    expect(a).toBeCloseTo(.1,6);expect(b).toBeCloseTo(.05,6);e.dispose();
  });
  it('switches a viewer evaluator between original and corrected clips without stale bindings',()=>{
    const {asset,clip,settings}=fixture(),samples=sampleMotion(asset,clip,settings),corrected=correctMotion(asset,clip,settings,samples).clip;
    const reused=new Evaluator(asset,clip,1);
    for(const next of [corrected,clip,corrected,clip]){
      reused.setClip(next);const fresh=new Evaluator(asset,next,1);
      for(const time of [0,.17,.5,.83,1]){
        const a=reused.at(time),b=fresh.at(time);
        for(const key of ['hips','left_hip','left_knee','left_ankle','right_hip','right_knee','right_ankle'] as const){const index=settings.mapping[key]!;expect(a.get(index)!.position.toArray()).toEqual(b.get(index)!.position.toArray());expect(a.get(index)!.quaternion.toArray()).toEqual(b.get(index)!.quaternion.toArray());}
      }
      fresh.dispose();
    }
    reused.dispose();
  });
});
describe('MF03 contact review and MF04/MF05 correction',()=>{
  it('detects legitimate airborne motion without filling the flight as contact',()=>{
    const {asset,clip,settings}=fixture(4),s=sampleMotion(asset,clip,settings),c=proposeContacts(s,0,settings.thresholds);
    expect(c.some(x=>x.start<=.5&&x.end>=.5)).toBe(false);expect(c.length).toBeGreaterThan(0);
  });
  it('locks reachable interior soles within 5 mm, reduces sliding by ≥80%, preserves lengths and source tracks',()=>{
    const {asset,clip,settings}=fixture(),sourceValues=Array.from(clip.tracks[0].values),s=sampleMotion(asset,clip,settings),c=correctMotion(asset,clip,settings,s),after=sampleMotion(asset,c.clip,settings);
    const beforeM=summarize(s,settings.intervals,0,.05),afterM=summarize(after,settings.intervals,0,.05,s);
    expect(c.evidence.refused).toHaveLength(0);expect(c.evidence.correctedIntervalIds).toHaveLength(2);
    expect(afterM.meanSpeedMps/beforeM.meanSpeedMps).toBeLessThan(.2);expect(afterM.maxAnchorErrorM).toBeLessThan(.005);expect(after.boneLengthMaxRelativeError).toBeLessThan(.001);
    expect(Array.from(clip.tracks[0].values)).toEqual(sourceValues);expect(Array.from(c.clip.tracks[0].values)).toEqual(sourceValues);
    for(const track of c.clip.tracks.filter(t=>t.name.endsWith('.quaternion')))for(let i=0;i<track.values.length;i+=4)expect(Math.hypot(...Array.from(track.values.slice(i,i+4)))).toBeCloseTo(1,6);
  });
  it('measures a known 2 cm penetration and corrects the interior',()=>{
    const {asset,clip,settings}=fixture(2),s=sampleMotion(asset,clip,settings);expect(summarize(s,settings.intervals,0).maxPenetrationM).toBeCloseTo(.02,6);
    const c=correctMotion(asset,clip,settings,s),a=sampleMotion(asset,c.clip,settings);expect(summarize(a,settings.intervals,0,.05).maxPenetrationM).toBeLessThan(.00001);
  });
  it('refuses an unreachable interval in full and leaves the source motion intact',()=>{
    const {asset,clip,settings}=fixture(3),s=sampleMotion(asset,clip,settings),c=correctMotion(asset,clip,settings,s);
    expect(c.evidence.refused).toHaveLength(2);expect(c.evidence.refused[0].reason).toMatch(/reachable/);expect(c.evidence.correctedIntervalIds).toHaveLength(0);expect(c.clip.tracks).toHaveLength(clip.tracks.length);
  });
  it('refuses a degenerate knee plane and never clamps an impossible target',()=>{
    const p=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
    expect(solveTwoBone(p(0,0,0),p(0,1,0),p(0,2,0),p(0,3,0))).toHaveProperty('reason');
    expect(solveTwoBone(p(0,0,0),p(0,1,0),p(0,2,0),p(0,1.8,0))).toHaveProperty('reason');
  });
  it('blends correction at both boundaries and keeps an unblended interior',()=>{
    const iv=fixture().settings.intervals[0];expect(blendWeight(0,iv,.05)).toBe(0);expect(blendWeight(1,iv,.05)).toBe(0);expect(blendWeight(.025,iv,.05)).toBeCloseTo(.5);expect(blendWeight(.5,iv,.05)).toBe(1);
  });
});
describe('MF06 portable export and MF08 source reversibility',()=>{
  it('blocks stale before or after evidence before building a corrected GLB',async()=>{
    const {asset,settings,clip}=fixture(),samples=sampleMotion(asset,clip,settings);
    const before=analysis(samples,settings),correction=correctMotion(asset,clip,settings,samples);
    const after=analysis(sampleMotion(asset,correction.clip,settings),settings);
    await expect(verifiedExport(asset,settings,correction,{...before,revision:2},after,1)).rejects.toThrow(/different project revision/);
    await expect(verifiedExport(asset,settings,correction,before,{...after,revision:2},1)).rejects.toThrow(/different project revision/);
  });
  it('refuses a preview that exceeds the documented segment-length limit',async()=>{
    const {asset,settings,clip}=fixture(),samples=sampleMotion(asset,clip,settings);
    const before=analysis(samples,settings),correction=correctMotion(asset,clip,settings,samples);
    const after=analysis(sampleMotion(asset,correction.clip,settings),settings);
    after.samples.boneLengthMaxRelativeError=.002;
    await expect(verifiedExport(asset,settings,correction,before,after,1)).rejects.toThrow(/segment length/);
  });
  it('blocks an extra non-leg track and duplicate tracks even when old track values are intact',async()=>{
    const {asset,settings,clip}=fixture(),samples=sampleMotion(asset,clip,settings);
    const before=analysis(samples,settings),correction=correctMotion(asset,clip,settings,samples);
    const after=analysis(sampleMotion(asset,correction.clip,settings),settings);
    const extra=correction.clip.clone();
    const hips=asset.nodes.get(settings.mapping.hips!)!;
    extra.tracks.push(new THREE.VectorKeyframeTrack(hips.name+'.scale',[0,1],[1,1,1,2,2,2]));
    await expect(verifiedExport(asset,settings,{...correction,clip:extra},before,after,1)).rejects.toThrow(/unrelated animation channel/);
    const duplicate=correction.clip.clone();duplicate.tracks.push(duplicate.tracks[0].clone());
    await expect(verifiedExport(asset,settings,{...correction,clip:duplicate},before,after,1)).rejects.toThrow(/Duplicate animation channels/);
  });
  it('validates, reloads, retains all clips, remaps stable IDs, and reproduces corrected metrics',async()=>{
    const generated=createDemoAsset(),bytes=await sceneToGLB(generated),validation=await validateGLB(bytes);expect(validation.issues.numErrors).toBe(0);
    const asset=await loadGLB(bytes,'FORGE-01.glb'),settings=fixture().settings;settings.mapping=suggestMapping(asset);
    const clip=asset.clips[1],s=sampleMotion(asset,clip,settings),before=analysis(s,settings),correction=correctMotion(asset,clip,settings,s),a=sampleMotion(asset,correction.clip,settings),after=analysis(a,settings);
    after.metrics=summarize(a,settings.intervals,0,0,s);after.interior=summarize(a,settings.intervals,0,.05,s);
    const result=await verifiedExport(asset,settings,correction,before,after,1);
    expect(result.report.export.maxMetricDelta).toBeLessThan(1e-4);expect(result.reloaded.clips.length).toBe(5);expect(exportMapping(settings.mapping,result.reloaded).hips).not.toBeNull();
    for(const index of [0,2,3,4]){
      const unchanged=sampleMotion(asset,asset.clips[index],settings),exportedSettings={...settings,mapping:exportMapping(settings.mapping,result.reloaded)},retained=result.reloaded.clips.find(c=>c.name===asset.clips[index].name)!;
      const roundTrip=sampleMotion(result.reloaded,retained,exportedSettings);
      for(const foot of ['left','right'] as const)for(let i=0;i<unchanged.soles[foot].length;i++)expect(Math.abs(unchanged.soles[foot][i]-roundTrip.soles[foot][i])).toBeLessThan(1e-4);
    }
    expect(new Uint8Array(asset.bytes)).toEqual(new Uint8Array(bytes));
    await mkdir('evidence',{recursive:true});await mkdir('public/examples',{recursive:true});
    await writeFile('tests/fixtures/forge-01.glb',new Uint8Array(bytes));await writeFile('evidence/forge-01-corrected.glb',new Uint8Array(result.bytes));await writeFile('evidence/synthetic-report.json',JSON.stringify(result.report,null,2));
  },20000);
  it('reloads the selected clip by index even when another clip has the corrected name',async()=>{
    const generated=createDemoAsset(),bytes=await sceneToGLB(generated);
    const asset=await loadGLB(bytes,'collision.glb'),settings=fixture().settings;
    settings.mapping=suggestMapping(asset);
    const clip=asset.clips[1],s=sampleMotion(asset,clip,settings),before=analysis(s,settings),correction=correctMotion(asset,clip,settings,s),a=sampleMotion(asset,correction.clip,settings),after=analysis(a,settings);
    after.metrics=summarize(a,settings.intervals,0,0,s);after.interior=summarize(a,settings.intervals,0,.05,s);
    // glTF animation names are not identifiers: an unrelated clip can have the same name.
    asset.clips[0].name=correction.clip.name;
    const result=await verifiedExport(asset,settings,correction,before,after,1);
    expect(result.reloaded.clips[0].name).toBe(result.reloaded.clips[1].name);
    expect(result.report.export.maxMetricDelta).toBeLessThan(1e-4);
    const restored={...settings,mapping:exportMapping(settings.mapping,result.reloaded)};
    const unrelated=sampleMotion(asset,asset.clips[0],settings);
    const actual=sampleMotion(result.reloaded,result.reloaded.clips[0],restored);
    expect(Array.from(actual.soles.left)).toEqual(Array.from(unrelated.soles.left));
  },20000);
  it('blocks altered retained channels despite unchanged names, lengths and clip count',()=>{
    const {asset}=fixture();
    const expected=asset.clips,actual=expected.map(c=>c.clone());
    expect(()=>requireReloadedClips(expected,actual)).not.toThrow();
    actual[0].tracks[0].values[0]+=.05;
    expect(()=>requireReloadedClips(expected,actual)).toThrow(/animation channels/);
  });
  it('backs up and restores immutable source, calibration, contact edits, and revision ancestry',async()=>{
    const {asset,settings}=fixture(),bytes=await sceneToGLB(asset);asset.bytes=bytes;
    const project={schemaVersion:'motionforge/0.1.0' as const,name:'Test',assetName:asset.name,assetHash:asset.hash,currentRevision:1,settings,revisions:[{id:1,parent:null,createdAt:'2026-11-08T00:00:00Z',label:'Import',settings}]};
    const bundle=makeBundle(asset,project,null,null,null),restored=readBundle(bundle);expect(restored.project.settings).toEqual(settings);expect(new Uint8Array(restored.source)).toEqual(new Uint8Array(bytes));
  });
  it('refuses duplicate backup filenames rather than silently choosing one',()=>{
    // Use two equal-length filenames, then rename the second in both ZIP headers.
    const data=zipSync({'source.glb':new Uint8Array([1]),'second.glb':new Uint8Array([2]),'project.json':strToU8('{}')},{level:0});
    const from=strToU8('second.glb'),to=strToU8('source.glb');let replaced=0;
    for(let i=0;i<=data.length-from.length;i++)if(from.every((v,j)=>data[i+j]===v)){data.set(to,i);replaced++;i+=from.length-1;}
    expect(replaced).toBe(2);
    expect(()=>readBundle(data)).toThrow(/duplicate backup files/);
  });
  it('rejects unsupported GLB containers before loading resources',()=>{expect(()=>inspectGLB(new ArrayBuffer(16))).toThrow(/short/);});
});

it('retains source copyright through corrected GLB re-export without changing binary validity',async()=>{
 const generated=createDemoAsset(),initial=await sceneToGLB(generated),credit='Example artist — CC BY 4.0; source and modification credits retained.';
 const source=await loadGLB(retainCopyright(initial,credit),'credited.glb'),output=await sceneToGLB(source);
 expect(inspectGLB(output).json.asset.copyright).toBe(credit);expect((await validateGLB(output)).issues.numErrors).toBe(0);
});
