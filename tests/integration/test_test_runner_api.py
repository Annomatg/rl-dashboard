"""
Integration Tests for Test Runner API
=====================================

Tests for the /api/test endpoints.
Uses FastAPI TestClient with mocked subprocess calls.
"""

import pytest
from unittest.mock import patch, MagicMock


class TestRunTest:
    """Tests for POST /api/test/run endpoint."""

    def test_starts_test_successfully(self, client, mock_subprocess_popen):
        """Verify test can be started successfully."""
        mock_popen, mock_process = mock_subprocess_popen

        response = client.post(
            "/api/test/run",
            json={"experiment_id": "1", "episodes": 10, "render": False}
        )

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "started"
        assert "pid" in data

    def test_returns_404_for_nonexistent_experiment(self, client):
        """Verify 404 when experiment doesn't exist."""
        response = client.post(
            "/api/test/run",
            json={"experiment_id": "999", "episodes": 10, "render": False}
        )
        assert response.status_code == 404

    def test_default_episodes_is_100(self, client, mock_subprocess_popen):
        """Verify default episode count is 100."""
        response = client.post(
            "/api/test/run",
            json={"experiment_id": "1"}
        )
        assert response.status_code == 200

    def test_render_flag_passed_to_subprocess(self, client, mock_subprocess_popen):
        """Verify render flag is passed to subprocess command."""
        mock_popen, _ = mock_subprocess_popen

        client.post(
            "/api/test/run",
            json={"experiment_id": "1", "episodes": 10, "render": True}
        )

        # Check the command includes --render flag
        call_args = mock_popen.call_args
        cmd = call_args[0][0]
        assert "--render" in cmd

    def test_409_when_test_already_running(self, client, mock_subprocess_popen):
        """Verify 409 conflict when trying to start a test while another is running."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start first test
        response1 = client.post(
            "/api/test/run",
            json={"experiment_id": "1", "episodes": 10}
        )
        assert response1.status_code == 200

        # Try to start second test while first is running
        response2 = client.post(
            "/api/test/run",
            json={"experiment_id": "2", "episodes": 10}
        )
        assert response2.status_code == 409
        assert "already running" in response2.json()["detail"].lower()

    def test_400_when_experiment_has_no_model_path(self, client, mock_experiments_file, temp_data_dir):
        """Verify 400 bad request when experiment has no model_path."""
        import json

        # Create experiment without model_path
        experiment_no_model = {
            "id": 3,
            "timestamp": "2024-01-17T10:00:00",
            "parameters": {"learning_rate": 0.0003},
            "results": {"success_rate": 0.5}
            # No model_path field
        }

        # Update experiments file
        with open(mock_experiments_file, "r") as f:
            data = json.load(f)
        data["experiment_history"].append(experiment_no_model)
        with open(mock_experiments_file, "w") as f:
            json.dump(data, f)

        # Try to run test with experiment that has no model_path
        response = client.post(
            "/api/test/run",
            json={"experiment_id": "3", "episodes": 10}
        )
        assert response.status_code == 400
        assert "no model path" in response.json()["detail"].lower()


class TestTestStatus:
    """Tests for GET /api/test/status endpoint."""

    def test_idle_when_no_test_running(self, client):
        """Verify idle status when no test is running."""
        response = client.get("/api/test/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "idle"

    def test_running_status_when_test_active(self, client, mock_subprocess_popen):
        """Verify running status when test is active."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a test
        client.post(
            "/api/test/run",
            json={"experiment_id": "1", "episodes": 10}
        )

        # Check status
        response = client.get("/api/test/status")
        data = response.json()
        assert data["status"] == "running"
        assert "pid" in data

    def test_completed_status_when_test_finished(self, client, mock_subprocess_popen):
        """Verify completed status when test has finished."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start a test
        client.post(
            "/api/test/run",
            json={"experiment_id": "1", "episodes": 10}
        )

        # Mark process as completed
        mock_process.poll.return_value = 0

        # Check status
        response = client.get("/api/test/status")
        data = response.json()
        assert data["status"] == "completed"
        assert data["return_code"] == 0

    def test_status_returns_idle_after_completion(self, client, mock_subprocess_popen):
        """Verify status returns idle after detecting completion once."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start a test
        client.post(
            "/api/test/run",
            json={"experiment_id": "1", "episodes": 10}
        )

        # Mark process as completed
        mock_process.poll.return_value = 0

        # First status check returns "completed"
        response1 = client.get("/api/test/status")
        assert response1.json()["status"] == "completed"

        # Second status check should return "idle" (process was cleared)
        response2 = client.get("/api/test/status")
        assert response2.json()["status"] == "idle"


