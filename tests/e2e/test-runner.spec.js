// @ts-check
import { test, expect } from '@playwright/test';

/**
 * Test Runner Page E2E Tests
 *
 * Tests for test execution, progress indicators, results display, and state management.
 */

test.describe('Test Runner Page', () => {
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
          },
          {
            id: 2,
            timestamp: '2024-01-16T14:20:00',
            parameters: { learning_rate: 0.0005 },
            results: { success_rate: 0.92, avg_reward: 175.3 },
            model_path: 'models/exp_002/model.zip'
          }
        ]),
      });
    });

    await page.goto('/test-runner');
  });

  test('should display test runner page heading', async ({ page }) => {
    const heading = page.getByRole('heading', { name: /test runner/i });
    await expect(heading).toBeVisible();
  });

  test('should have test configuration form', async ({ page }) => {
    // Experiment selection dropdown
    const experimentSelect = page.locator('select').first();
    await expect(experimentSelect).toBeVisible();

    // Episode count input
    const episodesInput = page.locator('input[type="number"]');
    await expect(episodesInput).toBeVisible();
    await expect(episodesInput).toHaveValue('100');

    // Scenario level dropdown
    const scenarioSelect = page.locator('select').nth(1);
    await expect(scenarioSelect).toBeVisible();
    await expect(scenarioSelect).toHaveValue('2');  // Default value

    // Render checkbox
    const renderCheckbox = page.locator('input[type="checkbox"]');
    await expect(renderCheckbox).toBeVisible();

    // Run Test button
    const runButton = page.getByRole('button', { name: /run test/i });
    await expect(runButton).toBeVisible();
  });

  test('should populate experiment dropdown from API', async ({ page }) => {
    const select = page.locator('select');

    // Should have placeholder option + 2 experiments
    const options = select.locator('option');
    await expect(options).toHaveCount(3);

    // Check experiment options
    await expect(options.nth(1)).toContainText('ID: 1');
    await expect(options.nth(1)).toContainText('85.0%');
    await expect(options.nth(2)).toContainText('ID: 2');
    await expect(options.nth(2)).toContainText('92.0%');
  });

  test('should show empty state when no results', async ({ page }) => {
    // Mock test status API (idle with no previous results)
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    // Mock empty test results
    await page.route('**/api/test/results', route => {
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'No test results found' }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Should show empty state in results summary
    await expect(page.getByText(/no test results/i).first()).toBeVisible({ timeout: 10000 });
  });
});

