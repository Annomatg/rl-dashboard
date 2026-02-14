// @ts-check
import { test, expect } from '@playwright/test';

/**
 * Log Viewer E2E Tests
 *
 * Tests for real-time log viewing functionality across TestRunner,
 * RefinementSets, and BatchExperimentSets pages.
 */

test.describe('TestRunner Log Viewing', () => {
  test.beforeEach(async ({ page }) => {
    // Mock experiments API
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            timestamp: '2024-01-15T10:30:00',
            parameters: { learning_rate: 0.0003 },
            results: { success_rate: 0.85, avg_reward: 150.5 },
            model_path: 'models/exp_001/model.zip'
          }
        ]),
      });
    });

    await page.goto('/test-runner');
  });

  test('should show View Logs button only when test is running', async ({ page }) => {
    let testStarted = false;

    // Mock test start API
    await page.route('**/api/test/run', route => {
      testStarted = true;
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Test started' }),
      });
    });

    // Mock test status API
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: testStarted ? 'running' : 'idle'
        }),
      });
    });

    // Initially, View Logs button should not be visible
    await expect(page.getByRole('button', { name: /view logs/i })).not.toBeVisible();

    // Start test
    await page.locator('select').selectOption('1');
    await page.getByRole('button', { name: /run test/i }).click();

    // Wait for running state
    await expect(page.getByText(/test running/i)).toBeVisible({ timeout: 5000 });

    // View Logs button should now be visible
    await expect(page.getByRole('button', { name: /view logs/i })).toBeVisible();
  });

  test('should open log modal when View Logs clicked', async ({ page }) => {
    // Mock running test
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    // Mock test logs
    await page.route('**/api/test/logs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ logs: 'Test started\nRunning episode 1\nEpisode 1 completed' }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Click View Logs button
    const viewLogsButton = page.getByRole('button', { name: /view logs/i });
    await expect(viewLogsButton).toBeVisible();
    await viewLogsButton.click();

    // Modal should open with title
    await expect(page.getByText('Test Logs')).toBeVisible();

    // Log content should be visible
    await expect(page.getByText(/Test started/)).toBeVisible();
    await expect(page.getByText(/Running episode 1/)).toBeVisible();
  });

  test('should show empty state when no logs available', async ({ page }) => {
    // Mock running test
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    // Mock empty logs (404)
    await page.route('**/api/test/logs', route => {
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Log file not found' }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Click View Logs
    await page.getByRole('button', { name: /view logs/i }).click();

    // Should show empty state message
    await expect(page.getByText(/No logs available/i)).toBeVisible();
    await expect(page.getByText(/Logs will appear here once the task starts/i)).toBeVisible();
  });

  test('should update logs in real-time', async ({ page }) => {
    let logVersion = 1;

    // Mock running test
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    // Mock logs that update over time
    await page.route('**/api/test/logs', route => {
      const logs = [
        'Test started\n',
        'Test started\nRunning episode 1\n',
        'Test started\nRunning episode 1\nEpisode 1 completed\nRunning episode 2\n',
      ];

      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ logs: logs[Math.min(logVersion - 1, logs.length - 1)] }),
      });

      logVersion++;
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Open log modal
    await page.getByRole('button', { name: /view logs/i }).click();

    // Initial log content
    await expect(page.getByText('Test started')).toBeVisible();

    // Wait for update (polling happens every 2 seconds)
    await page.waitForTimeout(2500);

    // Should show updated content
    await expect(page.getByText(/Running episode 1/)).toBeVisible();

    // Wait for another update
    await page.waitForTimeout(2500);

    // Should show more content
    await expect(page.getByText(/Episode 1 completed/)).toBeVisible();
  });

  test('should close modal when X button clicked', async ({ page }) => {
    // Mock running test and logs
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running' }),
      });
    });

    await page.route('**/api/test/logs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ logs: 'Test logs' }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Open modal
    await page.getByRole('button', { name: /view logs/i }).click();
    await expect(page.getByText('Test Logs')).toBeVisible();

    // Click X button to close
    const closeButton = page.getByRole('button', { name: /close/i }).first();
    await closeButton.click();

    // Modal should be closed
    await expect(page.getByText('Test Logs')).not.toBeVisible();
  });

  test('should have refresh button to manually reload logs', async ({ page }) => {
    let refreshCount = 0;

    // Mock running test
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running' }),
      });
    });

    // Track refresh calls
    await page.route('**/api/test/logs', route => {
      refreshCount++;
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ logs: `Logs (version ${refreshCount})` }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Open modal
    await page.getByRole('button', { name: /view logs/i }).click();

    // Initial logs loaded (version 1)
    await expect(page.getByText(/version 1/)).toBeVisible();

    // Find and click refresh button (icon button with title "Refresh logs")
    const refreshButton = page.locator('button[title="Refresh logs"]');
    await expect(refreshButton).toBeVisible();
    await refreshButton.click();

    // Logs should update (version 2)
    await expect(page.getByText(/version 2/)).toBeVisible();
  });

  test('should show line count in footer', async ({ page }) => {
    // Mock running test
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running' }),
      });
    });

    // Mock logs with known line count
    await page.route('**/api/test/logs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ logs: 'Line 1\nLine 2\nLine 3\n' }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Open modal
    await page.getByRole('button', { name: /view logs/i }).click();

    // Should show line count (4 lines because of trailing newline)
    await expect(page.getByText('4 lines')).toBeVisible();
  });
});

