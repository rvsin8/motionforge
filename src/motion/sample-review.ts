/** Nearest recorded timestamp, not an interpolated or assumed 60Hz sample. */
export function nearestSample(times:Float64Array,time:number):number|null {
  if(!times.length||!Number.isFinite(time))return null;
  let lo=0,hi=times.length-1;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(times[mid]<time)lo=mid+1;else hi=mid;
  }
  return lo>0&&time-times[lo-1]<=times[lo]-time?lo-1:lo;
}
/** For paired table rows, require the same timestamp rather than the same array index. */
export function matchingSample(times:Float64Array,time:number,tolerance=1e-8):number|null {
  const index=nearestSample(times,time);
  return index!==null&&Math.abs(times[index]-time)<=tolerance?index:null;
}
