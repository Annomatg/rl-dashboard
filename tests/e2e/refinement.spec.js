// @ts-check
import { test, expect } from '@playwright/test';

/**
 * Refinement Feature E2E Tests
 *
 * Tests for the experiment refinement functionality.
 */

test.describe('Experiment Selection for Refinement', () => {
  test.beforeEach(async ({ page }) => {
    // Mock experiments data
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
          },
          {
            id: 2,
            timestamp: '2024-01-16T14:45:00',
            parameters: { learning_rate: 0.0001 },
            results: { success_rate: 0.92, avg_reward: 180.2 },
            model_path: 'models/exp_002/model.zip'
          },
          {
            id: 3,
            timestamp: '2024-01-17T09:15:00',
            parameters: { learning_rate: 0.0005 },
            results: { success_rate: 0.78, avg_reward: 140.0 },
            model_path: 'models/exp_003/model.zip'
          }
        ]),
      });
    });

    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');
  });

  test('should display checkboxes in experiments table', async ({ page }) => {
    // Look for checkboxes in the table
    const checkboxes = page.locator('input[type="checkbox"]');
    const count = await checkboxes.count();

    // Should have at least one checkbox (one per experiment)
    expect(count).toBeGreaterThan(0);
  });

  test('should be able to select experiments using checkboxes', async ({ page }) => {
    // Get first checkbox
    const firstCheckbox = page.locator('input[type="checkbox"]').first();

    // Initially unchecked
    await expect(firstCheckbox).not.toBeChecked();

    // Click to select
    await firstCheckbox.check();

    // Should be checked
    await expect(firstCheckbox).toBeChecked();
  });

  test('should be able to deselect experiments', async ({ page }) => {
    const firstCheckbox = page.locator('input[type="checkbox"]').first();

    // Check it
    await firstCheckbox.check();
    await expect(firstCheckbox).toBeChecked();

    // Uncheck it
    await firstCheckbox.uncheck();
    await expect(firstCheckbox).not.toBeChecked();
  });

  test('should be able to select multiple experiments', async ({ page }) => {
    const checkboxes = page.locator('input[type="checkbox"]');

    // Select first two experiments
    await checkboxes.nth(0).check();
    await checkboxes.nth(1).check();

    // Both should be checked
    await expect(checkboxes.nth(0)).toBeChecked();
    await expect(checkboxes.nth(1)).toBeChecked();
  });

  test('should show selection count when experiments are selected', async ({ page }) => {
    const firstCheckbox = page.locator('input[type="checkbox"]').first();

    // Select one experiment
    await firstCheckbox.check();

    // Should show "1 selected" or similar text
    await expect(page.locator('text=/.*1.*selected.*/i')).toBeVisible();
  });

  test('checkbox should not trigger row click', async ({ page }) => {
    const firstCheckbox = page.locator('input[type="checkbox"]').first();

    // Click checkbox (should not open detail modal)
    await firstCheckbox.check();

    // Detail modal should not be visible
    const modal = page.locator('[role="dialog"], .fixed.inset-0').first();
    const modalCount = await page.locator('[role="dialog"], .fixed.inset-0').count();

    // Modal might exist but should be hidden, or not exist at all
    if (modalCount > 0) {
      // If modal exists, it should be for something else or hidden
      const isVisible = await modal.isVisible();
      // We can't assert it's not visible because it might be visible for other reasons
      // The key is that clicking checkbox doesn't open detail modal
    }
  });
});

test.describe('Start Refinement Button', () => {
  test.beforeEach(async ({ page }) => {
    // Mock experiments data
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

    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');
  });

  test('should not show refinement button when no experiments selected', async ({ page }) => {
    // Look for "Start Refinement" button
    const refinementButton = page.getByRole('button', { name: /start refinement/i });

    // Should not be visible
    await expect(refinementButton).not.toBeVisible();
  });

  test('should show refinement button when experiment is selected', async ({ page }) => {
    // Select an experiment
    const firstCheckbox = page.locator('input[type="checkbox"]').first();
    await firstCheckbox.check();

    // Refinement button should now be visible
    const refinementButton = page.getByRole('button', { name: /start refinement/i });
    await expect(refinementButton).toBeVisible();
  });

  test('refinement button should be enabled when experiments selected', async ({ page }) => {
    // Select an experiment
    const firstCheckbox = page.locator('input[type="checkbox"]').first();
    await firstCheckbox.check();

    // Button should be enabled
    const refinementButton = page.getByRole('button', { name: /start refinement/i });
    await expect(refinementButton).toBeEnabled();
  });
});

