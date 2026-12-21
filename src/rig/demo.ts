import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { capturePose, type LoadedAsset } from './asset';

/** Original fixture geometry and motion, made specifically for MOTIONFORGE. */
export function createDemoAsset():LoadedAsset {
  const scene=new THREE.Group();scene.name='Motionforge_Fixture';
  const bones:THREE.Bone[]=[];
  function bone(name:string,p:[number,number,number],parent?:THREE.Bone){const b=new THREE.Bone();b.name=name;b.position.set(...p);bones.push(b);if(parent)parent.add(b);return b;}
  const hips=bone('Hips',[0,.98,0]);
  const lh=bone('LeftUpLeg',[-.13,0,0],hips),lk=bone('LeftLeg',[0,-.43,.10],lh),la=bone('LeftFoot',[0,-.47,-.10],lk);
  bone('LeftToe',[0,-.04,.17],la);
  const rh=bone('RightUpLeg',[.13,0,0],hips),rk=bone('RightLeg',[0,-.43,.10],rh),ra=bone('RightFoot',[0,-.47,-.10],rk);
  bone('RightToe',[0,-.04,.17],ra);
  const spine=bone('Spine',[0,.21,0],hips),chest=bone('Chest',[0,.18,0],spine),neck=bone('Neck',[0,.14,0],chest),head=bone('Head',[0,.14,0],neck);
  const lu=bone('LeftArm',[-.23,.05,0],chest),ll=bone('LeftForeArm',[-.10,-.26,.02],lu),lhand=bone('LeftHand',[0,-.24,.015],ll);
  const ru=bone('RightArm',[.23,.05,0],chest),rl=bone('RightForeArm',[.10,-.26,.02],ru),rhand=bone('RightHand',[0,-.24,.015],rl);
  scene.add(hips);scene.updateMatrixWorld(true);
  const geometries:THREE.BufferGeometry[]=[],materials:THREE.Material[]=[];
  const ceramic=new THREE.MeshStandardMaterial({color:0xdce1d2,roughness:.48,metalness:.08});
  const dark=new THREE.MeshStandardMaterial({color:0x384640,roughness:.6,metalness:.25});
  const accent=new THREE.MeshStandardMaterial({color:0x9ba97a,roughness:.48,metalness:.1});
  function attach(g:THREE.BufferGeometry,b:THREE.Bone,mat:THREE.Material){
    const m=new THREE.Matrix4().compose(b.getWorldPosition(new THREE.Vector3()),b.getWorldQuaternion(new THREE.Quaternion()),new THREE.Vector3(1,1,1));
    g.applyMatrix4(m);
    const n=g.getAttribute('position').count,si=new Uint16Array(n*4),sw=new Float32Array(n*4),index=bones.indexOf(b);
    for(let i=0;i<n;i++){si[i*4]=index;sw[i*4]=1;}
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));
    geometries.push(g);materials.push(mat);
  }
  function orb(b:THREE.Bone,r:number,mat=dark){attach(new THREE.SphereGeometry(r,16,10),b,mat);}
  function segment(b:THREE.Bone,child:THREE.Bone,r:number,mat=ceramic){
    const end=child.position,half=end.clone().multiplyScalar(.5),length=end.length();
    const g=new THREE.CapsuleGeometry(r,Math.max(.01,length-r*2),6,12);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().normalize()));g.translate(half.x,half.y,half.z);attach(g,b,mat);
  }
  attach(new THREE.CapsuleGeometry(.145,.12,8,20).scale(1.25,1,.73).translate(0,.08,0),hips,ceramic);
  attach(new THREE.CapsuleGeometry(.16,.12,8,20).scale(1.28,1,.7).translate(0,.04,0),chest,ceramic);
  attach(new THREE.CylinderGeometry(.09,.11,.15,16),spine,dark);
  attach(new THREE.CapsuleGeometry(.125,.045,8,20).scale(.9,1,1).translate(0,.02,0),head,ceramic);
  attach(new THREE.BoxGeometry(.17,.042,.06).translate(0,.025,.112),head,dark);
  orb(neck,.055);
  for(const [h,k,a,u,l,hand] of [[lh,lk,la,lu,ll,lhand],[rh,rk,ra,ru,rl,rhand]]){
    orb(h,.095);segment(h,k,.081);orb(k,.067);segment(k,a,.060);orb(a,.043);
    attach(new THREE.BoxGeometry(.13,.07,.27).translate(0,-.045,.07),a,dark);
    attach(new THREE.BoxGeometry(.12,.025,.23).translate(0,-.018,.08),a,accent);
    orb(u,.065);segment(u,l,.052);orb(l,.046);segment(l,hand,.045);orb(hand,.049,ceramic);
  }
  const geometry=mergeGeometries(geometries,true)!;
  const mesh=new THREE.SkinnedMesh(geometry,materials);mesh.name='Forge_01';scene.add(mesh);
  mesh.bind(new THREE.Skeleton(bones));mesh.castShadow=true;mesh.receiveShadow=true;
  const standing=[0,.98,0],n=(name:string,p:number[])=>new THREE.VectorKeyframeTrack(`${name}.position`,[0,1],p);
  const clips=[
    new THREE.AnimationClip('Planted · control',1,[n('Hips',[...standing,...standing])]),
    new THREE.AnimationClip('Foot slide · 10 cm',1,[n('Hips',[...standing,.1,.98,0])]),
    new THREE.AnimationClip('Penetration · 2 cm',1,[n('Hips',[0,.96,0,0,.96,0])]),
    new THREE.AnimationClip('Unreachable · 60 cm',1,[n('Hips',[0,.98,0,.6,.98,0])]),
    new THREE.AnimationClip('Airborne · contact review',1,[new THREE.VectorKeyframeTrack('Hips.position',[0,.2,.5,.8,1],[...standing,...standing,0,1.36,0,...standing,...standing])]),
  ];
  const nodes=new Map<number,THREE.Object3D>();let index=0;
  scene.traverse(obj=>{obj.userData.mfNodeIndex=index;nodes.set(index++,obj);});
  return {name:'FORGE-01 · procedural humanoid',scene,clips,nodes,pose:capturePose(nodes),boneCount:bones.length,triangles:geometry.index?geometry.index.count/3:geometry.getAttribute('position').count/3,hash:'',bytes:new ArrayBuffer(0),importedAt:new Date().toISOString()};
}
