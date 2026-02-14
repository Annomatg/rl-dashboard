// @ts-check
import { test, expect } from '@playwright/test';

/**
 * New Training Feature E2E Tests
 *
 * Tests for the new training experiment functionality.
 */

test.describe('New Training Page', () => {
  test.beforeEach(async ({ page }) => {
    // Mock the training configs endpoint
    await page.route('**/api/training/configs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          timesteps: 200000,
          learning_rate: 0.0003,
          scenario_level: 2,
          n_steps: 2048,
          batch_size: 64,
          n_epochs: 10,
          gamma: 0.99,
          gae_lambda: 0.95,
          clip_range: 0.2,
          ent_coef: 0.0,
          vf_coef: 0.5,
          max_grad_norm: 0.5,
          checkpoint_frequency: 50000,
          max_steps_per_episode: 1000,
          num_parallel_envs: 12
        }),
      });
    });

    // Mock training status as idle
    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    await page.goto('/new-training');
    await page.waitForLoadState('networkidle');
  });

  test('should display page title', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /start new experiment/i })).toBeVisible();
  });

  test('should display essential parameters section', async ({ page }) => {
    await expect(page.locator('text=/essential parameters/i')).toBeVisible();
  });

  test('should display timesteps input with default value', async ({ page }) => {
    const timestepsInput = page.locator('input[name="timesteps"], input[placeholder*="timesteps"]').first();
    await expect(timestepsInput).toBeVisible();

    const value = await timestepsInput.inputValue();
    expect(parseInt(value)).toBe(200000);
  });

  test('should display learning rate input with default value', async ({ page }) => {
    const learningRateInput = page.locator('input[name="learning_rate"], input[placeholder*="learning"]').first();
    await expect(learningRateInput).toBeVisible();

    const value = await learningRateInput.inputValue();
    expect(parseFloat(value)).toBe(0.0003);
  });

  test('should display scenario level dropdown', async ({ page }) => {
    const scenarioSelect = page.locator('select[name="scenario_level"]').first();
    await expect(scenarioSelect).toBeVisible();

    const value = await scenarioSelect.inputValue();
    expect(parseInt(value)).toBe(2);
  });

  test('should have Start Training button', async ({ page }) => {
    const startButton = page.getByRole('button', { name: /start training/i });
    await expect(startButton).toBeVisible();
    await expect(startButton).toBeEnabled();
  });

  test('should have Reset to Defaults button', async ({ page }) => {
    const resetButton = page.getByRole('button', { name: /reset to defaults/i });
    await expect(resetButton).toBeVisible();
  });
});

test.describe('Collapsible Sections', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/training/configs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          timesteps: 200000,
          learning_rate: 0.0003,
          scenario_level: 2,
          n_steps: 2048,
          batch_size: 64,
          n_epochs: 10,
          gamma: 0.99,
          gae_lambda: 0.95,
          clip_range: 0.2,
          ent_coef: 0.0,
          vf_coef: 0.5,
          max_grad_norm: 0.5,
          checkpoint_frequency: 50000,
          max_steps_per_episode: 1000,
          num_parallel_envs: 12
        }),
      });
    });

    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    await page.goto('/new-training');
    await page.waitForLoadState('networkidle');
  });

  test('should display PPO Hyperparameters section', async ({ page }) => {
    await expect(page.locator('text=/PPO Hyperparameters/i')).toBeVisible();
  });

  test('should display Training Configuration section', async ({ page }) => {
    await expect(page.locator('text=/Training Configuration/i')).toBeVisible();
  });

  test('should be able to expand collapsible sections', async ({ page }) => {
    // Find the PPO Hyperparameters header/button
    const ppoHeader = page.locator('text=/PPO Hyperparameters/i').first();

    // Click to expand
    await ppoHeader.click();

    // Wait a bit for animation
    await page.waitForTimeout(300);

    // Should show advanced parameters (like n_steps)
    const nStepsInput = page.locator('input[name="n_steps"]');
    await expect(nStepsInput).toBeVisible({ timeout: 2000 });
  });

  test('should be able to collapse expanded sections', async ({ page }) => {
    // Find and expand PPO Hyperparameters
    const ppoHeader = page.locator('text=/PPO Hyperparameters/i').first();
    await ppoHeader.click();
    await page.waitForTimeout(300);

    // Verify it's expanded
    const nStepsInput = page.locator('input[name="n_steps"]');
    await expect(nStepsInput).toBeVisible();

    // Click again to collapse
    await ppoHeader.click();
    await page.waitForTimeout(300);

    // Should be hidden
    await expect(nStepsInput).not.toBeVisible();
  });
});

