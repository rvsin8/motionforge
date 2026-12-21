import * as THREE from 'three';
import { FEET, type Settings, type MotionSamples, type CorrectionEvidence, type Foot, type ContactInterval } from '../contracts';
import { chainFor, cloneAsset, type LoadedAsset } from '../rig/asset';
import { Evaluator } from './sampler';
import { anchorFor, indicesIn, validateIntervals } from './metrics';
import { solveTwoBone, rotateWorldDirection } from './ik';

export interface Correction { clip:THREE.AnimationClip; evidence:CorrectionEvidence; anchors:{intervalId:string;foot:Foot;position:[number,number,number]}[]; }
export function blendWeight(t:number,iv:ContactInterval,blendS:number):number {
  if(t<iv.start||t>iv.end) return 0;
  if(blendS<=0)return 1;
  const phase=Math.min(1,(t-iv.start)/blendS,(iv.end-t)/blendS);
  return (1-Math.cos(Math.PI*Math.max(0,phase)))/2;
}
export function correctMotion(source:LoadedAsset,original:THREE.AnimationClip,settings:Settings,before:MotionSamples):Correction {
  validateIntervals(settings.intervals,original.duration);
  const evidence:CorrectionEvidence={refused:[],correctedIntervalIds:[],samplesSolved:0,rootTracksUnchanged:true,maxBoneLengthRelativeError:before.boneLengthMaxRelativeError,reachToleranceM:1e-6,numericalToleranceM:1e-5};
  const evaluator=new Evaluator(source,original,settings.calibration.metersPerUnit);
  const solved=new Map<string,Map<number,[THREE.Quaternion,THREE.Quaternion,THREE.Quaternion]>>();
  const anchors:Correction['anchors']=[];
  const neutral=cloneAsset(source);neutral.scene.updateMatrixWorld(true);
  const fallback:Record<Foot,THREE.Vector3>={} as Record<Foot,THREE.Vector3>;
  for(const foot of FEET) {
    const {hip,knee,ankle}=chainFor(neutral.nodes,settings.mapping,foot);
    const h=hip.getWorldPosition(new THREE.Vector3()),k=knee.getWorldPosition(new THREE.Vector3()),a=ankle.getWorldPosition(new THREE.Vector3());
    const axis=a.sub(h).normalize(),pole=k.sub(h);pole.addScaledVector(axis,-pole.dot(axis));
    const rootQ=neutral.scene.getWorldQuaternion(new THREE.Quaternion());
    fallback[foot]=pole.applyQuaternion(rootQ.invert());
  }
  try {
    for(const iv of settings.intervals.filter(x=>x.approved)) {
      let refusal:string|undefined,firstTimeS:number|undefined;
      if(iv.end-iv.start<.25)refusal='Contact is shorter than the 0.25 s correction minimum.';
      if(before.boneLengthMaxRelativeError>.001)refusal='Animated segment lengths vary by more than 0.1%; rotation-only correction is not supported.';
      const anchor=anchorFor(before,iv,settings.calibration.floorM),perFrame=new Map<number,[THREE.Quaternion,THREE.Quaternion,THREE.Quaternion]>();
      let previousPole:THREE.Vector3|undefined;
      const ids=indicesIn(before.times,iv.start,iv.end);
      for(const i of ids){
        if(refusal)break;
        const nodes=evaluator.at(before.times[i]),{hip,knee,ankle}=chainFor(nodes,settings.mapping,iv.foot);
        const h=hip.getWorldPosition(new THREE.Vector3()),k=knee.getWorldPosition(new THREE.Vector3()),a=ankle.getWorldPosition(new THREE.Vector3());
        const footWorld=ankle.getWorldQuaternion(new THREE.Quaternion());
        const sole=ankle.localToWorld(new THREE.Vector3(...settings.calibration.sole[iv.foot]));
        const target=new THREE.Vector3(...anchor).sub(sole.sub(a));
        const rootQ=evaluator.asset.scene.getWorldQuaternion(new THREE.Quaternion());
        const result=solveTwoBone(h,k,a,target,fallback[iv.foot].clone().applyQuaternion(rootQ),evidence.reachToleranceM);
        if('reason' in result){refusal=result.reason;firstTimeS=before.times[i];break;}
        if(previousPole&&previousPole.dot(result.pole)<-.2){refusal='The knee bend plane changes sign; correction could introduce a knee flip.';firstTimeS=before.times[i];break;}
        previousPole=result.pole.clone();
        rotateWorldDirection(hip,k.clone().sub(h),result.knee.clone().sub(h));
        const newK=knee.getWorldPosition(new THREE.Vector3()),newA=ankle.getWorldPosition(new THREE.Vector3());
        rotateWorldDirection(knee,newA.sub(newK),target.clone().sub(newK));
        const parentQ=ankle.parent?.getWorldQuaternion(new THREE.Quaternion())??new THREE.Quaternion();
        ankle.quaternion.copy(parentQ.invert().multiply(footWorld)).normalize();ankle.updateWorldMatrix(false,true);
        const error=ankle.localToWorld(new THREE.Vector3(...settings.calibration.sole[iv.foot])).distanceTo(new THREE.Vector3(...anchor));
        if(error>evidence.numericalToleranceM){refusal=`The solved sole misses its anchor by ${(error*1000).toFixed(3)} mm.`;firstTimeS=before.times[i];break;}
        perFrame.set(i,[hip.quaternion.clone(),knee.quaternion.clone(),ankle.quaternion.clone()]);
      }
      if(refusal){evidence.refused.push({intervalId:iv.id,foot:iv.foot,reason:refusal,firstTimeS});continue;}
      evidence.correctedIntervalIds.push(iv.id);evidence.samplesSolved+=perFrame.size;solved.set(iv.id,perFrame);anchors.push({intervalId:iv.id,foot:iv.foot,position:anchor});
    }
    const changedFeet=FEET.filter(foot=>settings.intervals.some(iv=>iv.foot===foot&&solved.has(iv.id)));
    const tracks:THREE.KeyframeTrack[]=[],replaced=new Set<string>();
    for(const foot of changedFeet){
      const {hip,knee,ankle}=chainFor(evaluator.asset.nodes,settings.mapping,foot),chain=[hip,knee,ankle];
      const values=chain.map(()=>new Float32Array(before.times.length*4));
      for(let i=0;i<before.times.length;i++){
        evaluator.at(before.times[i]);
        const iv=settings.intervals.find(x=>x.foot===foot&&solved.has(x.id)&&before.times[i]>=x.start-1e-8&&before.times[i]<=x.end+1e-8);
        const target=iv?solved.get(iv.id)?.get(i):undefined;
        chain.forEach((node,j)=>{
          const q=node.quaternion.clone();if(target&&iv)q.slerp(target[j],blendWeight(before.times[i],iv,settings.blendS));
          q.normalize();if(i>0){let dot=0;for(let k=0;k<4;k++)dot+=values[j][(i-1)*4+k]*q.toArray()[k];if(dot<0)q.set(-q.x,-q.y,-q.z,-q.w);}
          q.toArray(values[j],i*4);
        });
      }
      chain.forEach((node,j)=>{
        const name=`${node.name}.quaternion`;tracks.push(new THREE.QuaternionKeyframeTrack(name,Float32Array.from(before.times),values[j]));
        for(const track of original.tracks){
          const binding=THREE.PropertyBinding.parseTrackName(track.name),targetNode=THREE.PropertyBinding.findNode(source.scene,binding.nodeName) as THREE.Object3D|null;
          if(targetNode?.userData.mfNodeIndex===node.userData.mfNodeIndex&&binding.propertyName==='quaternion')replaced.add(track.name);
        }
      });
    }
    const kept=original.tracks.filter(t=>!replaced.has(t.name));
    const clip=new THREE.AnimationClip(`${original.name} · corrected`,original.duration,[...kept.map(t=>t.clone()),...tracks]);
    return {clip,evidence,anchors};
  } finally {evaluator.dispose();}
}
