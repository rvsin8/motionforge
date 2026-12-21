import {test,expect} from '@playwright/test';

test('repair changes reuse the live viewer and keep its original camera',async({page})=>{
 test.setTimeout(120000);await page.goto('/');const canvas=page.locator('.canvas-host canvas');await expect(canvas).toBeVisible();
 await page.getByRole('button',{name:'Confirm rig & floor',exact:true}).click();await page.getByRole('button',{name:'Approve all',exact:true}).click();await page.getByRole('button',{name:'Preview repair',exact:true}).click();await expect(page.getByText('2 contact(s) corrected',{exact:true})).toBeVisible();
 await canvas.evaluate((el:HTMLCanvasElement)=>{(window as any).__continuityCanvas=el;});await canvas.focus();await canvas.press('ArrowLeft');await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.getByLabel('Animation time',{exact:true}).fill('0.5');await canvas.scrollIntoViewIfNeeded();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const box=await canvas.boundingBox();expect(box).not.toBeNull();const left={x:box!.x,y:box!.y,width:Math.floor(box!.width/2),height:box!.height};const before=await page.screenshot({clip:left});
 await page.locator('.contact-block').first().click();const end=page.getByLabel('Contact end seconds',{exact:true});await end.fill('0.7');await end.press('Enter');await page.getByRole('button',{name:'Preview repair',exact:true}).click();await expect(page.getByText('2 contact(s) corrected',{exact:true})).toBeVisible();
 await page.getByLabel('Animation time',{exact:true}).fill('0.5');await canvas.scrollIntoViewIfNeeded();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 expect(await canvas.evaluate((el:HTMLCanvasElement)=>el===(window as any).__continuityCanvas)).toBe(true);
 const afterBox=await canvas.boundingBox();expect(afterBox).not.toBeNull();const afterLeft={x:afterBox!.x,y:afterBox!.y,width:Math.floor(afterBox!.width/2),height:afterBox!.height};expect((await page.screenshot({clip:afterLeft})).equals(before)).toBe(true);
});
