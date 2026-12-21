import {test,expect} from '@playwright/test';

test('repeated immediate edits cannot leave repair on stale analysis',async({page})=>{
 test.setTimeout(120000);await page.goto('/');await page.getByRole('button',{name:'Confirm rig & floor',exact:true}).click();await page.getByRole('button',{name:'Approve all',exact:true}).click();
 await page.getByRole('button',{name:'Preview repair',exact:true}).click();await expect(page.getByText('2 contact(s) corrected',{exact:true})).toBeVisible();
 for(let i=0;i<12;i++){
  await page.locator('.contact-block').first().click();const input=page.getByLabel('Contact end seconds',{exact:true});await input.fill(i%2?'0.8':'0.7');await input.press('Enter');
  await page.getByRole('button',{name:'Preview repair',exact:true}).click();await expect(page.getByText('2 contact(s) corrected',{exact:true})).toBeVisible();
 }
});
