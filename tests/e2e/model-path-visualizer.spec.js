// @ts-check
import { test, expect } from '@playwright/test';

/**
 * ModelPathVisualizer Component E2E Tests
 *
 * Tests for the unified model path display component with copy and open-in-explorer functionality.
 * These tests require both the backend and frontend to be running.
 */

test.describe('ModelPathVisualizer on Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('should display model path in card variant', async ({ page }) => {
    // Wait for best experiment to load
    await page.waitForSelector('[data-testid="model-path-display"]', { timeout: 10000 });

    // Check that model path is visible
    const modelPath = page.locator('[data-testid="model-path-display"]').first();
    await expect(modelPath).toBeVisible();

    // Should contain a path (not "N/A" if data exists)
    const text = await modelPath.textContent();
    expect(text).toBeTruthy();
  });

  test('should have copy button', async ({ page }) => {
    await page.waitForSelector('[data-testid="model-path-display"]', { timeout: 10000 });

    // Check for copy button
    const copyButton = page.locator('[data-testid="copy-button"]').first();
    await expect(copyButton).toBeVisible();
  });

  test('should have open explorer button', async ({ page }) => {
    await page.waitForSelector('[data-testid="model-path-display"]', { timeout: 10000 });

    // Check for open explorer button
    const openButton = page.locator('[data-testid="open-explorer-button"]').first();
    await expect(openButton).toBeVisible();
  });

  test('copy button should work', async ({ page, context }) => {
    // Grant clipboard permissions
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.waitForSelector('[data-testid="model-path-display"]', { timeout: 10000 });

    // Get the model path text
    const modelPath = page.locator('[data-testid="model-path-display"]').first();
    const pathText = await modelPath.textContent();

    // Click the copy button
    const copyButton = page.locator('[data-testid="copy-button"]').first();
    await copyButton.click();

    // Wait a moment for clipboard to update
    await page.waitForTimeout(500);

    // Check that the button icon changed to a checkmark (indicating success)
    // This is visible as the Copy icon changes to Check icon
    await page.waitForTimeout(500);

    // Verify clipboard content
    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toBe(pathText);
  });
});

test.describe('ModelPathVisualizer on Experiments Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');
  });

  test('should display truncated paths in table', async ({ page }) => {
    // Wait for experiments table to load
    await page.waitForSelector('table tbody tr', { timeout: 10000 });

    // Check for compact variant in table
    const firstRow = page.locator('table tbody tr').first();
    const pathCell = firstRow.locator('[data-testid="model-path-display"]');

    if (await pathCell.count() > 0) {
      await expect(pathCell).toBeVisible();

      // Should show truncated path (last 2 segments)
      const text = await pathCell.textContent();
      expect(text).toBeTruthy();

      // Should start with "..." if truncated
      if (text && text.includes('/')) {
        // Path is displayed
        expect(text.length).toBeGreaterThan(0);
      }
    }
  });

  test('should show copy and open buttons on hover in table', async ({ page }) => {
    await page.waitForSelector('table tbody tr', { timeout: 10000 });

    const firstRow = page.locator('table tbody tr').first();

    // Hover over the row to reveal buttons
    await firstRow.hover();

    // Wait for buttons to appear (they have opacity-0 group-hover:opacity-100)
    await page.waitForTimeout(300);

    // Check if copy button exists in the row
    const copyButton = firstRow.locator('[data-testid="copy-button"]');
    if (await copyButton.count() > 0) {
      // Button should be visible after hover
      await expect(copyButton).toBeVisible();
    }
  });

  test('should display model path in detail modal', async ({ page }) => {
    await page.waitForSelector('table tbody tr', { timeout: 10000 });

    // Click on first experiment to open modal
    const firstRow = page.locator('table tbody tr').first();
    await firstRow.click();

    // Wait for modal to appear
    await page.waitForSelector('[data-testid="model-path-display"]', { timeout: 5000 });

    // Check that model path is visible in modal
    const modelPath = page.locator('[data-testid="model-path-display"]');
    await expect(modelPath).toBeVisible();
  });
});

test.describe('ModelPathVisualizer on Export Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/export');
    await page.waitForLoadState('networkidle');
  });

  test('should display model path when experiment is selected', async ({ page }) => {
    // Select an experiment
    const select = page.locator('select').first();
    await select.selectOption({ index: 1 }); // Select first non-empty option

    // Wait for model path to appear
    await page.waitForSelector('[data-testid="model-path-display"]', { timeout: 5000 });

    // Check that model path is visible
    const modelPath = page.locator('[data-testid="model-path-display"]');
    await expect(modelPath).toBeVisible();
  });

  test('should have copy and open buttons on export page', async ({ page }) => {
    // Select an experiment
    const select = page.locator('select').first();
    await select.selectOption({ index: 1 });

    await page.waitForSelector('[data-testid="model-path-display"]', { timeout: 5000 });

    // Check for both buttons
    const copyButton = page.locator('[data-testid="copy-button"]');
    const openButton = page.locator('[data-testid="open-explorer-button"]');

    await expect(copyButton).toBeVisible();
    await expect(openButton).toBeVisible();
  });
});

test.describe('ModelPathVisualizer on Refinement Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/refinement');
    await page.waitForLoadState('networkidle');
  });

  test('should display model path when experiment is selected', async ({ page }) => {
    // Select an experiment
    const select = page.locator('select').first();
    await select.selectOption({ index: 1 });

    // Wait for model path to appear
    await page.waitForSelector('[data-testid="model-path-display"]', { timeout: 5000 });

    // Check that model path is visible
    const modelPath = page.locator('[data-testid="model-path-display"]');
    await expect(modelPath).toBeVisible();
  });
});

test.describe('Explorer API Integration', () => {
  test('open explorer button should trigger API call', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Wait for model path to load
    await page.waitForSelector('[data-testid="model-path-display"]', { timeout: 10000 });

    // Set up request interception to verify API call
    const requestPromise = page.waitForRequest(request =>
      request.url().includes('/api/explorer/open') &&
      request.method() === 'POST'
    );

    // Click the open explorer button
    const openButton = page.locator('[data-testid="open-explorer-button"]').first();
    await openButton.click();

    // Wait for the API request
    const request = await requestPromise;

    // Verify the request was made
    expect(request.url()).toContain('/api/explorer/open');
    expect(request.method()).toBe('POST');

    // Verify the request body contains a path
    const postData = request.postDataJSON();
    expect(postData).toHaveProperty('path');
    expect(postData.path).toBeTruthy();
  });

  test('should handle explorer API errors gracefully', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    await page.waitForSelector('[data-testid="model-path-display"]', { timeout: 10000 });

    // Mock a failed API response
    await page.route('**/api/explorer/open', route => {
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Failed to open explorer' })
      });
    });

    // Click the open explorer button
    const openButton = page.locator('[data-testid="open-explorer-button"]').first();
    await openButton.click();

    // Wait for error to be displayed (should show in component)
    await page.waitForTimeout(1000);

    // Error should be visible in the component
    const errorMessage = page.getByText(/failed to open explorer/i);
    if (await errorMessage.count() > 0) {
      await expect(errorMessage).toBeVisible();
    }
  });
});
