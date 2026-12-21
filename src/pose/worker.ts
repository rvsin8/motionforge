import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { SCHEMA_VERSION } from '../contracts';
import {fetchAsset} from '../io/requests';

let detector:PoseLandmarker|null=null;
let modelHash='';
let lastTimestamp=-1;
const ctx=self as unknown as DedicatedWorkerGlobalScope;
ctx.onmessage=async(event:MessageEvent)=>{
  const {type,requestId,projectRevision,payload,schemaVersion}=event.data;
  const send=(type:string,payload:unknown)=>ctx.postMessage({type,requestId,projectRevision,schemaVersion:SCHEMA_VERSION,payload});
  if(schemaVersion!==SCHEMA_VERSION){send('ERROR',{message:'Unsupported pose worker schema.'});return;}
  try {
    if(type==='INIT_POSE') {
      detector?.close();detector=null;
      const response=await fetchAsset('/pose-model-manifest.json');if(!response.ok)throw new Error('The pose model manifest is unavailable.');
      const manifest=await response.json();if(!manifest.available)throw new Error('The pose model assets are unavailable. Run npm run assets:setup.');
      if(!Array.isArray(manifest.files)||manifest.files.length>20)throw new Error('The pose manifest is invalid.');
      const entry=manifest.files.find((x:{file:string})=>typeof x?.file==='string'&&x.file.endsWith('.task'));if(!entry||!/^\/pose\/[\w-]+\.task$/.test(entry.file)||!/^[a-f0-9]{64}$/i.test(entry.sha256)||!Number.isInteger(entry.bytes)||entry.bytes<=0||entry.bytes>10*1024*1024)throw new Error('The pose model entry is invalid.');
      const modelResponse=await fetchAsset(entry.file);if(!modelResponse.ok)throw new Error('The pose model could not be loaded.');
      const bytes=await modelResponse.arrayBuffer(),hash=await crypto.subtle.digest('SHA-256',bytes);
      modelHash=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
      if(bytes.byteLength!==entry.bytes||modelHash!==entry.sha256)throw new Error('The pose model checksum does not match the pinned manifest.');
      const vision=await FilesetResolver.forVisionTasks('/pose');
      detector=await PoseLandmarker.createFromOptions(vision,{baseOptions:{modelAssetBuffer:new Uint8Array(bytes),delegate:'CPU'},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.5,minPosePresenceConfidence:.5,minTrackingConfidence:.5,outputSegmentationMasks:false});
      lastTimestamp=-1;send('RESULT',{ready:true,modelHash});
    } else if(type==='ANALYZE_FRAMES') {
      const bitmap=payload.bitmap as ImageBitmap;
      try {
        if(!detector)throw new Error('Pose inference is not initialized.');
        if(payload.timestampMs<=lastTimestamp)throw new Error('Video frame timestamps must increase monotonically.');
        lastTimestamp=payload.timestampMs;
        const start=performance.now(),result=detector.detectForVideo(bitmap,payload.timestampMs);
        send('RESULT',{modelHash,frame:{videoTimeMs:payload.videoTimeMs,inferenceTimeMs:performance.now()-start,landmarks:(result.landmarks[0]??[]).map(p=>({x:p.x,y:p.y,z:p.z,visibility:p.visibility??0}))}});
      }finally{bitmap.close();}
    } else if(type==='CANCEL'){detector?.close();detector=null;send('RESULT',{cancelled:true});}
    else throw new Error('Unsupported pose worker request.');
  }catch(error){send('ERROR',{message:error instanceof Error?error.message:String(error)});}
};
