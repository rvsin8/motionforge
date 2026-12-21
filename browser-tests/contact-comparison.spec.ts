import {test,expect} from '@playwright/test';

test('compare original and preview on the same synthetic contact, then clear stale preview values',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Confirm setup',exact:true}).click();
  await page.getByRole('button',{name:'Confirm rig & floor',exact:true}).click();
  await page.getByRole('button',{name:'Approve all',exact:true}).click();
  await page.getByText('Compare a planted contact',{exact:true}).click();
  const picker=page.getByRole('combobox',{name:'Approved contact',exact:true});
  await expect(picker).toBeVisible();
  const slide=page.getByRole('row',{name:/Interior slide/}).getByRole('cell');
  await expect(slide.nth(1)).toHaveText('—');
  await page.getByRole('button',{name:'Go to contact start'}).click();
  await expect(page.getByLabel('Animation time',{exact:true})).toHaveValue('0');
  await page.locator('.repair-button').click();
  await expect(slide.nth(1)).not.toHaveText('—');
  const number=(s:string|null)=>Number(s?.replace('<',''));
  expect(number(await slide.nth(1).textContent())).toBeLessThan(number(await slide.nth(0).textContent()));
  await page.getByRole('button',{name:'Restore original',exact:true}).filter({visible:true}).click();
  await expect(slide.nth(1)).toHaveText('—');
});