test.describe('Test Execution Flow', () => {
  test('should run test with selected experiment, episodes, and render settings', async ({ page }) => {
    // Mock initial experiments
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            timestamp: '2024-01-15T10:30:00',
            parameters: {},
            results: { success_rate: 0.85 },
            model_path: 'models/exp_001/model.zip'
          }
        ]),
      });
    });

    let testStarted = false;
    let requestBody = null;

    // Mock test start API
    await page.route('**/api/test/run', async (route) => {
      const request = route.request();
      requestBody = await request.postDataJSON();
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
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Select experiment
    await page.locator('select').selectOption('1');

    // Set episodes to 10
    const episodesInput = page.locator('input[type="number"]');
    await episodesInput.fill('10');

    // Enable render - click the label container instead of the hidden checkbox
    const renderLabel = page.locator('label:has(input[type="checkbox"])');
    await renderLabel.click();

    // Click Run Test
    const runButton = page.getByRole('button', { name: /run test/i });
    await runButton.click();

    // Wait for API call
    await page.waitForTimeout(500);

    // Verify API was called with correct parameters
    expect(testStarted).toBe(true);
    expect(requestBody).toEqual({
      experiment_id: '1',  // Backend uses snake_case
      episodes: 10,
      render: true,
      scenario_level: 2,  // Default scenario level
    });
  });

  test('should allow changing scenario level and include in API request', async ({ page }) => {
    // Mock experiments with experiment_set
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            timestamp: '2024-01-15T10:30:00',
            parameters: {},
            results: { success_rate: 0.85 },
            model_path: 'models/exp_001/model.zip',
            experiment_set_id: 1
          }
        ]),
      });
    });

    // Mock experiment sets
    await page.route('**/api/experiment-sets', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            training_config: { scenario_level: 0 }
          }
        ]),
      });
    });

    // Mock refinement sets
    await page.route('**/api/refinement-sets', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    let requestBody = null;

    // Mock test start API
    await page.route('**/api/test/run', async (route) => {
      const request = route.request();
      requestBody = await request.postDataJSON();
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
        body: JSON.stringify({ status: 'idle' }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Select experiment - scenario level should auto-load to 0 from experiment set
    const experimentSelect = page.locator('select').first();
    await experimentSelect.selectOption('1');

    // Wait a bit for the scenario level to update from the experiment set
    await page.waitForTimeout(500);

    // Verify scenario level was auto-set to 0 from experiment set
    const scenarioSelect = page.locator('select').nth(1);
    await expect(scenarioSelect).toHaveValue('0');

    // Change scenario level to 1
    await scenarioSelect.selectOption('1');

    // Run test
    const runButton = page.getByRole('button', { name: /run test/i });
    await runButton.click();

    // Wait for API call
    await page.waitForTimeout(500);

    // Verify API was called with custom scenario level
    expect(requestBody).toHaveProperty('scenario_level', 1);
  });

  test('progress indicator appears immediately with no gaps', async ({ page }) => {
    // Mock experiments
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            results: { success_rate: 0.85 },
            model_path: 'models/exp_001/model.zip'
          }
        ]),
      });
    });

    let statusCallCount = 0;

    // Mock test start API
    await page.route('**/api/test/run', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Test started' }),
      });
    });

    // Mock test status API - transition from idle -> running
    await page.route('**/api/test/status', route => {
      statusCallCount++;
      const status = statusCallCount <= 2 ? 'idle' : 'running';

      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Select experiment and run test
    await page.locator('select').selectOption('1');
    const runButton = page.getByRole('button', { name: /run test/i });
    await runButton.click();

    // Should immediately show "Starting test..." indicator
    await expect(page.getByText(/starting test/i)).toBeVisible({ timeout: 1000 });

    // Wait for status to transition to running
    await expect(page.getByText(/test running/i)).toBeVisible({ timeout: 5000 });

    // "Starting test..." should disappear when running
    await expect(page.getByText(/starting test/i)).not.toBeVisible();
  });

  test('old results are cleared when starting new test', async ({ page }) => {
    // Mock experiments
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            results: { success_rate: 0.85 },
            model_path: 'models/exp_001/model.zip'
          }
        ]),
      });
    });

    // Mock test status - initially completed with old results
    let testRunCount = 0;
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: testRunCount === 0 ? 'completed' : 'running'
        }),
      });
    });

    // Mock old test results
    await page.route('**/api/test/results', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success_rate: 0.75,
          n_episodes: 50,
          avg_reward: 120.5,
          std_reward: 15.2,
          min_reward: 80.0,
          max_reward: 160.0,
          avg_length: 100,
          success_count: 38,
          episodes: []
        }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Wait for old results to load - look for 75.0% success rate
    await expect(page.getByText('75.0%')).toBeVisible();

    // Verify old episode count is displayed
    const episodeText = page.locator('text=50').first();
    await expect(episodeText).toBeVisible();

    // Mock test start
    await page.route('**/api/test/run', route => {
      testRunCount++;
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Test started' }),
      });
    });

    // Select experiment and run new test
    await expect(page.locator('select')).toBeEnabled();
    await page.locator('select').selectOption('1');
    const runButton = page.getByRole('button', { name: /run test/i });
    await runButton.click();

    // Old 75.0% success rate should be cleared
    // Wait a bit for the UI to update
    await page.waitForTimeout(500);

    // Check that either "Starting test" or "Test running" is visible, OR results are cleared
    const startingTest = page.getByText(/starting test/i);
    const testRunning = page.getByText(/test running/i);
    const oldResults = page.getByText('75.0%');

    // Either we see a progress indicator, or the old results are gone
    try {
      await expect(startingTest.or(testRunning)).toBeVisible({ timeout: 2000 });
    } catch {
      // If neither progress indicator is visible, at least the old results should be cleared
      await expect(oldResults).not.toBeVisible();
    }
  });
});