test.describe('Form Validation', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/training/configs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          timesteps: 200000,
          learning_rate: 0.0003,
          scenario_level: 2,
          n_steps: 2048,
          batch_size: 64,
          n_epochs: 10,
          gamma: 0.99,
          gae_lambda: 0.95,
          clip_range: 0.2,
          ent_coef: 0.0,
          vf_coef: 0.5,
          max_grad_norm: 0.5,
          checkpoint_frequency: 50000,
          max_steps_per_episode: 1000,
          num_parallel_envs: 12
        }),
      });
    });

    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    await page.goto('/new-training');
    await page.waitForLoadState('networkidle');
  });

  test('should allow changing timesteps', async ({ page }) => {
    const timestepsInput = page.locator('input[name="timesteps"], input[placeholder*="timesteps"]').first();

    await timestepsInput.fill('300000');

    const value = await timestepsInput.inputValue();
    expect(parseInt(value)).toBe(300000);
  });

  test('should allow changing learning rate', async ({ page }) => {
    const learningRateInput = page.locator('input[name="learning_rate"], input[placeholder*="learning"]').first();

    await learningRateInput.fill('0.0005');

    const value = await learningRateInput.inputValue();
    expect(parseFloat(value)).toBe(0.0005);
  });

  test('should allow changing scenario level', async ({ page }) => {
    const scenarioSelect = page.locator('select[name="scenario_level"]').first();

    await scenarioSelect.selectOption('1');

    const value = await scenarioSelect.inputValue();
    expect(parseInt(value)).toBe(1);
  });

  test('should reset form to defaults when clicking reset button', async ({ page }) => {
    // Change some values
    const timestepsInput = page.locator('input[name="timesteps"], input[placeholder*="timesteps"]').first();
    await timestepsInput.fill('500000');

    // Click reset
    const resetButton = page.getByRole('button', { name: /reset to defaults/i });
    await resetButton.click();

    // Should be back to default
    const value = await timestepsInput.inputValue();
    expect(parseInt(value)).toBe(200000);
  });
});

test.describe('Start Training Flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/training/configs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          timesteps: 200000,
          learning_rate: 0.0003,
          scenario_level: 2,
          n_steps: 2048,
          batch_size: 64,
          n_epochs: 10,
          gamma: 0.99,
          gae_lambda: 0.95,
          clip_range: 0.2,
          ent_coef: 0.0,
          vf_coef: 0.5,
          max_grad_norm: 0.5,
          checkpoint_frequency: 50000,
          max_steps_per_episode: 1000,
          num_parallel_envs: 12
        }),
      });
    });

    await page.goto('/new-training');
    await page.waitForLoadState('networkidle');
  });

  test('should call training API when starting training', async ({ page }) => {
    let trainingRequestBody = null;

    // Mock the training start endpoint
    await page.route('**/api/training/new', route => {
      trainingRequestBody = route.request().postDataJSON();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'started',
          pid: 12345,
          timesteps: 200000,
          learning_rate: 0.0003
        }),
      });
    });

    // Mock status as running after start
    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'running',
          pid: 12345
        }),
      });
    });

    // Click start button
    const startButton = page.getByRole('button', { name: /start training/i });
    await startButton.click();

    // Wait for API call
    await page.waitForTimeout(500);

    // Verify API was called
    expect(trainingRequestBody).not.toBeNull();
  });

  test('should send custom parameters to API', async ({ page }) => {
    let trainingRequestBody = null;

    await page.route('**/api/training/new', route => {
      trainingRequestBody = route.request().postDataJSON();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'started',
          pid: 12345,
          timesteps: 300000,
          learning_rate: 0.0005
        }),
      });
    });

    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    // Change parameters
    const timestepsInput = page.locator('input[name="timesteps"], input[placeholder*="timesteps"]').first();
    await timestepsInput.fill('300000');

    const learningRateInput = page.locator('input[name="learning_rate"], input[placeholder*="learning"]').first();
    await learningRateInput.fill('0.0005');

    // Start training
    await page.getByRole('button', { name: /start training/i }).click();
    await page.waitForTimeout(500);

    // Verify custom parameters were sent
    expect(trainingRequestBody).not.toBeNull();
    expect(trainingRequestBody.timesteps).toBe(300000);
    expect(trainingRequestBody.learning_rate).toBe(0.0005);
  });

  test('should disable form when training starts', async ({ page }) => {
    await page.route('**/api/training/new', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'started',
          pid: 12345,
          timesteps: 200000,
          learning_rate: 0.0003
        }),
      });
    });

    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    // Start training
    await page.getByRole('button', { name: /start training/i }).click();
    await page.waitForTimeout(500);

    // Form inputs should be disabled
    const timestepsInput = page.locator('input[name="timesteps"], input[placeholder*="timesteps"]').first();
    await expect(timestepsInput).toBeDisabled();
  });

  test('should show progress indicator when training is running', async ({ page }) => {
    await page.route('**/api/training/new', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'started',
          pid: 12345,
          timesteps: 200000,
          learning_rate: 0.0003
        }),
      });
    });

    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    // Start training
    await page.getByRole('button', { name: /start training/i }).click();
    await page.waitForTimeout(500);

    // Should show running status
    await expect(page.locator('text=/running|training/i')).toBeVisible();
  });

  test('should show cancel button when training is running', async ({ page }) => {
    await page.route('**/api/training/new', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'started',
          pid: 12345
        }),
      });
    });

    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    // Start training
    await page.getByRole('button', { name: /start training/i }).click();
    await page.waitForTimeout(500);

    // Should show cancel button
    const cancelButton = page.getByRole('button', { name: /cancel/i });
    await expect(cancelButton).toBeVisible();
  });
});

