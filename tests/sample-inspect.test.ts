import {it,expect,beforeAll} from 'vitest';
import {validateGLB} from '../src/io/export';
import {readFileSync} from 'node:fs';
import {loadGLB,validateRig} from '../src/rig/asset';
import {sampleSettings} from '../src/rig/sample';
import {sampleMotion} from '../src/motion/sampler';
import {correctMotion} from '../src/motion/correction';
import {proposeContacts,summarize} from '../src/motion/metrics';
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
