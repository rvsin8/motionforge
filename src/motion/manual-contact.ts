/** Clamp new contact intervals to the actual clip, retaining requested length where possible. */
export function manualRange(time:number, length:number, duration:number):{start:number;end:number}|null {
  if(!Number.isFinite(time)||!Number.isFinite(length)||!Number.isFinite(duration)||length<=0||duration<=0)return null;
  const span=Math.min(length,duration);
  const start=Math.max(0,Math.min(duration-span,time));
  return {start,end:Math.min(duration,start+span)};
}
