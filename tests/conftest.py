"""
Pytest Configuration and Shared Fixtures
=========================================

This module provides common fixtures used across all test modules.
Fixtures are automatically discovered by pytest.
"""

import json
import os
import sys
import tempfile
from pathlib import Path
from typing import Any, Generator
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

# Add the backend directory to the Python path for imports
TESTS_DIR = Path(__file__).parent
DASHBOARD_ROOT = TESTS_DIR.parent
BACKEND_DIR = DASHBOARD_ROOT / "backend"
sys.path.insert(0, str(BACKEND_DIR))

# Import process registry for centralized process management
from process_registry import ProcessRegistry


# =============================================================================
# Sample Test Data
# =============================================================================

SAMPLE_EXPERIMENT = {
    "id": 1,
    "timestamp": "2024-01-15T10:30:00",
    "parameters": {
        "learning_rate": 0.0003,
        "batch_size": 64,
        "n_steps": 2048,
        "reward_weights": {
            "distance": 1.0,
            "speed": 0.5,
            "collision": -10.0
        }
    },
    "results": {
        "success_rate": 0.85,
        "avg_reward": 150.5,
        "std_reward": 25.3,
        "avg_length": 200,
        "n_episodes": 100
    },
    "model_path": "models/exp_001/model.zip"
}

SAMPLE_EXPERIMENT_2 = {
    "id": 2,
    "timestamp": "2024-01-16T14:45:00",
    "parameters": {
        "learning_rate": 0.0001,
        "batch_size": 128,
        "n_steps": 4096,
        "reward_weights": {
            "distance": 1.5,
            "speed": 0.3,
            "collision": -15.0
        }
    },
    "results": {
        "success_rate": 0.92,
        "avg_reward": 180.2,
        "std_reward": 20.1,
        "avg_length": 180,
        "n_episodes": 100
    },
    "model_path": "models/exp_002/model.zip"
}

SAMPLE_EXPERIMENTS_DATA = {
    "experiment_history": [SAMPLE_EXPERIMENT, SAMPLE_EXPERIMENT_2],
    "best_experiment": SAMPLE_EXPERIMENT_2
}

SAMPLE_TEST_RESULTS = {
    "model_path": "models/exp_002/model.zip",
    "n_episodes": 10,
    "success_count": 8,
    "success_rate": 0.8,
    "avg_reward": 145.5,
    "std_reward": 30.2,
    "min_reward": 80.0,
    "max_reward": 200.0,
    "avg_length": 190,
    "std_length": 25,
    "episodes": [
        {"episode": 0, "reward": 150.0, "length": 200, "final_distance": 5.0, "success": True},
        {"episode": 1, "reward": 120.0, "length": 180, "final_distance": 15.0, "success": False},
        {"episode": 2, "reward": 180.0, "length": 195, "final_distance": 3.0, "success": True},
    ]
}


# =============================================================================
# FastAPI Test Client Fixtures
# =============================================================================

@pytest.fixture
def temp_data_dir() -> Generator[Path, None, None]:
    """
    Create a temporary directory for test data files.

    This fixture creates a temp directory that mimics the expected
    data file structure and cleans up after the test.
    """
    with tempfile.TemporaryDirectory() as tmpdir:
        temp_path = Path(tmpdir)

        # Create subdirectories
        (temp_path / "debug_images").mkdir()
        (temp_path / "models" / "exp_001").mkdir(parents=True)
        (temp_path / "models" / "exp_002").mkdir(parents=True)

        yield temp_path


@pytest.fixture
def mock_experiments_file(temp_data_dir: Path) -> Path:
    """
    Create a mock experiments.json file with sample data.
    """
    experiments_file = temp_data_dir / "experiments.json"
    with open(experiments_file, "w") as f:
        json.dump(SAMPLE_EXPERIMENTS_DATA, f)
    return experiments_file


@pytest.fixture
def mock_test_results_file(temp_data_dir: Path) -> Path:
    """
    Create a mock test_results.json file with sample data.
    """
    debug_dir = temp_data_dir / "debug_images"
    debug_dir.mkdir(exist_ok=True)
    test_results_file = debug_dir / "test_results.json"
    with open(test_results_file, "w") as f:
        json.dump(SAMPLE_TEST_RESULTS, f)
    return test_results_file


@pytest.fixture
def app_with_mocked_paths(temp_data_dir: Path, mock_experiments_file: Path, mock_test_results_file: Path):
    """
    Create a FastAPI app instance with mocked file paths.

    This patches the global path constants in the main module
    to point to our temporary test data.
    """
    # Import here to avoid issues with path manipulation
    import main

    # Store original values
    original_python_dir = main.PYTHON_DIR
    original_experiments_file = main.EXPERIMENTS_FILE
    original_debug_images_dir = main.DEBUG_IMAGES_DIR
    original_test_results_file = main.TEST_RESULTS_FILE

    # Patch paths
    main.PYTHON_DIR = temp_data_dir
    main.EXPERIMENTS_FILE = mock_experiments_file
    main.DEBUG_IMAGES_DIR = temp_data_dir / "debug_images"
    main.TEST_RESULTS_FILE = mock_test_results_file

    # Reset running_processes state before each test using centralized registry
    main.running_processes = ProcessRegistry.create_running_processes_dict()
    main.log_file_handles = ProcessRegistry.create_log_file_handles_dict()

    yield main.app

    # Restore original values
    main.PYTHON_DIR = original_python_dir
    main.EXPERIMENTS_FILE = original_experiments_file
    main.DEBUG_IMAGES_DIR = original_debug_images_dir
    main.TEST_RESULTS_FILE = original_test_results_file

    # Reset running_processes state after test using centralized registry
    ProcessRegistry.reset_all_processes(main.running_processes, main.log_file_handles)


