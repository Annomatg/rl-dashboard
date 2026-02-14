// @ts-check
import { test, expect } from '@playwright/test';

/**
 * Experiment Scenario Display E2E Tests
 *
 * Tests for scenario_level display in experiments, experiment sets, and refinement sets.
 */

test.describe('Experiment Details - Scenario Display', () => {
  test('should display scenario label in experiment details modal', async ({ page }) => {
    // Mock the experiments API with sample data including scenario_level
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            timestamp: '2024-01-15T10:30:00',
            parameters: { progress_weight: 1.5 },
            results: { success_rate: 0.85, avg_reward: 150.5, std_reward: 20.0, avg_length: 250, n_episodes: 100 },
            model_path: 'models/exp_001/model.zip',
            scenario_level: 2
          },
          {
            id: 2,
            timestamp: '2024-01-16T11:00:00',
            parameters: { progress_weight: 2.0 },
            results: { success_rate: 0.70, avg_reward: 120.0, std_reward: 18.0, avg_length: 300, n_episodes: 100 },
            model_path: 'models/exp_002/model.zip',
            scenario_level: 0
          },
          {
            id: 3,
            timestamp: '2024-01-17T12:00:00',
            parameters: { progress_weight: 1.8 },
            results: { success_rate: 0.60, avg_reward: 100.0, std_reward: 15.0, avg_length: 280, n_episodes: 100 },
            model_path: 'models/exp_003/model.zip'
            // No scenario_level (legacy experiment)
          }
        ]),
      });
    });

    await page.goto('/experiments');
    await page.waitForLoadState('networkidle');

    // Test 1: Click first experiment (scenario_level=2)
    const firstRow = page.locator('tbody tr').first();
    await firstRow.click();

    // Wait for modal to appear
    await page.waitForSelector('[role="dialog"], .modal, .fixed.inset-0', { timeout: 5000 });

    // Check that scenario is displayed
    const scenarioText = page.locator('text=/Scenario/i').first();
    await expect(scenarioText).toBeVisible();

    // Should show "Static Obstacles" for scenario_level=2
    const scenarioValue = page.locator('text=/Static Obstacles/i');
    await expect(scenarioValue).toBeVisible();

    // Close modal
    const closeButton = page.locator('button:has-text("×"), button[aria-label*="close"], button:has-text("Close")').first();
    await closeButton.click();

    // Test 2: Click second experiment (scenario_level=0)
    const secondRow = page.locator('tbody tr').nth(1);
    await secondRow.click();

    await page.waitForSelector('[role="dialog"], .modal, .fixed.inset-0', { timeout: 5000 });

    // Should show "Static Target" for scenario_level=0
    const staticTargetText = page.locator('text=/Static Target/i');
    await expect(staticTargetText).toBeVisible();

    // Close modal
    await closeButton.click();

    // Test 3: Click third experiment (no scenario_level - legacy)
    const thirdRow = page.locator('tbody tr').nth(2);
    await thirdRow.click();

    await page.waitForSelector('[role="dialog"], .modal, .fixed.inset-0', { timeout: 5000 });

    // Should show "Not specified" for legacy experiments
    const notSpecifiedText = page.locator('text=/Not specified/i');
    await expect(notSpecifiedText).toBeVisible();
  });
});

test.describe('Experiment Set Details - Scenario Display', () => {
  test('should display scenario in experiment set training configuration', async ({ page }) => {
    // Mock experiment set API
    await page.route('**/api/experiment-sets/1', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          set_id: 1,
          name: 'Test Set',
          created_at: '2024-01-15T10:00:00',
          status: 'completed',
          reward_params: { progress_weight: 1.5 },
          training_config: {
            train_steps: 1000000,
            test_episodes: 100,
            seeds: [101, 202, 303],
            scenario_level: 2
          },
          experiment_ids: [1, 2, 3],
          statistics: {
            median_success_rate: 0.75,
            median_avg_reward: 140.0,
            std_dev_success_rate: 0.05,
            completed_runs: 3,
            total_runs: 3
          }
        })
      });
    });

    await page.route('**/api/experiment-sets/1/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    await page.goto('/experiment-sets/1');
    await page.waitForLoadState('networkidle');

    // Look for "Training Configuration" card
    const trainingConfigHeading = page.locator('text=/Training Configuration/i');
    await expect(trainingConfigHeading).toBeVisible();

    // Check that scenario is displayed in the training config section
    const scenarioLabel = page.locator('text=/Scenario/i').first();
    await expect(scenarioLabel).toBeVisible();

    // Should show "Static Obstacles" for scenario_level=2
    const scenarioValue = page.locator('text=/Static Obstacles/i');
    await expect(scenarioValue).toBeVisible();
  });

  test('should display "Not specified" for experiment set without scenario', async ({ page }) => {
    // Mock experiment set API without scenario_level
    await page.route('**/api/experiment-sets/2', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          set_id: 2,
          name: 'Legacy Set',
          created_at: '2024-01-10T10:00:00',
          status: 'completed',
          reward_params: { progress_weight: 1.5 },
          training_config: {
            train_steps: 1000000,
            test_episodes: 100,
            seeds: [101, 202]
            // No scenario_level
          },
          experiment_ids: [4, 5],
          statistics: {
            median_success_rate: 0.70,
            median_avg_reward: 130.0,
            completed_runs: 2,
            total_runs: 2
          }
        })
      });
    });

    await page.route('**/api/experiment-sets/2/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    await page.goto('/experiment-sets/2');
    await page.waitForLoadState('networkidle');

    // Should show "Not specified" for legacy sets
    const notSpecifiedText = page.locator('text=/Not specified/i');
    await expect(notSpecifiedText).toBeVisible();
  });
});

test.describe('Refinement Set Details - Scenario Display', () => {
  test('should display scenario in refinement set training configuration', async ({ page }) => {
    // Mock parent experiment API
    await page.route('**/api/experiments/42', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 42,
          timestamp: '2024-01-10T10:00:00',
          parameters: { progress_weight: 1.5 },
          results: { success_rate: 0.75, avg_reward: 140.0, std_reward: 20.0, avg_length: 250, n_episodes: 100 },
          model_path: 'models/exp_042/model.zip',
          scenario_level: 1
        })
      });
    });

    // Mock refinement set API
    await page.route('**/api/refinement-sets/1', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          set_id: 1,
          parent_experiment_id: 42,
          name: 'Refinement of Exp 42',
          created_at: '2024-01-15T10:00:00',
          status: 'completed',
          reward_params: { progress_weight: 1.5 },
          training_config: {
            train_steps: 2000000,
            test_episodes: 100,
            seeds: [101, 202, 303],
            scenario_level: 1
          },
          experiment_ids: [50, 51, 52],
          statistics: {
            median_success_rate: 0.80,
            median_avg_reward: 150.0,
            completed_runs: 3,
            total_runs: 3
          }
        })
      });
    });

    await page.route('**/api/refinement-sets/1/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    await page.goto('/refinement-sets/1');
    await page.waitForLoadState('networkidle');

    // Look for "Training Configuration" card
    const trainingConfigHeading = page.locator('text=/Training Configuration/i');
    await expect(trainingConfigHeading).toBeVisible();

    // Check that scenario is displayed
    const scenarioLabel = page.locator('text=/Scenario/i').first();
    await expect(scenarioLabel).toBeVisible();

    // Should show "Moving Target" for scenario_level=1
    const scenarioValue = page.locator('text=/Moving Target/i');
    await expect(scenarioValue).toBeVisible();
  });
});
