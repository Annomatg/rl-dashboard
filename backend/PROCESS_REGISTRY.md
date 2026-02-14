# Process Registry Pattern

## Overview

The `ProcessRegistry` class centralizes all process slot definitions to eliminate duplication across `backend/main.py` and `tests/conftest.py`.

**Before refactoring:** Process slots were manually defined in ~11 locations
**After refactoring:** Process slots are defined once in `process_registry.py`

## Benefits

1. **Single Source of Truth**: All process types defined in one place
2. **Reduced Duplication**: No need to manually update 11 locations when adding a new process
3. **Consistent State Management**: Unified reset logic across application and tests
4. **Type Safety**: Centralized default configurations for each process type

## How to Add a New Process Type

When you need to add a new background process (e.g., a new training workflow), follow these steps:

### 1. Update `process_registry.py`

Add the new process name to `PROCESS_SLOTS`:

```python
PROCESS_SLOTS = [
    "test",
    "export",
    "tensorboard",
    # ... existing slots ...
    "your_new_process"  # ← Add here
]
```

### 2. Add Default Run Parameters (Optional)

If your process needs progress tracking, add default parameters to `DEFAULT_RUN_PARAMS`:

```python
DEFAULT_RUN_PARAMS = {
    "test": {"episodes": 100},
    # ... existing params ...
    "your_new_process": {"some_param": default_value}  # ← Add here
}
```

### 3. That's It!

The registry will automatically:
- Initialize `running_processes["your_new_process"] = None` in `main.py`
- Initialize `log_file_handles["your_new_process"] = None` in `main.py`
- Reset the process state in all test fixtures

## Usage Examples

### In Application Code (`backend/main.py`)

Process dictionaries are initialized using the registry:

```python
from process_registry import ProcessRegistry

# Initialize global dictionaries (already done at module level)
running_processes = ProcessRegistry.create_running_processes_dict()
log_file_handles = ProcessRegistry.create_log_file_handles_dict()
run_params = ProcessRegistry.create_run_params_dict()
```

### In Tests (`tests/conftest.py`)

Test fixtures use the registry to reset state:

```python
from process_registry import ProcessRegistry

@pytest.fixture
def app_with_mocked_paths(...):
    # Reset before test
    main.running_processes = ProcessRegistry.create_running_processes_dict()
    main.log_file_handles = ProcessRegistry.create_log_file_handles_dict()

    yield main.app

    # Reset after test (with proper cleanup)
    ProcessRegistry.reset_all_processes(main.running_processes, main.log_file_handles)
```

## API Reference

### `ProcessRegistry.PROCESS_SLOTS`
List of all valid process slot names.

### `ProcessRegistry.DEFAULT_RUN_PARAMS`
Dictionary of default parameters for each process type.

### `ProcessRegistry.create_running_processes_dict()`
Returns a fresh `running_processes` dictionary with all slots set to `None`.

### `ProcessRegistry.create_log_file_handles_dict()`
Returns a fresh `log_file_handles` dictionary with all slots set to `None`.

### `ProcessRegistry.create_run_params_dict()`
Returns a copy of the default run parameters dictionary.

### `ProcessRegistry.reset_all_processes(running_processes, log_file_handles)`
Safely resets all process slots to `None`, closing any open log file handles first.

**Parameters:**
- `running_processes`: The running_processes dictionary to reset
- `log_file_handles`: The log_file_handles dictionary to reset

**Important:** Always use this method instead of manually resetting dictionaries, as it ensures proper cleanup of file handles.

## Migration Notes

This refactoring eliminated the following duplicate code:

**backend/main.py (3 locations):**
- Lines 48-58: `running_processes` initialization
- Lines 61-71: `log_file_handles` initialization
- Lines 74-82: `run_params` initialization

**tests/conftest.py (8 locations):**
- `app_with_mocked_paths`: 4 dictionary resets (2 before test, 2 after cleanup)
- `client_no_data`: 4 dictionary resets (2 before test, 2 after cleanup)

All of these are now managed by `ProcessRegistry`.
