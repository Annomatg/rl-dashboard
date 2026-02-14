"""
Integration Tests for Logs API Endpoints
==========================================

Tests for all /api/*/logs endpoints that provide real-time log viewing.
"""

import pytest
from pathlib import Path


class TestTestLogs:
    """Tests for GET /api/test/logs endpoint."""

    def test_returns_logs_when_file_exists(self, client, temp_data_dir):
        """Verify logs are returned when log file exists."""
        # Create test log file
        log_file = temp_data_dir / "test_output.log"
        log_content = "Test started\nRunning episode 1\nTest completed"
        log_file.write_text(log_content)

        response = client.get("/api/test/logs")
        assert response.status_code == 200
        data = response.json()
        assert "logs" in data
        assert data["logs"] == log_content

    def test_404_when_log_file_not_found(self, client, temp_data_dir):
        """Verify 404 when log file doesn't exist."""
        # Ensure log file doesn't exist
        log_file = temp_data_dir / "test_output.log"
        if log_file.exists():
            log_file.unlink()

        response = client.get("/api/test/logs")
        assert response.status_code == 404
        assert "not found" in response.json()["detail"].lower()

    def test_returns_empty_logs_for_empty_file(self, client, temp_data_dir):
        """Verify empty string returned for empty log file."""
        # Create empty log file
        log_file = temp_data_dir / "test_output.log"
        log_file.write_text("")

        response = client.get("/api/test/logs")
        assert response.status_code == 200
        data = response.json()
        assert data["logs"] == ""

    def test_returns_multiline_logs(self, client, temp_data_dir):
        """Verify multiline logs are preserved correctly."""
        log_file = temp_data_dir / "test_output.log"
        log_content = "Line 1\nLine 2\nLine 3\n"
        log_file.write_text(log_content)

        response = client.get("/api/test/logs")
        assert response.status_code == 200
        data = response.json()
        assert data["logs"] == log_content
        assert data["logs"].count("\n") == 3


class TestRefinementLogs:
    """Tests for GET /api/training/refine/logs endpoint."""

    def test_returns_logs_when_file_exists(self, client, temp_data_dir):
        """Verify refinement logs are returned when file exists."""
        log_file = temp_data_dir / "refinement_output.log"
        log_content = "Starting refinement\nTraining step 1000\nRefinement completed"
        log_file.write_text(log_content)

        response = client.get("/api/training/refine/logs")
        assert response.status_code == 200
        data = response.json()
        # Refinement endpoint returns "content" not "logs"
        assert data["content"] == log_content

    def test_404_when_log_file_not_found(self, client, temp_data_dir):
        """Verify 404 when refinement log file doesn't exist."""
        log_file = temp_data_dir / "refinement_output.log"
        if log_file.exists():
            log_file.unlink()

        response = client.get("/api/training/refine/logs")
        assert response.status_code == 404