test.describe('Cancel Training', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/training/configs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          timesteps: 200000,
          learning_rate: 0.0003,
          scenario_level: 2
        }),
      });
    });

    await page.goto('/new-training');
    await page.waitForLoadState('networkidle');
  });

  test('should cancel running training', async ({ page }) => {
    // Start training
    await page.route('**/api/training/new', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'started', pid: 12345 }),
      });
    });

    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    await page.getByRole('button', { name: /start training/i }).click();
    await page.waitForTimeout(500);

    // Mock cancel endpoint
    await page.route('**/api/training/new/cancel', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'cancelled' }),
      });
    });

    // Mock status after cancel
    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    // Click cancel
    const cancelButton = page.getByRole('button', { name: /cancel/i });
    await cancelButton.click();
    await page.waitForTimeout(500);

    // Should show cancelled message
    await expect(page.locator('text=/cancelled/i')).toBeVisible();
  });

  test('should re-enable form after cancellation', async ({ page }) => {
    // Start and then cancel training
    await page.route('**/api/training/new', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'started', pid: 12345 }),
      });
    });

    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'running', pid: 12345 }),
      });
    });

    await page.getByRole('button', { name: /start training/i }).click();
    await page.waitForTimeout(300);

    // Cancel
    await page.route('**/api/training/new/cancel', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'cancelled' }),
      });
    });

    await page.route('**/api/training/new/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    await page.getByRole('button', { name: /cancel/i }).click();
    await page.waitForTimeout(500);

    // Form should be enabled again
    const timestepsInput = page.locator('input[name="timesteps"], input[placeholder*="timesteps"]').first();
    await expect(timestepsInput).toBeEnabled();
  });
});

test.describe('Training Completion', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/training/configs', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          timesteps: 200000,
          learning_rate: 0.0003,
          scenario_level: 2
        }),
      });
    });

    await page.goto('/new-training');
    await page.waitForLoadState('networkidle');
  });

  test('should show success message when training completes', async ({ page }) => {
    // Start training
    await page.route('**/api/training/new', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'started', pid: 12345 }),
      });
    });

    let statusCallCount = 0;
    await page.route('**/api/training/new/status', route => {
      statusCallCount++;
      if (statusCallCount <= 2) {
        // First few calls: still running
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'running', pid: 12345 }),
        });
      } else {
        // Then completed
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'completed', return_code: 0 }),
        });
      }
    });

    await page.getByRole('button', { name: /start training/i }).click();

    // Wait for completion
    await page.waitForTimeout(3000);

    // Should show success message
    await expect(page.locator('text=/success|completed/i')).toBeVisible();
  });

  test('should show failure message when training fails', async ({ page }) => {
    await page.route('**/api/training/new', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'started', pid: 12345 }),
      });
    });

    let statusCallCount = 0;
    await page.route('**/api/training/new/status', route => {
      statusCallCount++;
      if (statusCallCount <= 2) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'running', pid: 12345 }),
        });
      } else {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'failed', return_code: 1 }),
        });
      }
    });

    await page.getByRole('button', { name: /start training/i }).click();

    // Wait for failure
    await page.waitForTimeout(3000);

    // Should show failure message
    await expect(page.locator('text=/fail|error/i')).toBeVisible();
  });
});
