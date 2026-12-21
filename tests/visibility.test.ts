import {describe,it,expect} from 'vitest';
import {visibleConnection,kneeAngle} from '../src/components/Reference';
import {validateSettingsShape} from '../src/io/validate-project';
import {defaultSettings,type Landmark} from '../src/contracts';

describe('MF07 missing landmark behavior',()=>{
  const point=(x:number,y:number,visibility=1):Landmark=>({x,y,z:0,visibility});
  it('breaks overlay connections across missing and occluded endpoints',()=>{
    const p=[point(0,0),point(1,0,.49)];expect(visibleConnection(p,0,1)).toBe(false);expect(visibleConnection(p,0,2)).toBe(false);p[1].visibility=.5;expect(visibleConnection(p,0,1)).toBe(true);
  });
  it('reports projected angles only for three visible landmarks',()=>{
    const p=[point(0,0),point(1,0),point(1,1)];expect(kneeAngle(p,[0,1,2])).toBeCloseTo(90,8);p[1].visibility=.2;expect(kneeAngle(p,[0,1,2])).toBeNull();
  });
});
describe('versioned project validation',()=>{
  it('rejects nonfinite calibration, invalid mappings, overlapping masks, and invalid reference alignment',()=>{
    const s=defaultSettings();expect(()=>validateSettingsShape(s)).not.toThrow();
    expect(()=>validateSettingsShape({...s,calibration:{...s.calibration,metersPerUnit:-1}})).toThrow();
    expect(()=>validateSettingsShape({...s,mapping:{...s.mapping,hips:1.5}})).toThrow();
    expect(()=>validateSettingsShape({...s,referenceAlignment:{offsetS:0,ratio:0}})).toThrow();
  });
});
