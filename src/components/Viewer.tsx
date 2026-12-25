import { useEffect, useRef, useState, useId, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Expand, Grid2X2,  Bone,  Focus } from '../icons';
import type { LoadedAsset } from '../rig/asset';
import { Evaluator } from '../motion/sampler';
import type { Correction } from '../motion/correction';
import { FEET, type Settings, type Analysis } from '../contracts';
import {cameraFitDistance} from './camera-fit';

export type ViewMode='split'|'original'|'corrected';
export interface ViewerStats {drawP95Ms:number;frameP95Ms:number;renderer:string;}
interface Props {asset:LoadedAsset;settings:Settings;analysis:Analysis|null;correction:Correction|null;after:Analysis|null;time:MutableRefObject<number>;mode:ViewMode;setMode:(m:ViewMode)=>void;onStats:(s:ViewerStats)=>void;highlight?:number|null;}
const percentile=(arr:number[],p:number)=>[...arr].sort((a,b)=>a-b)[Math.floor((arr.length-1)*p)]??0;
export function Viewer({asset,settings,analysis,correction,after,time,mode,setMode,onStats,highlight}:Props){
  const container=useRef<HTMLDivElement>(null),canvasHost=useRef<HTMLDivElement>(null);
  const api=useRef<{reset:()=>void;camera:(view:string)=>void;grid:(v:boolean)=>void;skeleton:(v:boolean)=>void;paths:(a:Analysis|null,b:Analysis|null)=>void;setCorrection:(c:Correction|null)=>void}|null>(null);
  const descriptionId=useId();
  const inView=useRef(true);
  const pathData=useRef({analysis,after});pathData.current={analysis,after};
  const correctionRef=useRef(correction);correctionRef.current=correction;
  const rigKey=JSON.stringify([settings.clipIndex,settings.mapping,settings.calibration]);
  const [retry,setRetry]=useState(0),[viewNotice,setViewNotice]=useState('');
  const [grid,setGrid]=useState(true),[skeleton,setSkeleton]=useState(false),[error,setError]=useState('');
  const modeRef=useRef(mode);modeRef.current=mode;
  const statsRef=useRef(onStats);statsRef.current=onStats;
  const highlightRef=useRef(highlight);highlightRef.current=highlight;
  const displaySettings=useRef({grid,skeleton});displaySettings.current={grid,skeleton};
  useEffect(()=>{
    if(!canvasHost.current)return;
    const host=canvasHost.current;
    let dispose:(()=>void)|undefined,started=false;
    const start=()=>{if(started)return;started=true;dispose=createViewer();};
    const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{inView.current=entries[0].isIntersecting;if(inView.current)start();});
    observer?.observe(host);
    if(!observer||inView.current)start();
    return()=>{observer?.disconnect();dispose?.();};
    function createViewer(){
    setError('');
    let renderer:THREE.WebGLRenderer;
    const canvas=document.createElement('canvas'),context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
    if(!context){setError('A WebGL 2 viewer could not be created. Measurements and project backups remain available.');return;}
    try{renderer=new THREE.WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'high-performance'});}catch{setError('A WebGL 2 viewer could not be created. Measurements and project backups remain available.');return;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.75));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute('aria-label','Synchronized original and corrected 3D humanoid animation. Drag to orbit, scroll to zoom.');renderer.domElement.setAttribute('role','img');renderer.domElement.tabIndex=0;renderer.domElement.setAttribute('aria-describedby',descriptionId);
    host.appendChild(renderer.domElement);
    const camera=new THREE.PerspectiveCamera(34,1,.01,2000),controls=new OrbitControls(camera,renderer.domElement);
    controls.enableDamping=true;controls.dampingFactor=.12;controls.maxPolarAngle=Math.PI*.49;controls.minDistance=.25;controls.maxDistance=100;
    const cameraKey=(event:KeyboardEvent)=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0','1','2','3'].includes(event.key))return;event.preventDefault();if(['0','1','2','3'].includes(event.key)){if(event.key==='0')api.current?.reset();else api.current?.camera(event.key==='1'?'front':event.key==='2'?'side':'3/4');return;}const spherical=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));if(event.key==='ArrowLeft')spherical.theta-=.12;if(event.key==='ArrowRight')spherical.theta+=.12;if(event.key==='ArrowUp')spherical.phi-=.1;if(event.key==='ArrowDown')spherical.phi+=.1;if(event.key==='+'||event.key==='=')spherical.radius*=.9;if(event.key==='-')spherical.radius*=1.1;spherical.phi=THREE.MathUtils.clamp(spherical.phi,.05,Math.PI*.49);spherical.radius=THREE.MathUtils.clamp(spherical.radius,controls.minDistance,controls.maxDistance);camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));controls.update();dirty=true;};
    renderer.domElement.addEventListener('keydown',cameraKey);
    const clip=asset.clips[settings.clipIndex],original=new Evaluator(asset,clip,settings.calibration.metersPerUnit),fixed=new Evaluator(asset,correctionRef.current?.clip??clip,settings.calibration.metersPerUnit);
    original.at(0);fixed.at(0);
    const bounds=new THREE.Box3().setFromObject(original.wrapper),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
    const height=Math.max(size.y,.2),floor=settings.calibration.floorM;
    const target=center.clone(),initial=target.clone();
    let cameraView='3/4',dirty=true;
    function fitCamera(){
      dirty=true;
      const r=host.getBoundingClientRect(),aspect=(modeRef.current==='split'?r.width/2:r.width)/Math.max(1,r.height);
      const direction=cameraView==='front'?new THREE.Vector3(0,.10,1):cameraView==='side'?new THREE.Vector3(1,.10,0):new THREE.Vector3(.65,.22,1);
      const projectedWidth=cameraView==='side'?size.z:size.x+size.z*.65;
      const distance=cameraFitDistance(height,projectedWidth,size.z,aspect,camera.fov);
      initial.copy(target).addScaledVector(direction.normalize(),distance);camera.position.copy(initial);controls.target.copy(target);controls.update();
    }
    camera.near=Math.max(.001,height/100);camera.far=height*120;camera.position.copy(initial);controls.target.copy(target);controls.update();
    const pathGroups:THREE.Group[]=[],anchorGroup=new THREE.Group();
    const transient:THREE.Object3D[]=[],grids:THREE.GridHelper[]=[],helpers:THREE.SkeletonHelper[]=[],markers:THREE.Mesh[][]=[],highlights:THREE.Mesh[]=[],shadows:THREE.DirectionalLight[]=[];
    function makeStage(e:Evaluator,isCorrected:boolean){
      const scene=new THREE.Scene();scene.background=new THREE.Color(0x182732);scene.add(e.wrapper);
      scene.add(new THREE.HemisphereLight(0xeaf3f7,0x667484,2.0));
      const sun=new THREE.DirectionalLight(0xfff4e8,3.4);sun.position.set(height*2,height*4,height*3);sun.castShadow=true;shadows.push(sun);sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-height*2;sun.shadow.camera.right=height*2;sun.shadow.camera.top=height*2;sun.shadow.camera.bottom=-height*2;sun.shadow.camera.near=.01;sun.shadow.camera.far=height*10;sun.shadow.normalBias=.016;scene.add(sun);scene.add(sun.target);sun.target.position.copy(target);
      const fill=new THREE.DirectionalLight(0xe2f2ff,1.3);fill.position.set(-height*3,height,0);scene.add(fill);
      const ground=new THREE.Mesh(new THREE.PlaneGeometry(height*100,height*100),new THREE.MeshStandardMaterial({color:0x33434e,roughness:.92,metalness:0}));ground.rotation.x=-Math.PI/2;ground.position.y=floor-.002*height;ground.receiveShadow=true;scene.add(ground);transient.push(ground);
      const gridSize=Math.max(2,Math.ceil(height*2)),g=new THREE.GridHelper(gridSize,Math.min(80,Math.ceil(gridSize/.1)),0x8b9ca7,0x657987);g.position.set(center.x,floor+.001,center.z);(g.material as THREE.Material).transparent=true;(g.material as THREE.Material).opacity=.55;g.visible=displaySettings.current.grid;scene.add(g);grids.push(g);transient.push(g);
      const helper=new THREE.SkeletonHelper(e.asset.scene);helper.visible=displaySettings.current.skeleton;(helper.material as THREE.LineBasicMaterial).color.set(0x79d5e1);(helper.material as THREE.Material).depthTest=false;helper.renderOrder=5;scene.add(helper);helpers.push(helper);transient.push(helper);
      const dots=FEET.map(foot=>{const dot=new THREE.Mesh(new THREE.SphereGeometry(height*.009,12,8),new THREE.MeshBasicMaterial({color:foot==='left'?0xf5a55d:0x68c7d8,depthTest:false}));dot.renderOrder=7;scene.add(dot);transient.push(dot);return dot;});markers.push(dots);
      const hi=new THREE.Mesh(new THREE.SphereGeometry(height*.018,12,8),new THREE.MeshBasicMaterial({color:0xffe19b,depthTest:false}));hi.renderOrder=9;scene.add(hi);transient.push(hi);highlights.push(hi);
      const paths=new THREE.Group();scene.add(paths);pathGroups.push(paths);
      if(isCorrected)scene.add(anchorGroup);
      return scene;
    }
    const scenes=[makeStage(original,false),makeStage(fixed,true)],evaluators=[original,fixed];
    function clearPaths(group:THREE.Group){for(const child of [...group.children]){const line=child as THREE.Line;line.geometry.dispose();const materials=Array.isArray(line.material)?line.material:[line.material];materials.forEach(m=>m.dispose());group.remove(child);}}
    function updateAnchors(value:Correction|null){clearPaths(anchorGroup);if(value)for(const anchor of value.anchors){const ring=new THREE.Mesh(new THREE.RingGeometry(height*.025,height*.035,40),new THREE.MeshBasicMaterial({color:0x72debf,side:THREE.DoubleSide,transparent:true,opacity:.8}));ring.rotation.x=-Math.PI/2;ring.position.set(anchor.position[0],floor+height*.003,anchor.position[2]);anchorGroup.add(ring);}}
    function updatePaths(a:Analysis|null,b:Analysis|null){
      pathGroups.forEach((group,index)=>{clearPaths(group);const data=(index===0?a:b)?.samples;if(!data)return;for(const foot of FEET){const positions=data.soles[foot],points:THREE.Vector3[]=[];for(let i=0;i<data.times.length;i++)points.push(new THREE.Vector3(positions[i*3],floor+height*.004,positions[i*3+2]));group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:foot==='left'?0xf5a55d:0x68c7d8,transparent:true,opacity:.8})));}});dirty=true;
    }
    updatePaths(pathData.current.analysis,pathData.current.after);
    updateAnchors(correctionRef.current);
    let width=1,h=1,raf=0,frames=0,lastStamp=performance.now(),lastTime=-1,lastMode='',lastHighlight=highlightRef.current,draws:number[]=[],frameDurations:number[]=[];
    api.current={reset:()=>{cameraView='3/4';fitCamera();},camera:view=>{cameraView=view;fitCamera();},grid:v=>{grids.forEach(g=>g.visible=v);dirty=true;},skeleton:v=>{helpers.forEach(h=>h.visible=v);dirty=true;},paths:updatePaths,setCorrection:value=>{fixed.setClip(value?.clip??clip);updateAnchors(value);lastTime=-1;dirty=true;}};
    const resize=new ResizeObserver(entries=>{const r=entries[0].contentRect;width=Math.max(1,Math.floor(r.width));h=Math.max(1,Math.floor(r.height));renderer.setSize(width,h);fitCamera();});resize.observe(host);
    const lost=(event:Event)=>{event.preventDefault();cancelAnimationFrame(raf);setError('Graphics context lost. Retry the viewer; your project is preserved.');};
    renderer.domElement.addEventListener('webglcontextlost',lost);
    function render(stamp:number){
      raf=requestAnimationFrame(render);if(document.hidden||!inView.current)return;
      const start=performance.now(),cameraChanged=controls.update();
      if(!dirty&&!cameraChanged&&time.current===lastTime&&modeRef.current===lastMode&&highlightRef.current===lastHighlight){lastStamp=stamp;return;}
      lastHighlight=highlightRef.current;
      const currentMode=modeRef.current,split=currentMode==='split';
      if(currentMode!==lastMode)fitCamera();
      if(time.current!==lastTime||currentMode!==lastMode){evaluators.forEach(e=>e.at(time.current));lastTime=time.current;lastMode=currentMode;}
      evaluators.forEach((e,j)=>{
        FEET.forEach((foot,k)=>{const idx=settings.mapping[`${foot}_ankle`],ankle=idx===null?undefined:e.asset.nodes.get(idx);markers[j][k].visible=!!ankle;if(ankle){const p=ankle.localToWorld(new THREE.Vector3(...settings.calibration.sole[foot]));markers[j][k].position.copy(p);}});
        const node=highlightRef.current===undefined||highlightRef.current===null?undefined:e.asset.nodes.get(highlightRef.current);highlights[j].visible=!!node;if(node)highlights[j].position.copy(node.getWorldPosition(new THREE.Vector3()));
      });
      renderer.setScissorTest(true);
      const indices=split?[0,1]:currentMode==='corrected'?[1]:[0];
      for(const j of indices){const viewportWidth=split?Math.floor(width/2):width,x=split?j*viewportWidth:0;camera.aspect=viewportWidth/h;camera.updateProjectionMatrix();renderer.setViewport(x,0,viewportWidth,h);renderer.setScissor(x,0,viewportWidth,h);renderer.render(scenes[j],camera);}
      dirty=false;draws.push(performance.now()-start);frameDurations.push(stamp-lastStamp);lastStamp=stamp;frames++;
      if(frames===180){const context=renderer.getContext(),extension=context.getExtension('WEBGL_debug_renderer_info');statsRef.current({drawP95Ms:percentile(draws,.95),frameP95Ms:percentile(frameDurations.slice(5),.95),renderer:extension?context.getParameter(extension.UNMASKED_RENDERER_WEBGL):'WebGL 2'});draws=[];frameDurations=[];frames=0;}
    }
    raf=requestAnimationFrame(render);
    return()=>{cancelAnimationFrame(raf);renderer.domElement.removeEventListener('keydown',cameraKey);resize.disconnect();renderer.domElement.removeEventListener('webglcontextlost',lost);controls.dispose();original.dispose();fixed.dispose();for(const e of evaluators)e.asset.scene.traverse(o=>{if((o as THREE.SkinnedMesh).isSkinnedMesh)(o as THREE.SkinnedMesh).skeleton.dispose();});shadows.forEach(light=>light.shadow.dispose());renderer.dispose();renderer.forceContextLoss();host.replaceChildren();api.current=null;pathGroups.forEach(clearPaths);clearPaths(anchorGroup);for(const o of transient){const mesh=o as THREE.Mesh;mesh.geometry?.dispose();const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];mats.forEach(m=>m?.dispose());}};
    }
  },[asset,rigKey,retry]);
  useEffect(()=>{api.current?.paths(analysis,after);},[analysis,after]);
  useEffect(()=>{api.current?.setCorrection(correction);},[correction]);
  return <section className="viewer" ref={container} aria-label="3D comparison workbench">
    <div className="viewer-toolbar"><div className="segment-control"><button className={mode==='split'?'active':''} aria-pressed={mode==='split'} onClick={()=>setMode('split')}>Compare</button><button className={mode==='original'?'active':''} aria-pressed={mode==='original'} onClick={()=>setMode('original')}>Original</button><button className={mode==='corrected'?'active':''} aria-pressed={mode==='corrected'} onClick={()=>setMode('corrected')}>Corrected</button></div><details className="viewer-view-menu"><summary>View</summary><div className="viewer-tools"><button className={grid?'icon-button active':'icon-button'} disabled={!!error} title="Toggle floor grid" aria-label="Toggle floor grid" aria-pressed={grid} onClick={()=>{setGrid(!grid);api.current?.grid(!grid);}}><Grid2X2 size={16}/><span>Floor grid</span></button><button className={skeleton?'icon-button active':'icon-button'} disabled={!!error} title="Toggle skeleton" aria-label="Toggle skeleton" aria-pressed={skeleton} onClick={()=>{setSkeleton(!skeleton);api.current?.skeleton(!skeleton);}}><Bone size={16}/><span>Skeleton</span></button><button className="icon-button" disabled={!!error} title="Reset camera" aria-label="Reset camera" onClick={()=>api.current?.reset()}><Focus size={16}/><span>Fit camera</span></button><button className="icon-button" title="Fullscreen viewer" aria-label="Fullscreen viewer" onClick={()=>{setViewNotice('');const root=container.current;if(!root?.requestFullscreen){setViewNotice('Fullscreen is unavailable in this browser.');return;}const action=document.fullscreenElement&&document.exitFullscreen?document.exitFullscreen():root.requestFullscreen();void action.catch(()=>setViewNotice('Fullscreen is unavailable in this browser.'));}}><Expand size={16}/><span>Full screen</span></button></div></details></div>
    {viewNotice&&<p className="view-notice" role="status">{viewNotice}</p>}<div className="stage"><div className="canvas-host" ref={canvasHost}/>
      {mode!=='corrected'&&<div className="stage-label original-label">Original<span>Source clip</span></div>}
      {mode!=='original'&&<div className={`stage-label corrected-label ${mode==='corrected'?'solo':''}`}>{correction?.evidence.correctedIntervalIds.length?'Corrected':'Preview'}<span>{correction?(correction.evidence.correctedIntervalIds.length?'Repair preview':'No contacts changed'):'Source until repaired'}</span></div>}
      {mode==='split'&&<div className="stage-divider"/>}
      <div className="stage-bottom"><div className="stage-foot-key"><span><i className="left-foot-key"/>Left foot</span><span><i className="right-foot-key"/>Right foot</span></div><div className="camera-presets">{['front','side','3/4'].map(v=><button key={v} disabled={!!error} onClick={()=>api.current?.camera(v)}>{v}</button>)}</div></div>
      <p id={descriptionId} className="visually-hidden">Drag to orbit; pinch or scroll to zoom. With the canvas focused, arrows orbit, plus and minus zoom, 1 front, 2 side, 3 perspective, 0 reset.</p>{error&&<div className="viewer-error" role="alert"><p>{error}</p><button className="secondary-button" onClick={()=>setRetry(n=>n+1)}>Retry viewer</button></div>}
    </div>

  </section>;
}
