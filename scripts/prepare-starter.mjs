import fs from 'node:fs/promises';import {gzipSync,gunzipSync} from 'node:zlib';
const source=await fs.readFile('public/examples/contact-study.glb'),compressed=gzipSync(source,{level:9});
if(!gunzipSync(compressed).equals(source))throw Error('Starter compression changed source bytes.');
await fs.writeFile('public/examples/contact-study.glb.gz',compressed);
console.log(`Starter transfer: ${compressed.length} bytes; original GLB ${source.length} bytes retained.`);
