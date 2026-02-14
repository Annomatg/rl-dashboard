import { test, expect } from '@playwright/test';

test.describe('Reset Experiments', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/export');
  });

  test('displays reset card on export page', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /reset experiments/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /reset experiments/i })).toBeVisible();
  });

  test('shows confirmation dialog on click', async ({ page }) => {
    let dialogShown = false;
    page.on('dialog', async dialog => {
      dialogShown = true;
      expect(dialog.message()).toContain('reset');
      await dialog.dismiss();
    });

    await page.getByRole('button', { name: /reset experiments/i }).click();
    expect(dialogShown).toBe(true);
  });

  test('shows success message after reset', async ({ page }) => {
    page.on('dialog', dialog => dialog.accept());

    await page.getByRole('button', { name: /reset experiments/i }).click();
    await expect(page.locator('text=/reset complete/i')).toBeVisible({ timeout: 5000 });
  });
});
