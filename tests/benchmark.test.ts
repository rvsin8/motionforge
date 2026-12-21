import {it,expect} from 'vitest';
import {cpus,platform,arch,totalmem} from 'node:os';
import {mkdir,writeFile} from 'node:fs/promises';
import {createDemoAsset} from '../src/rig/demo';
import {suggestMapping} from '../src/rig/asset';
import {defaultSettings} from '../src/contracts';
import {sampleMotion} from '../src/motion/sampler';
import {correctMotion} from '../src/motion/correction';
import {summarize} from '../src/motion/metrics';

it('records a six-case synthetic distribution and actual numerical timings',async()=>{
  const cases=[];
  for(const scale of [.01,.1,.5,1,2,10]){
    const asset=createDemoAsset(),s=defaultSettings();s.mapping=suggestMapping(asset);s.calibrated=true;s.calibration.metersPerUnit=scale;s.calibration.floorM=0;
    s.intervals=['left','right'].map(foot=>({id:foot,foot:foot as 'left'|'right',start:0,end:1,origin:'manual',approved:true}));
    const start=performance.now(),original=sampleMotion(asset,asset.clips[1],s),c=correctMotion(asset,asset.clips[1],s,original),after=sampleMotion(asset,c.clip,s),elapsedMs=performance.now()-start;
    const a=summarize(original,s.intervals,0,s.blendS),b=summarize(after,s.intervals,0,s.blendS,original);
    expect(c.evidence.refused).toHaveLength(0);expect(b.meanSpeedMps/a.meanSpeedMps).toBeLessThan(.2);
    cases.push({metersPerUnit:scale,elapsedMs,beforeInteriorMps:a.meanSpeedMps,afterInteriorMps:b.meanSpeedMps,reductionPercent:(1-b.meanSpeedMps/a.meanSpeedMps)*100,interiorMaxAnchorErrorM:b.maxAnchorErrorM,fullMaxPenetrationM:summarize(after,s.intervals,0).maxPenetrationM,refusals:c.evidence.refused});
  }
  const asset=createDemoAsset(),s=defaultSettings();s.mapping=suggestMapping(asset);
  const timings=[];for(let i=0;i<20;i++){const start=performance.now();sampleMotion(asset,asset.clips[1],s);timings.push(performance.now()-start);}
  const sorted=[...timings].sort((a,b)=>a-b);
  await mkdir('evidence',{recursive:true});await writeFile('evidence/numerical-benchmark.json',JSON.stringify({recordedAt:new Date().toISOString(),runtime:process.version,environment:{platform:platform(),arch:arch(),cpu:cpus()[0]?.model,logicalCpus:cpus().length,hostMemoryBytes:totalmem()},fixture:'Original procedural 19-bone humanoid, 1-second slide, 61 samples',cases,analysis:{iterations:20,p50Ms:sorted[9],p95Ms:sorted[18],maxMs:sorted[19],timingsMs:timings},endOfRunMemoryBytes:process.memoryUsage(),browserGraphics:'Not measured by this Node benchmark',interpretation:'Scale robustness on the same synthetic rig is not an independent production-asset study. End-of-run process memory is not peak browser memory.'},null,2));
});
