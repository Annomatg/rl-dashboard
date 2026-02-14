"""
Unit tests for parse_refinement_set_progress() function
========================================================

Tests the log parsing function that extracts progress information
from refinement set training logs.
"""

import pytest
from pathlib import Path


def test_parse_refinement_set_progress_basic(temp_data_dir):
    """Test parsing basic refinement set progress pattern."""
    from backend.progress_parser import parse_refinement_set_progress

    log_file = temp_data_dir / "refinement_set.log"
    log_content = """
==========================================
REFINEMENT SET #1 - RUN 3/8 (seed=303)
==========================================
Starting training...
"""
    log_file.write_text(log_content)

    result = parse_refinement_set_progress(str(log_file), total_seeds=8)

    assert result is not None
    assert result["current_seed"] == 3
    assert result["total_seeds"] == 8
    assert result["percentage"] == 37.5
    assert result["stage"] == "preparing"  # No stage info, so default
    assert "Refinement run 3/8 (seed=303)" in result["message"]


def test_parse_refinement_set_progress_with_stage(temp_data_dir):
    """Test parsing refinement set progress with current stage information."""
    from backend.progress_parser import parse_refinement_set_progress

    log_file = temp_data_dir / "refinement_set.log"
    log_content = """
REFINEMENT SET #1 - RUN 5/8 (seed=505)
[1/5] Stage: generating
[2/5] Stage: building
[3/5] Stage: training
| total_timesteps      | 50000       |
"""
    log_file.write_text(log_content)

    result = parse_refinement_set_progress(str(log_file), total_seeds=8)

    assert result is not None
    assert result["current_seed"] == 5
    assert result["total_seeds"] == 8
    assert result["percentage"] == 62.5
    assert result["stage"] == "training"
    assert "Training model" in result["message"]


def test_parse_refinement_set_progress_with_best_run(temp_data_dir):
    """Test parsing refinement set progress with best run tracking."""
    from backend.progress_parser import parse_refinement_set_progress

    log_file = temp_data_dir / "refinement_set.log"
    log_content = """
REFINEMENT SET #1 - RUN 4/8 (seed=404)
[4/5] Stage: testing
Running tests...
[SUCCESS] Refinement #154 completed (seed=303)
Testing model...
"""
    log_file.write_text(log_content)

    result = parse_refinement_set_progress(str(log_file), total_seeds=8)

    assert result is not None
    assert result["current_seed"] == 4
    assert result["total_seeds"] == 8
    assert result["stage"] == "testing"
    assert "best_run_so_far" in result
    assert result["best_run_so_far"]["experiment_id"] == 154
    assert result["best_run_so_far"]["seed"] == 303


def test_parse_refinement_set_progress_no_matches(temp_data_dir):
    """Test parsing returns None when no matching pattern found."""
    from backend.progress_parser import parse_refinement_set_progress

    log_file = temp_data_dir / "empty.log"
    log_file.write_text("No refinement set data here\nJust random logs\n")

    result = parse_refinement_set_progress(str(log_file), total_seeds=8)
    assert result is None


def test_parse_refinement_set_progress_resume_mode(temp_data_dir):
    """Test parsing refinement set progress in resume scenario."""
    from backend.progress_parser import parse_refinement_set_progress

    log_file = temp_data_dir / "refinement_set_resume.log"
    log_content = """
Resuming refinement set #23...
Checking existing experiments...
Found 2 completed runs, continuing from seed 3

REFINEMENT SET #23 - RUN 3/8 (seed=303)
[2/5] Stage: building
Building C# project...
"""
    log_file.write_text(log_content)

    result = parse_refinement_set_progress(str(log_file), total_seeds=8)

    assert result is not None
    assert result["current_seed"] == 3
    assert result["total_seeds"] == 8
    assert result["percentage"] == 37.5
    assert result["stage"] == "building"


def test_parse_refinement_set_progress_multiple_runs(temp_data_dir):
    """Test parsing with multiple runs (uses latest run)."""
    from backend.progress_parser import parse_refinement_set_progress

    log_file = temp_data_dir / "refinement_set_multi.log"
    log_content = """
REFINEMENT SET #1 - RUN 1/8 (seed=101)
[1/5] Stage: generating
==========================================
REFINEMENT SET #1 - RUN 2/8 (seed=202)
[1/5] Stage: generating
[2/5] Stage: building
==========================================
REFINEMENT SET #1 - RUN 3/8 (seed=303)
[1/5] Stage: generating
"""
    log_file.write_text(log_content)

    result = parse_refinement_set_progress(str(log_file), total_seeds=8)

    assert result is not None
    assert result["current_seed"] == 3  # Should use the latest run
    assert result["total_seeds"] == 8


def test_parse_refinement_set_progress_nonexistent_file():
    """Test parsing from nonexistent file returns None."""
    from backend.progress_parser import parse_refinement_set_progress

    result = parse_refinement_set_progress("/nonexistent/refinement_set.log", total_seeds=8)
    assert result is None


def test_parse_refinement_set_progress_all_stages(temp_data_dir):
    """Test parsing with all possible stage names."""
    from backend.progress_parser import parse_refinement_set_progress

    stages = [
        ("1", "generating", "Generating RewardCalculator.cs"),
        ("2", "building", "Building C# project"),
        ("3", "training", "Training model"),
        ("4", "testing", "Testing model"),
        ("5", "analyzing", "Analyzing results")
    ]

    for stage_num, stage_name, stage_desc in stages:
        log_file = temp_data_dir / f"refinement_set_{stage_name}.log"
        log_content = f"""
REFINEMENT SET #1 - RUN 2/8 (seed=202)
[{stage_num}/5] Stage: {stage_name}
Working on stage...
"""
        log_file.write_text(log_content)

        result = parse_refinement_set_progress(str(log_file), total_seeds=8)

        assert result is not None
        assert result["stage"] == stage_name.lower()
        assert stage_desc in result["message"]


def test_parse_refinement_set_progress_percentage_calculation(temp_data_dir):
    """Test percentage calculation for various seed positions."""
    from backend.progress_parser import parse_refinement_set_progress

    test_cases = [
        (1, 8, 12.5),
        (4, 8, 50.0),
        (8, 8, 100.0),
        (1, 10, 10.0),
        (5, 10, 50.0)
    ]

    for current, total, expected_pct in test_cases:
        log_file = temp_data_dir / f"refinement_set_{current}_{total}.log"
        log_content = f"""
REFINEMENT SET #1 - RUN {current}/{total} (seed={current*100 + current})
[1/5] Stage: preparing
"""
        log_file.write_text(log_content)

        result = parse_refinement_set_progress(str(log_file), total_seeds=total)

        assert result is not None
        assert result["percentage"] == expected_pct


def test_parse_refinement_set_progress_multiple_best_runs(temp_data_dir):
    """Test parsing with multiple best run updates (uses latest)."""
    from backend.progress_parser import parse_refinement_set_progress

    log_file = temp_data_dir / "refinement_set_best.log"
    log_content = """
REFINEMENT SET #1 - RUN 5/8 (seed=505)
[4/5] Stage: testing
[SUCCESS] Refinement #150 completed (seed=101)
[SUCCESS] Refinement #152 completed (seed=202)
[SUCCESS] Refinement #154 completed (seed=303)
Testing continues...
"""
    log_file.write_text(log_content)

    result = parse_refinement_set_progress(str(log_file), total_seeds=8)

    assert result is not None
    assert "best_run_so_far" in result
    # Should use the latest (last) SUCCESS entry
    assert result["best_run_so_far"]["experiment_id"] == 154
    assert result["best_run_so_far"]["seed"] == 303
