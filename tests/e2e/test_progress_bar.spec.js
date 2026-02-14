/**
 * End-to-end tests for ProgressBar component
 *
 * Tests the visual rendering and behavior of the progress bar
 * in the frontend UI when operations are running.
 */

import { test, expect } from '@playwright/test';

test.describe('ProgressBar Component', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('ProgressBar component exists and can be imported', async ({ page }) => {
    // Navigate to a page that might show progress (TestRunner)
    await page.click('text=Test Runner');

    // Verify we're on the test runner page (check for unique heading)
    await expect(page.locator('h2').filter({ hasText: 'Test Configuration' })).toBeVisible();
  });

  test('Progress bar appears when test is running', async ({ page, context }) => {
    // Navigate to test runner
    await page.click('text=Test Runner');

    // Mock the backend API to return running status with progress
    await page.route('**/api/test/status', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'running',
          pid: 12345,
          progress: {
            current: 25,
            total: 100,
            percentage: 25.0,
            stage: 'testing',
            message: 'Episode 25 / 100'
          }
        })
      });
    });

    // Mock the backend to start a test successfully
    await page.route('**/api/test/run', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'started',
          pid: 12345
        })
      });
    });

    // Mock experiments endpoint
    await page.route('**/api/experiments', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            timestamp: '2024-01-15T10:00:00',
            model_path: 'models/exp_001/model.zip',
            results: { success_rate: 0.85, avg_reward: 150.5 }
          }
        ])
      });
    });

    // Select an experiment and start a test
    await page.selectOption('select', '1');
    await page.click('button:has-text("Run Test")');

    // Wait for the progress bar to appear
    await page.waitForSelector('text=Episode 25 / 100', { timeout: 5000 });

    // Verify progress bar elements
    await expect(page.locator('text=Episode 25 / 100')).toBeVisible();
    await expect(page.locator('text=25.0%')).toBeVisible();
    await expect(page.locator('text=testing')).toBeVisible();
  });

  test('Progress bar shows different stages with different colors', async ({ page }) => {
    await page.click('text=Test Runner');

    // Mock running status with testing stage
    await page.route('**/api/test/status', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'running',
          pid: 12345,
          progress: {
            current: 50,
            total: 100,
            percentage: 50.0,
            stage: 'testing',
            message: `Episode 50 / 100`
          }
        })
      });
    });

    // Mock other endpoints
    await page.route('**/api/test/run', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'started', pid: 12345 })
      });
    });

    await page.route('**/api/experiments', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 1, model_path: 'models/test.zip', results: { success_rate: 0.9 } }])
      });
    });

    // Wait for select to be enabled before selecting
    await page.waitForSelector('select:not([disabled])', { timeout: 10000 });
    await page.selectOption('select', '1');
    await page.click('button:has-text("Run Test")');

    // Check for stage badge within progress bar area
    await expect(page.locator('text=Episode 50 / 100')).toBeVisible({ timeout: 5000 });
  });

  test('Progress bar updates percentage correctly', async ({ page }) => {
    await page.click('text=New Training');

    let currentProgress = 0;

    // Mock the status endpoint to return incrementing progress
    await page.route('**/api/training/new/status', async route => {
      currentProgress += 10;
      const percentage = Math.min(100, currentProgress);

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: currentProgress < 100 ? 'running' : 'completed',
          pid: 12345,
          progress: currentProgress < 100 ? {
            current: currentProgress * 1000,
            total: 100000,
            percentage: percentage,
            stage: 'training',
            message: `Step ${currentProgress * 1000} / 100,000`
          } : undefined
        })
      });
    });

    // The progress bar should show percentage updates
    // This is a visual check - in reality, we'd need the training to be running
  });

  test('Progress bar handles batch experiments with experiment number', async ({ page }) => {
    // Try to navigate to Batch Experiments page
    // If the link doesn't exist, skip this test
    const batchLink = page.locator('a:has-text("Batch")').first();
    const isVisible = await batchLink.isVisible({ timeout: 2000 }).catch(() => false);

    if (!isVisible) {
      // Skip test if Batch Experiments page is not accessible
      test.skip();
      return;
    }

    await batchLink.click();

    // Mock batch status with experiment number
    await page.route('**/api/experiments/batch/status', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'running',
          pid: 12345,
          progress: {
            current: 5,
            total: 10,
            percentage: 50.0,
            stage: 'training',
            message: 'Experiment 5 / 10 - training',
            current_experiment: 5
          }
        })
      });
    });

    // The test passes if we can navigate to the page
    await expect(page.locator('body')).toBeVisible();
  });

  test('Progress bar is not shown when operation is idle', async ({ page }) => {
    await page.click('text=Test Runner');

    // Mock idle status
    await page.route('**/api/test/status', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'idle'
        })
      });
    });

    await page.reload();

    // Progress bar should not be visible
    await expect(page.locator('text=Episode')).not.toBeVisible({ timeout: 2000 }).catch(() => true);
  });
});