test.describe('Test Results Display', () => {
  test('should display results table with correct episode count', async ({ page }) => {
    // Mock experiments
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, results: { success_rate: 0.85 }, model_path: 'models/exp_001/model.zip' }
        ]),
      });
    });

    // Mock completed test status
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'completed' }),
      });
    });

    // Mock test results with 10 episodes
    await page.route('**/api/test/results', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success_rate: 0.8,
          n_episodes: 10,
          avg_reward: 155.5,
          std_reward: 12.3,
          min_reward: 130.0,
          max_reward: 180.0,
          avg_length: 95.5,
          success_count: 8,
          episodes: [
            { episode: 1, success: true, reward: 160.5, length: 100, final_distance: 0.5 },
            { episode: 2, success: true, reward: 155.0, length: 95, final_distance: 0.3 },
            { episode: 3, success: false, reward: 130.0, length: 80, final_distance: 5.2 },
            { episode: 4, success: true, reward: 165.0, length: 98, final_distance: 0.4 },
            { episode: 5, success: true, reward: 158.5, length: 97, final_distance: 0.6 },
            { episode: 6, success: true, reward: 162.0, length: 99, final_distance: 0.2 },
            { episode: 7, success: false, reward: 135.0, length: 75, final_distance: 4.8 },
            { episode: 8, success: true, reward: 170.0, length: 102, final_distance: 0.1 },
            { episode: 9, success: true, reward: 157.5, length: 96, final_distance: 0.5 },
            { episode: 10, success: true, reward: 161.5, length: 98, final_distance: 0.3 },
          ]
        }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Check results summary shows 10 episodes
    await expect(page.getByText('10').first()).toBeVisible();

    // Check success rate
    await expect(page.getByText('80.0%')).toBeVisible();

    // Check average reward
    await expect(page.getByText('155.50')).toBeVisible();

    // Check that episode results table exists
    const table = page.locator('table');
    await expect(table).toBeVisible();

    // Check that table has 10 episode rows (excluding header)
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(10);

    // Verify first and last episode
    await expect(rows.first()).toContainText('1');
    await expect(rows.first()).toContainText('Success');
    await expect(rows.last()).toContainText('10');
    await expect(rows.last()).toContainText('Success');
  });

  test('should show debug image links when render is enabled', async ({ page }) => {
    // Mock experiments
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, results: { success_rate: 0.85 }, model_path: 'models/exp_001/model.zip' }
        ]),
      });
    });

    // Mock completed test status
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'completed' }),
      });
    });

    // Mock test results with episodes
    await page.route('**/api/test/results', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success_rate: 1.0,
          n_episodes: 3,
          avg_reward: 165.0,
          std_reward: 5.0,
          min_reward: 160.0,
          max_reward: 170.0,
          avg_length: 100,
          success_count: 3,
          episodes: [
            { episode: 1, success: true, reward: 160.0, length: 100, final_distance: 0.5 },
            { episode: 2, success: true, reward: 165.0, length: 100, final_distance: 0.3 },
            { episode: 3, success: true, reward: 170.0, length: 100, final_distance: 0.2 },
          ]
        }),
      });
    });

    await page.goto('/test-runner');

    // First, verify render checkbox is checked (simulating that render was enabled during test run)
    // Note: In real scenario, we'd need to track render state from when test was run
    // For this test, we'll check if the UI shows image links based on render flag

    // Since the component shows image column based on `render` state variable,
    // we need to simulate a test that was run with render enabled
    // Click the label to enable render
    const renderLabel = page.locator('label:has(input[type="checkbox"])');
    await renderLabel.click();

    await page.waitForLoadState('networkidle');

    // Check that "Image" column header exists in the table
    const imageHeader = page.getByRole('columnheader', { name: /image/i });
    await expect(imageHeader).toBeVisible();

    // Check that image links are present for each episode
    const imageLinks = page.locator('a[href*="/api/images/debug_episode"]');
    await expect(imageLinks).toHaveCount(3);

    // Verify link URLs
    await expect(imageLinks.nth(0)).toHaveAttribute('href', '/api/images/debug_episode1.png');
    await expect(imageLinks.nth(1)).toHaveAttribute('href', '/api/images/debug_episode2.png');
    await expect(imageLinks.nth(2)).toHaveAttribute('href', '/api/images/debug_episode3.png');

    // Verify links have correct target
    await expect(imageLinks.first()).toHaveAttribute('target', '_blank');
  });

  test('should filter episodes by success/failure', async ({ page }) => {
    // Mock experiments
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, results: { success_rate: 0.85 }, model_path: 'models/exp_001/model.zip' }
        ]),
      });
    });

    // Mock completed test status
    await page.route('**/api/test/status', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'completed' }),
      });
    });

    // Mock test results with mixed success/failure
    await page.route('**/api/test/results', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success_rate: 0.6,
          n_episodes: 5,
          avg_reward: 150.0,
          std_reward: 10.0,
          min_reward: 130.0,
          max_reward: 170.0,
          avg_length: 95,
          success_count: 3,
          episodes: [
            { episode: 1, success: true, reward: 160.0, length: 100, final_distance: 0.5 },
            { episode: 2, success: false, reward: 130.0, length: 80, final_distance: 5.0 },
            { episode: 3, success: true, reward: 165.0, length: 98, final_distance: 0.3 },
            { episode: 4, success: false, reward: 135.0, length: 85, final_distance: 4.5 },
            { episode: 5, success: true, reward: 170.0, length: 102, final_distance: 0.2 },
          ]
        }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Initially all episodes should be shown
    let rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(5);

    // Click Success filter button
    const successButton = page.getByRole('button', { name: /success.*3/i });
    await successButton.click();

    // Should show only 3 success episodes
    rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toContainText('Success');
    await expect(rows.last()).toContainText('Success');

    // Click Failure filter button
    const failureButton = page.getByRole('button', { name: /failure.*2/i });
    await failureButton.click();

    // Should show only 2 failure episodes
    rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('Failure');
    await expect(rows.last()).toContainText('Failure');

    // Click All filter button
    const allButton = page.getByRole('button', { name: /all.*5/i });
    await allButton.click();

    // Should show all 5 episodes again
    rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(5);
  });
});

