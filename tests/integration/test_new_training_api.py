"""
Integration Tests for New Training API
========================================

Tests for the /api/training/new and /api/training/configs endpoints.
Uses FastAPI TestClient with mocked subprocess calls.
"""

import pytest
from unittest.mock import patch, MagicMock


class TestGetTrainingConfigs:
    """Tests for GET /api/training/configs endpoint."""

    def test_returns_default_config_values(self, client):
        """Verify default config values are returned."""
        response = client.get("/api/training/configs")
        assert response.status_code == 200

        data = response.json()

        # Essential parameters
        assert data["timesteps"] == 200000
        assert data["learning_rate"] == 0.0003
        assert data["scenario_level"] == 2

        # PPO Hyperparameters
        assert data["n_steps"] == 2048
        assert data["batch_size"] == 64
        assert data["n_epochs"] == 10
        assert data["gamma"] == 0.99
        assert data["gae_lambda"] == 0.95
        assert data["clip_range"] == 0.2
        assert data["ent_coef"] == 0.0
        assert data["vf_coef"] == 0.5
        assert data["max_grad_norm"] == 0.5

        # Training Config
        assert data["checkpoint_frequency"] == 50000
        assert data["max_steps_per_episode"] == 1000
        assert data["num_parallel_envs"] == 12


