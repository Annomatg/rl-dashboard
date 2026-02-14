"""
Progress parser for long-running RL training operations.
Parses log files to extract progress information for training, testing, and batch experiments.
"""

import json
import os
import re
from pathlib import Path
from typing import Optional, Dict, Any


def read_tail(file_path: str, lines: int = 50) -> str:
    """
    Efficiently read the last N lines of a file.

    Args:
        file_path: Path to the file to read
        lines: Number of lines to read from the end (default: 50)

    Returns:
        String containing the last N lines of the file
    """
    try:
        path = Path(file_path)
        if not path.exists():
            return ""

        with open(path, 'r', encoding='utf-8', errors='ignore') as f:
            # Read entire file content
            content = f.read()

            # Split into lines and return the last N
            all_lines = content.split('\n')
            # Remove empty trailing line if present
            if all_lines and all_lines[-1] == '':
                all_lines = all_lines[:-1]
            return '\n'.join(all_lines[-lines:])
    except Exception as e:
        print(f"Error reading tail of {file_path}: {e}")
        return ""


def parse_training_progress(log_path: str, total_timesteps: int) -> Optional[Dict[str, Any]]:
    """
    Parse Stable-Baselines3 training logs for progress.

    Args:
        log_path: Path to the training log file (*_output.log)
        total_timesteps: Total timesteps configured for this training run

    Returns:
        Dict with current, total, percentage, stage, message or None if not found
    """
    try:
        log_content = read_tail(log_path, lines=100)
        if not log_content:
            return None

        # Pattern for SB3 progress tables: | total_timesteps | 50000 |
        pattern = r'\|\s*total_timesteps\s*\|\s*(\d+)\s*\|'
        matches = re.findall(pattern, log_content)

        if not matches:
            return None

        # Get the most recent timestep count
        current_timesteps = int(matches[-1])
        percentage = min(100.0, (current_timesteps / total_timesteps) * 100)

        return {
            "current": current_timesteps,
            "total": total_timesteps,
            "percentage": round(percentage, 1),
            "stage": "training",
            "message": f"Step {current_timesteps:,} / {total_timesteps:,}"
        }
    except Exception as e:
        print(f"Error parsing training progress: {e}")
        return None


def parse_test_progress(log_path: str, total_episodes: int) -> Optional[Dict[str, Any]]:
    """
    Parse test results to determine how many episodes have completed.

    Args:
        log_path: Path to debug_images directory containing test_results.json
        total_episodes: Total episodes configured for this test run

    Returns:
        Dict with current, total, percentage, stage, message or None if not found
    """
    try:
        # Construct path to test_results.json
        if os.path.isdir(log_path):
            results_file = os.path.join(log_path, "test_results.json")
        else:
            # Support direct file path for backward compatibility
            results_file = log_path

        if not os.path.exists(results_file):
            return None

        # Read and parse test_results.json
        with open(results_file, 'r') as f:
            results = json.load(f)

        episodes = results.get("episodes", [])
        if not episodes:
            # No episodes yet
            return {
                "current": 0,
                "total": total_episodes,
                "percentage": 0.0,
                "stage": "testing",
                "message": f"Episode 0 / {total_episodes}"
            }

        # Get the count of completed episodes
        current_episodes = len(episodes)
        percentage = min(100.0, (current_episodes / total_episodes) * 100)

        return {
            "current": current_episodes,
            "total": total_episodes,
            "percentage": round(percentage, 1),
            "stage": "testing",
            "message": f"Episode {current_episodes} / {total_episodes}"
        }
    except Exception as e:
        print(f"Error parsing test progress: {e}")
        return None


def get_current_stage(log_content: str) -> Optional[str]:
    """
    Extract the most recent stage number from log content.

    Args:
        log_content: Log file content to parse

    Returns:
        Stage number as string ("1", "2", "3", "4", "5") or None if no stage found
    """
    # Pattern for stage: [1/5], [2/5], etc.
    stage_pattern = r'\[(\d+)/5\]'
    stage_matches = re.findall(stage_pattern, log_content)

    if stage_matches:
        # Return the most recent (last) stage number
        return stage_matches[-1]
    return None


