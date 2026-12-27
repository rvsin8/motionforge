import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import palette from '../public/palette.json';
it('preserves the original artwork palette in the unchanged style layers',()=>{
 const allowed=new Set(Object.values(palette.colors).map(c=>c.hex.toUpperCase()));
 expect(allowed.size).toBe(15);
 for(const file of ['src/styles.css','src/workbench.css','src/palette.css','src/clean.css','src/typography.css','src/phase.css','src/review.css','src/introduction.css','src/contact-score.css','src/components/Reference.tsx','public/favicon.svg']){
  const text=readFileSync(file,'utf8');
  const literals=[...(text.match(/#[\da-f]{3,8}\b/gi)??[]),...(text.match(/0x[\da-f]{6}\b/gi)??[]).map(s=>'#'+s.slice(2))];
  for(const hex of literals)expect(allowed.has(hex.toUpperCase()),`${file}: ${hex}`).toBe(true);
 }
});

const studio=readFileSync('src/studio.css','utf8');
function token(name:string):string {
 const found=studio.match(new RegExp('--'+name+'\\s*:\\s*(#[0-9a-f]{6})\\b','i'));
 if(!found) throw new Error('Missing studio color: '+name);
 return found[1];
}
function luminance(hex:string):number {
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
function contrast(a:string,b:string):number {
 const [x,y]=[luminance(a),luminance(b)].sort((u,v)=>v-u);
 return (x+.05)/(y+.05);
}
it('defines readable workstation text, buttons and contact graph colors',()=>{
 const check=(a:string,b:string)=>expect(contrast(a,b),a+' on '+b).toBeGreaterThanOrEqual(4.5);
 check(token('studio-ink'),token('studio-surface'));
 check(token('studio-muted'),token('studio-panel'));
 check(token('studio-accent'),token('studio-chrome'));
 check('#ffffff',token('studio-action'));
 check('#f7fafb',token('studio-navy'));
 check(token('studio-graph-original'),token('studio-surface'));
 check(token('studio-graph-corrected'),token('studio-surface'));
});
it('keeps the left and right viewport legend in agreement with the real markers and paths',()=>{
 const viewer=readFileSync('src/components/Viewer.tsx','utf8');
 const fields=Array.from(viewer.matchAll(/color:foot==='left'\?(0x[0-9a-f]{6}):(0x[0-9a-f]{6})/gi));
 expect(fields.length).toBe(2);
 for(const [,l,r] of fields) {
  expect(studio).toContain('background: #'+l.slice(2));
  expect(studio).toContain('background: #'+r.slice(2));
 }
 expect(viewer).toContain('scene.background=new THREE.Color(0x182732)');
 expect(studio).toContain('background: #182732');
});
