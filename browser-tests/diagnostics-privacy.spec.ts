import {test,expect} from '@playwright/test';
import fs from 'node:fs/promises';

test('diagnostic download omits arbitrary and legacy messages without deleting old entries',async({page})=>{
 await page.goto('/');await expect(page.getByRole('button',{name:'Confirm setup',exact:true})).toBeEnabled();
 const marker='synthetic.person@example.test';
 await page.evaluate(marker=>{
  sessionStorage.setItem('motionforge:diagnostics:v1',JSON.stringify([{time:'2026-11-10T10:00:00.000Z',area:'workbench',message:`old ${marker}`} ]));
  window.dispatchEvent(new ErrorEvent('error',{message:`new ${marker} /home/synthetic/private.glb`}));
 },marker);
 const current=await page.evaluate(()=>sessionStorage.getItem('motionforge:diagnostics:v2'));expect(current).not.toContain(marker);expect(current).not.toContain('private.glb');
 await page.locator('.project-menu>summary').click();const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download diagnostics',exact:true}).click();const file=await pending;
 const text=await fs.readFile((await file.path())!,'utf8');expect(text).not.toContain(marker);expect(text).not.toContain('private.glb');expect(JSON.parse(text).errors.some((item:{code:string})=>item.code==='legacy')).toBe(true);
 const retained=await page.evaluate(()=>sessionStorage.getItem('motionforge:diagnostics:v1'));expect(retained).toContain(marker);
});
