import {test,expect} from '@playwright/test';
import {strFromU8,unzipSync} from 'fflate';
import fs from 'node:fs/promises';

test('project backup survives an isolated database wipe and import',async({page},info)=>{
 test.setTimeout(120000);await page.goto('/');await expect(page.getByRole('button',{name:'Confirm setup',exact:true})).toBeEnabled();
 await page.locator('.project-menu>summary').click();await page.getByRole('button',{name:'History',exact:true}).click();await expect(page.locator('.revision-save-state')).toHaveText('Saved on this device');
 await page.getByLabel('Checkpoint name',{exact:true}).fill('Isolated recovery checkpoint');await page.getByRole('button',{name:'Save checkpoint',exact:true}).click();await expect(page.locator('.revision-save-state')).toHaveText('Saved on this device');
 await page.getByRole('button',{name:'Close dialog'}).click();await page.getByRole('button',{name:'Export',exact:true}).click();const pending=page.waitForEvent('download');await page.getByRole('button',{name:'ZIP',exact:true}).click();
 const path=info.outputPath('recovery.motionforge.zip');await(await pending).saveAs(path);const files=unzipSync(new Uint8Array(await fs.readFile(path)));const project=JSON.parse(strFromU8(files['project.json']));
 await page.getByRole('button',{name:'Close dialog'}).click();await page.waitForTimeout(500);
 await page.evaluate(async()=>{await new Promise<void>((resolve,reject)=>{const req=indexedDB.deleteDatabase('motionforge-lab');req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Isolated database deletion blocked'));});});
 await page.reload();await expect(page.getByRole('button',{name:'Confirm setup',exact:true})).toBeEnabled();
 await page.getByLabel('Import GLB or project bundle',{exact:true}).setInputFiles(path);await expect(page.getByText('Project source, calibration, contacts, and revisions restored.',{exact:true})).toBeVisible();
 await expect(page.locator('.storage-state')).toHaveText('Saved on this device');
 const saved=await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open('motionforge-lab',1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});const row=await new Promise<any>((resolve,reject)=>{const req=db.transaction('projects').objectStore('projects').get('current');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});db.close();return {source:Array.from(new Uint8Array(row.source)),project:row.project};});
 expect(saved.source).toEqual(Array.from(files['source.glb']));expect(saved.project.revisions).toEqual(project.revisions);expect(saved.project.settings).toEqual(project.settings);expect(saved.project.currentRevision).toBe(project.currentRevision);
});
