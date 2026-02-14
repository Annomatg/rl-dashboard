"""
Unit tests for parse_top_refinement_sets_progress() function
=============================================================

Tests the log parsing function that extracts two-level nested progress
information from top refinement sets training logs.
"""

import pytest
from pathlib import Path


def test_parse_top_refinement_sets_basic_outer_progress(temp_data_dir):
    """Test parsing basic outer set progress pattern."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets.log"
    log_content = """
==========================================
REFINEMENT SET 2/5 - Experiment #42 (source: experiments)
==========================================
Starting refinement set...
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)

    assert result is not None
    assert result["current_set"] == 2
    assert result["total_sets"] == 5
    assert result["set_percentage"] == 40.0
    assert result["source_label"] == "Experiment #42 (source: experiments)"
    assert result["stage"] == "preparing"  # No stage info, so default
    assert result["completed_count"] == 0
    assert result["failed_count"] == 0


def test_parse_top_refinement_sets_with_inner_seed_progress(temp_data_dir):
    """Test parsing with both outer set and inner seed progress."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets.log"
    log_content = """
REFINEMENT SET 3/5 - Experiment Set #12 (source: experiment-sets)
REFINEMENT SET #42 - RUN 4/8 (seed=404)
[3/5] Stage: training
| total_timesteps      | 50000       |
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)

    assert result is not None
    assert result["current_set"] == 3
    assert result["total_sets"] == 5
    assert result["set_percentage"] == 60.0
    assert result["current_seed"] == 4
    assert result["total_seeds"] == 8
    assert result["seed_percentage"] == 50.0
    assert result["stage"] == "training"
    assert "Set 3/5" in result["message"]
    assert "Run 4/8" in result["message"]
    assert "seed=404" in result["message"]


def test_parse_top_refinement_sets_with_stage_info(temp_data_dir):
    """Test parsing with stage information."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets.log"
    log_content = """
REFINEMENT SET 1/3 - Refinement Set #7 (source: refinement-sets)
REFINEMENT SET #42 - RUN 2/4 (seed=202)
[1/5] Stage: generating
[2/5] Stage: building
[3/5] Stage: training
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=3, total_seeds=4)

    assert result is not None
    assert result["stage"] == "training"
    assert "Training model" in result["message"]


def test_parse_top_refinement_sets_with_completed_count(temp_data_dir):
    """Test parsing with completed refinement set tracking."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets.log"
    log_content = """
REFINEMENT SET 3/5 - Experiment #10 (source: experiments)
[SUCCESS] Refinement set #5 completed for Experiment #5
[SUCCESS] Refinement set #8 completed for Experiment #8
REFINEMENT SET #10 - RUN 2/8 (seed=202)
[2/5] Stage: building
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)

    assert result is not None
    assert result["current_set"] == 3
    assert result["completed_count"] == 2
    assert result["failed_count"] == 0


def test_parse_top_refinement_sets_with_failed_count(temp_data_dir):
    """Test parsing with failed refinement set tracking."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets.log"
    log_content = """
REFINEMENT SET 4/5 - Experiment #15 (source: experiments)
[SUCCESS] Refinement set #5 completed for Experiment #5
[ERROR] Refinement set failed for Experiment #12
[ERROR] Refinement set failed for Experiment #13
REFINEMENT SET #15 - RUN 1/8 (seed=101)
[1/5] Stage: generating
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)

    assert result is not None
    assert result["completed_count"] == 1
    assert result["failed_count"] == 2


def test_parse_top_refinement_sets_multiple_sets_uses_latest(temp_data_dir):
    """Test parsing with multiple sets (uses latest outer set progress)."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets_multi.log"
    log_content = """
REFINEMENT SET 1/5 - Experiment #5 (source: experiments)
REFINEMENT SET #5 - RUN 8/8 (seed=808)
[5/5] Stage: analyzing
[SUCCESS] Refinement set #5 completed for Experiment #5

REFINEMENT SET 2/5 - Experiment #10 (source: experiments)
REFINEMENT SET #10 - RUN 1/8 (seed=101)
[1/5] Stage: generating

REFINEMENT SET 3/5 - Experiment #15 (source: experiments)
REFINEMENT SET #15 - RUN 4/8 (seed=404)
[3/5] Stage: training
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)

    assert result is not None
    assert result["current_set"] == 3  # Should use the latest set
    assert result["current_seed"] == 4  # Should use the latest seed
    assert result["source_label"] == "Experiment #15 (source: experiments)"


def test_parse_top_refinement_sets_no_matches_returns_none(temp_data_dir):
    """Test parsing returns None when no matching pattern found."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "empty.log"
    log_file.write_text("No refinement set data here\nJust random logs\n")

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)
    assert result is None


def test_parse_top_refinement_sets_nonexistent_file():
    """Test parsing from nonexistent file returns None."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    result = parse_top_refinement_sets_progress("/nonexistent/top_refinement_sets.log", total_top_n=5, total_seeds=8)
    assert result is None


def test_parse_top_refinement_sets_percentage_calculations(temp_data_dir):
    """Test percentage calculations for various positions."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    test_cases = [
        # (current_set, total_sets, current_seed, total_seeds, expected_set_pct, expected_seed_pct)
        (1, 5, 2, 8, 20.0, 25.0),
        (3, 5, 4, 8, 60.0, 50.0),
        (5, 5, 8, 8, 100.0, 100.0),
        (2, 10, 5, 10, 20.0, 50.0),
    ]

    for current_set, total_sets, current_seed, total_seeds, exp_set_pct, exp_seed_pct in test_cases:
        log_file = temp_data_dir / f"top_refinement_sets_{current_set}_{current_seed}.log"
        log_content = f"""
