// @ts-check
import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright Configuration for Protocar RL Frontend
 *
 * This configuration file sets up Playwright for end-to-end testing of the
 * React frontend application.
 *
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  // Directory containing the test files
  testDir: './tests/e2e',

  // Match test files with these patterns
  testMatch: '**/*.spec.{js,ts}',

  // Run tests in parallel within files
  fullyParallel: true,

  // Fail the build on CI if test.only is accidentally left in the source code
  forbidOnly: !!process.env.CI,

  // Retry on CI only
  retries: process.env.CI ? 2 : 0,

  // Limit parallel workers on CI to avoid resource contention
  workers: process.env.CI ? 1 : undefined,

  // Reporter to use
  reporter: [
    ['html', { outputFolder: 'playwright-report' }],
    ['list'],
  ],

  // Shared settings for all projects
  use: {
    // Base URL for navigation (frontend dev server)
    baseURL: 'http://localhost:5173',

    // Collect trace when retrying a failed test
    trace: 'on-first-retry',

    // Take screenshot on failure
    screenshot: 'only-on-failure',

    // Record video on failure
    video: 'on-first-retry',

    // Viewport size
    viewport: { width: 1280, height: 720 },

    // Timeout for each action (click, fill, etc.)
    actionTimeout: 10000,

    // Timeout for navigation actions
    navigationTimeout: 30000,
  },

  // Global timeout for each test
  timeout: 60000,

  // Expect timeout
  expect: {
    timeout: 5000,
  },

  // Configure projects for desktop browsers only (mobile not supported)
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // Run local dev servers before starting tests
  webServer: [
    {
      // Start the FastAPI backend
      command: 'python -m uvicorn main:app --host 0.0.0.0 --port 8000',
      cwd: './backend',
      port: 8000,
      timeout: 120000,
      reuseExistingServer: !process.env.CI,
      env: {
        PYTHONPATH: './backend',
      },
    },
    {
      // Start the React frontend
      command: 'npm run dev',
      cwd: './frontend',
      port: 5173,
      timeout: 120000,
      reuseExistingServer: !process.env.CI,
    },
  ],

  // Output directory for test artifacts
  outputDir: 'test-results',
});
