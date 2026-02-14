---
globs:
  - "tests/**/*.py"
  - "tests/**/conftest.py"
  - "tests/**/*.spec.js"
  - "tests/**/*.spec.ts"
  - "pytest.ini"
  - "playwright.config.js"
---

# Test Files Rule

**ALWAYS** load the `rltraining-tests` skill when:
- Reading, writing, or modifying test files in `tests/` directory
- Working with pytest configuration (pytest.ini)
- Working with Playwright configuration (playwright.config.js)
- Adding new test fixtures to conftest.py
- Debugging or fixing failing tests
- Creating new test files or test suites

This ensures proper understanding of:
- Test infrastructure (pytest + Playwright)
- Available fixtures and their usage
- Critical state management patterns (running_processes reset)
- Test isolation and mocking strategies
