import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import palette from '../public/palette.json';
it('uses only the 15 sampled hex colors in the interface and viewer decorations',()=>{
 const allowed=new Set(Object.values(palette.colors).map(c=>c.hex.toUpperCase()));
 expect(allowed.size).toBe(15);
 for(const file of ['src/styles.css','src/workbench.css','src/palette.css','src/clean.css','src/typography.css','src/phase.css','src/review.css','src/introduction.css','src/contact-score.css','src/components/Viewer.tsx','src/components/Timeline.tsx','src/components/Reference.tsx','public/favicon.svg','index.html']){
  const text=readFileSync(file,'utf8');
  const literals=[...(text.match(/#[\da-f]{3,8}\b/gi)??[]),...(text.match(/0x[\da-f]{6}\b/gi)??[]).map(s=>'#'+s.slice(2))];
  for(const hex of literals)expect(allowed.has(hex.toUpperCase()),`${file}: ${hex}`).toBe(true);
 }
});
