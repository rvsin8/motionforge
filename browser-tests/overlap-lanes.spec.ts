import { test, expect } from '@playwright/test';

test.use({ hasTouch: true });
for (const width of [390, 1440]) {
  test(`overlapping contacts remain individually selectable at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Confirm setup', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm rig & floor', exact: true }).click();
    await page.getByRole('button', { name: 'Approve all', exact: true }).click();
    await page.getByRole('slider', { name: 'Animation time', exact: true }).press('Home');
    await page.getByRole('button', { name: 'Add contact', exact: true }).click();
    const original = page.getByRole('button', { name: 'Left contact 0.00 to 1.00 seconds, approved', exact: true });
    const added = page.getByRole('button', { name: 'Left contact 0.00 to 0.30 seconds, proposed', exact: true });
    const a = (await original.boundingBox())!, b = (await added.boundingBox())!;
    expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(44);
    await original.scrollIntoViewIfNeeded();
    const box = (await original.boundingBox())!;
    await page.mouse.click(box.x + box.width * .15, box.y + box.height / 2);
    await expect(page.getByLabel('Contact end seconds', { exact: true })).toHaveValue('1');
    await added.tap();
    await expect(page.getByLabel('Contact end seconds', { exact: true })).toHaveValue('0.3');
    await original.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Contact end seconds', { exact: true })).toHaveValue('1');
    await page.reload();
    await expect(original).toBeVisible();
    await expect(added).toBeVisible();
  });
}

test('keyboard selection sets the foot for a following contact', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Confirm setup', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm rig & floor', exact: true }).click();
  await page.getByRole('button', { name: 'Approve all', exact: true }).click();
  await page.getByRole('button', { name: 'Right contact 0.00 to 1.00 seconds, approved', exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Add contact', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Right contact 0.00 to 0.30 seconds, proposed', exact: true })).toBeVisible();
});
