import { SCHEMA_VERSION, type PoseOutput } from '../contracts';

export class PoseClient {
  private worker:Worker;
  private pending=new Map<string,{resolve:(value:any)=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
  private cancelled=false;
  private lifetime=new AbortController();
  constructor(private revision:number){
    // Classic worker is intentional: MediaPipe's pinned runtime uses importScripts.
    this.worker=new Worker('/pose-worker.js');
    this.worker.onmessage=(event)=>{
      const msg=event.data;if(msg.projectRevision!==this.revision||msg.schemaVersion!==SCHEMA_VERSION)return;
      const p=this.pending.get(msg.requestId);if(!p)return;clearTimeout(p.timer);this.pending.delete(msg.requestId);
      if(msg.type==='ERROR')p.reject(new Error(msg.payload.message));else if(msg.type==='RESULT')p.resolve(msg.payload);
    };
    this.worker.onerror=()=>this.cancel('The pose worker failed to start. Motion analysis remains available.');
  }
  private request(type:string,payload:unknown,transfer:Transferable[]=[]) {
    if(this.cancelled){for(const item of transfer)if('close' in item&&typeof item.close==='function')item.close();return Promise.reject(new Error('Pose analysis cancelled.'));}
    const requestId=crypto.randomUUID();
    return new Promise<any>((resolve,reject)=>{const timer=setTimeout(()=>{this.pending.delete(requestId);reject(new Error('Pose inference timed out. Motion analysis remains available.'));},60000);this.pending.set(requestId,{resolve,reject,timer});try{this.worker.postMessage({type,payload,requestId,projectRevision:this.revision,schemaVersion:SCHEMA_VERSION},transfer);}catch(e){clearTimeout(timer);this.pending.delete(requestId);for(const item of transfer)if('close' in item&&typeof item.close==='function')item.close();reject(e);}});
  }
  cancel(message='Pose analysis cancelled.') {
    this.cancelled=true;this.lifetime.abort();this.worker.terminate();for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(new Error(message));}this.pending.clear();
  }
  async analyze(video:HTMLVideoElement,onProgress:(progress:number)=>void):Promise<PoseOutput>{
    if(!Number.isFinite(video.duration)||video.duration<=0||video.duration>30)throw new Error('Reference videos must be at most 30 seconds.');
    const init=await this.request('INIT_POSE',{}),frames:PoseOutput['frames']=[];
    const count=Math.ceil(video.duration*15);
    for(let i=0;i<count;i++){
      if(this.cancelled)throw new Error('Pose analysis cancelled.');
      const t=Math.min(i/15,Math.max(0,video.duration-.001));
      await seekVideo(video,t,this.lifetime.signal);
      const bitmap=await createImageBitmap(video);
      const result=await this.request('ANALYZE_FRAMES',{bitmap,timestampMs:i*1000/15+1,videoTimeMs:t*1000},[bitmap]);
      frames.push(result.frame);onProgress((i+1)/count);
    }
    return {schemaVersion:SCHEMA_VERSION,modelHash:init.modelHash,frames,rateHz:15,durationS:video.duration};
  }
}
export function seekVideo(video:HTMLVideoElement,time:number,signal?:AbortSignal):Promise<void> {
  return new Promise((resolve,reject)=>{
    if(signal?.aborted){reject(new DOMException('Video seek cancelled.','AbortError'));return;}
    if(video.readyState>=2&&Math.abs(video.currentTime-time)<.0001){resolve();return;}
    const timer=setTimeout(()=>{cleanup();reject(new Error('The video decoder did not provide a frame.'));},12000);
    const cleanup=()=>{clearTimeout(timer);video.removeEventListener('seeked',done);video.removeEventListener('error',fail);signal?.removeEventListener('abort',abort);};
    const done=()=>{cleanup();resolve();};const fail=()=>{cleanup();reject(new Error('The reference video could not be decoded.'));};
    const abort=()=>{cleanup();reject(new DOMException('Video seek cancelled.','AbortError'));};signal?.addEventListener('abort',abort,{once:true});
    video.addEventListener('seeked',done,{once:true});video.addEventListener('error',fail,{once:true});video.currentTime=time;
  });
}
