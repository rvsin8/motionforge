import {FEET,RIG_KEYS,type Settings} from '../contracts';
import {validateIntervals} from '../motion/metrics';

const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
export function validateSettingsShape(input:unknown):asserts input is Settings {
  if(!input||typeof input!=='object')throw new Error('Project settings are missing.');
  const s=input as any;
  if(!s.mapping||RIG_KEYS.some(k=>s.mapping[k]!==null&&(!Number.isInteger(s.mapping[k])||s.mapping[k]<0||s.mapping[k]>2000)))throw new Error('Project joint mappings are invalid.');
  const c=s.calibration;
  if(!c||!finite(c.metersPerUnit)||c.metersPerUnit<=0||c.metersPerUnit>10000||!finite(c.floorM)||!c.sole||FEET.some(f=>!Array.isArray(c.sole[f])||c.sole[f].length!==3||!c.sole[f].every(finite)))throw new Error('Project floor/scale/sole calibration is invalid.');
  const t=s.thresholds;
  if(!t||t.sampleHz!==60||['contactHeightL','contactVerticalSpeedL','minContactS','slideSpeedL','minSlideS','angularAcceleration'].some(k=>!finite(t[k])||t[k]<=0)||!finite(t.mergeGapS)||t.mergeGapS<0)throw new Error('Project analysis parameters are invalid.');
  if(!Number.isInteger(s.clipIndex)||s.clipIndex<0||s.clipIndex>1000||typeof s.calibrated!=='boolean'||!finite(s.blendS)||s.blendS<0||s.blendS>.25)throw new Error('Project clip or correction settings are invalid.');
  if(!Array.isArray(s.intervals)||s.intervals.length>200||s.intervals.some((iv:any)=>!iv||typeof iv.id!=='string'||iv.id.length>100||typeof iv.approved!=='boolean'||!['manual','proposed'].includes(iv.origin)))throw new Error('Project contacts are invalid (maximum 200 intervals).');
  validateIntervals(s.intervals,30);
  if(!s.referenceAlignment||!finite(s.referenceAlignment.offsetS)||Math.abs(s.referenceAlignment.offsetS)>30||!finite(s.referenceAlignment.ratio)||s.referenceAlignment.ratio<.1||s.referenceAlignment.ratio>4)throw new Error('Reference alignment is invalid.');
}
