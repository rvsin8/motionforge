import {beforeAll,expect,it} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {ContactComparison} from '../src/components/ContactComparison';
import type {Analysis} from '../src/contracts';
import {correctMotion} from '../src/motion/correction';
import {proposeContacts,summarize} from '../src/motion/metrics';
import {sampleMotion} from '../src/motion/sampler';
import {loadGLB} from '../src/rig/asset';
import {sampleSettings} from '../src/rig/sample';

beforeAll(()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1,close(){}}),ProgressEvent:class extends Event{}});
});

async function study(stress=false){
  const blob=readFileSync('public/examples/contact-study.glb');
  const buffer=Uint8Array.from(blob).buffer;
  const asset=await loadGLB(buffer,'study.glb'),settings=sampleSettings();
  const clip=asset.clips[stress?1:settings.clipIndex];
  const source=sampleMotion(asset,clip,settings),floor=settings.calibration.floorM;
  const intervals=proposeContacts(source,floor,settings.thresholds).map(iv=>({...iv,approved:true}));
  if(stress)intervals.reverse(); // Start the review on the refused right contact.
  const correction=correctMotion(asset,clip,{...settings,intervals},source);
  const review=(samples:typeof source):Analysis=>({
    revision:1,samples,metrics:summarize(samples,intervals,floor,0,source),
    interior:summarize(samples,intervals,floor,settings.blendS,source),
    candidates:[],findings:[],elapsedMs:0
  });
  const before=review(source),after=review(sampleMotion(asset,correction.clip,settings));
  const render=(b:Analysis=before,a:Analysis|null=after)=>renderToStaticMarkup(createElement(ContactComparison,{before:b,after:a,evidence:correction.evidence,seek:()=>{}}));
  return {before,after,render};
}

it('renders matched original and preview slide from the shipped synthetic study',async()=>{
  const {before,after,render}=await study();
  const original=before.interior.intervals[0].meanSpeedMps*100,
    preview=after.interior.intervals[0].meanSpeedMps*100;
  expect(preview).toBeLessThan(original);
  const printed=preview>0&&preview<.01?'&lt;0.01':preview.toFixed(2);
  expect(render()).toContain(`<td>${original.toFixed(2)}</td><td>${printed}</td>`);
  expect(render()).toContain('Correction applied to this contact in the preview.');
});

it('does not show preview numbers from another revision or call an absent interior zero',async()=>{
  const {before,after,render}=await study();
  expect(render(before,{...after,revision:2})).toContain('Preview a repair to populate the comparison.');
  const noInterior={...before,interior:{...before.interior,intervals:[]}};
  expect(render(noInterior)).toMatch(/Interior slide <small>cm\/s<\/small><\/th><td>—<\/td><td>—<\/td>/);
});

it('discloses a refused synthetic stress contact rather than calling it corrected',async()=>{
  const {render}=await study(true);
  expect(render()).toContain('Repair refused:');
});
