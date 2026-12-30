import fs from 'node:fs/promises';
import { ensureStarterGzip } from './starter-gzip.mjs';
const source = await fs.readFile('public/examples/contact-study.glb');
const compressed = await ensureStarterGzip('public/examples/contact-study.glb.gz', source);
console.log(`Starter transfer: ${compressed.length} bytes; original GLB ${source.length} bytes retained.`);
