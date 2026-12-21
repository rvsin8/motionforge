import * as THREE from 'three';

/** Positions for an analytical two-bone solve. World coordinates; no clamping. */
export function solveTwoBone(hip:THREE.Vector3,knee:THREE.Vector3,ankle:THREE.Vector3,target:THREE.Vector3,fallbackPole?:THREE.Vector3,tolerance=1e-6):{knee:THREE.Vector3;target:THREE.Vector3;pole:THREE.Vector3}|{reason:string} {
  const a=hip.distanceTo(knee),b=knee.distanceTo(ankle),d=hip.distanceTo(target);
  if(![a,b,d].every(Number.isFinite)||a<1e-8||b<1e-8) return {reason:'Invalid or zero-length limb segment.'};
  if(d> a+b+tolerance || d<Math.abs(a-b)-tolerance || d<1e-8) return {reason:'The fixed contact target is outside the leg’s reachable range.'};
  const axis=target.clone().sub(hip).normalize();
  let pole=knee.clone().sub(hip);pole.addScaledVector(axis,-pole.dot(axis));
  if(pole.length()<1e-5 && fallbackPole){pole=fallbackPole.clone();pole.addScaledVector(axis,-pole.dot(axis));}
  if(pole.length()<1e-7) return {reason:'The knee bend plane is undefined near a straight leg.'};
  pole.normalize();
  // Tiny tolerance permits floating-point roundoff only. The ankle target is never clamped.
  const x=(a*a-b*b+d*d)/(2*d),heightSq=a*a-x*x;
  if(heightSq < -tolerance*Math.max(a,1))return {reason:'The target has no stable two-bone solution.'};
  const y=Math.sqrt(Math.max(0,heightSq));
  return {knee:hip.clone().addScaledVector(axis,x).addScaledVector(pole,y),target:target.clone(),pole};
}
export function rotateWorldDirection(node:THREE.Object3D,from:THREE.Vector3,to:THREE.Vector3) {
  if(from.lengthSq()<1e-15||to.lengthSq()<1e-15) throw new Error('Cannot solve a zero-length bone direction.');
  const delta=new THREE.Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
  const q=node.getWorldQuaternion(new THREE.Quaternion()).premultiply(delta);
  const parent=node.parent?.getWorldQuaternion(new THREE.Quaternion())??new THREE.Quaternion();
  node.quaternion.copy(parent.invert().multiply(q)).normalize();
  node.updateWorldMatrix(false,true);
}