class TestNewTrainingLogs:
    """Tests for GET /api/training/new/logs endpoint."""

    def test_returns_logs_when_file_exists(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify new training logs are returned when file exists."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start training first (required for this endpoint)
        client.post(
            "/api/training/new",
            json={"config_name": "default", "total_steps": 100000}
        )

        # Create log file with correct name
        log_file = temp_data_dir / "training_output.log"
        log_content = "Starting new training\nEpisode 100/1000\nTraining in progress"
        log_file.write_text(log_content)

        response = client.get("/api/training/new/logs")
        assert response.status_code == 200
        data = response.json()
        assert data["logs"] == log_content

    def test_404_when_no_training_running(self, client):
        """Verify 404 when no training session is running."""
        response = client.get("/api/training/new/logs")
        assert response.status_code == 404
        assert "no training session" in response.json()["detail"].lower()


class TestBatchExperimentsLogs:
    """Tests for GET /api/experiments/batch/logs endpoint."""

    def test_returns_logs_when_file_exists(self, client, temp_data_dir):
        """Verify batch experiments logs are returned when file exists."""
        log_file = temp_data_dir / "batch_experiments_output.log"
        log_content = "Starting batch experiments\nExperiment 1/10 started\nAll experiments completed"
        log_file.write_text(log_content)

        response = client.get("/api/experiments/batch/logs")
        assert response.status_code == 200
        data = response.json()
        assert data["logs"] == log_content

    def test_404_when_log_file_not_found(self, client, temp_data_dir):
        """Verify 404 when batch experiments log file doesn't exist."""
        log_file = temp_data_dir / "batch_experiments_output.log"
        if log_file.exists():
            log_file.unlink()

        response = client.get("/api/experiments/batch/logs")
        assert response.status_code == 404


class TestBatchExperimentSetsLogs:
    """Tests for GET /api/experiment-sets/batch/logs endpoint."""

    def test_returns_logs_when_file_exists(self, client, temp_data_dir):
        """Verify batch experiment sets logs are returned when file exists."""
        log_file = temp_data_dir / "batch_experiment_sets_output.log"
        log_content = "Starting batch experiment sets\nSet 1/5 completed\nAll sets completed"
        log_file.write_text(log_content)

        response = client.get("/api/experiment-sets/batch/logs")
        assert response.status_code == 200
        data = response.json()
        assert data["logs"] == log_content

    def test_404_when_log_file_not_found(self, client, temp_data_dir):
        """Verify 404 when batch experiment sets log file doesn't exist."""
        log_file = temp_data_dir / "batch_experiment_sets_output.log"
        if log_file.exists():
            log_file.unlink()

        response = client.get("/api/experiment-sets/batch/logs")
        assert response.status_code == 404


class TestBatchRefinementSetsLogs:
    """Tests for GET /api/refinement-sets/batch/logs endpoint."""

    def test_returns_logs_when_file_exists(self, client, temp_data_dir):
        """Verify batch refinement sets logs are returned when file exists."""
        log_file = temp_data_dir / "refinement_sets_output.log"
        log_content = "Starting refinement sets\nRefinement 1/8 started\nAll refinements completed"
        log_file.write_text(log_content)

        response = client.get("/api/refinement-sets/batch/logs")
        assert response.status_code == 200
        data = response.json()
        assert data["logs"] == log_content

    def test_404_when_log_file_not_found(self, client, temp_data_dir):
        """Verify 404 when batch refinement sets log file doesn't exist."""
        log_file = temp_data_dir / "refinement_sets_output.log"
        if log_file.exists():
            log_file.unlink()

        response = client.get("/api/refinement-sets/batch/logs")
        assert response.status_code == 404


class TestLogsWithRunningProcesses:
    """Tests for logs during active process execution."""

    def test_can_read_logs_while_process_running(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify logs can be read while test is running."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a test
        client.post(
            "/api/test/run",
            json={"experiment_id": "1", "episodes": 10}
        )

        # Create log file (simulating subprocess writing to it)
        log_file = temp_data_dir / "test_output.log"
        log_file.write_text("Test in progress...\nEpisode 1/10 completed")

        # Read logs while process is running
        response = client.get("/api/test/logs")
        assert response.status_code == 200
        data = response.json()
        assert "Test in progress" in data["logs"]

    def test_logs_update_incrementally(self, client, temp_data_dir):
        """Verify logs show incremental updates."""
        log_file = temp_data_dir / "test_output.log"

        # Initial log content
        log_file.write_text("Starting test\n")
        response1 = client.get("/api/test/logs")
        assert "Starting test" in response1.json()["logs"]

        # Append more content
        log_file.write_text("Starting test\nEpisode 1 completed\n")
        response2 = client.get("/api/test/logs")
        logs = response2.json()["logs"]
        assert "Starting test" in logs
        assert "Episode 1 completed" in logs

    def test_large_log_files_handled(self, client, temp_data_dir):
        """Verify large log files are tail-limited by default."""
        log_file = temp_data_dir / "test_output.log"

        # Create a large log file (10,000 lines)
        large_content = "\n".join([f"Line {i}" for i in range(10000)])
        log_file.write_text(large_content)

        # Test default tail limiting (1000 lines)
        response = client.get("/api/test/logs")
        assert response.status_code == 200
        data = response.json()

        # Verify metadata
        assert "metadata" in data
        assert data["metadata"]["total_lines"] == 10000
        assert data["metadata"]["showing_lines"] == 1000
        assert data["metadata"]["truncated"] is True

        # Verify tail limiting - should have last 1000 lines (9000-9999)
        assert "Line 9000" in data["logs"]
        assert "Line 9999" in data["logs"]
        assert "Line 0" not in data["logs"]  # First line should not be present

        # Test getting all lines with tail=0
        response_all = client.get("/api/test/logs?tail=0")
        assert response_all.status_code == 200
        data_all = response_all.json()
        assert data_all["metadata"]["total_lines"] == 10000
        assert data_all["metadata"]["showing_lines"] == 10000
        assert data_all["metadata"]["truncated"] is False
        assert "Line 0" in data_all["logs"]
        assert "Line 9999" in data_all["logs"]
