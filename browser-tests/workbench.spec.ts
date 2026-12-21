import {test,expect,type Page} from '@playwright/test';

async function diagnosticProject(page:Page){
 await page.goto('/');await page.getByLabel('Import GLB or project bundle',{exact:true}).setInputFiles('tests/fixtures/forge-01.glb');
 await page.getByLabel('Animation clip',{exact:true}).selectOption('1');await page.getByRole('button',{name:'Confirm rig & floor',exact:true}).click();
 await page.getByRole('button',{name:'Approve all',exact:true}).click();
 if(await page.getByRole('button',{name:'Close setup',exact:true}).isVisible())await page.getByRole('button',{name:'Close setup',exact:true}).click();
 await page.getByRole('button',{name:'Preview repair',exact:true}).click();
}


test('contact review, undo, redo, and portable corrected export',async({page})=>{
  await diagnosticProject(page);
  await expect(page.getByRole('button',{name:'Recompute repair',exact:true})).toBeEnabled();
  await expect(page.getByText('100.0',{exact:false}).first()).toBeVisible();
  await page.getByRole('button',{name:'Left contact 0.00 to 1.00 seconds, approved',exact:true}).press('Enter');
  await page.getByRole('checkbox',{name:'Approved',exact:true}).uncheck();
  await expect(page.getByText('1 approved',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Preview repair',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'Undo revision',exact:true}).click();
  await expect(page.getByText('2 approved',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Redo revision',exact:true}).click();
  await expect(page.getByText('1 approved',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Preview repair',exact:true}).click();
  await expect(page.getByText('1 contact(s) corrected',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const downloadPromise=page.waitForEvent('download');
  await page.getByRole('button',{name:'Verify & download',exact:true}).click();
  const download=await downloadPromise;expect(download.suggestedFilename()).toBe('motionforge-corrected.glb');
  await expect(page.getByText(/0 errors/)).toBeVisible();
  await expect(page.getByRole('button',{name:'JSON',exact:true})).toBeEnabled();
});

test('unreachable contacts are explicitly refused',async({page})=>{
  await diagnosticProject(page);await expect(page.getByRole('button',{name:'Recompute repair',exact:true})).toBeEnabled();
  await page.getByLabel('Animation clip',{exact:true}).selectOption('3');
  await page.getByRole('button',{name:'Approve all',exact:true}).click();
  await page.getByRole('button',{name:'Preview repair',exact:true}).click();
  await expect(page.getByText('Left contact refused',{exact:true})).toBeVisible();
  await expect(page.getByText('Right contact refused',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.getByRole('button',{name:'Verify & download',exact:true})).toBeDisabled();
});

test('narrow-screen review keeps playback usable without horizontal overflow',async({page})=>{
  await page.setViewportSize({width:393,height:852});await page.goto('/');
  await expect(page.getByRole('heading',{name:'Motion repair'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Play animation',exact:true}).click();
  await expect(page.getByRole('button',{name:'Pause animation',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Pause animation',exact:true}).click();
  await page.getByRole('button',{name:'Setup',exact:true}).last().click();
  await page.locator('.mapping-section>summary').click();await expect(page.getByLabel('Map Pelvis / hips',{exact:true})).toBeVisible();
});

test('reference produces actual model landmarks',async({page})=>{
  test.setTimeout(180000);
  await page.goto('/');await page.getByRole('button',{name:'Reference',exact:true}).click();
  await page.getByRole('button',{name:'Load licensed sample',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.reference-panel button.primary-button:not(:disabled)')||document.querySelector('.reference-panel .inline-warning'),undefined,{timeout:20000});
  const loadFailure=page.locator('.reference-panel .inline-warning');if(await loadFailure.isVisible())throw new Error(await loadFailure.innerText());
  await page.getByRole('button',{name:'Analyze reference',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.pose-status')||document.querySelector('.reference-panel .inline-warning'),undefined,{timeout:150000});
  const failure=page.locator('.reference-panel .inline-warning');if(await failure.isVisible())throw new Error(await failure.innerText());
  await expect(page.getByText('90 inferred frames · 15 Hz',{exact:true})).toBeVisible({timeout:150000});
  await expect(page.getByRole('button',{name:'Download pose landmarks',exact:true})).toBeEnabled();
});
