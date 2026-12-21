import { build } from 'esbuild';
await build({entryPoints:['src/pose/worker.ts'],outfile:'public/pose-worker.js',bundle:true,format:'iife',target:'es2022',minify:true,legalComments:'eof'});
