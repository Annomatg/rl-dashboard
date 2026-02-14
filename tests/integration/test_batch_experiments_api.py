"""
Integration Tests for Batch Experiments API
============================================

Tests for the /api/experiments/batch endpoints.
Uses FastAPI TestClient with mocked subprocess calls.
"""

import pytest
from unittest.mock import patch, MagicMock, mock_open
from pathlib import Path


class TestStartBatchExperiments:
    """Tests for POST /api/experiments/batch endpoint."""

    @patch("builtins.open", new_callable=mock_open)
    def test_starts_batch_successfully_with_defaults(self, mock_file, client, mock_subprocess_popen):
        """Verify batch experiments can be started successfully with defaults."""
        mock_popen, mock_process = mock_subprocess_popen

        response = client.post("/api/experiments/batch", json={})

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "started"
        assert "pid" in data
        assert data["experiments"] == 10
        assert data["train_steps"] == 200000
        assert data["test_episodes"] == 100

    @patch("builtins.open", new_callable=mock_open)
    def test_accepts_custom_parameters(self, mock_file, client, mock_subprocess_popen):
        """Verify custom parameters are accepted and used."""
        mock_popen, _ = mock_subprocess_popen

        custom_params = {
            "experiments": 20,
            "train_steps": 500000,
            "test_episodes": 200
        }

        response = client.post("/api/experiments/batch", json=custom_params)

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "started"
        assert data["experiments"] == 20
        assert data["train_steps"] == 500000
        assert data["test_episodes"] == 200

    def test_returns_422_for_invalid_experiments_count(self, client):
        """Verify 422 when experiments count is out of range."""
        # Too low
        response = client.post(
            "/api/experiments/batch",
            json={"experiments": 0}
        )
        assert response.status_code == 422  # Pydantic validation error

        # Too high
        response = client.post(
            "/api/experiments/batch",
            json={"experiments": 101}
        )
        assert response.status_code == 422

    def test_returns_422_for_invalid_train_steps(self, client):
        """Verify 422 when train_steps is out of range."""
        # Too low
        response = client.post(
            "/api/experiments/batch",
            json={"train_steps": 5000}
        )
        assert response.status_code == 422

        # Too high
        response = client.post(
            "/api/experiments/batch",
            json={"train_steps": 20000000}
        )
        assert response.status_code == 422

    def test_returns_422_for_invalid_test_episodes(self, client):
        """Verify 422 when test_episodes is out of range."""
        # Too low
        response = client.post(
            "/api/experiments/batch",
            json={"test_episodes": 5}
        )
        assert response.status_code == 422

        # Too high
        response = client.post(
            "/api/experiments/batch",
            json={"test_episodes": 1001}
        )
        assert response.status_code == 422

    @patch("builtins.open", new_callable=mock_open)
    def test_returns_409_when_already_running(self, mock_file, client, mock_subprocess_popen):
        """Verify 409 when batch experiments are already running."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start first batch
        response = client.post("/api/experiments/batch", json={})
        assert response.status_code == 200

        # Try to start second batch while first is running
        response = client.post("/api/experiments/batch", json={})
        assert response.status_code == 409
        assert "already running" in response.json()["detail"].lower()

    @patch("builtins.open", new_callable=mock_open)
    def test_command_includes_correct_arguments(self, mock_file, client, mock_subprocess_popen):
        """Verify the subprocess command includes all required arguments."""
        mock_popen, _ = mock_subprocess_popen

        custom_params = {
            "experiments": 15,
            "train_steps": 300000,
            "test_episodes": 150
        }

        response = client.post("/api/experiments/batch", json=custom_params)
        assert response.status_code == 200

        # Verify subprocess.Popen was called with correct arguments
        mock_popen.assert_called_once()
        cmd = mock_popen.call_args[0][0]

        # Check command structure
        assert cmd[0].endswith("python.exe")
        # cmd[1] is "-u" flag, cmd[2] is the script
        assert cmd[2].endswith("run_batch_optimization.py")
        assert "--experiments" in cmd
        assert "15" in cmd
        assert "--train-steps" in cmd
        assert "300000" in cmd
        assert "--test-episodes" in cmd
        assert "150" in cmd


class TestBatchExperimentsStatus:
    """Tests for GET /api/experiments/batch/status endpoint."""

    def test_returns_idle_when_no_batch_running(self, client):
        """Verify status is 'idle' when no batch is running."""
        response = client.get("/api/experiments/batch/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "idle"

    @patch("builtins.open", new_callable=mock_open)
    def test_returns_running_when_batch_active(self, mock_file, client, mock_subprocess_popen):
        """Verify status is 'running' when batch is active."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start batch
        client.post("/api/experiments/batch", json={})

        # Check status
        response = client.get("/api/experiments/batch/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "running"
        assert "pid" in data

    @patch("builtins.open", new_callable=mock_open)
    def test_returns_completed_when_batch_finishes_successfully(self, mock_file, client, mock_subprocess_popen):
        """Verify status is 'completed' when batch finishes with exit code 0."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start batch
        client.post("/api/experiments/batch", json={})

        # Simulate completion
        mock_process.poll.return_value = 0

        # Check status
        response = client.get("/api/experiments/batch/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "completed"
        assert data["return_code"] == 0

    @patch("builtins.open", new_callable=mock_open)
    def test_returns_failed_when_batch_finishes_with_error(self, mock_file, client, mock_subprocess_popen):
        """Verify status is 'failed' when batch finishes with non-zero exit code."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start batch
        client.post("/api/experiments/batch", json={})

        # Simulate failure
        mock_process.poll.return_value = 1

        # Check status
        response = client.get("/api/experiments/batch/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "failed"
        assert data["return_code"] == 1

    @patch("builtins.open", new_callable=mock_open)
    def test_clears_process_after_completion(self, mock_file, client, mock_subprocess_popen):
        """Verify process is cleared after completion so status returns to idle."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start batch
        client.post("/api/experiments/batch", json={})

        # Simulate completion
        mock_process.poll.return_value = 0

        # First status check should return completed
        response = client.get("/api/experiments/batch/status")
        assert response.json()["status"] == "completed"

        # Second status check should return idle (process was cleared)
        response = client.get("/api/experiments/batch/status")
        assert response.json()["status"] == "idle"


class TestCancelBatchExperiments:
    """Tests for POST /api/experiments/batch/cancel endpoint."""

    def test_returns_404_when_no_batch_running(self, client):
        """Verify 404 when trying to cancel when no batch is running."""
        response = client.post("/api/experiments/batch/cancel")
        assert response.status_code == 404
        assert "batch experiments" in response.json()["detail"].lower()

    @patch("builtins.open", new_callable=mock_open)
    def test_cancels_running_batch_successfully(self, mock_file, client, mock_subprocess_popen):
        """Verify batch can be cancelled successfully."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start batch
        client.post("/api/experiments/batch", json={})

        # Cancel batch
        response = client.post("/api/experiments/batch/cancel")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "cancelled"

        # Verify process.terminate() was called
        mock_process.terminate.assert_called_once()

    @patch("builtins.open", new_callable=mock_open)
    def test_clears_process_after_cancel(self, mock_file, client, mock_subprocess_popen):
        """Verify process is cleared after cancellation."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start batch
        client.post("/api/experiments/batch", json={})

        # Cancel batch
        client.post("/api/experiments/batch/cancel")

        # Status should now be idle
        response = client.get("/api/experiments/batch/status")
        assert response.json()["status"] == "idle"


class TestBatchExperimentsLogs:
    """Tests for GET /api/experiments/batch/logs endpoint."""

    def test_returns_404_when_log_file_not_found(self, client):
        """Verify 404 when log file doesn't exist."""
        response = client.get("/api/experiments/batch/logs")
        assert response.status_code == 404
        assert "not found" in response.json()["detail"].lower()

    def test_returns_empty_logs_when_file_empty(self, client, temp_data_dir):
        """Verify empty logs are returned when file is empty."""
        # Create empty log file
        log_file = temp_data_dir / "batch_experiments_output.log"
        log_file.write_text("")

        response = client.get("/api/experiments/batch/logs")
        assert response.status_code == 200
        data = response.json()
        assert data["logs"] == ""

    def test_returns_log_contents(self, client, temp_data_dir):
        """Verify log file contents are returned."""
        # Create log file with content
        log_file = temp_data_dir / "batch_experiments_output.log"
        log_content = "Batch experiment 1/10\nTraining...\nCompleted!"
        log_file.write_text(log_content)

        response = client.get("/api/experiments/batch/logs")
        assert response.status_code == 200
        data = response.json()
        assert data["logs"] == log_content
