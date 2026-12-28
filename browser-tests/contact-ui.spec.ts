import {test,expect} from '@playwright/test';
test('contact manipulation cancels, reverses, edits by keyboard and preserves source across undo/reload',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Confirm setup',exact:true}).click();await page.getByRole('button',{name:'Confirm rig & floor',exact:true}).click();await page.getByRole('button',{name:'Approve all',exact:true}).click();
 const band=page.locator('.contact-block').first();await band.click();const start=page.getByLabel('Contact start seconds',{exact:true}),end=page.getByLabel('Contact end seconds',{exact:true});await end.fill('.7');await end.press('Enter');await band.focus();await page.keyboard.press('ArrowRight');await expect(start).toHaveValue('0.01667');await page.keyboard.press('ArrowLeft');await expect(start).toHaveValue('0');
 const beforeTime=await page.getByLabel('Animation time',{exact:true}).inputValue();const before=await band.getAttribute('aria-label'),box=(await band.boundingBox())!;await start.focus();await page.mouse.move(box.x+box.width/2,box.y+22);await page.mouse.down();await page.mouse.move(box.x+box.width/2+40,box.y+22,{steps:8});await page.keyboard.press('Escape');await page.mouse.up();await expect(band).toHaveAttribute('aria-label',before!);await expect(start).toHaveValue('0');await expect(page.getByLabel('Animation time',{exact:true})).toHaveValue(beforeTime);await start.fill('-1');await start.press('Enter');await expect(page.locator('.number-field.invalid em')).toContainText('≤ 0.68');await start.focus();await start.press('Escape');
 await page.mouse.move(box.x+box.width/2,box.y+22);await page.mouse.down();await page.mouse.move(box.x+box.width/2+40,box.y+22,{steps:8});await page.mouse.move(box.x+box.width/2+20,box.y+22,{steps:4});await page.mouse.up();const final=await start.inputValue();expect(Number(final)).toBeGreaterThan(0);await page.getByRole('button',{name:'Undo revision',exact:true}).first().click();await band.click();await expect(start).toHaveValue('0');await expect(end).toHaveValue('0.7');await page.waitForTimeout(600);await page.reload();await expect(page.locator('.contact-block').first()).toHaveAttribute('aria-label',/0.00 to 0.70/);
});
test('reference navigation waits for the actual source installation',async({page})=>{
 let release!:()=>void;const pending=new Promise<void>(r=>{release=r;});await page.route('**/examples/contact-study.glb.gz',async route=>{await pending;await route.continue();});await page.goto('/',{waitUntil:'domcontentloaded'});await expect(page.getByRole('button',{name:'Reference',exact:true})).toBeDisabled();release();await expect(page.getByRole('button',{name:'Reference',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Reference',exact:true}).click();await expect(page.getByRole('button',{name:'Load licensed sample',exact:true})).toBeEnabled();
});

test('double-clicking a contact does not duplicate it; adding at clip end selects a valid contact',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Confirm setup',exact:true}).click();await page.getByRole('button',{name:'Confirm rig & floor',exact:true}).click();
 const bands=page.locator('.contact-block'),count=await bands.count();
 await bands.first().dblclick();await expect(bands).toHaveCount(count);
 await page.getByRole('button',{name:'Go to end'}).click();await page.getByRole('button',{name:'Add contact',exact:true}).click();
 await expect(bands).toHaveCount(count+1);
 const start=Number(await page.getByLabel('Contact start seconds',{exact:true}).inputValue()),end=Number(await page.getByLabel('Contact end seconds',{exact:true}).inputValue());
 expect(start).toBeGreaterThanOrEqual(0);expect(end).toBeGreaterThan(start);
});

test('losing capture restores a moved contact and other pointers do not cancel it',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Confirm setup',exact:true}).click();await page.getByRole('button',{name:'Confirm rig & floor',exact:true}).click();
 const band=page.locator('.contact-block').first();await band.click();
 const before=await band.getAttribute('aria-label'),box=(await band.boundingBox())!;
 const time=await page.getByLabel('Animation time',{exact:true}).inputValue();
 await page.mouse.move(box.x+box.width/2,box.y+22);await page.mouse.down();await page.mouse.move(box.x+box.width/2+20,box.y+22,{steps:4});
 await band.evaluate(el=>window.dispatchEvent(new PointerEvent('pointercancel',{pointerId:99})));
 await expect(page.locator('.timeline-panel')).toHaveClass(/is-planting/);
 await band.evaluate(el=>el.dispatchEvent(new PointerEvent('lostpointercapture',{pointerId:1})));
 await page.mouse.up();await expect(page.locator('.timeline-panel')).not.toHaveClass(/is-planting/);
 await expect(band).toHaveAttribute('aria-label',before!);await expect(page.getByLabel('Animation time',{exact:true})).toHaveValue(time);
});
