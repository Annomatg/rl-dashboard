// @ts-check
import { test, expect } from '@playwright/test';

/**
 * Global Experiment Selection E2E Tests
 *
 * Tests that verify experiment selection is shared across all tabs.
 * When an experiment is selected in one tab, it should remain selected
 * when navigating to other tabs.
 */

test.describe('Global Experiment Selection', () => {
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
            results: { success_rate: 0.85, avg_reward: 150.5, avg_length: 95 },
            model_path: 'models/exp_001/model.zip'
          },
          {
            id: 2,
            timestamp: '2024-01-16T14:20:00',
            parameters: { learning_rate: 0.0005 },
            results: { success_rate: 0.92, avg_reward: 175.3, avg_length: 98 },
            model_path: 'models/exp_002/model.zip'
          },
          {
            id: 3,
            timestamp: '2024-01-17T09:15:00',
            parameters: { learning_rate: 0.0001 },
            results: { success_rate: 0.78, avg_reward: 140.2, avg_length: 90 },
            model_path: 'models/exp_003/model.zip'
          }
        ]),
      });
    });

    // Mock test status (idle)
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    // Mock ONNX status
    await page.route('**/api/export/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    // Mock TensorBoard status
    await page.route('**/api/tensorboard/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'stopped' }),
      });
    });
  });

  test('experiment selected in Experiments page persists to TestRunner', async ({ page }) => {
    // Navigate to Experiments page
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Click "Test" button for exp_002
    const testButton = page.locator('button:has-text("Test")').nth(1); // Second experiment
    await testButton.click();

    // Should navigate to /test-runner
    await expect(page).toHaveURL('/test-runner');
    await page.waitForLoadState('networkidle');

    // Verify experiment exp_002 is selected in dropdown
    const select = page.locator('select');
    await expect(select).toHaveValue('2');
  });

  test('experiment selected in TestRunner persists to Export', async ({ page }) => {
    // Navigate to TestRunner
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Select exp_001 in dropdown
    const select = page.locator('select');
    await select.selectOption('1');

    // Navigate to Export page
    await page.goto('/export');
    await page.waitForLoadState('networkidle');

    // Verify exp_001 is selected in Export dropdown
    const exportSelect = page.locator('select').first();
    await expect(exportSelect).toHaveValue('1');
  });

  test('experiment selection persists when switching between tabs', async ({ page }) => {
    // Start on TestRunner
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Select exp_003
    await page.locator('select').selectOption('3');

    // Navigate to Export
    await page.goto('/export');
    await page.waitForLoadState('networkidle');

    // Verify exp_003 is selected
    await expect(page.locator('select').first()).toHaveValue('3');

    // Navigate back to TestRunner
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Verify exp_003 is still selected
    await expect(page.locator('select')).toHaveValue('3');
  });

  test('changing selection in Export updates selection in TestRunner', async ({ page }) => {
    // Start on Export
    await page.goto('/export');
    await page.waitForLoadState('networkidle');

    // Select exp_002
    await page.locator('select').first().selectOption('2');

    // Navigate to TestRunner
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Verify exp_002 is selected
    await expect(page.locator('select')).toHaveValue('2');

    // Navigate back to Export
    await page.goto('/export');
    await page.waitForLoadState('networkidle');

    // Change to exp_001
    await page.locator('select').first().selectOption('1');

    // Navigate to TestRunner again
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Verify exp_001 is now selected
    await expect(page.locator('select')).toHaveValue('1');
  });

  test('selection persists across all tabs in sequence', async ({ page }) => {
    // Start on Experiments page, click Test for exp_002
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    const testButton = page.locator('button:has-text("Test")').nth(1);
    await testButton.click();

    // On TestRunner, verify exp_002 is selected
    await expect(page).toHaveURL('/test-runner');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('select')).toHaveValue('2');

    // Navigate to Export
    await page.goto('/export');
    await page.waitForLoadState('networkidle');

    // Verify exp_002 is selected in Export
    await expect(page.locator('select').first()).toHaveValue('2');

    // Change to exp_003 in Export
    await page.locator('select').first().selectOption('3');

    // Go back to TestRunner
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Verify exp_003 is selected
    await expect(page.locator('select')).toHaveValue('3');

    // Go to Dashboard and then back to Export
    await page.goto('/');
    await page.goto('/export');
    await page.waitForLoadState('networkidle');

    // Verify exp_003 is still selected
    await expect(page.locator('select').first()).toHaveValue('3');
  });

  test('empty selection is maintained across tabs', async ({ page }) => {
    // Navigate to TestRunner (no selection made)
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Verify dropdown has empty value (placeholder)
    await expect(page.locator('select')).toHaveValue('');

    // Navigate to Export
    await page.goto('/export');
    await page.waitForLoadState('networkidle');

    // Verify Export dropdown also has empty value
    await expect(page.locator('select').first()).toHaveValue('');

    // Navigate back to TestRunner
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Verify still empty
    await expect(page.locator('select')).toHaveValue('');
  });
});

