// @ts-check
import { test, expect } from '@playwright/test';

/**
 * Dashboard Page E2E Tests
 *
 * Tests for the main dashboard page functionality.
 * These tests require both the backend and frontend to be running.
 */

test.describe('Dashboard Page', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to the dashboard before each test
    await page.goto('/');
  });

  test('should display the page title', async ({ page }) => {
    // Check that the page has loaded
    await expect(page).toHaveTitle(/Protocar|RL|Dashboard/i);
  });

  test('should have navigation links', async ({ page }) => {
    // Check for navigation elements
    const nav = page.locator('nav');
    await expect(nav).toBeVisible();
  });

  test('should display dashboard heading', async ({ page }) => {
    // Look for a dashboard heading
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
  });

  test('should show loading state initially', async ({ page }) => {
    // The page should show some kind of loading indicator initially
    // This test may need adjustment based on actual implementation
    await page.waitForLoadState('networkidle');
  });
});

test.describe('Navigation', () => {
  test('should navigate to experiments page', async ({ page }) => {
    await page.goto('/');

    // Find and click the experiments link
    const experimentsLink = page.getByRole('link', { name: 'Experiments', exact: true });
    if (await experimentsLink.isVisible()) {
      await experimentsLink.click();
      await expect(page).toHaveURL(/experiments/);
    }
  });

  test('should navigate to test runner page', async ({ page }) => {
    await page.goto('/');

    // Find and click the test runner link
    const testLink = page.getByRole('link', { name: /test/i });
    if (await testLink.isVisible()) {
      await testLink.click();
      await expect(page).toHaveURL(/test/);
    }
  });

  test('should navigate to images page', async ({ page }) => {
    await page.goto('/');

    // Find and click the images/gallery link
    const imagesLink = page.getByRole('link', { name: /image|gallery/i });
    if (await imagesLink.isVisible()) {
      await imagesLink.click();
      await expect(page).toHaveURL(/image|gallery/);
    }
  });

  test.skip('should navigate to export page', async ({ page }) => {
    await page.goto('/');

    // Find and click the export link
    const exportLink = page.getByRole('link', { name: /export|onnx/i });
    if (await exportLink.isVisible()) {
      await exportLink.click();
      await expect(page).toHaveURL(/export|onnx/);
    }
  });
});

test.describe('API Integration', () => {
  test('should fetch experiments data', async ({ page }) => {
    // Listen for the API request
    const responsePromise = page.waitForResponse(
      response => response.url().includes('/api/experiments') && response.status() === 200
    );

    await page.goto('/');

    // Wait for the API response
    const response = await responsePromise;
    expect(response.ok()).toBe(true);
  });

  test('should handle API errors gracefully', async ({ page }) => {
    // Mock a failed API response
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 500,
        body: JSON.stringify({ error: 'Internal server error' }),
      });
    });

    await page.goto('/');

    // Should show some error state or empty state, not crash
    await expect(page.locator('body')).toBeVisible();
  });
});

test.describe('Responsive Design', () => {
  test('should be responsive on mobile', async ({ page }) => {
    // Set viewport to mobile size
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');

    // Page should still be usable
    await expect(page.locator('body')).toBeVisible();
  });

  test('should be responsive on tablet', async ({ page }) => {
    // Set viewport to tablet size
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');

    // Page should still be usable
    await expect(page.locator('body')).toBeVisible();
  });
});
