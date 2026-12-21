import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RIG_KEYS, FEET, type Calibration, type RigMapping, type Foot } from '../contracts';

export interface NodePose { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; }
export interface LoadedAsset {
  name: string;
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  nodes: Map<number, THREE.Object3D>;
  pose: Map<number, NodePose>;
  boneCount: number;
  triangles: number;
  hash: string;
  bytes: ArrayBuffer;
  importedAt: string;
}
export async function sha256(data: ArrayBuffer | Uint8Array): Promise<string> {
  const digest=await crypto.subtle.digest('SHA-256', data as ArrayBuffer);
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
}
export function inspectGLB(bytes:ArrayBuffer) {
  if(bytes.byteLength>30*1024*1024) throw new Error('GLB exceeds the 30 MB limit.');
  if(bytes.byteLength<20) throw new Error('This file is too short to be a GLB.');
  const dv=new DataView(bytes);
  if(dv.getUint32(0,true)!==0x46546c67 || dv.getUint32(4,true)!==2 || dv.getUint32(8,true)!==bytes.byteLength) throw new Error('A complete binary glTF 2.0 (.glb) file is required.');
  const length=dv.getUint32(12,true);
  if(dv.getUint32(16,true)!==0x4e4f534a||20+length>bytes.byteLength) throw new Error('Invalid GLB JSON chunk.');
  let json:any;
  try { json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length))); } catch { throw new Error('Invalid GLB metadata.'); }
  if(json.asset?.version!=='2.0') throw new Error('Only glTF 2.0 assets are supported.');
  const supported=new Set(['KHR_materials_unlit','KHR_materials_clearcoat','KHR_materials_emissive_strength','KHR_materials_ior','KHR_materials_iridescence','KHR_materials_specular','KHR_materials_sheen','KHR_materials_transmission','KHR_materials_volume','KHR_materials_dispersion','KHR_texture_transform','KHR_mesh_quantization','EXT_texture_webp','KHR_lights_punctual']);
  for(const ext of json.extensionsUsed??[]) if(!supported.has(ext)) throw new Error(`Unsupported extension: ${ext}. Export an uncompressed, standard glTF 2.0 asset.`);
  for(const ext of json.extensionsRequired??[]) if(!supported.has(ext)) throw new Error(`Unsupported required extension: ${ext}.`);
  for(const resource of [...(json.buffers??[]),...(json.images??[])]) if(resource.uri&&!resource.uri.startsWith('data:')) throw new Error('External resources are not supported. Embed buffers and textures in the GLB.');
  if((json.scenes?.length??1)>1) throw new Error('Use one scene per GLB. Multiple scenes cannot be preserved by this release.');
  if(!json.skins?.length || new Set(json.skins.map((s:any)=>[...(s.joints??[])].sort((a:number,b:number)=>a-b).join(','))).size!==1) throw new Error('Use one humanoid skeleton. All skins must share the same joints.');
  if((json.skins[0].joints?.length??0)>200) throw new Error('The skeleton exceeds 200 joints.');
  if(!json.animations?.length) throw new Error('No animation clips were found.');
  if((json.nodes?.length??0)>2000) throw new Error('The asset has too many scene nodes (maximum 2,000).');
  let triangles=0;
  for(const mesh of json.meshes??[]) for(const prim of mesh.primitives??[]) {
    if((prim.mode??4)!==4) throw new Error('Only triangle geometry is supported.');
    const count=json.accessors?.[prim.indices??prim.attributes?.POSITION]?.count??0;
    triangles+=count/3;
  }
  if(triangles>200000) throw new Error('The mesh exceeds 200,000 triangles.');
  return {json,triangles:Math.round(triangles)};
}
export function capturePose(nodes:Map<number,THREE.Object3D>):Map<number,NodePose> {
  return new Map(Array.from(nodes,([i,n])=>[i,{p:n.position.clone(),q:n.quaternion.clone(),s:n.scale.clone()}]));
}
export function restorePose(nodes:Map<number,THREE.Object3D>,pose:Map<number,NodePose>) {
  for(const [i,p] of pose){const n=nodes.get(i);if(n){n.position.copy(p.p);n.quaternion.copy(p.q);n.scale.copy(p.s);n.updateMatrix();}}
}
export async function loadGLB(bytes:ArrayBuffer,name:string):Promise<LoadedAsset> {
  const info=inspectGLB(bytes);
  const loader=new GLTFLoader();
  loader.manager.setURLModifier(url=>{
    if(url.startsWith('blob:')||url.startsWith('data:')) return url;
    throw new Error('Blocked external resource in embedded GLB.');
  });
  const gltf=await loader.parseAsync(bytes.slice(0),'');
  const nodes=new Map<number,THREE.Object3D>();
  gltf.scene.traverse(n=>{
    const a=gltf.parser.associations.get(n);
    if(a?.nodes!==undefined){n.userData.mfNodeIndex=a.nodes;nodes.set(a.nodes,n);}
    if((n as THREE.Mesh).isMesh){n.castShadow=true;n.receiveShadow=true;}
    if(![...n.position.toArray(),...n.quaternion.toArray(),...n.scale.toArray()].every(Number.isFinite)) throw new Error('A node has a non-finite transform.');
  });
  // Metadata on a scene group is also captured to avoid accidentally exporting a posed scene.
  if(!nodes.has(-1)){gltf.scene.userData.mfNodeIndex=-1;nodes.set(-1,gltf.scene);}
  const boneCount=Array.from(nodes.values()).filter(n=>(n as THREE.Bone).isBone).length;
  if(boneCount>200) throw new Error('The skeleton exceeds 200 bones.');
  if(!gltf.animations.some(c=>c.duration>=1&&c.duration<=30)) throw new Error('At least one clip must be 1–30 seconds long.');
  return {name,scene:gltf.scene,clips:gltf.animations,nodes,pose:capturePose(nodes),boneCount,triangles:info.triangles,hash:await sha256(bytes),bytes:bytes.slice(0),importedAt:new Date().toISOString()};
}
export function cloneAsset(asset:LoadedAsset):LoadedAsset {
  const scene=clone(asset.scene) as THREE.Group,nodes=new Map<number,THREE.Object3D>();
  scene.traverse(n=>{if(typeof n.userData.mfNodeIndex==='number') nodes.set(n.userData.mfNodeIndex,n);});
  restorePose(nodes,asset.pose);
  return {...asset,scene,nodes,pose:capturePose(nodes)};
}
export function suggestMapping(asset:LoadedAsset):RigMapping {
  const patterns:Record<string,RegExp>={
    hips:/(^|mixamorig|armature)(hips|pelvis)$/i,
    left_hip:/^(mixamorig)?(leftupleg|leftthigh|thigh_l|upperleg_l|lefthip)$/i,
    left_knee:/^(mixamorig)?(leftleg|leftshin|calf_l|lowerleg_l|leftknee)$/i,
    left_ankle:/^(mixamorig)?(leftfoot|foot_l|leftankle)$/i,
    right_hip:/^(mixamorig)?(rightupleg|rightthigh|thigh_r|upperleg_r|righthip)$/i,
    right_knee:/^(mixamorig)?(rightleg|rightshin|calf_r|lowerleg_r|rightknee)$/i,
    right_ankle:/^(mixamorig)?(rightfoot|foot_r|rightankle)$/i,
  };
  const out={} as RigMapping;
  for(const key of RIG_KEYS){const found=Array.from(asset.nodes).filter(([,n])=>patterns[key].test(n.name.replace(/[:.\- ]/g,'')));out[key]=found.length===1?found[0][0]:null;}
  return out;
}
export function ancestorOf(parent:THREE.Object3D,node:THREE.Object3D):boolean {
  for(let n:THREE.Object3D|null=node.parent;n;n=n.parent) if(n===parent) return true;
  return false;
}
export function chainFor(nodes:Map<number,THREE.Object3D>,mapping:RigMapping,foot:Foot) {
  return {hip:nodes.get(mapping[`${foot}_hip`]!)!,knee:nodes.get(mapping[`${foot}_knee`]!)!,ankle:nodes.get(mapping[`${foot}_ankle`]!)!};
}
export function validateRig(asset:LoadedAsset,mapping:RigMapping,cal:Calibration):Record<Foot,number> {
  if(!Number.isFinite(cal.metersPerUnit)||cal.metersPerUnit<=0||cal.metersPerUnit>10000) throw new Error('Meters per unit must be positive and finite (maximum 10,000).');
  if(!Number.isFinite(cal.floorM)||!FEET.every(f=>cal.sole[f].length===3&&cal.sole[f].every(Number.isFinite))) throw new Error('Floor and sole coordinates must be finite.');
  const ids=RIG_KEYS.map(k=>mapping[k]);
  if(ids.some(i=>i===null||!asset.nodes.has(i!))) throw new Error('Map all seven required joints.');
  if(new Set(ids).size!==ids.length) throw new Error('Each mapped joint must reference a different node.');
  const a=cloneAsset(asset);a.scene.updateMatrixWorld(true);
  const hips=a.nodes.get(mapping.hips!)!;
  const lengths={} as Record<Foot,number>;
  for(const foot of FEET) {
    const {hip,knee,ankle}=chainFor(a.nodes,mapping,foot);
    if(!ancestorOf(hips,hip)||!ancestorOf(hip,knee)||!ancestorOf(knee,ankle)) throw new Error(`${foot}: expected a hips → hip → knee → ankle ancestor chain.`);
    for(let n:THREE.Object3D|null=ankle;n;n=n.parent){
      const s=n.scale;
      if(s.x<=0||s.y<=0||s.z<=0||Math.abs(s.x-s.y)>1e-5||Math.abs(s.y-s.z)>1e-5) throw new Error(`${foot}: every transform through the leg chain must have uniform positive scale.`);
    }
    const p=hip.getWorldPosition(new THREE.Vector3()),k=knee.getWorldPosition(new THREE.Vector3()),t=ankle.getWorldPosition(new THREE.Vector3());
    const upper=p.distanceTo(k)*cal.metersPerUnit,lower=k.distanceTo(t)*cal.metersPerUnit;
    if(upper<1e-5||lower<1e-5) throw new Error(`${foot}: a mapped limb segment has zero length.`);
    lengths[foot]=upper+lower;
  }
  return lengths;
}