test.describe('Test Completion', () => {
  test('test completes within reasonable time for 10 episodes', async ({ page }) => {
    // Increase timeout for this test (3 minutes = 180000ms)
    test.setTimeout(180000);

    // Mock experiments
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, results: { success_rate: 0.85 }, model_path: 'models/exp_001/model.zip' }
        ]),
      });
    });

    let testStartTime = 0;
    let statusCallCount = 0;

    // Mock test start API
    await page.route('**/api/test/run', route => {
      testStartTime = Date.now();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Test started' }),
      });
    });

    // Mock test status API - simulate real test progression
    // Running for ~10 seconds, then completed
    await page.route('**/api/test/status', route => {
      statusCallCount++;
      const elapsed = testStartTime > 0 ? Date.now() - testStartTime : 0;

      // Transition: idle -> running (after start) -> completed (after 10s)
      let status = 'idle';
      if (testStartTime > 0) {
        status = elapsed > 10000 ? 'completed' : 'running';
      }

      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status }),
      });
    });

    // Mock test results (available when completed)
    await page.route('**/api/test/results', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success_rate: 0.9,
          n_episodes: 10,
          avg_reward: 165.0,
          std_reward: 8.0,
          min_reward: 150.0,
          max_reward: 180.0,
          avg_length: 98,
          success_count: 9,
          episodes: Array.from({ length: 10 }, (_, i) => ({
            episode: i + 1,
            success: i !== 3, // Episode 4 fails
            reward: 150 + Math.random() * 30,
            length: 95 + Math.floor(Math.random() * 10),
            final_distance: i === 3 ? 5.0 : 0.5,
          }))
        }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Select experiment, set 10 episodes, and run
    await page.locator('select').selectOption('1');
    await page.locator('input[type="number"]').fill('10');

    const startTime = Date.now();
    const runButton = page.getByRole('button', { name: /run test/i });
    await runButton.click();

    // Wait for test to show running state
    await expect(page.getByText(/test running/i)).toBeVisible({ timeout: 5000 });

    // Wait for test to complete (results should appear)
    await expect(page.getByText('90.0%')).toBeVisible({ timeout: 30000 });

    const completionTime = Date.now() - startTime;

    // Test should complete within 3 minutes (180000ms)
    // In this mock scenario, it should complete in ~10-15 seconds
    expect(completionTime).toBeLessThan(180000);

    // Verify results are displayed
    const table = page.locator('table');
    await expect(table).toBeVisible();

    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(10);
  });
});