@pytest.fixture
def client(app_with_mocked_paths) -> TestClient:
    """
    Create a TestClient for making HTTP requests to the FastAPI app.

    This client uses the app with mocked paths to avoid touching
    real data files during testing.
    """
    return TestClient(app_with_mocked_paths)


@pytest.fixture
def client_no_data() -> TestClient:
    """
    Create a TestClient with empty/missing data files.

    Useful for testing error handling when data doesn't exist.
    """
    import main

    with tempfile.TemporaryDirectory() as tmpdir:
        temp_path = Path(tmpdir)

        # Store original values
        original_python_dir = main.PYTHON_DIR
        original_experiments_file = main.EXPERIMENTS_FILE
        original_debug_images_dir = main.DEBUG_IMAGES_DIR
        original_test_results_file = main.TEST_RESULTS_FILE

        # Patch paths to non-existent files
        main.PYTHON_DIR = temp_path
        main.EXPERIMENTS_FILE = temp_path / "experiments.json"
        main.DEBUG_IMAGES_DIR = temp_path / "debug_images"
        main.TEST_RESULTS_FILE = temp_path / "debug_images" / "test_results.json"

        # Reset running_processes state before test using centralized registry
        main.running_processes = ProcessRegistry.create_running_processes_dict()
        main.log_file_handles = ProcessRegistry.create_log_file_handles_dict()

        yield TestClient(main.app)

        # Restore original values
        main.PYTHON_DIR = original_python_dir
        main.EXPERIMENTS_FILE = original_experiments_file
        main.DEBUG_IMAGES_DIR = original_debug_images_dir
        main.TEST_RESULTS_FILE = original_test_results_file

        # Reset running_processes state after test using centralized registry
        ProcessRegistry.reset_all_processes(main.running_processes, main.log_file_handles)


# =============================================================================
# Mock Process Fixtures
# =============================================================================

@pytest.fixture
def mock_subprocess_popen():
    """
    Mock subprocess.Popen for testing process-related endpoints.

    Returns a mock that simulates a running process.
    """
    mock_process = MagicMock()
    mock_process.pid = 12345
    mock_process.poll.return_value = None  # Process is running

    with patch("subprocess.Popen", return_value=mock_process) as mock_popen:
        yield mock_popen, mock_process


@pytest.fixture
def mock_subprocess_run():
    """
    Mock subprocess.run for testing synchronous process execution.
    """
    mock_result = MagicMock()
    mock_result.returncode = 0
    mock_result.stdout = "Export successful"
    mock_result.stderr = ""

    with patch("subprocess.run", return_value=mock_result) as mock_run:
        yield mock_run, mock_result


# =============================================================================
# Utility Fixtures
# =============================================================================

@pytest.fixture
def create_debug_image(temp_data_dir: Path):
    """
    Factory fixture to create mock debug images.

    Usage:
        def test_something(create_debug_image):
            image_path = create_debug_image(0)  # Creates debug_episode0.png
    """
    def _create_image(episode_number: int) -> Path:
        debug_dir = temp_data_dir / "debug_images"
        debug_dir.mkdir(exist_ok=True)
        image_path = debug_dir / f"debug_episode{episode_number}.png"

        # Create a minimal valid PNG file (1x1 pixel)
        # PNG header + minimal IHDR + IDAT + IEND chunks
        png_data = bytes([
            0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,  # PNG signature
            0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,  # IHDR length + type
            0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,  # 1x1 dimensions
            0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,  # bit depth, color type, etc
            0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41,  # CRC + IDAT length + type
            0x54, 0x08, 0xD7, 0x63, 0xF8, 0x00, 0x00, 0x00,  # IDAT data
            0x01, 0x00, 0x01, 0x00, 0x18, 0xDD, 0x8D, 0xB4,  # More IDAT data
            0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44,  # IEND length + type
            0xAE, 0x42, 0x60, 0x82                           # IEND CRC
        ])

        with open(image_path, "wb") as f:
            f.write(png_data)

        return image_path

    return _create_image


@pytest.fixture
def sample_experiment() -> dict[str, Any]:
    """Return a copy of the sample experiment data."""
    return SAMPLE_EXPERIMENT.copy()


@pytest.fixture
def sample_experiments_data() -> dict[str, Any]:
    """Return a copy of the sample experiments data."""
    return {
        "experiment_history": [SAMPLE_EXPERIMENT.copy(), SAMPLE_EXPERIMENT_2.copy()],
        "best_experiment": SAMPLE_EXPERIMENT_2.copy()
    }


@pytest.fixture
def sample_test_results() -> dict[str, Any]:
    """Return a copy of the sample test results data."""
    return SAMPLE_TEST_RESULTS.copy()


# =============================================================================
# Pytest Configuration Hooks
# =============================================================================

def pytest_configure(config):
    """
    Register custom markers.
    """
    config.addinivalue_line(
        "markers", "slow: marks tests as slow (deselect with '-m \"not slow\"')"
    )
    config.addinivalue_line(
        "markers", "integration: marks tests as integration tests"
    )
    config.addinivalue_line(
        "markers", "e2e: marks tests as end-to-end tests"
    )


def pytest_collection_modifyitems(config, items):
    """
    Automatically add markers based on test location.
    """
    for item in items:
        # Add markers based on test file location
        if "integration" in str(item.fspath):
            item.add_marker(pytest.mark.integration)
        elif "e2e" in str(item.fspath):
            item.add_marker(pytest.mark.e2e)