test.describe('RefinementSets Log Viewing', () => {
  test.beforeEach(async ({ page }) => {
    // Mock experiments for parent selection
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            results: { success_rate: 0.92 },
            model_path: 'models/exp_001/model.zip'
          }
        ]),
      });
    });

    // Mock refinement sets list
    await page.route('**/api/refinement-sets', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await page.goto('/refinement-sets/batch');
  });

  test('should show View Logs button when refinement is running', async ({ page }) => {
    // Mock running refinement
    await page.route('**/api/refinement-sets/batch/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    await page.goto('/refinement-sets/batch');
    await page.waitForLoadState('networkidle');

    // View Logs button should be visible
    await expect(page.getByRole('button', { name: /view logs/i })).toBeVisible();
  });

  test('should show View Logs button after completion', async ({ page }) => {
    // Mock completed refinement
    await page.route('**/api/refinement-sets/batch/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'completed', return_code: 0 }),
      });
    });

    await page.goto('/refinement-sets/batch');
    await page.waitForLoadState('networkidle');

    // View Logs button should be visible
    await expect(page.getByRole('button', { name: /view logs/i })).toBeVisible();
  });

  test('should open refinement logs modal', async ({ page }) => {
    // Mock running refinement
    await page.route('**/api/refinement-sets/batch/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    // Mock refinement logs
    await page.route('**/api/refinement-sets/batch/logs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ logs: 'Starting refinement set 1\nTraining...\n' }),
      });
    });

    await page.goto('/refinement-sets/batch');
    await page.waitForLoadState('networkidle');

    // Click View Logs
    await page.getByRole('button', { name: /view logs/i }).click();

    // Modal should open
    await expect(page.getByText('Refinement Sets Logs')).toBeVisible();
    await expect(page.getByText(/Starting refinement set 1/)).toBeVisible();
  });
});

test.describe('BatchExperimentSets Log Viewing', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/experiment-sets/batch');
  });

  test('should show View Logs button when batch is running', async ({ page }) => {
    // Mock running batch
    await page.route('**/api/experiment-sets/batch/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    await page.goto('/experiment-sets/batch');
    await page.waitForLoadState('networkidle');

    // View Logs button should be visible
    await expect(page.getByRole('button', { name: /view logs/i })).toBeVisible();
  });

  test('should open batch experiment sets logs modal', async ({ page }) => {
    // Mock running batch
    await page.route('**/api/experiment-sets/batch/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    // Mock batch logs
    await page.route('**/api/experiment-sets/batch/logs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ logs: 'Starting batch experiment set 1\nRunning experiments...\n' }),
      });
    });

    await page.goto('/experiment-sets/batch');
    await page.waitForLoadState('networkidle');

    // Click View Logs
    await page.getByRole('button', { name: /view logs/i }).click();

    // Modal should open
    await expect(page.getByText('Batch Experiment Sets Logs')).toBeVisible();
    await expect(page.getByText(/Starting batch experiment set 1/)).toBeVisible();
  });
});

test.describe('Log Viewer Auto-Scroll Behavior', () => {
  test('should show auto-scroll paused indicator when user scrolls up', async ({ page }) => {
    // Mock running test
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running' }),
      });
    });

    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, results: { success_rate: 0.85 }, model_path: 'models/exp_001/model.zip' }
        ]),
      });
    });

    // Mock large log content
    const largeLogs = Array.from({ length: 100 }, (_, i) => `Line ${i + 1}`).join('\n');
    await page.route('**/api/test/logs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ logs: largeLogs }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Open modal
    await page.getByRole('button', { name: /view logs/i }).click();
    await expect(page.getByText('Test Logs')).toBeVisible();

    // Find the scrollable log container
    const logContainer = page.locator('div.overflow-auto').filter({ has: page.locator('pre') });

    // Scroll up in the log container
    await logContainer.evaluate(el => {
      el.scrollTop = 0; // Scroll to top
    });

    // Wait a bit for scroll handler to detect
    await page.waitForTimeout(200);

    // Auto-scroll paused indicator should appear
    await expect(page.getByText(/Auto-scroll paused/i)).toBeVisible();
  });
});
