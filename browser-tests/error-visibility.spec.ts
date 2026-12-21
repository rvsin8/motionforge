import { test, expect } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`import error is readable within the viewport at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Confirm setup', exact: true })).toBeEnabled();
    await page.getByLabel('Import GLB or project bundle', { exact: true }).setInputFiles({name:'bad.glb',mimeType:'model/gltf-binary',buffer:Buffer.from('not a glb')});
    const alert = page.locator('.toast.error');
    await expect(alert).toBeVisible();
    const box = (await alert.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await expect(alert.getByRole('button', { name: 'Dismiss notification', exact: true })).toBeVisible();
  });
}