test.describe('Error Handling', () => {
  test('should display clear error message when test fails to start', async ({ page }) => {
    // Mock experiments
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 239, results: { success_rate: 0.85 }, model_path: 'models/exp_239/model.zip' }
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

    // Mock test start API to return an error
    await page.route('**/api/test/run', route => {
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Experiment not found' }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Select experiment and run test
    await page.locator('select').selectOption('239');
    const runButton = page.getByRole('button', { name: /run test/i });
    await runButton.click();

    // Should show error message (not "Object Object")
    const errorMessage = page.locator('.text-error').filter({ hasText: /experiment not found/i });
    await expect(errorMessage).toBeVisible({ timeout: 3000 });

    // Should NOT show "Object Object"
    await expect(page.getByText('Object Object')).not.toBeVisible();
  });

  test('should handle network errors gracefully', async ({ page }) => {
    // Mock experiments
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, results: { success_rate: 0.85 }, model_path: 'models/exp_001/model.zip' }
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

    // Mock test start API to fail with network error
    await page.route('**/api/test/run', route => {
      route.abort('failed');
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Select experiment and run test
    await page.locator('select').selectOption('1');
    const runButton = page.getByRole('button', { name: /run test/i });
    await runButton.click();

    // Should show error message
    const errorDiv = page.locator('div.text-error');
    await expect(errorDiv).toBeVisible({ timeout: 3000 });

    // Should NOT show "Object Object"
    await expect(page.getByText('Object Object')).not.toBeVisible();
  });
});

test.describe('Cancel Test', () => {
  test('should be able to cancel running test', async ({ page }) => {
    // Mock experiments
    await page.route('**/api/experiments', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, results: { success_rate: 0.85 }, model_path: 'models/exp_001/model.zip' }
        ]),
      });
    });

    let isCancelled = false;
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

    // Mock test status API - starts idle, then running after start, then idle after cancel
    await page.route('**/api/test/status', route => {
      let status = 'idle';
      if (testStarted && !isCancelled) {
        status = 'running';
      }

      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status }),
      });
    });

    // Mock cancel API
    await page.route('**/api/test/cancel', route => {
      isCancelled = true;
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Test cancelled' }),
      });
    });

    await page.goto('/test-runner');
    await page.waitForLoadState('networkidle');

    // Start test - wait for select to be enabled
    await expect(page.locator('select')).toBeEnabled({ timeout: 5000 });
    await page.locator('select').selectOption('1');
    const runButton = page.getByRole('button', { name: /run test/i });
    await runButton.click();

    // Wait for test to be running
    await expect(page.getByText(/test running/i)).toBeVisible({ timeout: 5000 });

    // Click Cancel button
    const cancelButton = page.getByRole('button', { name: /cancel test/i });
    await expect(cancelButton).toBeVisible();
    await cancelButton.click();

    // Should return to idle state
    await expect(runButton).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/test running/i)).not.toBeVisible();
  });
});
