// Keep preview and child QA in one execution/network namespace; no fixed external port.
import {preview,createServer} from 'vite';import {spawn,execFile} from 'node:child_process';
const args=process.argv.slice(2),dev=args[0]==='--dev';if(dev)args.shift();if(!args.length)throw Error('Pass a QA command, e.g. node scripts/screenshots.mjs run-2-round-1');
const server=dev?await createServer({server:{host:'127.0.0.1',port:4187,strictPort:false}}):await preview({preview:{host:'127.0.0.1',port:4187,strictPort:false}});if(dev)await server.listen();
const address=server.httpServer.address(),base=`http://127.0.0.1:${address.port}`;
try{await new Promise((resolve,reject)=>execFile('curl',['--noproxy','127.0.0.1','--fail','--show-error','-I',base],(e,out)=>{if(e)reject(e);else{process.stdout.write(out);resolve();}}));const code=await new Promise((resolve,reject)=>{const child=spawn(args[0],args.slice(1),{stdio:'inherit',env:{...process.env,MF_BASE_URL:base}});child.on('error',reject);child.on('exit',code=>resolve(code??1));});process.exitCode=code;}finally{if(dev)await server.close();else await new Promise(r=>server.httpServer.close(r));}