REFINEMENT SET {current_set}/{total_sets} - Experiment #{current_set*10} (source: experiments)
REFINEMENT SET #{current_set*10} - RUN {current_seed}/{total_seeds} (seed={current_seed*100 + current_seed})
[1/5] Stage: preparing
"""
        log_file.write_text(log_content)

        result = parse_top_refinement_sets_progress(str(log_file), total_top_n=total_sets, total_seeds=total_seeds)

        assert result is not None
        assert result["set_percentage"] == exp_set_pct
        assert result["seed_percentage"] == exp_seed_pct


def test_parse_top_refinement_sets_outer_only_no_inner(temp_data_dir):
    """Test parsing with only outer progress (no inner seed progress yet)."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets.log"
    log_content = """
REFINEMENT SET 1/5 - Experiment #42 (source: experiments)
Starting to process refinement set...
Preparing environment...
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)

    assert result is not None
    assert result["current_set"] == 1
    assert result["total_sets"] == 5
    assert result["current_seed"] == 0  # No seed progress yet
    assert result["seed_percentage"] == 0.0


def test_parse_top_refinement_sets_all_stages(temp_data_dir):
    """Test parsing with all possible stage names."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    stages = [
        ("1", "generating", "Generating RewardCalculator.cs"),
        ("2", "building", "Building C# project"),
        ("3", "training", "Training model"),
        ("4", "testing", "Testing model"),
        ("5", "analyzing", "Analyzing results")
    ]

    for stage_num, stage_name, stage_desc in stages:
        log_file = temp_data_dir / f"top_refinement_sets_{stage_name}.log"
        log_content = f"""
REFINEMENT SET 2/5 - Experiment #10 (source: experiments)
REFINEMENT SET #10 - RUN 3/8 (seed=303)
[{stage_num}/5] Stage: {stage_name}
Working on stage...
"""
        log_file.write_text(log_content)

        result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)

        assert result is not None
        assert result["stage"] == stage_name.lower()
        assert stage_desc in result["message"]


def test_parse_top_refinement_sets_source_label_extraction(temp_data_dir):
    """Test extraction of source labels for different sources."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    test_cases = [
        "Experiment #42 (source: experiments)",
        "Experiment Set #7 (source: experiment-sets)",
        "Refinement Set #12 (source: refinement-sets)"
    ]

    for source_label in test_cases:
        log_file = temp_data_dir / "top_refinement_sets_source.log"
        log_content = f"""
REFINEMENT SET 1/3 - {source_label}
REFINEMENT SET #X - RUN 1/4 (seed=101)
[1/5] Stage: preparing
"""
        log_file.write_text(log_content)

        result = parse_top_refinement_sets_progress(str(log_file), total_top_n=3, total_seeds=4)

        assert result is not None
        assert result["source_label"] == source_label


def test_parse_top_refinement_sets_message_format_with_seed(temp_data_dir):
    """Test message format when seed progress is available."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets.log"
    log_content = """
REFINEMENT SET 2/5 - Experiment #10 (source: experiments)
REFINEMENT SET #10 - RUN 3/8 (seed=303)
[3/5] Stage: training
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)

    assert result is not None
    message = result["message"]
    assert "Set 2/5" in message
    assert "Run 3/8" in message
    assert "seed=303" in message
    assert "Training model" in message


def test_parse_top_refinement_sets_message_format_without_seed(temp_data_dir):
    """Test message format when no seed progress yet."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets.log"
    log_content = """
REFINEMENT SET 2/5 - Experiment #10 (source: experiments)
Preparing to start refinement set...
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)

    assert result is not None
    message = result["message"]
    assert "Set 2/5" in message
    assert "Run" not in message  # No seed progress in message
    assert "Preparing" in message


def test_parse_top_refinement_sets_completed_count_deduplication(temp_data_dir):
    """Test that completed count uses set deduplication to avoid double-counting."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets.log"
    log_content = """
REFINEMENT SET 3/5 - Experiment #15 (source: experiments)
[SUCCESS] Refinement set #5 completed for Experiment #5
[SUCCESS] Refinement set #5 completed for Experiment #5
[SUCCESS] Refinement set #8 completed for Experiment #8
[SUCCESS] Refinement set #8 completed for Experiment #8
[SUCCESS] Refinement set #10 completed for Experiment #10
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=5, total_seeds=8)

    assert result is not None
    # Should only count 3 unique completed sets (5, 8, 10), not 5
    assert result["completed_count"] == 3


def test_parse_top_refinement_sets_with_mixed_success_and_failures(temp_data_dir):
    """Test parsing with both successes and failures."""
    from backend.progress_parser import parse_top_refinement_sets_progress

    log_file = temp_data_dir / "top_refinement_sets.log"
    log_content = """
REFINEMENT SET 5/10 - Experiment #25 (source: experiments)
[SUCCESS] Refinement set #5 completed for Experiment #5
[ERROR] Refinement set failed for Experiment #8
[SUCCESS] Refinement set #10 completed for Experiment #10
[SUCCESS] Refinement set #12 completed for Experiment #12
[ERROR] Refinement set failed for Experiment #15
[ERROR] Refinement set failed for Experiment #18
REFINEMENT SET #25 - RUN 5/8 (seed=505)
[4/5] Stage: testing
"""
    log_file.write_text(log_content)

    result = parse_top_refinement_sets_progress(str(log_file), total_top_n=10, total_seeds=8)

    assert result is not None
    assert result["current_set"] == 5
    assert result["current_seed"] == 5
    assert result["completed_count"] == 3  # 3 unique completed
    assert result["failed_count"] == 3  # 3 failures
