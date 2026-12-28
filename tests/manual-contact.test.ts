import {describe,it,expect} from 'vitest';
import {manualRange,minimumRangeSize,splitPoint} from '../src/motion/manual-contact';
describe('manual contact range',()=>{
 it('always fits clip, including tiny and boundary clips',()=>{
   for(const duration of [.001,.01,.02,.1,.25,.3,1,4,100,1000])
     for(const length of [.02,.04,.25,.3,10,200])
       for(let i=-20;i<60;i++){
         const interval=manualRange(duration*i/20,length,duration)!;
         expect(interval.start).toBeGreaterThanOrEqual(0);
         expect(interval.end).toBeLessThanOrEqual(duration);
         expect(interval.end).toBeGreaterThan(interval.start);
         expect(interval.end-interval.start).toBeCloseTo(Math.min(length,duration),9);
       }
 });
 it('rejects invalid parameters',()=>{for(const args of [[NaN,.25,1],[0,0,1],[0,.25,-1],[0,Infinity,1],[0,.25,Infinity]])expect(manualRange(args[0],args[1],args[2])).toBeNull();});
});

describe('short imported intervals',()=>{
 it('keeps their existing length editable',()=>{
   expect(minimumRangeSize(0,.001)).toBe(.001);
   expect(minimumRangeSize(0,.3)).toBe(.02);
 });
 it('only splits when both pieces are at least .02s, allowing floating-point boundary noise',()=>{
   expect(splitPoint(1,1.039,1.02)).toBeNull();
   expect(splitPoint(1,1.04,0)).toBeCloseTo(1.02);
   expect(splitPoint(1,1.2,1.05)).toBe(1.05);
   expect(splitPoint(1,1.2,0)).toBeCloseTo(1.1);
 });
});
