"""
Unit tests for progress_parser.py

Tests the log parsing functions that extract progress information
from training logs, test results, and batch experiment logs.
"""

import json
import pytest
from pathlib import Path


def test_read_tail_small_file(temp_data_dir):
    """Test reading a small file (< 8KB)."""
    from backend.progress_parser import read_tail

    log_file = temp_data_dir / "small.log"
    log_file.write_text("line1\nline2\nline3\n")

    result = read_tail(str(log_file), lines=10)
    assert "line1" in result
    assert "line2" in result
    assert "line3" in result


def test_read_tail_large_file(temp_data_dir):
    """Test reading last N lines from a large file."""
    from backend.progress_parser import read_tail

    log_file = temp_data_dir / "large.log"
    # Create a file with 100 lines
    lines = [f"line{i}\n" for i in range(100)]
    log_file.write_text("".join(lines))

    result = read_tail(str(log_file), lines=5)
    lines_result = result.strip().split('\n')

    # Should get last 5 lines
    assert len(lines_result) >= 5
    assert "line99" in result
    assert "line98" in result


def test_read_tail_nonexistent_file():
    """Test reading from a file that doesn't exist."""
    from backend.progress_parser import read_tail

    result = read_tail("/nonexistent/file.log", lines=10)
    assert result == ""


def test_parse_training_progress_with_data(temp_data_dir):
    """Test parsing training progress from SB3 logs."""
    from backend.progress_parser import parse_training_progress

    log_file = temp_data_dir / "training.log"
    log_content = """
-----------------------------------------
| rollout/                |             |
|    ep_len_mean          | 245         |
|    ep_rew_mean          | 15.2        |
| time/                   |             |
|    fps                  | 1234        |
|    iterations           | 10          |
|    time_elapsed         | 123         |
|    total_timesteps      | 50000       |
-----------------------------------------
"""
    log_file.write_text(log_content)

    result = parse_training_progress(str(log_file), total_timesteps=200000)

    assert result is not None
    assert result["current"] == 50000
    assert result["total"] == 200000
    assert result["percentage"] == 25.0
    assert result["stage"] == "training"
    assert "50,000" in result["message"]
    assert "200,000" in result["message"]


def test_parse_training_progress_multiple_entries(temp_data_dir):
    """Test parsing training progress with multiple timestep entries (uses latest)."""
    from backend.progress_parser import parse_training_progress

    log_file = temp_data_dir / "training.log"
    log_content = """
| total_timesteps      | 10000       |
-----------------------------------------
| total_timesteps      | 20000       |
-----------------------------------------
| total_timesteps      | 30000       |
-----------------------------------------
"""
    log_file.write_text(log_content)

    result = parse_training_progress(str(log_file), total_timesteps=100000)

    assert result is not None
    assert result["current"] == 30000  # Should use the latest value
    assert result["percentage"] == 30.0


def test_parse_training_progress_no_data(temp_data_dir):
    """Test parsing training progress with no matching data."""
    from backend.progress_parser import parse_training_progress

    log_file = temp_data_dir / "empty.log"
    log_file.write_text("No timestep data here\n")

    result = parse_training_progress(str(log_file), total_timesteps=200000)
    assert result is None


def test_parse_training_progress_nonexistent_file():
    """Test parsing training progress from nonexistent file."""
    from backend.progress_parser import parse_training_progress

    result = parse_training_progress("/nonexistent/training.log", total_timesteps=200000)
    assert result is None


def test_parse_training_progress_percentage_capped(temp_data_dir):
    """Test that percentage is capped at 100% even if current > total."""
    from backend.progress_parser import parse_training_progress

    log_file = temp_data_dir / "training.log"
    log_file.write_text("| total_timesteps      | 250000       |")

    result = parse_training_progress(str(log_file), total_timesteps=200000)

    assert result is not None
    assert result["percentage"] == 100.0  # Capped at 100


def test_parse_test_progress_with_data(temp_data_dir):
    """Test parsing test progress from test_results.json."""
    from backend.progress_parser import parse_test_progress

    debug_dir = temp_data_dir / "debug_images"
    debug_dir.mkdir(exist_ok=True)

    results_file = debug_dir / "test_results.json"
    results_data = {
        "model_path": "models/test/model.zip",
        "n_episodes": 100,
        "episodes": [
            {"episode": 1, "reward": 10.5, "length": 100, "success": True},
            {"episode": 2, "reward": 8.2, "length": 150, "success": False},
            {"episode": 3, "reward": 12.1, "length": 120, "success": True},
        ]
    }
    results_file.write_text(json.dumps(results_data, indent=2))

    result = parse_test_progress(str(debug_dir), total_episodes=100)

    assert result is not None
    assert result["current"] == 3
    assert result["total"] == 100
    assert result["percentage"] == 3.0
    assert result["stage"] == "testing"
    assert "Episode 3 / 100" in result["message"]