test.describe('Experiment List Highlighting', () => {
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
            results: { success_rate: 0.85, avg_reward: 150.5, avg_length: 95 },
            model_path: 'models/exp_001/model.zip'
          },
          {
            id: 2,
            timestamp: '2024-01-16T14:20:00',
            parameters: { learning_rate: 0.0005 },
            results: { success_rate: 0.92, avg_reward: 175.3, avg_length: 98 },
            model_path: 'models/exp_002/model.zip'
          },
          {
            id: 3,
            timestamp: '2024-01-17T09:15:00',
            parameters: { learning_rate: 0.0001 },
            results: { success_rate: 0.78, avg_reward: 140.2, avg_length: 90 },
            model_path: 'models/exp_003/model.zip'
          }
        ]),
      });
    });

    // Mock test status (idle)
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    // Mock ONNX status
    await page.route('**/api/export/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    // Mock TensorBoard status
    await page.route('**/api/tensorboard/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'stopped' }),
      });
    });
  });

  test('selected experiment row is visually highlighted in experiments list', async ({ page }) => {
    // Navigate to Experiments page
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Click "Test" button for exp_002 (second row)
    const testButton = page.locator('button:has-text("Test")').nth(1);
    await testButton.click();

    // Navigate back to experiments list
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Find the row containing exp_002
    const selectedRow = page.locator('tr:has-text("exp_002")');

    // Verify the row has the selected styling (aria-selected attribute)
    await expect(selectedRow).toHaveAttribute('aria-selected', 'true');

    // Verify the row has the primary border color class
    await expect(selectedRow).toHaveClass(/border-l-primary/);
  });

  test('highlighting updates when selection changes in TestRunner', async ({ page }) => {
    // Start on TestRunner
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Select exp_001
    await page.locator('select').selectOption('1');

    // Navigate to Experiments page
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Verify exp_001 row is highlighted
    const exp001Row = page.locator('tr:has-text("exp_001")');
    await expect(exp001Row).toHaveAttribute('aria-selected', 'true');

    // Go back to TestRunner and change selection to exp_003
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');
    await page.locator('select').selectOption('3');

    // Return to Experiments page
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Verify exp_003 is now highlighted and exp_001 is not
    const exp003Row = page.locator('tr:has-text("exp_003")');
    await expect(exp003Row).toHaveAttribute('aria-selected', 'true');
    await expect(exp001Row).toHaveAttribute('aria-selected', 'false');
  });

  test('highlighting updates when selection changes in Export page', async ({ page }) => {
    // Start on Export page
    await page.goto('/export');
    await page.waitForLoadState('networkidle');

    // Select exp_002
    await page.locator('select').first().selectOption('2');

    // Navigate to Experiments page
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Verify exp_002 row is highlighted
    const exp002Row = page.locator('tr:has-text("exp_002")');
    await expect(exp002Row).toHaveAttribute('aria-selected', 'true');
    await expect(exp002Row).toHaveClass(/border-l-primary/);
  });

  test('only one experiment is highlighted at a time', async ({ page }) => {
    // Navigate to TestRunner and select exp_001
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');
    await page.locator('select').selectOption('1');

    // Navigate to Experiments page
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Count rows with aria-selected="true"
    const highlightedRows = page.locator('tr[aria-selected="true"]');
    await expect(highlightedRows).toHaveCount(1);

    // Verify it's exp_001
    await expect(highlightedRows.first()).toContainText('exp_001');
  });

  test('highlighting persists when navigating between multiple tabs', async ({ page }) => {
    // Start on Experiments, click Test for exp_002
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    const testButton = page.locator('button:has-text("Test")').nth(1);
    await testButton.click();

    // On TestRunner, navigate to Dashboard
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Navigate to Export
    await page.goto('/export');
    await page.waitForLoadState('networkidle');

    // Verify exp_002 is selected in Export
    await expect(page.locator('select').first()).toHaveValue('2');

    // Return to Experiments page
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Verify exp_002 row is still highlighted
    const exp002Row = page.locator('tr:has-text("exp_002")');
    await expect(exp002Row).toHaveAttribute('aria-selected', 'true');
  });

  test('no highlighting when no experiment is selected', async ({ page }) => {
    // Navigate to Experiments page with no prior selection
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Verify no rows have aria-selected="true"
    const highlightedRows = page.locator('tr[aria-selected="true"]');
    await expect(highlightedRows).toHaveCount(0);
  });

  test('clicking Test button highlights the row immediately', async ({ page }) => {
    // Clear sessionStorage to avoid state pollution from other tests
    await page.goto('/experiments');
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Find exp_001 row - should not be highlighted initially
    let exp001Row = page.locator('tr:has-text("exp_001")');
    await expect(exp001Row).toHaveAttribute('aria-selected', 'false');

    // Click Test button for exp_001 (in the row containing exp_001)
    // Note: experiments are sorted by timestamp descending, so exp_001 is last
    const testButton = exp001Row.locator('button:has-text("Test")');
    await testButton.click();

    // Should navigate to test-runner
    await expect(page).toHaveURL('/test-runner');
    await page.waitForLoadState('networkidle');

    // Verify exp_001 is selected in the TestRunner dropdown
    await expect(page.locator('select')).toHaveValue('1');

    // Navigate back to experiments
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Look up the row again after navigation (locators need to be refreshed)
    exp001Row = page.locator('tr:has-text("exp_001")');

    // Now exp_001 should be highlighted
    await expect(exp001Row).toHaveAttribute('aria-selected', 'true');
  });

  test('highlight styling includes visual indicators', async ({ page }) => {
    // Navigate to TestRunner and select exp_002
    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');
    await page.locator('select').selectOption('2');

    // Navigate to Experiments page
    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Find exp_002 row
    const exp002Row = page.locator('tr:has-text("exp_002")');

    // Verify multiple visual indicators are present
    await expect(exp002Row).toHaveAttribute('aria-selected', 'true');

    // Check for the distinctive CSS classes
    const rowClass = await exp002Row.getAttribute('class');
    expect(rowClass).toContain('border-l-primary');
    expect(rowClass).toContain('bg-primary');
  });
});