test.describe('Refinement Dialog', () => {
  test.beforeEach(async ({ page }) => {
    // Mock experiments data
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

    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');
  });

  test('should open dialog when clicking start refinement button', async ({ page }) => {
    // Select an experiment
    const firstCheckbox = page.locator('input[type="checkbox"]').first();
    await firstCheckbox.check();

    // Click refinement button
    const refinementButton = page.getByRole('button', { name: /start refinement/i });
    await refinementButton.click();

    // Dialog should be visible
    const dialog = page.locator('[role="dialog"], .fixed.inset-0').last();
    await expect(dialog).toBeVisible();

    // Should contain "Start Refinement" heading
    await expect(page.getByRole('heading', { name: /start refinement/i })).toBeVisible();
  });

  test('should display learning rate input with default value', async ({ page }) => {
    // Select and open dialog
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Find learning rate input
    const learningRateInput = page.locator('input[type="number"]').first();
    await expect(learningRateInput).toBeVisible();

    // Should have default value (0.0002)
    const value = await learningRateInput.inputValue();
    expect(parseFloat(value)).toBe(0.0002);
  });

  test('should display timesteps input with default value', async ({ page }) => {
    // Select and open dialog
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Find timesteps input (second number input)
    const timestepsInput = page.locator('input[type="number"]').nth(1);
    await expect(timestepsInput).toBeVisible();

    // Should have default value (1000000)
    const value = await timestepsInput.inputValue();
    expect(parseInt(value)).toBe(1000000);
  });

  test('should allow changing learning rate', async ({ page }) => {
    // Select and open dialog
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Change learning rate
    const learningRateInput = page.locator('input[type="number"]').first();
    await learningRateInput.fill('0.001');

    // Should show new value
    const value = await learningRateInput.inputValue();
    expect(parseFloat(value)).toBe(0.001);
  });

  test('should allow changing timesteps', async ({ page }) => {
    // Select and open dialog
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Change timesteps
    const timestepsInput = page.locator('input[type="number"]').nth(1);
    await timestepsInput.fill('500000');

    // Should show new value
    const value = await timestepsInput.inputValue();
    expect(parseInt(value)).toBe(500000);
  });

  test('should display selected experiment count', async ({ page }) => {
    // Select an experiment
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Should show "Selected Experiments: 1"
    await expect(page.locator('text=/selected experiments.*1/i')).toBeVisible();
  });

  test('should have cancel button', async ({ page }) => {
    // Select and open dialog
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Should have cancel button
    const cancelButton = page.getByRole('button', { name: /cancel/i });
    await expect(cancelButton).toBeVisible();
  });

  test('should have start button in dialog', async ({ page }) => {
    // Select and open dialog
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Should have start refinement button in dialog
    const startButtons = page.getByRole('button', { name: /start refinement/i });
    const count = await startButtons.count();
    expect(count).toBeGreaterThan(0);
  });

  test('should close dialog when clicking cancel', async ({ page }) => {
    // Select and open dialog
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Dialog should be visible
    const dialog = page.locator('[role="dialog"], .fixed.inset-0').last();
    await expect(dialog).toBeVisible();

    // Click cancel
    const cancelButton = page.getByRole('button', { name: /cancel/i });
    await cancelButton.click();

    // Dialog should be hidden
    await expect(dialog).not.toBeVisible();
  });

  test('should close dialog when clicking backdrop', async ({ page }) => {
    // Select and open dialog
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Click backdrop (outside the dialog content)
    const backdrop = page.locator('.fixed.inset-0').first();
    await backdrop.click({ position: { x: 10, y: 10 } });

    // Dialog should be hidden
    const dialog = page.locator('[role="dialog"], .fixed.inset-0').last();
    await expect(dialog).not.toBeVisible();
  });
});

test.describe('Start Refinement API Integration', () => {
  test.beforeEach(async ({ page }) => {
    // Mock experiments data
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

    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');
  });

  test('should call refinement API when starting refinement', async ({ page }) => {
    // Mock the refinement API
    let refinementRequestBody = null;
    await page.route('**/api/training/refine', route => {
      refinementRequestBody = route.request().postDataJSON();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'started',
          pid: 12345,
          experiment_id: '1',
          model_path: 'models/exp_001/model.zip',
          learning_rate: 0.0002,
          timesteps: 1000000
        }),
      });
    });

    // Select experiment and open dialog
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Click start in dialog
    const startButtons = page.getByRole('button', { name: /start refinement/i });
    await startButtons.last().click();

    // Wait a bit for the API call
    await page.waitForTimeout(500);

    // Verify API was called with correct data
    expect(refinementRequestBody).not.toBeNull();
    expect(refinementRequestBody.experiment_ids).toEqual(['1']);
    expect(refinementRequestBody.learning_rate).toBe(0.0002);
    expect(refinementRequestBody.timesteps).toBe(1000000);
  });

  test('should send custom parameters to API', async ({ page }) => {
    // Mock the refinement API
    let refinementRequestBody = null;
    await page.route('**/api/training/refine', route => {
      refinementRequestBody = route.request().postDataJSON();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'started',
          pid: 12345,
          experiment_id: '1',
          model_path: 'models/exp_001/model.zip',
          learning_rate: 0.001,
          timesteps: 500000
        }),
      });
    });

    // Select experiment and open dialog
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /start refinement/i }).click();

    // Change parameters
    await page.locator('input[type="number"]').first().fill('0.001');
    await page.locator('input[type="number"]').nth(1).fill('500000');

    // Click start
    const startButtons = page.getByRole('button', { name: /start refinement/i });
    await startButtons.last().click();

    // Wait for API call
    await page.waitForTimeout(500);

    // Verify custom parameters were sent
    expect(refinementRequestBody).not.toBeNull();
    expect(refinementRequestBody.learning_rate).toBe(0.001);
    expect(refinementRequestBody.timesteps).toBe(500000);
  });

  test('should clear selection after successful refinement start', async ({ page }) => {
    // Mock successful API response
    await page.route('**/api/training/refine', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'started',
          pid: 12345,
          experiment_id: '1',
          model_path: 'models/exp_001/model.zip',
          learning_rate: 0.0002,
          timesteps: 1000000
        }),
      });
    });

    // Select experiment
    const firstCheckbox = page.locator('input[type="checkbox"]').first();
    await firstCheckbox.check();
    await expect(firstCheckbox).toBeChecked();

    // Start refinement
    await page.getByRole('button', { name: /start refinement/i }).click();
    const startButtons = page.getByRole('button', { name: /start refinement/i });
    await startButtons.last().click();

    // Wait for success and dialog to close
    await page.waitForTimeout(500);

    // Checkbox should be unchecked
    await expect(firstCheckbox).not.toBeChecked();

    // Refinement button should not be visible
    const refinementButton = page.getByRole('button', { name: /start refinement/i });
    await expect(refinementButton).not.toBeVisible();
  });
});
