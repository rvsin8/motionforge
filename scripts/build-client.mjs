// Existing esbuild toolchain, staged output: a failed build never removes the last good client.
import {build} from 'esbuild';import fs from 'node:fs/promises';import path from 'node:path';
import {createHash} from 'node:crypto';
const staged=path.resolve('.sites-runtime/client-candidate'),target=path.resolve('dist'),previous=path.resolve('.sites-runtime/client-previous');
await fs.rm(staged,{recursive:true,force:true});await fs.mkdir(staged,{recursive:true});
const result=await build({entryPoints:['src/main.tsx'],outdir:staged,entryNames:'assets/app-[hash]',chunkNames:'assets/chunk-[hash]',bundle:true,splitting:true,format:'esm',platform:'browser',mainFields:['browser','module','main'],target:'es2022',jsx:'automatic',minify:true,metafile:true,external:['/fonts/*'],define:{'process.env.NODE_ENV':'"production"'},legalComments:'eof',logLevel:'info'});
const entry=Object.entries(result.metafile.outputs).find(([file,info])=>info.entryPoint==='src/main.tsx'&&file.endsWith('.js'));if(!entry?.[1].cssBundle)throw Error('Client JS/CSS output missing');
await fs.cp('public',staged,{recursive:true});const media=JSON.parse(await fs.readFile('public/examples/reference-transcodes.json','utf8'));for(const entry of media.files){const bytes=await fs.readFile(path.join(staged,entry.file));if(bytes.length!==entry.bytes||createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error(`Incomplete reference media build: ${entry.file}. Finish asset preparation before building.`);}const href=file=>'/'+path.relative(staged,path.resolve(file)).split(path.sep).join('/');
const policy="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'";
const html=(await fs.readFile('index.html','utf8')).replace('<head>',`<head>\n<meta http-equiv="Content-Security-Policy" content="${policy}"/><meta name="referrer" content="strict-origin-when-cross-origin"/>`).replace('src="/src/main.tsx"',`src="${href(entry[0])}"`).replace('</head>',`<link rel="stylesheet" href="${href(entry[1].cssBundle)}"/>\n</head>`);await fs.writeFile(path.join(staged,'index.html'),html);
await fs.rm(previous,{recursive:true,force:true});let moved=false;try{await fs.rename(target,previous);moved=true;}catch(e){if(e.code!=='ENOENT')throw e;}
try{await fs.rename(staged,target);}catch(e){if(moved)await fs.rename(previous,target);throw e;}
console.log('Complete client build installed in dist.');