class TestStartNewTraining:
    """Tests for POST /api/training/new endpoint."""

    def test_starts_training_successfully(self, client, mock_subprocess_popen):
        """Verify new training can be started successfully with defaults."""
        mock_popen, mock_process = mock_subprocess_popen

        response = client.post("/api/training/new", json={})

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "started"
        assert "pid" in data
        assert data["timesteps"] == 200000
        assert data["learning_rate"] == 0.0003

    def test_accepts_custom_parameters(self, client, mock_subprocess_popen):
        """Verify custom parameters are accepted and used."""
        mock_popen, _ = mock_subprocess_popen

        custom_params = {
            "timesteps": 500000,
            "learning_rate": 0.0001,
            "scenario_level": 1,
            "n_steps": 4096,
            "batch_size": 128,
            "gamma": 0.98
        }

        response = client.post("/api/training/new", json=custom_params)

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "started"
        assert data["timesteps"] == 500000
        assert data["learning_rate"] == 0.0001

    def test_returns_400_for_invalid_timesteps(self, client):
        """Verify 400 when timesteps is out of range."""
        # Too low
        response = client.post(
            "/api/training/new",
            json={"timesteps": 5000}
        )
        assert response.status_code == 422  # Pydantic validation error

        # Too high
        response = client.post(
            "/api/training/new",
            json={"timesteps": 20000000}
        )
        assert response.status_code == 422

    def test_returns_400_for_invalid_learning_rate(self, client):
        """Verify 400 when learning rate is out of range."""
        # Too low
        response = client.post(
            "/api/training/new",
            json={"learning_rate": 1e-7}
        )
        assert response.status_code == 422

        # Too high
        response = client.post(
            "/api/training/new",
            json={"learning_rate": 0.1}
        )
        assert response.status_code == 422

    def test_returns_400_for_invalid_scenario_level(self, client):
        """Verify 400 when scenario level is out of range."""
        response = client.post(
            "/api/training/new",
            json={"scenario_level": 5}
        )
        assert response.status_code == 422

    def test_409_when_training_already_running(self, client, mock_subprocess_popen):
        """Verify 409 conflict when trying to start training while another is running."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start first training
        response1 = client.post("/api/training/new", json={})
        assert response1.status_code == 200

        # Try to start second training while first is running
        response2 = client.post("/api/training/new", json={})
        assert response2.status_code == 409
        assert "already running" in response2.json()["detail"].lower()

    def test_custom_parameters_passed_to_subprocess(self, client, mock_subprocess_popen):
        """Verify custom parameters are passed to subprocess command."""
        mock_popen, _ = mock_subprocess_popen

        client.post(
            "/api/training/new",
            json={
                "timesteps": 300000,
                "learning_rate": 0.0005,
                "scenario_level": 1
            }
        )

        # Check the command includes custom parameters
        call_args = mock_popen.call_args
        cmd = call_args[0][0]

        # Should have train.py or train_vehicle.py
        assert any("train" in str(arg) for arg in cmd)

        # Should have timesteps
        assert "--timesteps" in cmd
        timesteps_index = cmd.index("--timesteps")
        assert cmd[timesteps_index + 1] == "300000"

        # Should have learning rate
        assert "--lr" in cmd
        lr_index = cmd.index("--lr")
        assert cmd[lr_index + 1] == "0.0005"

    def test_accepts_reward_params(self, client, mock_subprocess_popen):
        """Verify reward parameters dict is accepted."""
        mock_popen, _ = mock_subprocess_popen

        response = client.post(
            "/api/training/new",
            json={
                "reward_params": {
                    "progress_weight": 1.5,
                    "speed_bonus_factor": 0.8
                }
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "started"


class TestNewTrainingStatus:
    """Tests for GET /api/training/new/status endpoint."""

    def test_idle_when_no_training_running(self, client):
        """Verify idle status when no training is running."""
        response = client.get("/api/training/new/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "idle"

    def test_running_status_when_training_active(self, client, mock_subprocess_popen):
        """Verify running status when training is active."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a training
        client.post("/api/training/new", json={})

        # Check status
        response = client.get("/api/training/new/status")
        data = response.json()
        assert data["status"] == "running"
        assert "pid" in data

    def test_completed_status_when_training_finished(self, client, mock_subprocess_popen):
        """Verify completed status when training has finished."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start a training
        client.post("/api/training/new", json={})

        # Mark process as completed
        mock_process.poll.return_value = 0

        # Check status
        response = client.get("/api/training/new/status")
        data = response.json()
        assert data["status"] == "completed"
        assert data["return_code"] == 0

    def test_failed_status_when_training_failed(self, client, mock_subprocess_popen):
        """Verify failed status when training exits with error."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start a training
        client.post("/api/training/new", json={})

        # Mark process as failed
        mock_process.poll.return_value = 1

        # Check status
        response = client.get("/api/training/new/status")
        data = response.json()
        assert data["status"] == "failed"
        assert data["return_code"] == 1

    def test_status_returns_idle_after_completion(self, client, mock_subprocess_popen):
        """Verify status returns idle after detecting completion once."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start a training
        client.post("/api/training/new", json={})

        # Mark process as completed
        mock_process.poll.return_value = 0

        # First status check returns "completed"
        response1 = client.get("/api/training/new/status")
        assert response1.json()["status"] == "completed"

        # Second status check should return "idle" (process was cleared)
        response2 = client.get("/api/training/new/status")
        assert response2.json()["status"] == "idle"


class TestCancelNewTraining:
    """Tests for POST /api/training/new/cancel endpoint."""

    def test_404_when_no_training_running(self, client):
        """Verify 404 when trying to cancel with no training running."""
        response = client.post("/api/training/new/cancel")
        assert response.status_code == 404

    def test_cancels_running_training(self, client, mock_subprocess_popen):
        """Verify running training can be cancelled."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a training
        client.post("/api/training/new", json={})

        # Cancel it
        response = client.post("/api/training/new/cancel")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "cancelled"

        # Verify terminate was called
        mock_process.terminate.assert_called_once()

    def test_status_idle_after_cancel(self, client, mock_subprocess_popen):
        """Verify status returns idle after cancelling a training."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a training
        client.post("/api/training/new", json={})

        # Cancel it
        client.post("/api/training/new/cancel")

        # Status should now be idle (process was cleared)
        response = client.get("/api/training/new/status")
        assert response.json()["status"] == "idle"


class TestGetNewTrainingLogs:
    """Tests for GET /api/training/new/logs endpoint."""

    def test_404_when_no_training_running(self, client):
        """Verify 404 when trying to get logs with no training running."""
        response = client.get("/api/training/new/logs")
        assert response.status_code == 404

    def test_returns_empty_logs_when_file_missing(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify empty logs when log file doesn't exist yet."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a training
        client.post("/api/training/new", json={})

        # Get logs before file exists
        response = client.get("/api/training/new/logs")
        assert response.status_code == 200
        data = response.json()
        assert data["logs"] == ""

    def test_returns_log_contents_when_file_exists(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify log contents are returned when file exists."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a training
        client.post("/api/training/new", json={})

        # Create log file at the expected path
        log_file = temp_data_dir / "training_output.log"
        log_file.write_text("Training started\nEpoch 1 completed\n")

        response = client.get("/api/training/new/logs")
        assert response.status_code == 200
        data = response.json()
        assert "Training started" in data["logs"]
        assert "Epoch 1 completed" in data["logs"]
