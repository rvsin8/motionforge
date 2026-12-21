import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
async function study(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Confirm setup',exact:true}).click();
 await page.getByRole('button',{name:'Confirm rig & floor',exact:true}).click();
 if(await page.getByRole('button',{name:'Close setup',exact:true}).isVisible())await page.getByRole('button',{name:'Close setup',exact:true}).click();
 await page.getByRole('button',{name:'Approve all',exact:true}).click();
 await page.getByRole('button',{name:'Preview repair',exact:true}).click();
}
test('modeled sample repairs, verifies an export, and restores source history after reload',async({page})=>{
 await study(page);await expect(page.getByText('2 contact(s) corrected',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Export',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Verify & download',exact:true}).click();expect((await download).suggestedFilename()).toBe('motionforge-corrected.glb');await expect(page.getByText(/0 errors/)).toBeVisible();
 const backup=page.waitForEvent('download');await page.getByRole('button',{name:'ZIP',exact:true}).click();expect((await backup).suggestedFilename()).toContain('motionforge.zip');
 await page.reload();await expect(page.getByRole('button',{name:'Preview repair',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Preview repair',exact:true}).click();await expect(page.getByText('2 contact(s) corrected',{exact:true})).toBeVisible();
});
test('invalid import preserves current work and request failure provides retry',async({page})=>{
 await study(page);await page.getByLabel('Import GLB or project bundle',{exact:true}).setInputFiles({name:'broken.glb',mimeType:'model/gltf-binary',buffer:Buffer.from('bad')});await expect(page.locator('.toast.error')).toContainText(/GLB|glTF|file|short/i);await expect(page.getByRole('button',{name:'Recompute repair',exact:true})).toBeEnabled();
 await page.getByLabel('Import GLB or project bundle',{exact:true}).setInputFiles({name:'broken.motionforge.zip',mimeType:'application/zip',buffer:Buffer.from('not zip')});await expect(page.getByRole('button',{name:'Recompute repair',exact:true})).toBeEnabled();
});
test('offline edits remain local and reduced motion skips the trace opening',async({page,context})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await study(page);await expect(page.locator('.contact-opening')).toHaveCount(0);await context.setOffline(true);await expect(page.getByRole('status').filter({hasText:'Offline.'})).toBeVisible();
 await page.getByRole('button',{name:'Left contact 0.00 to 1.00 seconds, approved',exact:true}).press('Enter');await page.getByRole('checkbox',{name:'Approved',exact:true}).uncheck();await expect(page.getByText('1 approved',{exact:true})).toBeVisible();await context.setOffline(false);await page.reload();await expect(page.getByText('1 approved',{exact:true})).toBeVisible();
});
test('cold-start failure is recoverable and does not pretend to load a character',async({page})=>{
 await page.route('**/examples/contact-study.glb*',route=>route.fulfill({status:503,body:'Unavailable'}));await page.goto('/');await expect(page.getByText('No character loaded',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Retry sample',exact:true})).toBeEnabled();await page.unroute('**/examples/contact-study.glb*');await page.getByRole('button',{name:'Retry sample',exact:true}).click();await expect(page.getByRole('button',{name:'Confirm setup',exact:true})).toBeEnabled();
});
for(const width of [360,390,430,768,1024,1440])test(`reflow, targets and AA scan at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('/');await page.getByRole('button',{name:'Confirm setup',exact:true}).waitFor();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const speed=await page.locator('.speed-select').boundingBox(),timeline=await page.locator('.timeline-panel').boundingBox();expect(speed!.x).toBeGreaterThanOrEqual(timeline!.x);expect(speed!.x+speed!.width).toBeLessThanOrEqual(timeline!.x+timeline!.width);
 const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(audit.violations).toEqual([]);
 await page.evaluate(()=>document.documentElement.style.fontSize='200%');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('button',{name:'Confirm setup',exact:true}).click();const clip=page.getByRole('combobox',{name:'Animation clip',exact:true});await expect(clip).toBeVisible();
 const control=await clip.evaluate(e=>{const s=getComputedStyle(e),canvas=document.createElement('canvas'),context=canvas.getContext('2d')!;context.font=`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;const text=context.measureText((e as HTMLSelectElement).selectedOptions[0].text),glyphHeight=text.actualBoundingBoxAscent+text.actualBoundingBoxDescent;return {height:e.getBoundingClientRect().height,glyphHeight,needed:glyphHeight+parseFloat(s.paddingTop)+parseFloat(s.paddingBottom)+parseFloat(s.borderTopWidth)+parseFloat(s.borderBottomWidth)};});expect(control.glyphHeight).toBeGreaterThan(0);expect(control.height).toBeGreaterThanOrEqual(control.needed);
});
test('contact input can be cancelled without silently saving it',async({page})=>{
 await study(page);await page.getByRole('button',{name:'Left contact 0.00 to 1.00 seconds, approved',exact:true}).press('Enter');const start=page.getByRole('spinbutton',{name:'Contact start seconds',exact:true});await start.fill('0.25');await start.press('Escape');await expect(start).toHaveValue('0');await expect(page.getByRole('button',{name:'Left contact 0.00 to 1.00 seconds, approved',exact:true})).toBeVisible();
});