def parse_batch_progress(log_path: str, total_experiments: int) -> Optional[Dict[str, Any]]:
    """
    Parse batch experiment logs for current experiment index and stage.

    Args:
        log_path: Path to the batch experiments log file
        total_experiments: Total number of experiments in the batch

    Returns:
        Dict with current, total, percentage, stage, message, current_experiment or None
    """
    try:
        # Read more lines to catch stage updates (500 lines should cover multiple stages)
        log_content = read_tail(log_path, lines=500)
        if not log_content:
            return None

        # Pattern for experiment header: EXPERIMENT #3 (3/10)
        exp_pattern = r'EXPERIMENT #(\d+) \((\d+)/(\d+)\)'
        exp_matches = re.findall(exp_pattern, log_content)

        if not exp_matches:
            return None

        # Get the most recent experiment number
        exp_num, current_idx, _ = exp_matches[-1]
        current_experiment = int(current_idx)

        # Extract stage name from logs (format: [N/5] Stage: stage_name)
        stage_pattern = r'\[\d+/5\]\s+Stage:\s+(\w+)'
        stage_matches = re.findall(stage_pattern, log_content)

        # Use the most recent stage name, or default to "preparing"
        stage_name = stage_matches[-1].lower() if stage_matches else "preparing"

        percentage = min(100.0, (current_experiment / total_experiments) * 100)

        return {
            "current": current_experiment,
            "total": total_experiments,
            "percentage": round(percentage, 1),
            "stage": stage_name,
            "message": f"Experiment {current_experiment} / {total_experiments} - {stage_name}",
            "current_experiment": current_experiment
        }
    except Exception as e:
        print(f"Error parsing batch progress: {e}")
        return None


def parse_batch_experiment_sets_progress(log_path: str, total_sets: int, total_seeds: int) -> Optional[Dict[str, Any]]:
    """
    Parse batch experiment sets logs for nested progress (set-level + seed-level).

    Args:
        log_path: Path to the batch experiment sets log file
        total_sets: Total number of experiment sets to run
        total_seeds: Total number of seeds per set

    Returns:
        Dict with nested progress including current_set, current_seed, best_set_so_far, etc.
    """
    try:
        # Read more lines to catch recent progress updates (500 lines should cover multiple stages)
        log_content = read_tail(log_path, lines=500)
        if not log_content:
            return None

        # Pattern 1a: Resume phase header - "RESUMING SET #47 (1/1)"
        resume_pattern = r'RESUMING SET #\d+ \((\d+)/(\d+)\)'
        resume_matches = re.findall(resume_pattern, log_content)

        # Pattern 1b: New set phase header - "NEW SET 1/2 (Overall: 2/3)"
        new_set_pattern = r'NEW SET \d+/\d+ \(Overall: (\d+)/(\d+)\)'
        new_set_matches = re.findall(new_set_pattern, log_content)

        # Pattern 1c: Fallback - "BATCH EXPERIMENT SETS - SET 4/10"
        legacy_pattern = r'BATCH EXPERIMENT SETS - SET (\d+)/(\d+)'
        legacy_matches = re.findall(legacy_pattern, log_content)

        # Use the most recent match from any pattern
        set_matches = resume_matches + new_set_matches + legacy_matches
        if not set_matches:
            return None

        # Get the most recent set number
        current_set_str, total_sets_str = set_matches[-1]
        current_set = int(current_set_str)

        # Pattern 2: Seed-level progress - "EXPERIMENT SET #27 - RUN 7/8 (seed=707)"
        seed_pattern = r'EXPERIMENT SET #\d+ - RUN (\d+)/(\d+) \(seed=\d+\)'
        seed_matches = re.findall(seed_pattern, log_content)

        # Get the most recent seed progress
        current_seed = 0
        actual_total_seeds = total_seeds  # Use parameter as default
        if seed_matches:
            current_seed_str, seeds_per_set_str = seed_matches[-1]
            current_seed = int(current_seed_str)
            actual_total_seeds = int(seeds_per_set_str)  # Use actual count from log

        # Pattern 3: Best set tracker - "Best Set So Far: #7 - 47.5% success, 24.12 reward"
        best_set_pattern = r'Best Set So Far: #(\d+) - ([\d.]+)% success, ([\d.]+) reward'
        best_set_matches = re.findall(best_set_pattern, log_content)

        best_set_so_far = None
        if best_set_matches:
            set_id_str, success_rate_str, reward_str = best_set_matches[-1]
            # Convert success rate from percentage to decimal
            success_rate = float(success_rate_str) / 100.0
            reward = float(reward_str)
            # Calculate score (same formula as reward_optimizer.py)
            score = (success_rate * 0.7) + (min(reward / 50.0, 1.0) * 0.3)

            best_set_so_far = {
                "set_id": int(set_id_str),
                "median_success_rate": success_rate,
                "median_avg_reward": reward,
                "score": round(score, 3)
            }

        # Extract stage name from logs (format: [N/5] Stage: stage_name)
        stage_pattern = r'\[\d+/5\]\s+Stage:\s+(\w+)'
        stage_matches = re.findall(stage_pattern, log_content)

        # Use the most recent stage name, or default to "preparing"
        stage_name = stage_matches[-1].lower() if stage_matches else "preparing"

        # Map stage names to user-friendly descriptions
        stage_descriptions = {
            "generating": "Generating RewardCalculator.cs",
            "building": "Building C# project",
            "training": "Training model",
            "testing": "Testing model",
            "analyzing": "Analyzing results",
            "preparing": "Preparing"
        }
        stage_desc = stage_descriptions.get(stage_name, stage_name)

        # Calculate percentages
        set_percentage = min(100.0, (current_set / total_sets) * 100)
        seed_percentage = min(100.0, (current_seed / actual_total_seeds) * 100) if current_seed > 0 else 0.0

        # Detect which phase we're in
        phase = ""
        if resume_matches and not new_set_matches:
            phase = "Resuming - "
        elif new_set_matches:
            phase = "New - "

        # Build descriptive message
        if current_seed > 0:
            message = f"{phase}Set {current_set}/{total_sets} - Training run {current_seed}/{actual_total_seeds} - {stage_desc}"
        else:
            message = f"{phase}Set {current_set}/{total_sets} - {stage_desc}"

        result = {
            "current_set": current_set,
            "total_sets": total_sets,
            "set_percentage": round(set_percentage, 1),
            "current_seed": current_seed,
            "total_seeds": actual_total_seeds,  # Use actual count from log
            "seed_percentage": round(seed_percentage, 1),
            "stage": stage_name,
            "message": message
        }

        # Add best set info if available
        if best_set_so_far:
            result["best_set_so_far"] = best_set_so_far

        return result
    except Exception as e:
        print(f"Error parsing batch experiment sets progress: {e}")
        return None


