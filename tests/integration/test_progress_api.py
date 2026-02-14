"""
Integration tests for progress tracking API functionality

Tests that the progress parser integrates correctly with API endpoints.
"""

import json
import pytest
from pathlib import Path


def test_progress_parser_integration_with_test_results(client, temp_data_dir):
    """Test that parse_test_progress works with temp_data_dir structure."""
    from backend.progress_parser import parse_test_progress

    # Create test results file
    debug_dir = temp_data_dir / "debug_images"
    debug_dir.mkdir(exist_ok=True)
    results_file = debug_dir / "test_results.json"
    results_data = {
        "model_path": "models/test/model.zip",
        "n_episodes": 100,
        "episodes": [{"episode": i, "reward": 10.0} for i in range(1, 26)]
    }
    results_file.write_text(json.dumps(results_data, indent=2))

    # Parse progress
    progress = parse_test_progress(str(debug_dir), total_episodes=100)

    assert progress is not None
    assert progress["current"] == 25
    assert progress["total"] == 100
    assert progress["percentage"] == 25.0
    assert progress["stage"] == "testing"


def test_progress_parser_integration_with_training_logs(temp_data_dir):
    """Test that parse_training_progress works with log files."""
    from backend.progress_parser import parse_training_progress

    # Create log file
    log_file = temp_data_dir / "training.log"
    log_file.write_text("| total_timesteps      | 50000       |")

    # Parse progress
    progress = parse_training_progress(str(log_file), total_timesteps=200000)

    assert progress is not None
    assert progress["current"] == 50000
    assert progress["total"] == 200000
    assert progress["percentage"] == 25.0
    assert progress["stage"] == "training"


def test_progress_parser_integration_with_batch_logs(temp_data_dir):
    """Test that parse_batch_progress works with log files."""
    from backend.progress_parser import parse_batch_progress

    # Create log file
    log_file = temp_data_dir / "batch.log"
    log_content = """
EXPERIMENT #5 (5/10)
[2/5] Stage: training
"""
    log_file.write_text(log_content)

    # Parse progress
    progress = parse_batch_progress(str(log_file), total_experiments=10)

    assert progress is not None
    assert progress["current"] == 5
    assert progress["total"] == 10
    assert progress["percentage"] == 50.0
    assert progress["stage"] == "training"
    assert progress["current_experiment"] == 5


def test_status_endpoints_dont_crash_without_log_files(client):
    """Test that status endpoints handle missing log files gracefully."""
    # All status endpoints should return idle without crashing
    response = client.get("/api/test/status")
    assert response.status_code == 200
    assert response.json()["status"] == "idle"

    response = client.get("/api/training/new/status")
    assert response.status_code == 200
    assert response.json()["status"] == "idle"

    response = client.get("/api/training/refine/status")
    assert response.status_code == 200
    assert response.json()["status"] == "idle"

    response = client.get("/api/experiments/batch/status")
    assert response.status_code == 200
    assert response.json()["status"] == "idle"
