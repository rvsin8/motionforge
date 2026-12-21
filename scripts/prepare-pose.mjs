import { mkdir, readdir, copyFile, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'public','pose');await mkdir(out,{recursive:true});
const source='https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const wasmDir=path.join(root,'node_modules/@mediapipe/tasks-vision/wasm');
const files=[];
for(const file of await readdir(wasmDir)){await copyFile(path.join(wasmDir,file),path.join(out,file));files.push(file);}
let available=true,error=null;
try {
  const response=await fetch(source,{signal:AbortSignal.timeout(45000)});if(!response.ok)throw new Error(`Model download HTTP ${response.status}`);
  const buffer=Buffer.from(await response.arrayBuffer());if(buffer.length<100000)throw new Error('Incomplete model download.');
  await writeFile(path.join(out,'pose_landmarker_lite.task'),buffer);files.push('pose_landmarker_lite.task');
}catch(e){available=false;error=String(e.message);console.error(error);}
const checksums=[];
for(const file of files){const data=await readFile(path.join(out,file));checksums.push({file:`/pose/${file}`,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});}
await writeFile(path.join(root,'public','pose-model-manifest.json'),JSON.stringify({schemaVersion:'motionforge/0.1.0',runtime:'@mediapipe/tasks-vision@0.10.22-rc.20250304',model:'Pose Landmarker Lite float16 v1',source,available,error,license:'Apache-2.0 (MediaPipe runtime); model terms: https://developers.google.com/terms/site-policies',files:checksums},null,2));
console.log(JSON.stringify({available,files:checksums.map(x=>({file:x.file,bytes:x.bytes})),totalBytes:checksums.reduce((s,x)=>s+x.bytes,0)}));
if(!available)process.exitCode=1;
