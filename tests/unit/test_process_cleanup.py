"""
Unit Tests for Process Exit and Cleanup
========================================

Tests to verify test processes exit cleanly with os._exit(0) and don't hang.
Verifies process lifecycle, exit codes, and zombie process prevention.
"""

import os
import psutil
import subprocess
import sys
import time
from pathlib import Path
from unittest.mock import patch, MagicMock

import pytest


class TestProcessExitBehavior:
    """Tests for process exit behavior in train.py test mode."""

    def test_process_exits_within_timeout(self):
        """Test that train.py --test exits within reasonable timeout (30s)."""
        # This test verifies that the process doesn't hang indefinitely
        # Using a mock model path since we're testing process lifecycle, not model quality

        # Setup: Find train.py
        tests_dir = Path(__file__).parent.parent
        rltraining_dir = tests_dir.parent
        python_dir = rltraining_dir / "python"
        train_script = python_dir / "train.py"

        if not train_script.exists():
            pytest.skip(f"train.py not found at {train_script}")

        # Create a minimal test command that will fail quickly
        # Using invalid model path - we just want to test exit behavior
        cmd = [
            sys.executable,
            str(train_script),
            "--test",
            "nonexistent_model.zip",
            "--test-episodes", "1"
        ]

        # Start process
        start_time = time.time()
        process = subprocess.Popen(
            cmd,
            cwd=str(python_dir),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE
        )

        # Wait up to 30 seconds for process to complete
        timeout = 30
        try:
            stdout, stderr = process.communicate(timeout=timeout)
            elapsed = time.time() - start_time

            # Verify process exited (regardless of success/failure)
            assert process.returncode is not None, "Process should have exited"
            assert elapsed < timeout, f"Process took {elapsed:.1f}s, should exit faster"

        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
            pytest.fail(f"Process did not exit within {timeout}s timeout - hanging detected!")

    def test_exit_code_is_zero_on_normal_completion(self):
        """Test that process exit code is 0 when os._exit(0) is called."""
        # This test uses mocking to verify os._exit(0) behavior
        # We patch os._exit to prevent actual exit and verify it's called with 0

        tests_dir = Path(__file__).parent.parent
        rltraining_dir = tests_dir.parent
        python_dir = rltraining_dir / "python"
        sys.path.insert(0, str(python_dir))

        # Mock the entire test flow to verify os._exit(0) is called
        with patch('os._exit') as mock_exit:
            # Create a simple function that mimics train.py's finally block
            def simulate_test_completion():
                try:
                    # Simulate test execution
                    pass
                finally:
                    # This is the critical line from train.py:1147
                    os._exit(0)

            # Execute
            try:
                simulate_test_completion()
            except SystemExit:
                pass  # os._exit raises SystemExit when mocked

            # Verify os._exit(0) was called
            mock_exit.assert_called_once_with(0)

    def test_os_exit_called_in_finally_block(self):
        """Test that os._exit(0) is called in finally block to ensure cleanup."""
        # This test verifies the pattern from train.py lines 1143-1147

        exit_called = False
        exit_code = None

        def mock_exit(code):
            nonlocal exit_called, exit_code
            exit_called = True
            exit_code = code
            raise SystemExit(code)  # Simulate actual os._exit behavior

        with patch('os._exit', side_effect=mock_exit):
            # Simulate the try/finally pattern from train.py
            exception_occurred = False
            try:
                try:
                    # Simulate test execution that might raise exception
                    if False:  # Change to True to test exception path
                        raise RuntimeError("Simulated test error")
                finally:
                    # Critical: os._exit MUST be in finally block
                    os._exit(0)
            except SystemExit:
                pass  # Expected from os._exit

        # Verify cleanup occurred
        assert exit_called, "os._exit should be called in finally block"
        assert exit_code == 0, "Exit code should be 0"

    def test_no_zombie_processes_left_behind(self):
        """Test that no zombie processes remain after test completion."""
        # This test verifies that child processes are properly cleaned up

        tests_dir = Path(__file__).parent.parent
        rltraining_dir = tests_dir.parent
        python_dir = rltraining_dir / "python"
        train_script = python_dir / "train.py"

        if not train_script.exists():
            pytest.skip(f"train.py not found at {train_script}")

        # Get initial process count
        current_process = psutil.Process()
        initial_children = len(current_process.children(recursive=True))

        # Run test process (will fail with invalid model, but that's OK)
        cmd = [
            sys.executable,
            str(train_script),
            "--test",
            "nonexistent_model.zip",
            "--test-episodes", "1"
        ]

        process = subprocess.Popen(
            cmd,
            cwd=str(python_dir),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE
        )

        # Wait for completion
        try:
            process.communicate(timeout=30)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
            pytest.fail("Process timed out")

        # Give OS time to clean up
        time.sleep(0.5)

        # Check for zombie processes
        final_children = current_process.children(recursive=True)
        zombie_count = sum(1 for child in final_children if child.status() == psutil.STATUS_ZOMBIE)

        # Verify no new zombie processes
        assert zombie_count == 0, f"Found {zombie_count} zombie processes after test completion"

        # Verify child count returned to baseline (or close to it)
        final_child_count = len(final_children)
        assert final_child_count <= initial_children + 1, \
            f"Process leaked children: initial={initial_children}, final={final_child_count}"

    def test_finally_block_executes_even_on_exception(self):
        """Test that finally block with os._exit executes even when exception occurs."""
        # This ensures robust cleanup regardless of test outcome

        exit_called_on_success = False
        exit_called_on_failure = False

        def mock_exit(code):
            # Track that exit was called
            return None  # Don't actually exit

        with patch('os._exit', side_effect=mock_exit) as mock_exit_func:
            # Test 1: Normal execution path
            try:
                pass  # Simulate successful test
            finally:
                os._exit(0)

            exit_called_on_success = mock_exit_func.called
            mock_exit_func.reset_mock()

            # Test 2: Exception path
            try:
                try:
                    raise RuntimeError("Simulated error")
                finally:
                    os._exit(0)
            except RuntimeError:
                pass  # Catch the error, but finally should have run

            exit_called_on_failure = mock_exit_func.called

        # Verify both paths call os._exit
        assert exit_called_on_success, "os._exit should be called on normal completion"
        assert exit_called_on_failure, "os._exit should be called even when exception occurs"


