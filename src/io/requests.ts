export function abortableDelay(ms:number,signal?:AbortSignal):Promise<void>{
 return new Promise((resolve,reject)=>{const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new DOMException('Request cancelled.','AbortError'));};const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});});
}
/** Retry transient static-asset failures only. Cancellation always wins. */
export async function fetchAsset(url:string,signal?:AbortSignal,fetcher:typeof fetch=fetch,wait=abortableDelay):Promise<Response>{
 for(let attempt=0;attempt<3;attempt++){
  signal?.throwIfAborted();
  try{const response=await fetcher(url,{signal});if(response.ok||![408,429,500,502,503,504].includes(response.status)||attempt===2)return response;await response.body?.cancel();}
  catch(error){if(signal?.aborted||attempt===2)throw error;}
  await wait(200*2**attempt,signal);
 }
 throw new Error('Asset request could not complete.');
}
