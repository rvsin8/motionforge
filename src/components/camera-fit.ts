/** Distance for a centered object, accounting for viewport and vertical FOV. */
export function cameraFitDistance(height:number,width:number,depth:number,aspect:number,fovDegrees:number):number {
  const tangent=Math.tan(fovDegrees*Math.PI/360);
  return Math.max(height/(2*tangent),width/(2*tangent*Math.max(.1,aspect)))*1.18+depth*.5;
}
