export function validateReferenceMetadata(size:number,duration:number,width:number,height:number){
 if(!Number.isFinite(size)||size<=0||size>100*1024*1024)throw new Error('Choose a nonempty reference video up to 100 MB.');
 if(!Number.isFinite(duration)||duration<=0||duration>30||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error('Choose a decodable video between 0 and 30 seconds.');
}
/** Decode before replacing a valid reference. Abort revokes all temporary resources. */
export function inspectReference(file:Blob,signal:AbortSignal):Promise<void>{
 if(file.size<=0||file.size>100*1024*1024)return Promise.reject(new Error('Choose a nonempty reference video up to 100 MB.'));
 return new Promise((resolve,reject)=>{
  const video=document.createElement('video'),url=URL.createObjectURL(file);
  const cleanup=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);video.removeEventListener('loadeddata',ready);video.removeEventListener('error',fail);video.removeAttribute('src');video.load();URL.revokeObjectURL(url);};
  const fail=()=>{cleanup();reject(new Error('This video could not be decoded. Try a browser-supported MP4 or WebM; your previous reference is unchanged.'));};
  const abort=()=>{cleanup();reject(new DOMException('Reference loading cancelled.','AbortError'));};
  const ready=()=>{try{validateReferenceMetadata(file.size,video.duration,video.videoWidth,video.videoHeight);cleanup();resolve();}catch(e){cleanup();reject(e);}};
  const timer=setTimeout(fail,12000);video.muted=true;video.preload='auto';video.addEventListener('loadeddata',ready,{once:true});video.addEventListener('error',fail,{once:true});signal.addEventListener('abort',abort,{once:true});
  if(signal.aborted){abort();return;}video.src=url;video.load();
 });
}
