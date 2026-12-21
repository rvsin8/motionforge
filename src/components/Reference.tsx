import {useEffect,useRef,useState} from 'react';
import {Check, Film,  Play, Square, AlertCircle, Crosshair, Download} from '../icons';
import type {Landmark,PoseOutput,Settings} from '../contracts';
import {PoseClient} from '../pose/client';
import {downloadFile} from '../io/export';
import {NumberField} from './Fields';
import {fetchAsset} from '../io/requests';
import {inspectReference} from '../pose/reference-media';
import {recordError} from '../io/diagnostics';

const CONNECTIONS=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[27,29],[29,31],[27,31],[24,26],[26,28],[28,30],[30,32],[28,32]];
export const visibleConnection=(landmarks:Landmark[],a:number,b:number)=>!!landmarks[a]&&!!landmarks[b]&&landmarks[a].visibility>=.5&&landmarks[b].visibility>=.5;
export function kneeAngle(p:Landmark[],indices:number[]):number|null {
  const [a,b,c]=indices.map(i=>p[i]);if(!a||!b||!c||[a,b,c].some(v=>v.visibility<.5))return null;
  const ux=a.x-b.x,uy=a.y-b.y,vx=c.x-b.x,vy=c.y-b.y,den=Math.hypot(ux,uy)*Math.hypot(vx,vy);if(den<1e-6)return null;
  return Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/den)))*180/Math.PI;
}
interface Props{reference:Blob|null;pose:PoseOutput|null;onReference:(v:Blob|null,name:string)=>void;onPose:(v:PoseOutput|null)=>void;time:number;revision:number;alignment:Settings['referenceAlignment'];onAlignment:(a:Settings['referenceAlignment'])=>void;onError:(message:string)=>void;}
export function ReferencePanel({reference,pose,onReference,onPose,time,revision,alignment,onAlignment,onError}:Props){
  const [expanded,setExpanded]=useState(false);
  const input=useRef<HTMLInputElement>(null),video=useRef<HTMLVideoElement>(null),overlay=useRef<HTMLCanvasElement>(null),client=useRef<PoseClient|null>(null);
  const [url,setUrl]=useState(''),[status,setStatus]=useState<'not_loaded'|'ready'|'running'|'complete'|'cancelled'|'unavailable'|'failed'>('not_loaded'),[progress,setProgress]=useState(0),[duration,setDuration]=useState(0),[aspect,setAspect]=useState(16/9),[message,setMessage]=useState(''),[manifest,setManifest]=useState<any>(null),[sample,setSample]=useState('reference.webm');
  const statusRef=useRef(status);statusRef.current=status;
  const loadingController=useRef<AbortController|null>(null),loadId=useRef(0),runId=useRef(0),[loading,setLoading]=useState(false),[ready,setReady]=useState(false);
  useEffect(()=>()=>{loadId.current++;runId.current++;loadingController.current?.abort();},[]);
  useEffect(()=>{void fetch('/pose-model-manifest.json').then(r=>r.json()).then(setManifest).catch(()=>setManifest({available:false}));},[]);
  useEffect(()=>{runId.current++;client.current?.cancel();client.current=null;setReady(false);if(reference){const objectUrl=URL.createObjectURL(reference);setUrl(objectUrl);setStatus(pose?'complete':'ready');return()=>URL.revokeObjectURL(objectUrl);}setUrl('');setStatus('not_loaded');},[reference]);
  useEffect(()=>{if(pose)setStatus('complete');},[pose]);
  useEffect(()=>{if(statusRef.current==='running'){runId.current++;client.current?.cancel();client.current=null;setStatus('cancelled');setMessage('Project revision changed. Start pose analysis again.');}return()=>{runId.current++;client.current?.cancel();client.current=null;};},[revision]);
  const videoTime=Math.max(0,Math.min(duration, time*alignment.ratio+alignment.offsetS));
  const frame=pose?.frames.reduce((best,f)=>Math.abs(f.videoTimeMs-videoTime*1000)<Math.abs(best.videoTimeMs-videoTime*1000)?f:best,pose.frames[0]);
  useEffect(()=>{const v=video.current;if(v&&v.readyState>=2&&status!=='running'&&Math.abs(v.currentTime-videoTime)>.04)v.currentTime=videoTime;},[videoTime,status,url]);
  useEffect(()=>{
    const c=overlay.current,v=video.current;if(!c||!v)return;
    c.width=v.videoWidth||1280;c.height=v.videoHeight||720;const ctx=c.getContext('2d');if(!ctx)return;ctx.clearRect(0,0,c.width,c.height);
    if(!frame||status==='running')return;
    const p=frame.landmarks;ctx.lineWidth=Math.max(2,c.width/350);ctx.strokeStyle='#EEE2CA';ctx.fillStyle='#F8F2E4';
    for(const [a,b] of CONNECTIONS){if(!visibleConnection(p,a,b))continue;ctx.beginPath();ctx.moveTo(p[a].x*c.width,p[a].y*c.height);ctx.lineTo(p[b].x*c.width,p[b].y*c.height);ctx.stroke();}
    for(const i of [11,12,13,14,15,16,23,24,25,26,27,28,29,30,31,32]){if(!p[i]||p[i].visibility<.5)continue;ctx.beginPath();ctx.arc(p[i].x*c.width,p[i].y*c.height,Math.max(2,c.width/200),0,Math.PI*2);ctx.fill();}
  },[frame,url,status]);
  async function loadFile(file:Blob|null,name:string,samplePath?:string){
    const token=++loadId.current;loadingController.current?.abort();const controller=new AbortController();loadingController.current=controller;setLoading(true);setMessage('');
    try{if(samplePath){const r=await fetchAsset(samplePath,controller.signal);if(!r.ok)throw new Error(`The reference sample is unavailable (HTTP ${r.status}). Try loading it again.`);file=await r.blob();}if(!file)throw new Error('Choose a reference video.');await inspectReference(file,controller.signal);if(token!==loadId.current||controller.signal.aborted)return;onPose(null);onReference(file,name);}
    catch(e){if(token!==loadId.current||controller.signal.aborted)return;const text=e instanceof Error?e.message:String(e);setMessage(text);recordError(text,'reference-load');onError(text);}
    finally{if(token===loadId.current)setLoading(false);}
  }
  async function analyze(){
    if(!video.current||!reference||!ready||loading||statusRef.current==='running')return;
    if(!manifest?.available){setStatus('unavailable');setMessage('Pose model assets are unavailable. Character analysis still works.');return;}
    const token=++runId.current;setStatus('running');setProgress(0);setMessage('');let runner:PoseClient|null=null;
    try{runner=new PoseClient(revision);client.current=runner;const result=await runner.analyze(video.current,p=>{if(token===runId.current)setProgress(p);});if(token!==runId.current||client.current!==runner)return;onPose(result);setStatus('complete');}
    catch(e){if(token!==runId.current)return;const text=e instanceof Error?e.message:String(e);setStatus('failed');setMessage(`${text}${pose?' Previous completed landmarks are retained.':''}`);recordError(text,'pose-inference');}
    finally{runner?.cancel();if(client.current===runner)client.current=null;}
  }
  const left=frame?kneeAngle(frame.landmarks,[23,25,27]):null,right=frame?kneeAngle(frame.landmarks,[24,26,28]):null;
  return <div className={`reference-panel ${expanded?'expanded':''}`}>
    <button className="secondary-button reference-expand" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Return to sidebar':'Expand video review'}</button>
    <div className="section-head"><span className="step-number">OPTIONAL</span><h3>Reference video</h3></div>
    <p className="panel-description">Compare timing and projected pose with one visible person. Footage stays on this device.</p>{loading&&<div className="work-status" role="status"><span>Loading reference… Your current reference stays intact.</span><button className="secondary-button" onClick={()=>{loadId.current++;loadingController.current?.abort();setLoading(false);setMessage('Reference loading cancelled.');}}>Cancel loading</button></div>}{!reference&&message&&<p className="inline-warning" role="status">{message}</p>}
    <input type="file" accept="video/*" ref={input} className="hidden-input" aria-label="Import reference video" onChange={e=>{const f=e.target.files?.[0];if(f)void loadFile(f,f.name);e.target.value='';}}/>
    {!reference?<button className="upload-zone video-upload" disabled={loading} onClick={()=>input.current?.click()}><Film size={23}/><strong>Add a reference clip</strong><span>MP4, MOV or WebM · ≤ 30 s / 100 MB</span><span className="small-button">Choose video</span></button>:<>
      <div className="reference-video" style={{aspectRatio:aspect}}><video ref={video} src={url} muted playsInline preload="auto" onLoadedData={()=>setReady(true)} onLoadedMetadata={e=>{const v=e.currentTarget;setDuration(v.duration);setAspect(v.videoWidth/v.videoHeight||16/9);if(!Number.isFinite(v.duration)||v.duration>30||v.duration<=0){onError('Reference clips must be between 0 and 30 seconds.');onReference(null,'');}}} onError={()=>{setReady(false);setStatus('failed');setMessage('This video codec could not be decoded in your browser.');}}/><canvas ref={overlay} aria-label="Actual pose inference overlay"/></div>
      <div className="video-meta"><span>{duration.toFixed(2)} s · {(reference.size/1024/1024).toFixed(1)} MB</span><button className="text-button" disabled={loading} onClick={()=>input.current?.click()}>Replace</button></div>
      {status==='running'?<><div className="inference-progress"><span style={{width:`${progress*100}%`}}/></div><button className="secondary-button full" onClick={()=>{runId.current++;client.current?.cancel();client.current=null;setStatus('cancelled');setMessage('Analysis cancelled. No incomplete landmarks were retained.');}}><Square size={13}/>Cancel · {Math.round(progress*100)}%</button></>:<button className="primary-button full" disabled={!ready||loading} onClick={()=>void analyze()}><Crosshair size={15}/>{pose?'Run inference again':'Analyze reference'}</button>}
      {message&&<p className="inline-warning" role="status"><AlertCircle size={14}/>{message}</p>}
      {pose&&<div className="pose-status"><span><Check size={13}/>{status!=='complete'?'Previous result · ':''}{pose.frames.length} inferred frames · 15 Hz</span><button className="icon-button" title="Download pose landmarks" aria-label="Download pose landmarks" onClick={()=>downloadFile('motionforge-pose.json',JSON.stringify(pose,null,2),'application/json')}><Download size={14}/></button></div>}
      <div className="subsection"><h4>Manual alignment</h4><NumberField label="Time offset" unit="s" value={alignment.offsetS} onCommit={offsetS=>onAlignment({...alignment,offsetS})} min={-30} max={30}/><NumberField label="Playback ratio" unit="×" value={alignment.ratio} min={.1} max={4} step={.05} onCommit={ratio=>onAlignment({...alignment,ratio})}/><p className="field-help">Video time = animation time × ratio + offset.</p></div>
      {pose&&<div className="projected-angles"><h4>Projected knee angles</h4><div><span>Left <strong>{left===null?'Missing':`${left.toFixed(1)}°`}</strong></span><span>Right <strong>{right===null?'Missing':`${right.toFixed(1)}°`}</strong></span></div><p>Image-plane angles. Perspective can distort these values.</p></div>}
    </>}
    <label className="select-field sample-picker"><span>Licensed test footage</span><select value={sample} onChange={e=>setSample(e.target.value)}><option value="reference.webm">Beach walk · 6 s</option><option value="reference-side.webm">Park walk · 6 s</option><option value="reference-occluded.webm">Induced occlusion · 6 s</option></select></label>
    <button className="text-button sample-video-button" disabled={loading} onClick={()=>void loadFile(null,'Licensed reference sample',`/examples/${sample}`)}><Play size={12}/>Load licensed sample</button>
    <p className="sample-attribution">Beach: <a href="https://commons.wikimedia.org/wiki/File:Walking_in_the_sands.webm" target="_blank" rel="noreferrer">sgu18ify</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>. Park: <a href="https://commons.wikimedia.org/wiki/File:Fit_walking.webmhd.webm" target="_blank" rel="noreferrer">Msrmesa</a>, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>. Muted, resized excerpts; the occlusion test adds a lower-body mask.</p>
    <div className="reference-note"><strong>{status==='running'?'Running local inference':manifest?.available?'Pose assets available':'Pose model unavailable'}</strong><span>MediaPipe Pose Landmarker Lite. Lines break below 50% landmark visibility. Video coordinates do not provide calibrated 3D error.</span></div>
  </div>;
}
