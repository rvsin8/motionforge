import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {strFromU8,unzipSync} from 'fflate';
import fs from 'node:fs/promises';

async function history(page:Page){
 const menu=page.locator('.project-menu');if(!await menu.evaluate((e:HTMLDetailsElement)=>e.open))await menu.locator('summary').click();
 await page.getByRole('button',{name:'History',exact:true}).click();await expect(page.locator('.revision-save-state')).toHaveText('Saved on this device');
}
async function checkpoint(page:Page,name:string){await page.getByLabel('Checkpoint name',{exact:true}).fill(name);await page.getByRole('button',{name:'Save checkpoint',exact:true}).click();await expect(page.getByText(/Checkpoint created as/)).toBeVisible();}
async function stored(page:Page){return page.evaluate(async()=>{const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('motionforge-lab',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});const row=await new Promise<any>((resolve,reject)=>{const r=db.transaction('projects').objectStore('projects').get('current');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();return {labels:row.project.revisions.map((r:any)=>r.label),source:Array.from(new Uint8Array(row.source)),settings:row.project.settings};});}

test('stale tab cannot overwrite a saved checkpoint and can recover its own backup',async({browser},info)=>{
 test.setTimeout(120000);
 const base=process.env.MF_BASE_URL??'http://127.0.0.1:4173';
 const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
 const first=await context.newPage();await first.goto(base);await history(first);
 const second=await context.newPage();await second.goto(base);await history(second);
 await checkpoint(first,'First tab checkpoint');await expect(first.locator('.revision-save-state')).toHaveText('Saved on this device');
 await checkpoint(second,'Second tab checkpoint');
 await expect(second.locator('.revision-save-state')).toContainText('Local saving unavailable',{timeout:12000});
 const protectedRecord=await stored(first);expect(protectedRecord.labels).toContain('Checkpoint: First tab checkpoint');expect(protectedRecord.labels).not.toContain('Checkpoint: Second tab checkpoint');
 await second.getByRole('button',{name:'Close dialog'}).click();await expect(second.locator('.save-conflict-notice')).toContainText('Another tab');
 const screenshotDir=`docs/next-phase/screenshots/hardening-conflict-${process.env.MF_ROUND??'local'}`;await fs.mkdir(screenshotDir,{recursive:true});await second.screenshot({path:`${screenshotDir}/conflict-1440.png`});
 await second.getByRole('button',{name:'Back up this session',exact:true}).click();const pending=second.waitForEvent('download');await second.getByRole('button',{name:'ZIP',exact:true}).click();
 const file=await pending;const path=info.outputPath('stale-tab.motionforge.zip');await file.saveAs(path);
 const files=unzipSync(new Uint8Array(await fs.readFile(path)));const project=JSON.parse(strFromU8(files['project.json']));
 expect(project.revisions.map((r:{label:string})=>r.label)).toContain('Checkpoint: Second tab checkpoint');expect(Array.from(files['source.glb'])).toEqual(protectedRecord.source);
 await second.reload();await history(second);await expect(second.locator('.history-list')).toContainText('First tab checkpoint');await expect(second.locator('.history-list')).not.toContainText('Second tab checkpoint');
 const clean=await browser.newContext({viewport:{width:1440,height:900}}),recovered=await clean.newPage();await recovered.goto(base);await expect(recovered.getByRole('button',{name:'Confirm setup',exact:true})).toBeEnabled();
 await recovered.getByLabel('Import GLB or project bundle',{exact:true}).setInputFiles(path);await history(recovered);
 await expect(recovered.locator('.history-list')).toContainText('Second tab checkpoint');const restored=await stored(recovered);expect(restored.source).toEqual(protectedRecord.source);expect(restored.settings).toEqual(project.settings);
 await clean.close();await context.close();
});

test('phone-sized conflict notice is readable and its backup action works with keyboard',async({browser})=>{
 test.setTimeout(120000);const base=process.env.MF_BASE_URL??'http://127.0.0.1:4173';
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),a=await context.newPage(),b=await context.newPage();
 await a.goto(base);await history(a);await b.goto(base);await history(b);
 await checkpoint(a,'Phone A');await expect(a.locator('.revision-save-state')).toHaveText('Saved on this device');await checkpoint(b,'Phone B');await expect(b.locator('.revision-save-state')).toContainText('Local saving unavailable');
 await b.getByRole('button',{name:'Close dialog'}).click();const notice=b.locator('.save-conflict-notice');await expect(notice).toBeVisible();
 const box=await notice.boundingBox();expect(box).not.toBeNull();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(390);
 const report=await new AxeBuilder({page:b}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();expect(report.violations).toEqual([]);
 const screenshotDir=`docs/next-phase/screenshots/hardening-conflict-${process.env.MF_ROUND??'local'}`;await fs.mkdir(screenshotDir,{recursive:true});await b.screenshot({path:`${screenshotDir}/conflict-390.png`});
 const backup=b.getByRole('button',{name:'Back up this session',exact:true});await backup.focus();await backup.press('Enter');await expect(b.getByRole('dialog',{name:'Export motion & evidence'})).toBeVisible();
 await context.close();
});

test('simultaneous writers retain one complete record and identify the losing tab',async({browser})=>{
 test.setTimeout(120000);const base=process.env.MF_BASE_URL??'http://127.0.0.1:4173';
 const context=await browser.newContext({viewport:{width:1440,height:900}}),a=await context.newPage(),b=await context.newPage();
 await a.goto(base);await history(a);await b.goto(base);await history(b);
 await Promise.all([checkpoint(a,'Concurrent A'),checkpoint(b,'Concurrent B')]);
 await expect.poll(async()=>{const states=await Promise.all([a.locator('.revision-save-state').innerText(),b.locator('.revision-save-state').innerText()]);return states.filter(s=>s.includes('Local saving unavailable')).length;},{timeout:15000}).toBe(1);
 const states=await Promise.all([a.locator('.revision-save-state').innerText(),b.locator('.revision-save-state').innerText()]);
 expect(states.filter(s=>s==='Saved on this device')).toHaveLength(1);
 const row=await stored(a);const hasA=row.labels.includes('Checkpoint: Concurrent A'),hasB=row.labels.includes('Checkpoint: Concurrent B');expect(Number(hasA)+Number(hasB)).toBe(1);
 const losing=states[0].includes('Local saving unavailable')?a:b;await losing.getByRole('button',{name:'Close dialog'}).click();await expect(losing.locator('.save-conflict-notice')).toBeVisible();
 await context.close();
});

test('legacy local record upgrades on a real edit without losing source or revisions',async({page})=>{
 await page.goto('/');await history(page);await checkpoint(page,'Legacy checkpoint');await expect(page.locator('.revision-save-state')).toHaveText('Saved on this device');
 const before=await stored(page);
 await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('motionforge-lab',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});await new Promise<void>((resolve,reject)=>{const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects'),r=store.get('current');r.onsuccess=()=>{const value=r.result;delete value.storageGeneration;store.put(value);};tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});db.close();});
 await page.reload();await history(page);await expect(page.locator('.history-list')).toContainText('Legacy checkpoint');await checkpoint(page,'After upgrade');await expect(page.locator('.revision-save-state')).toHaveText('Saved on this device');
 await page.reload();await history(page);const after=await stored(page);expect(after.source).toEqual(before.source);expect(after.labels).toContain('Checkpoint: Legacy checkpoint');expect(after.labels).toContain('Checkpoint: After upgrade');
 const generation=await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('motionforge-lab',1);r.onsuccess=()=>resolve(r.result);});const value=await new Promise<any>(resolve=>{const r=db.transaction('projects').objectStore('projects').get('current');r.onsuccess=()=>resolve(r.result);});db.close();return value.storageGeneration;});expect(generation).toMatch(/^[0-9a-f-]{36}$/i);
});

test('temporary storage failure keeps edits in memory and a later save retries them',async({page})=>{
 await page.goto('/');await history(page);await page.evaluate(()=>{const proto=IDBDatabase.prototype as any;proto.__releaseOriginalTransaction=proto.transaction;proto.transaction=function(...args:unknown[]){if(args[1]==='readwrite')throw new DOMException('Synthetic storage failure','QuotaExceededError');return proto.__releaseOriginalTransaction.apply(this,args);};});
 await checkpoint(page,'Offline write A');await expect(page.locator('.revision-save-state')).toContainText('Local saving unavailable');
 await page.evaluate(()=>{const proto=IDBDatabase.prototype as any;proto.transaction=proto.__releaseOriginalTransaction;delete proto.__releaseOriginalTransaction;});
 await checkpoint(page,'Retry write B');await expect(page.locator('.revision-save-state')).toHaveText('Saved on this device');
 await page.reload();await history(page);const row=await stored(page);expect(row.labels).toContain('Checkpoint: Offline write A');expect(row.labels).toContain('Checkpoint: Retry write B');
});
