# RLTraining Test Suite

This directory contains the test infrastructure for the Protocar RL Frontend project.

## Directory Structure

```
tests/
├── __init__.py          # Package initialization
├── conftest.py          # Shared pytest fixtures
├── README.md            # This file
├── unit/                # Unit tests for isolated components
│   └── __init__.py
├── integration/         # Integration tests for API endpoints
│   └── __init__.py
└── e2e/                 # End-to-end Playwright tests
    └── __init__.py
```

## Prerequisites

### Python Dependencies

Install the Python testing dependencies:

```bash
# From the RLTraining directory
pip install -r requirements.txt
```

This installs:
- `pytest>=8.0.0` - Test framework
- `pytest-mock>=3.14.0` - Mocking utilities
- `pytest-asyncio>=0.24.0` - Async test support
- `pytest-cov>=6.0.0` - Code coverage
- `httpx>=0.28.0` - HTTP client for FastAPI TestClient

### Playwright Dependencies

Install Playwright for end-to-end testing:

```bash
# From the frontend directory
cd frontend
npm install

# Install Playwright browsers
npx playwright install
```

## Running Tests

### Python Tests (Unit & Integration)

```bash
# Run all Python tests
pytest

# Run with verbose output
pytest -v

# Run only unit tests
pytest tests/unit/

# Run only integration tests
pytest tests/integration/

# Run with coverage report
pytest --cov=backend --cov-report=html

# Run specific test file
pytest tests/unit/test_experiments.py

# Run tests matching a pattern
pytest -k "test_experiment"

# Skip slow tests
pytest -m "not slow"
```

### End-to-End Tests (Playwright)

```bash
# From the RLTraining directory
npx playwright test

# Or from the frontend directory
cd frontend
npm test

# Run with UI mode (interactive)
npm run test:ui

# Run headed (visible browser)
npm run test:headed

# Debug mode
npm run test:debug

# Generate test code by recording
npm run test:codegen
```

## Writing Tests

### Unit Tests

Unit tests should be placed in `tests/unit/` and test isolated functions or classes.

```python
# tests/unit/test_example.py
import pytest

def test_something(sample_experiment):
    """Test with a sample experiment fixture."""
    assert sample_experiment["id"] == 1
    assert sample_experiment["results"]["success_rate"] == 0.85
```

### Integration Tests

Integration tests should be placed in `tests/integration/` and test API endpoints.

```python
# tests/integration/test_api.py
import pytest

def test_get_experiments(client):
    """Test the experiments endpoint."""
    response = client.get("/api/experiments")
    assert response.status_code == 200
    assert isinstance(response.json(), list)
```

### End-to-End Tests

E2E tests should be placed in `tests/e2e/` and use Playwright.

```javascript
// tests/e2e/dashboard.spec.js
import { test, expect } from '@playwright/test';

test('dashboard loads correctly', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /dashboard/i })).toBeVisible();
});
```

## Available Fixtures

The `conftest.py` file provides these fixtures:

### Data Fixtures

- `sample_experiment` - A single experiment dictionary
- `sample_experiments_data` - Full experiments.json structure
- `sample_test_results` - Test results dictionary
- `temp_data_dir` - Temporary directory for test data

### Client Fixtures

- `client` - FastAPI TestClient with mocked data
- `client_no_data` - TestClient with empty data (for error testing)

### Mock Fixtures

- `mock_subprocess_popen` - Mock for subprocess.Popen
- `mock_subprocess_run` - Mock for subprocess.run
- `create_debug_image` - Factory to create mock PNG images

## Test Markers

Custom markers for categorizing tests:

- `@pytest.mark.slow` - Marks slow tests (skip with `-m "not slow"`)
- `@pytest.mark.integration` - Integration tests (auto-applied to `tests/integration/`)
- `@pytest.mark.e2e` - End-to-end tests (auto-applied to `tests/e2e/`)
- `@pytest.mark.unit` - Unit tests

## Configuration Files

- `pytest.ini` - Pytest configuration in RLTraining root
- `playwright.config.js` - Playwright configuration in RLTraining root

## CI/CD Integration

For CI pipelines, use:

```bash
# Python tests with JUnit output
pytest --junitxml=test-results/pytest.xml

# Playwright with CI mode
CI=true npx playwright test
```

## Troubleshooting

### Tests can't import backend module

Ensure you're running pytest from the `RLTraining` directory:

```bash
cd RLTraining
pytest
```

### Playwright browsers not installed

Run:

```bash
npx playwright install
```

### Test client returns 500 errors

Check that fixture data files are being created properly. The `app_with_mocked_paths` fixture should patch the file paths correctly.

### Async tests failing

Ensure `pytest-asyncio` is installed and the test is decorated properly:

```python
import pytest

@pytest.mark.asyncio
async def test_async_function():
    result = await some_async_function()
    assert result is not None
```
