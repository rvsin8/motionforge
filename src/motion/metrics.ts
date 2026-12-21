import { FEET, RIG_KEYS, type Foot, type MotionSamples, type Thresholds, type ContactInterval, type IntervalMetric, type MetricSummary, type Finding } from '../contracts';

export const median = (values: number[]) => {
  if (!values.length) return 0;
  const v = [...values].sort((a,b)=>a-b), n = v.length;
  return n % 2 ? v[(n-1)/2] : (v[n/2-1]+v[n/2])/2;
};
export function indicesIn(times: Float64Array, start: number, end: number): number[] {
  const ids: number[] = [];
  for(let i=0;i<times.length;i++) if(times[i]>=start-1e-8 && times[i]<=end+1e-8) ids.push(i);
  return ids;
}
export function anchorFor(samples: MotionSamples, interval: ContactInterval, floor: number): [number,number,number] {
  const ids = indicesIn(samples.times,interval.start,interval.end), p = samples.soles[interval.foot];
  return [median(ids.map(i=>p[i*3])),floor,median(ids.map(i=>p[i*3+2]))];
}
export function velocity(times: Float64Array, positions: Float64Array, axis?: number): Float64Array {
  const out = new Float64Array(times.length);
  for(let i=0;i<times.length;i++) {
    const a=Math.max(0,i-1),b=Math.min(times.length-1,i+1),dt=times[b]-times[a];
    const dx=positions[b*3]-positions[a*3], dy=positions[b*3+1]-positions[a*3+1], dz=positions[b*3+2]-positions[a*3+2];
    out[i]=dt>0?(axis===undefined?Math.hypot(dx,dz):(axis===0?dx:axis===1?dy:dz))/dt:0;
  }
  return out;
}
function runs(mask: boolean[], times: Float64Array, minS: number, gapS: number): [number,number][] {
  const r: [number,number][]=[];
  let start=-1;
  for(let i=0;i<=mask.length;i++) {
    if(mask[i] && start<0) start=i;
    if(!mask[i] && start>=0){r.push([start,i-1]);start=-1;}
  }
  const merged: [number,number][]=[];
  for(const run of r){
    const last=merged[merged.length-1];
    if(last && times[run[0]]-times[last[1]]<=gapS+1e-8) last[1]=run[1]; else merged.push([...run]);
  }
  return merged.filter(([a,b])=>times[b]-times[a]>=minS-1e-8);
}
export function proposeContacts(samples: MotionSamples,floor: number,cfg: Thresholds): ContactInterval[] {
  const result: ContactInterval[]=[];
  for(const foot of FEET) {
    const p=samples.soles[foot],L=samples.legLengths[foot],vy=velocity(samples.times,p,1);
    // Horizontal velocity is intentionally absent: it would conceal sliding contact.
    const mask=Array.from(samples.times,(_,i)=>p[i*3+1]-floor<=cfg.contactHeightL*L && Math.abs(vy[i])<=cfg.contactVerticalSpeedL*L);
    runs(mask,samples.times,cfg.minContactS,cfg.mergeGapS).forEach(([a,b],i)=>result.push({id:`${foot}-auto-${i}`,foot,start:samples.times[a],end:samples.times[b],origin:'proposed',approved:false}));
  }
  return result;
}
export function intervalMetric(samples: MotionSamples,interval: ContactInterval,floor: number,anchor?: [number,number,number]): IntervalMetric {
  const ids=indicesIn(samples.times,interval.start,interval.end), p=samples.soles[interval.foot];
  const center=anchor??anchorFor(samples,interval,floor);
  let travel=0, sq=0,penetration=0,maxAnchor=0;
  for(let j=0;j<ids.length;j++) {
    const i=ids[j],x=p[i*3],y=p[i*3+1],z=p[i*3+2];
    if(j>0) { const k=ids[j-1]; travel+=Math.hypot(x-p[k*3],z-p[k*3+2]); }
    sq+=(x-center[0])**2+(z-center[2])**2;
    penetration=Math.max(penetration,floor-y,0);
    maxAnchor=Math.max(maxAnchor,Math.hypot(x-center[0],y-center[1],z-center[2]));
  }
  const duration=ids.length>1?samples.times[ids[ids.length-1]]-samples.times[ids[0]]:0;
  const speed=duration>0?travel/duration:0;
  return {intervalId:interval.id,foot:interval.foot,start:interval.start,end:interval.end,sampledDuration:duration,sampleCount:ids.length,travelM:travel,meanSpeedMps:speed,speedPerLegLength:speed/samples.legLengths[interval.foot],rmsM:ids.length?Math.sqrt(sq/ids.length):0,maxPenetrationM:penetration,maxAnchorErrorM:maxAnchor};
}
export function summarize(samples: MotionSamples,intervals: ContactInterval[],floor:number,trim=0,anchorSource?:MotionSamples): MetricSummary {
  const metrics=intervals.filter(x=>x.approved && x.end-x.start>=trim*2+1e-8).map(iv=>intervalMetric(samples,{...iv,start:iv.start+trim,end:iv.end-trim},floor,anchorSource?anchorFor(anchorSource,iv,floor):undefined));
  const travel=metrics.reduce((s,x)=>s+x.travelM,0), duration=metrics.reduce((s,x)=>s+x.sampledDuration,0);
  return {intervals:metrics,totalTravelM:travel,totalContactS:duration,meanSpeedMps:duration?travel/duration:0,maxPenetrationM:Math.max(0,...metrics.map(x=>x.maxPenetrationM)),maxAnchorErrorM:Math.max(0,...metrics.map(x=>x.maxAnchorErrorM))};
}
export function diagnose(samples:MotionSamples,intervals:ContactInterval[],floor:number,cfg:Thresholds): Finding[] {
  const findings:Finding[]=[];
  for(const m of summarize(samples,intervals,floor).intervals) {
    if(m.speedPerLegLength>cfg.slideSpeedL && m.sampledDuration>=cfg.minSlideS) findings.push({id:`slide-${m.intervalId}`,foot:m.foot,kind:'sliding',start:m.start,end:m.end,value:m.meanSpeedMps,threshold:cfg.slideSpeedL*samples.legLengths[m.foot],unit:'m/s'});
    if(m.maxPenetrationM>.001) findings.push({id:`penetration-${m.intervalId}`,foot:m.foot,kind:'penetration',start:m.start,end:m.end,value:m.maxPenetrationM,threshold:.001,unit:'m'});
  }
  for(const key of RIG_KEYS.filter(x=>x!=='hips')) {
    const q=samples.jointQuaternions[key],ts=samples.times;
    let previous=0,active=false;
    for(let i=1;i<ts.length;i++){
      let dot=0;for(let k=0;k<4;k++)dot+=q[(i-1)*4+k]*q[i*4+k];
      const dt=ts[i]-ts[i-1],w=dt?2*Math.acos(Math.min(1,Math.abs(dot)))/dt:0;
      const accel=i>1?Math.abs(w-previous)/dt:0;previous=w;
      if(accel>cfg.angularAcceleration && !active) findings.push({id:`jerk-${key}-${i}`,foot:key.startsWith('left')?'left':'right',kind:'discontinuity',start:ts[i-1],end:ts[i],value:accel,threshold:cfg.angularAcceleration,unit:'rad/s²'});
      active=accel>cfg.angularAcceleration;
    }
  }
  return findings.sort((a,b)=>a.start-b.start);
}
export function validateIntervals(intervals:ContactInterval[],duration:number) {
  const seen=new Set<string>();
  for(const iv of intervals) {
    if(seen.has(iv.id)) throw new Error('Contact interval identifiers must be unique.'); seen.add(iv.id);
    if(!['left','right'].includes(iv.foot)||!Number.isFinite(iv.start)||!Number.isFinite(iv.end)||iv.start<0||iv.end>duration+1e-6||iv.end<=iv.start) throw new Error('Every contact must have a valid foot and a time range inside the clip.');
  }
  for(const foot of FEET) {
    const sorted=intervals.filter(x=>x.foot===foot && x.approved).sort((a,b)=>a.start-b.start);
    for(let i=1;i<sorted.length;i++) if(sorted[i].start<sorted[i-1].end-1e-8) throw new Error('Approved contacts on the same foot cannot overlap.');
  }
}
export function reduction(before:number,after:number):number { return before>1e-8?(1-after/before)*100:0; }
export const footLabel=(foot:Foot)=>foot==='left'?'Left':'Right';
