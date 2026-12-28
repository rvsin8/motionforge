/** Clamp new contact intervals to the actual clip, retaining requested length where possible. */
export function manualRange(time:number, length:number, duration:number):{start:number;end:number}|null {
  if(!Number.isFinite(time)||!Number.isFinite(length)||!Number.isFinite(duration)||length<=0||duration<=0)return null;
  const span=Math.min(length,duration);
  const start=Math.max(0,Math.min(duration-span,time));
  return {start,end:Math.min(duration,start+span)};
}

/** A valid imported short interval must remain editable without expanding it. */
export function minimumRangeSize(start:number,end:number):number {
  return Math.min(.02,end-start);
}
export function splitPoint(start:number,end:number,time:number):number|null {
  const half=(end-start)/2;
  if(!Number.isFinite(start)||!Number.isFinite(end)||half<.02-1e-10)return null;
  const middle=start+half;
  return time>=start+.02 && time<=end-.02 ? time : middle;
}

/** Chronological ordering is stable even for equal bounds and different feet. */
export function orderedContacts<T extends {start:number;end:number;foot:string;id:string}>(intervals:T[]):T[] {
  return [...intervals].sort((a,b)=>a.start-b.start||a.end-b.end||a.foot.localeCompare(b.foot)||a.id.localeCompare(b.id));
}
export function adjacentContact<T extends {start:number;end:number;foot:string;id:string}>(intervals:T[],selected:string|null,time:number,direction:-1|1):T|undefined {
  const sorted=orderedContacts(intervals),index=sorted.findIndex(iv=>iv.id===selected);
  if(index>=0)return sorted[index+direction];
  return direction===1?sorted.find(iv=>iv.start>=time):[...sorted].reverse().find(iv=>iv.start<=time);
}