def parse_refinement_set_progress(log_path: str, total_seeds: int) -> Optional[Dict[str, Any]]:
    """
    Parse refinement set logs for seed-level progress.

    Args:
        log_path: Path to the refinement set log file
        total_seeds: Total number of seeds in the refinement set

    Returns:
        Dict with current_seed, total_seeds, percentage, stage, message, best_run_so_far or None
    """
    try:
        # Read more lines to catch recent progress updates (500 lines should cover multiple stages)
        log_content = read_tail(log_path, lines=500)
        if not log_content:
            return None

        # Pattern 1: Seed-level progress - "REFINEMENT SET #1 - RUN 3/8 (seed=303)"
        seed_pattern = r'REFINEMENT SET #\d+ - RUN (\d+)/(\d+) \(seed=(\d+)\)'
        seed_matches = re.findall(seed_pattern, log_content)

        if not seed_matches:
            return None

        # Get the most recent seed progress
        current_seed_str, total_seeds_str, seed_value_str = seed_matches[-1]
        current_seed = int(current_seed_str)
        actual_total_seeds = int(total_seeds_str)

        # Pattern 2: Best run tracker - "[SUCCESS] Refinement #154 completed (seed=303)"
        # Look for the pattern in the logs to find the best run
        best_run_pattern = r'\[SUCCESS\] Refinement #(\d+) completed \(seed=(\d+)\)'
        best_run_matches = re.findall(best_run_pattern, log_content)

        best_run_so_far = None
        if best_run_matches:
            # Get the most recent completed refinement
            exp_id_str, seed_str = best_run_matches[-1]
            best_run_so_far = {
                "experiment_id": int(exp_id_str),
                "seed": int(seed_str)
            }

        # Extract stage name from logs (format: [N/5] Stage: stage_name)
        stage_pattern = r'\[\d+/5\]\s+Stage:\s+(\w+)'
        stage_matches = re.findall(stage_pattern, log_content)

        # Use the most recent stage name, or default to "preparing"
        stage_name = stage_matches[-1].lower() if stage_matches else "preparing"

        # Map stage names to user-friendly descriptions
        stage_descriptions = {
            "generating": "Generating RewardCalculator.cs",
            "building": "Building C# project",
            "training": "Training model",
            "testing": "Testing model",
            "analyzing": "Analyzing results",
            "preparing": "Preparing"
        }
        stage_desc = stage_descriptions.get(stage_name, stage_name)

        # Calculate percentage
        percentage = min(100.0, (current_seed / actual_total_seeds) * 100)

        # Build descriptive message
        message = f"Refinement run {current_seed}/{actual_total_seeds} (seed={seed_value_str}) - {stage_desc}"

        result = {
            "current_seed": current_seed,
            "total_seeds": actual_total_seeds,
            "percentage": round(percentage, 1),
            "stage": stage_name,
            "message": message
        }

        # Add best run info if available
        if best_run_so_far:
            result["best_run_so_far"] = best_run_so_far

        return result
    except Exception as e:
        print(f"Error parsing refinement set progress: {e}")
        return None