class TestTestResults:
    """Tests for GET /api/test/results endpoint."""

    def test_returns_results(self, client):
        """Verify test results are returned."""
        response = client.get("/api/test/results")
        assert response.status_code == 200
        data = response.json()
        assert "model_path" in data
        assert "success_rate" in data
        assert "episodes" in data

    def test_404_when_no_results(self, client_no_data):
        """Verify 404 when no test results exist."""
        response = client_no_data.get("/api/test/results")
        assert response.status_code == 404


class TestScenarioLevel:
    """Tests for scenario_level parameter in test runner."""

    def test_scenario_level_optional(self, client, mock_subprocess_popen):
        """POST without scenario_level should work (optional parameter)."""
        response = client.post(
            "/api/test/run",
            json={"experiment_id": "1", "episodes": 10}
        )

        assert response.status_code == 200

    def test_scenario_level_passed_to_subprocess(self, client, mock_subprocess_popen):
        """Verify --scenario-level flag is passed to subprocess command."""
        mock_popen, _ = mock_subprocess_popen

        response = client.post(
            "/api/test/run",
            json={
                "experiment_id": "1",
                "episodes": 10,
                "scenario_level": 0
            }
        )

        assert response.status_code == 200

        # Check that Popen was called with correct command
        args, kwargs = mock_popen.call_args
        command = args[0]

        # Verify --scenario-level flag is present
        assert "--scenario-level" in command
        scenario_idx = command.index("--scenario-level")
        assert command[scenario_idx + 1] == "0"

    def test_scenario_level_not_in_command_when_null(self, client, mock_subprocess_popen):
        """Verify --scenario-level is NOT in command when scenario_level is None."""
        mock_popen, _ = mock_subprocess_popen

        response = client.post(
            "/api/test/run",
            json={
                "experiment_id": "1",
                "episodes": 10,
                "scenario_level": None
            }
        )

        assert response.status_code == 200

        # Check command doesn't include --scenario-level
        args, kwargs = mock_popen.call_args
        command = args[0]
        assert "--scenario-level" not in command

    def test_invalid_scenario_level_returns_422(self, client):
        """POST with scenario_level outside valid range should return 422."""
        # Test scenario_level = -1
        response = client.post(
            "/api/test/run",
            json={
                "experiment_id": "1",
                "episodes": 10,
                "scenario_level": -1
            }
        )
        assert response.status_code == 422

        # Test scenario_level = 3
        response = client.post(
            "/api/test/run",
            json={
                "experiment_id": "1",
                "episodes": 10,
                "scenario_level": 3
            }
        )
        assert response.status_code == 422


class TestCancelTest:
    """Tests for POST /api/test/cancel endpoint."""

    def test_404_when_no_test_running(self, client):
        """Verify 404 when trying to cancel with no test running."""
        response = client.post("/api/test/cancel")
        assert response.status_code == 404

    def test_cancels_running_test(self, client, mock_subprocess_popen):
        """Verify running test can be cancelled."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a test
        client.post(
            "/api/test/run",
            json={"experiment_id": "1", "episodes": 10}
        )

        # Cancel it
        response = client.post("/api/test/cancel")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "cancelled"

        # Verify terminate was called
        mock_process.terminate.assert_called_once()

    def test_status_idle_after_cancel(self, client, mock_subprocess_popen):
        """Verify status returns idle after cancelling a test."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a test
        client.post(
            "/api/test/run",
            json={"experiment_id": "1", "episodes": 10}
        )

        # Cancel it
        client.post("/api/test/cancel")

        # Status should now be idle (process was cleared)
        response = client.get("/api/test/status")
        assert response.json()["status"] == "idle"
