---
name: rltraining-tests
description: Work with RLTraining pytest and Playwright tests. Reset global state to prevent test pollution.
---

# RLTraining Tests

## When to Use

**Use when:** Writing/debugging tests, adding test coverage, fixing test failures, understanding test infrastructure
**Don't use when:** Writing application code (use frontend-design for UI, Python scripts for backend)

## Quick Reference

- **Test Categories**: `tests/unit/`, `tests/integration/`, `tests/e2e/`
- **Fixtures**: `conftest.py` provides client, temp_data_dir, mock processes, sample data
- **Run pytest**: `pytest` or `pytest -v` from RLTraining directory
- **Run Playwright**: `npx playwright test` from RLTraining directory
- **Backend**: FastAPI in `backend/main.py` with global `running_processes` dict

## Pattern: API Integration Test

```python
def test_get_experiments(client):
    """Test API endpoint with mocked data."""
    response = client.get("/api/experiments")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 2
    assert data[0]["id"] == 1
```

## Pattern: Process Lifecycle Test

```python
def test_start_tensorboard(client, mock_subprocess_popen):
    """Test process startup with mocked subprocess."""
    mock_popen, mock_process = mock_subprocess_popen

    response = client.post("/api/tensorboard/start")
    assert response.status_code == 200
    mock_popen.assert_called_once()
```

## Pattern: Error Handling Test

```python
def test_no_data(client_no_data):
    """Test error handling with missing data files."""
    response = client_no_data.get("/api/experiments")
    assert response.status_code == 500
```

## Pattern: Playwright E2E Test

```javascript
import { test, expect } from '@playwright/test';

test('dashboard loads best experiment', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/Best Experiment/i)).toBeVisible();
  await expect(page.getByText(/92%/)).toBeVisible();
});
```

## Critical Rules

**State Management:**
1. **Reset running_processes** - `app_with_mocked_paths` fixture MUST reset `main.running_processes` dict before/after each test
2. **Isolated temp dirs** - Use `temp_data_dir` fixture for file operations, never touch real data
3. **Mock subprocess** - Use `mock_subprocess_popen` or `mock_subprocess_run` for process tests

**Fixture Usage:**
4. **client fixture** - Automatically patches file paths and resets state
5. **client_no_data fixture** - For testing error handling with missing files
6. **Sample data constants** - Use SAMPLE_EXPERIMENT, SAMPLE_EXPERIMENTS_DATA, SAMPLE_TEST_RESULTS from conftest.py

**Test Organization:**
7. **Markers auto-apply** - Tests in `tests/integration/` get `@pytest.mark.integration`, `tests/e2e/` get `@pytest.mark.e2e`
8. **Location matters** - Unit tests in `unit/`, API tests in `integration/`, browser tests in `e2e/`

## Common Mistakes

| ❌ Wrong | ✅ Correct |
|---------|-----------|
| Read real experiments.json | Use client fixture with mocked data |
| Forget to reset running_processes | Use app_with_mocked_paths fixture |
| Import main at module level | Import main inside fixture to avoid path issues |
| Run pytest from wrong directory | Run from RLTraining root directory |
| Manually create PNG bytes | Use create_debug_image fixture |

## Available Fixtures

**Client Fixtures:**
- `client` - TestClient with mocked paths and reset state
- `client_no_data` - TestClient with missing data files
- `app_with_mocked_paths` - FastAPI app with patched paths

**Data Fixtures:**
- `sample_experiment` - Single experiment dict
- `sample_experiments_data` - Full experiments.json structure
- `sample_test_results` - Test results dict
- `temp_data_dir` - Temporary directory with subdirs

**Mock Fixtures:**
- `mock_subprocess_popen` - Mock Popen (returns mock_popen, mock_process)
- `mock_subprocess_run` - Mock run (returns mock_run, mock_result)
- `create_debug_image(episode_number)` - Factory to create PNG files

**File Setup Fixtures:**
- `mock_experiments_file` - Creates experiments.json in temp_data_dir
- `mock_test_results_file` - Creates test_results.json in temp_data_dir

## Running Tests

```bash
# All tests
pytest

# Verbose output
pytest -v

# Specific category
pytest tests/unit/
pytest tests/integration/

# Skip slow tests
pytest -m "not slow"

# Coverage report
pytest --cov=backend --cov-report=html

# Playwright
npx playwright test
npx playwright test --ui  # Interactive mode
```

## Critical Anti-Pattern: State Pollution

**Problem:** Backend `main.py` has global `running_processes` dict that persists between tests.

**Solution:** The `app_with_mocked_paths` fixture resets it:
```python
# Reset before test
main.running_processes = {
    "test": None,
    "export": None,
    "tensorboard": None
}
```

**Always use `client` or `app_with_mocked_paths` fixture** - never import main directly in tests.

## Related Files

- `tests/conftest.py` - All fixtures and sample data
- `tests/README.md` - Complete test documentation
- `backend/main.py` - FastAPI app with global state
- `pytest.ini` - Pytest configuration
- `playwright.config.js` - Playwright configuration