def parse_top_refinement_sets_progress(log_path: str, total_top_n: int, total_seeds: int) -> Optional[Dict[str, Any]]:
    """
    Parse top refinement sets logs for two-level nested progress (set-level + seed-level).

    Args:
        log_path: Path to the top refinement sets log file
        total_top_n: Total number of top experiments to refine
        total_seeds: Total number of seeds per refinement set

    Returns:
        Dict with nested progress including current_set, current_seed, source_label, completed_count, failed_count, etc.
    """
    try:
        # Read more lines to catch recent progress updates
        # Need to read many lines because training output can be verbose (5000 lines = ~20-30 minutes of training)
        log_content = read_tail(log_path, lines=5000)
        if not log_content:
            return None

        # Pattern 1a: Outer set progress - "REFINEMENT SET 3/5 - Experiment #42 (source: experiments)"
        # Note: No '#' before 'REFINEMENT SET' to distinguish from inner pattern
        outer_pattern = r'REFINEMENT SET (\d+)/(\d+) - (.+)'
        outer_matches = re.findall(outer_pattern, log_content)

        # Pattern 1b: Resume pattern - "RESUMING SET 1/1 - RefinementSet #12"
        resume_pattern = r'RESUMING SET (\d+)/(\d+) - (.+)'
        resume_matches = re.findall(resume_pattern, log_content)

        # Combine both patterns (prefer resume pattern as it appears later)
        all_outer_matches = outer_matches + resume_matches

        if not all_outer_matches:
            return None

        # Get the most recent outer set number
        current_set_str, total_sets_str, source_label = all_outer_matches[-1]
        current_set = int(current_set_str)
        total_sets = int(total_sets_str)

        # Pattern 2: Inner seed progress - "REFINEMENT SET #42 - RUN 3/8 (seed=303)"
        # Note: Has '#' after 'REFINEMENT SET' (same pattern as single refinement set)
        seed_pattern = r'REFINEMENT SET #\d+ - RUN (\d+)/(\d+) \(seed=(\d+)\)'
        seed_matches = re.findall(seed_pattern, log_content)

        # Get the most recent seed progress
        current_seed = 0
        actual_total_seeds = total_seeds  # Use parameter as default
        seed_value = None
        if seed_matches:
            current_seed_str, seeds_per_set_str, seed_value_str = seed_matches[-1]
            current_seed = int(current_seed_str)
            actual_total_seeds = int(seeds_per_set_str)
            seed_value = int(seed_value_str)

        # Pattern 3: Extract stage name from logs (format: [N/5] Stage: stage_name)
        stage_pattern = r'\[\d+/5\]\s+Stage:\s+(\w+)'
        stage_matches = re.findall(stage_pattern, log_content)

        # Use the most recent stage name, or default to "preparing"
        stage_name = stage_matches[-1].lower() if stage_matches else "preparing"

        # Map stage names to user-friendly descriptions
        stage_descriptions = {
            "generating": "Generating RewardCalculator.cs",
            "building": "Building C# project",
            "training": "Training model",
            "testing": "Testing model",
            "analyzing": "Analyzing results",
            "preparing": "Preparing"
        }
        stage_desc = stage_descriptions.get(stage_name, stage_name)

        # Pattern 4: Completed sets - "[SUCCESS] Refinement set #42 completed for"
        completed_pattern = r'\[SUCCESS\] Refinement set #(\d+) completed for'
        completed_matches = re.findall(completed_pattern, log_content)
        completed_count = len(set(completed_matches))  # Use set to avoid double-counting

        # Pattern 5: Failed sets - "[ERROR] Refinement set failed for"
        failed_pattern = r'\[ERROR\] Refinement set failed for'
        failed_matches = re.findall(failed_pattern, log_content)
        failed_count = len(failed_matches)

        # Calculate percentages
        set_percentage = min(100.0, (current_set / total_sets) * 100)
        seed_percentage = min(100.0, (current_seed / actual_total_seeds) * 100) if current_seed > 0 else 0.0

        # Build descriptive message
        if current_seed > 0 and seed_value is not None:
            message = f"Set {current_set}/{total_sets} - Run {current_seed}/{actual_total_seeds} (seed={seed_value}) - {stage_desc}"
        else:
            message = f"Set {current_set}/{total_sets} - {stage_desc}"

        result = {
            "current_set": current_set,
            "total_sets": total_sets,
            "set_percentage": round(set_percentage, 1),
            "current_seed": current_seed,
            "total_seeds": actual_total_seeds,
            "seed_percentage": round(seed_percentage, 1),
            "source_label": source_label.strip(),
            "stage": stage_name,
            "message": message,
            "completed_count": completed_count,
            "failed_count": failed_count
        }

        return result
    except Exception as e:
        print(f"Error parsing top refinement sets progress: {e}")
        return None
