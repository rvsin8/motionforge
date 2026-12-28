import { describe, expect, it } from 'vitest';
import type { IntervalMetric, MetricSummary } from '../src/contracts';
import { compareExportMetrics, requireFixedBoneLengths } from '../src/io/export-evidence';

function metrics(): MetricSummary {
  const row: IntervalMetric = { intervalId:'left-1', foot:'left', start:0, end:1, sampleCount:61, sampledDuration:1, travelM:.1, meanSpeedMps:.1, speedPerLegLength:.1, rmsM:.04, maxAnchorErrorM:.05, maxPenetrationM:0 };
  return { intervals:[row, {...row,intervalId:'right-1',foot:'right'}], totalTravelM:.2, totalContactS:2, meanSpeedMps:.1, maxPenetrationM:0, maxAnchorErrorM:.05 };
}

describe('Export metric evidence',()=>{
  it('accepts an unchanged mask in either row order and reports the actual maximum delta',()=>{
    const expected=metrics(),actual=metrics();
    actual.intervals.reverse();
    actual.intervals[0].rmsM+=.00001;
    expect(compareExportMetrics(actual,expected)).toBeCloseTo(.00001,10);
  });
  it.each(['missing','extra','duplicate','foot','window','sample-count','nan','infinity','summary','normalized','duration'])('refuses mismatched %s evidence',kind=>{
    const expected=metrics(),actual=metrics();
    switch(kind){
      case 'missing': actual.intervals.pop();break;
      case 'extra': actual.intervals.push({...actual.intervals[0],intervalId:'extra'});break;
      case 'duplicate': actual.intervals[1].intervalId=actual.intervals[0].intervalId;break;
      case 'foot': actual.intervals[0].foot='right';break;
      case 'window': actual.intervals[0].end=.9;break;
      case 'sample-count': actual.intervals[0].sampleCount--;break;
      case 'nan': actual.intervals[0].travelM=NaN;break;
      case 'infinity': expected.totalTravelM=Infinity;break;
      case 'summary': actual.maxAnchorErrorM+=.01;break;
      case 'normalized': actual.intervals[0].speedPerLegLength+=.01;break;
      case 'duration': actual.totalContactS-=.1;break;
    }
    expect(()=>compareExportMetrics(actual,expected)).toThrow(/contact mask|non-finite|metrics differ/);
  });
});

describe('Rotation-only export',()=>{
  it('accepts finite lengths within the declared threshold',()=>expect(()=>requireFixedBoneLengths(0,.0002,.001)).not.toThrow());
  it.each([.001001,NaN,Infinity,-.01])('refuses invalid segment-length error %s',error=>expect(()=>requireFixedBoneLengths(0,error)).toThrow(/segment length/));
});
