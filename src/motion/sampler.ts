import * as THREE from 'three';
import { FEET, RIG_KEYS, type Settings, type MotionSamples } from '../contracts';
import { cloneAsset, chainFor, validateRig, type LoadedAsset, restorePose } from '../rig/asset';
type DirectBinding = THREE.PropertyBinding & {setValue:(values:ArrayLike<number>,offset:number)=>void};

export class Evaluator {
  readonly asset:LoadedAsset;
  readonly wrapper:THREE.Group;
  private bindings:{binding:DirectBinding;interpolant:THREE.Interpolant}[]=[];
  constructor(source:LoadedAsset,clip:THREE.AnimationClip,metersPerUnit:number){
    this.asset=cloneAsset(source);
    this.wrapper=new THREE.Group();this.wrapper.scale.setScalar(metersPerUnit);this.wrapper.add(this.asset.scene);
    // Apply interpolants explicitly: mixer caches can skip equal values after an IK pass
    // or a neutral-pose reset. This also makes independent and backward sampling exact.
    this.setClip(clip);
  }
  setClip(clip:THREE.AnimationClip){for(const {binding} of this.bindings)binding.unbind();restorePose(this.asset.nodes,this.asset.pose);this.bindings=clip.tracks.map(track=>({binding:THREE.PropertyBinding.create(this.asset.scene,track.name) as DirectBinding,interpolant:(track as THREE.KeyframeTrack&{createInterpolant:()=>THREE.Interpolant}).createInterpolant()}));}
  at(time:number){restorePose(this.asset.nodes,this.asset.pose);for(const {binding,interpolant} of this.bindings)binding.setValue(interpolant.evaluate(time),0);this.wrapper.updateMatrixWorld(true);return this.asset.nodes;}
  dispose(){for(const {binding} of this.bindings)binding.unbind();this.bindings=[];restorePose(this.asset.nodes,this.asset.pose);}
}
export function sampleMotion(source:LoadedAsset,clip:THREE.AnimationClip,settings:Settings):MotionSamples {
  const lengths=validateRig(source,settings.mapping,settings.calibration),hz=settings.thresholds.sampleHz;
  const n=Math.ceil(clip.duration*hz)+1,times=new Float64Array(n);
  for(let i=0;i<n;i++)times[i]=Math.min(i/hz,clip.duration);
  const soles={left:new Float64Array(n*3),right:new Float64Array(n*3)};
  const jointQuaternions=Object.fromEntries(RIG_KEYS.map(k=>[k,new Float64Array(n*4)])) as MotionSamples['jointQuaternions'];
  const evaluator=new Evaluator(source,clip,settings.calibration.metersPerUnit);
  const segmentLengths:Record<string,[number,number]>={};let boneError=0;
  const neutral=cloneAsset(source);neutral.scene.updateMatrixWorld(true);
  for(const foot of FEET){const {hip,knee,ankle}=chainFor(neutral.nodes,settings.mapping,foot);const m=settings.calibration.metersPerUnit;segmentLengths[foot]=[hip.getWorldPosition(new THREE.Vector3()).distanceTo(knee.getWorldPosition(new THREE.Vector3()))*m,knee.getWorldPosition(new THREE.Vector3()).distanceTo(ankle.getWorldPosition(new THREE.Vector3()))*m];}
  try {
    for(let i=0;i<n;i++) {
      const nodes=evaluator.at(times[i]);
      for(const key of RIG_KEYS){const obj=nodes.get(settings.mapping[key]!)!;const q=obj.getWorldQuaternion(new THREE.Quaternion());q.toArray(jointQuaternions[key],i*4);
        for(let a:THREE.Object3D|null=obj;a;a=a.parent){if(a.scale.x<=0||a.scale.y<=0||a.scale.z<=0||Math.abs(a.scale.x-a.scale.y)>1e-5||Math.abs(a.scale.y-a.scale.z)>1e-5)throw new Error(`Nonuniform or negative animated scale at ${times[i].toFixed(3)} s.`);}}
      for(const foot of FEET) {
        const {hip,knee,ankle}=chainFor(nodes,settings.mapping,foot);
        const p=ankle.localToWorld(new THREE.Vector3(...settings.calibration.sole[foot]));p.toArray(soles[foot],i*3);
        const a=hip.getWorldPosition(new THREE.Vector3()),b=knee.getWorldPosition(new THREE.Vector3()),c=ankle.getWorldPosition(new THREE.Vector3());
        boneError=Math.max(boneError,Math.abs(a.distanceTo(b)/segmentLengths[foot][0]-1),Math.abs(b.distanceTo(c)/segmentLengths[foot][1]-1));
      }
    }
  } finally {evaluator.dispose();}
  return {times,soles,legLengths:lengths,jointQuaternions,boneLengthMaxRelativeError:boneError};
}
