import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';

test('downloaded report hashes the corrected and original animation bytes',async({page})=>{
 test.setTimeout(120000);await page.goto('/');await page.getByRole('button',{name:'Confirm rig & floor',exact:true}).click();await page.getByRole('button',{name:'Approve all',exact:true}).click();await page.getByRole('button',{name:'Preview repair',exact:true}).click();await expect(page.getByText('2 contact(s) corrected',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Export',exact:true}).click();const correctedWait=page.waitForEvent('download');await page.getByRole('button',{name:'Verify & download',exact:true}).click();const corrected=await fs.readFile((await(await correctedWait).path())!);await expect(page.getByText(/0 errors/)).toBeVisible();
 const reportWait=page.waitForEvent('download');await page.getByRole('button',{name:'JSON',exact:true}).click();const report=JSON.parse(await fs.readFile((await(await reportWait).path())!,'utf8'));
 const originalWait=page.waitForEvent('download');await page.getByRole('button',{name:'Download original source',exact:true}).click();const original=await fs.readFile((await(await originalWait).path())!);
 const hash=(data:Buffer)=>createHash('sha256').update(data).digest('hex');expect(report.asset.sourceSha256).toBe(hash(original));expect(report.export.sha256).toBe(hash(corrected));expect(report.export.validator.issues.numErrors).toBe(0);expect(report.export.maxMetricDelta).toBeLessThan(0.0001);
 expect(original.equals(await fs.readFile('public/examples/contact-study.glb'))).toBe(true);
});
