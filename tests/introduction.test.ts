import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const imagePath='/artwork/Motionforge_Contact_1600x1000.png';
const origin='https://motionforge-ravneet-lab.rvsin8.chatgpt.site';

it('preserves the supplied contact illustration byte-for-byte at 1600 by 1000',()=>{
  const bytes=readFileSync(`public${imagePath}`);
  expect(bytes.subarray(1,4).toString()).toBe('PNG');
  expect(bytes.readUInt32BE(16)).toBe(1600);
  expect(bytes.readUInt32BE(20)).toBe(1000);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe('bf8bbc00a9a7ffbf29789980c002c7a0de6e94f9912127d6603b199a86eba5c4');
});

it('uses the same deployed asset for social metadata',()=>{
  const html=readFileSync('index.html','utf8');
  expect(html).toContain(`<meta property="og:image" content="${origin}${imagePath}"/>`);
  expect(html).toContain(`<meta name="twitter:image" content="${origin}${imagePath}"/>`);
  expect(html).toContain('<meta property="og:image:width" content="1600"/>');
  expect(html).toContain('<meta property="og:image:height" content="1000"/>');
});

it('reserves the intact image aspect ratio and distinguishes illustration from measured results',()=>{
  const app=readFileSync('src/App.tsx','utf8');
  const css=readFileSync('src/introduction.css','utf8');
  expect(app).toContain(`src="${imagePath}" width="1600" height="1000"`);
  expect(app).toContain('Illustration only. Review your clip and its measured results');
  expect(css).toContain('aspect-ratio:8/5');
  expect(css).toContain('object-fit:contain');
  expect(css).not.toContain('object-fit:cover');
});