def test_parse_test_progress_no_file(temp_data_dir):
    """Test parsing test progress when test_results.json doesn't exist."""
    from backend.progress_parser import parse_test_progress

    debug_dir = temp_data_dir / "debug_images"
    debug_dir.mkdir(exist_ok=True)

    result = parse_test_progress(str(debug_dir), total_episodes=100)
    assert result is None


def test_parse_test_progress_empty_episodes(temp_data_dir):
    """Test parsing test progress with empty episodes array."""
    from backend.progress_parser import parse_test_progress

    debug_dir = temp_data_dir / "debug_images"
    debug_dir.mkdir(exist_ok=True)

    results_file = debug_dir / "test_results.json"
    results_data = {
        "model_path": "models/test/model.zip",
        "n_episodes": 100,
        "episodes": []
    }
    results_file.write_text(json.dumps(results_data, indent=2))

    result = parse_test_progress(str(debug_dir), total_episodes=100)

    assert result is not None
    assert result["current"] == 0
    assert result["percentage"] == 0.0


def test_parse_batch_progress_with_data(temp_data_dir):
    """Test parsing batch experiment progress from logs."""
    from backend.progress_parser import parse_batch_progress

    log_file = temp_data_dir / "batch.log"
    log_content = """
Starting batch optimization...
==========================================
EXPERIMENT #3 (3/10)
==========================================
[1/5] Stage: preparing
[2/5] Stage: training
[3/5] Stage: testing
"""
    log_file.write_text(log_content)

    result = parse_batch_progress(str(log_file), total_experiments=10)

    assert result is not None
    assert result["current"] == 3
    assert result["total"] == 10
    assert result["percentage"] == 30.0
    assert result["stage"] == "testing"
    assert "Experiment 3 / 10" in result["message"]
    assert "testing" in result["message"]
    assert result["current_experiment"] == 3


def test_parse_batch_progress_multiple_experiments(temp_data_dir):
    """Test parsing batch progress with multiple experiments (uses latest)."""
    from backend.progress_parser import parse_batch_progress

    log_file = temp_data_dir / "batch.log"
    log_content = """
EXPERIMENT #1 (1/10)
[1/5] Stage: preparing
==========================================
EXPERIMENT #2 (2/10)
[1/5] Stage: preparing
[2/5] Stage: training
==========================================
EXPERIMENT #3 (3/10)
[1/5] Stage: preparing
"""
    log_file.write_text(log_content)

    result = parse_batch_progress(str(log_file), total_experiments=10)

    assert result is not None
    assert result["current"] == 3  # Should use the latest experiment
    assert result["current_experiment"] == 3


def test_parse_batch_progress_no_data(temp_data_dir):
    """Test parsing batch progress with no matching data."""
    from backend.progress_parser import parse_batch_progress

    log_file = temp_data_dir / "empty.log"
    log_file.write_text("No experiment data here\n")

    result = parse_batch_progress(str(log_file), total_experiments=10)
    assert result is None


def test_parse_batch_progress_nonexistent_file():
    """Test parsing batch progress from nonexistent file."""
    from backend.progress_parser import parse_batch_progress

    result = parse_batch_progress("/nonexistent/batch.log", total_experiments=10)
    assert result is None


def test_parse_batch_progress_no_stage_info(temp_data_dir):
    """Test parsing batch progress when no stage info is available."""
    from backend.progress_parser import parse_batch_progress

    log_file = temp_data_dir / "batch.log"
    log_content = """
EXPERIMENT #5 (5/10)
Some other log content...
"""
    log_file.write_text(log_content)

    result = parse_batch_progress(str(log_file), total_experiments=10)

    assert result is not None
    assert result["current"] == 5
    assert result["stage"] == "preparing"  # Default stage when no stage info


def test_parse_batch_progress_various_stages(temp_data_dir):
    """Test parsing batch progress with different stage names."""
    from backend.progress_parser import parse_batch_progress

    stages = ["preparing", "training", "testing", "evaluating", "optimizing"]

    for stage_name in stages:
        log_file = temp_data_dir / f"batch_{stage_name}.log"
        log_content = f"""
EXPERIMENT #1 (1/10)
[1/5] Stage: {stage_name}
"""
        log_file.write_text(log_content)

        result = parse_batch_progress(str(log_file), total_experiments=10)

        assert result is not None
        assert result["stage"] == stage_name.lower()
