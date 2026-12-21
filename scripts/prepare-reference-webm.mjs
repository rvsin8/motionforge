// Compatibility transcodes of the same credited footage; no generated frames or inference.
import {spawnSync} from 'node:child_process';import fs from 'node:fs';import {createHash} from 'node:crypto';
const entries=[];fs.mkdirSync('.sites-runtime/transcodes',{recursive:true});
for(const name of ['reference','reference-side','reference-occluded']){
 const source=`public/examples/${name}.mp4`,output=`.sites-runtime/transcodes/${name}.webm`;
 if(!fs.existsSync(source))throw Error(`Missing licensed source ${source}`);
 const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',source,'-t','6','-an','-c:v','libvpx-vp9','-b:v','0','-crf','34','-map_metadata','-1',output],{stdio:'inherit'});
 if(result.status!==0)throw Error(`WebM transcode failed for ${source}`);
 console.log(`${output}: ${fs.statSync(output).size} bytes`);
 entries.push({file:`examples/${name}.webm`,source:`examples/${name}.mp4`,sha256:createHash('sha256').update(fs.readFileSync(output)).digest('hex'),bytes:fs.statSync(output).size,sourceSha256:createHash('sha256').update(fs.readFileSync(source)).digest('hex')});
}
for(const entry of entries)fs.copyFileSync(`.sites-runtime/transcodes/${entry.file.split('/').pop()}`,`public/${entry.file}`);
fs.writeFileSync('public/examples/reference-transcodes.json',JSON.stringify({format:'VP9 WebM',durationS:6,license:'Same as the credited MP4 source; see ATTRIBUTIONS.md',files:entries},null,2)+'\n');