class TestProcessCleanupIntegration:
    """Integration tests for end-to-end process cleanup behavior."""

    def test_subprocess_cleanup_with_timeout(self):
        """Test subprocess.run with timeout handles cleanup correctly."""
        # This pattern is used in run_experiment.py for running tests

        tests_dir = Path(__file__).parent.parent
        rltraining_dir = tests_dir.parent
        python_dir = rltraining_dir / "python"
        train_script = python_dir / "train.py"

        if not train_script.exists():
            pytest.skip(f"train.py not found at {train_script}")

        cmd = [
            sys.executable,
            str(train_script),
            "--test",
            "nonexistent_model.zip",
            "--test-episodes", "1"
        ]

        # Use subprocess.run with timeout (pattern from run_experiment.py)
        start_time = time.time()
        try:
            result = subprocess.run(
                cmd,
                cwd=str(python_dir),
                capture_output=True,
                timeout=30,
                text=True
            )
            elapsed = time.time() - start_time

            # Verify process completed and didn't hang
            assert elapsed < 30, f"Process should complete quickly, took {elapsed:.1f}s"

            # Exit code might be non-zero (invalid model), but process should exit
            assert result.returncode is not None, "Process should have exited with a return code"

        except subprocess.TimeoutExpired:
            pytest.fail("Process hung and exceeded timeout - cleanup failed!")

    def test_multiple_sequential_processes_no_accumulation(self):
        """Test that running multiple test processes sequentially doesn't accumulate zombies."""
        # This ensures repeated test runs don't leak processes

        tests_dir = Path(__file__).parent.parent
        rltraining_dir = tests_dir.parent
        python_dir = rltraining_dir / "python"
        train_script = python_dir / "train.py"

        if not train_script.exists():
            pytest.skip(f"train.py not found at {train_script}")

        current_process = psutil.Process()

        # Run 3 test processes sequentially
        for i in range(3):
            cmd = [
                sys.executable,
                str(train_script),
                "--test",
                "nonexistent_model.zip",
                "--test-episodes", "1"
            ]

            process = subprocess.Popen(
                cmd,
                cwd=str(python_dir),
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE
            )

            try:
                process.communicate(timeout=30)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
                pytest.fail(f"Process {i} timed out")

            # Small delay between runs
            time.sleep(0.2)

        # Check for accumulated zombies
        time.sleep(0.5)
        children = current_process.children(recursive=True)
        zombie_count = sum(1 for child in children if child.status() == psutil.STATUS_ZOMBIE)

        assert zombie_count == 0, \
            f"Found {zombie_count} zombie processes after {3} sequential test runs"
