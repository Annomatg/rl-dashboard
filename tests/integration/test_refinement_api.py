"""
Integration Tests for Refinement API
=====================================

Tests for the /api/training/refine endpoints.
Uses FastAPI TestClient with mocked subprocess calls.
"""

import pytest
from unittest.mock import patch, MagicMock


class TestStartRefinement:
    """Tests for POST /api/training/refine endpoint."""

    def test_starts_refinement_successfully(self, client, mock_subprocess_popen):
        """Verify refinement can be started successfully."""
        mock_popen, mock_process = mock_subprocess_popen

        response = client.post(
            "/api/training/refine",
            json={
                "experiment_id": "1",
                "train_steps": 20000,
                "test_episodes": 200
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "started"
        assert "pid" in data
        assert data["experiment_id"] == "1"
        assert data["train_steps"] == 20000
        assert data["test_episodes"] == 200

    def test_uses_specified_experiment(self, client, mock_subprocess_popen):
        """Verify refinement uses the specified experiment."""
        mock_popen, _ = mock_subprocess_popen

        response = client.post(
            "/api/training/refine",
            json={"experiment_id": "2"}
        )

        assert response.status_code == 200
        data = response.json()
        # Should use experiment 2
        assert data["experiment_id"] == "2"

    def test_returns_404_for_nonexistent_experiment(self, client):
        """Verify 404 when experiment doesn't exist."""
        response = client.post(
            "/api/training/refine",
            json={"experiment_id": "999"}
        )
        assert response.status_code == 404

    def test_default_train_steps_is_20000(self, client, mock_subprocess_popen):
        """Verify default train steps is 20000."""
        response = client.post(
            "/api/training/refine",
            json={"experiment_id": "1"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["train_steps"] == 20000

    def test_default_test_episodes_is_200(self, client, mock_subprocess_popen):
        """Verify default test episodes is 200."""
        response = client.post(
            "/api/training/refine",
            json={"experiment_id": "1"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["test_episodes"] == 200

    def test_custom_parameters_passed_to_subprocess(self, client, mock_subprocess_popen):
        """Verify custom train steps and test episodes are passed to subprocess command."""
        mock_popen, _ = mock_subprocess_popen

        client.post(
            "/api/training/refine",
            json={
                "experiment_id": "1",
                "train_steps": 50000,
                "test_episodes": 100
            }
        )

        # Check the command includes custom parameters
        call_args = mock_popen.call_args
        cmd = call_args[0][0]
        assert "--refine" in cmd
        refine_index = cmd.index("--refine")
        assert cmd[refine_index + 1] == "1"
        assert "--train-steps" in cmd
        train_steps_index = cmd.index("--train-steps")
        assert cmd[train_steps_index + 1] == "50000"
        assert "--test-episodes" in cmd
        test_episodes_index = cmd.index("--test-episodes")
        assert cmd[test_episodes_index + 1] == "100"

    def test_409_when_refinement_already_running(self, client, mock_subprocess_popen):
        """Verify 409 conflict when trying to start refinement while another is running."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start first refinement
        response1 = client.post(
            "/api/training/refine",
            json={"experiment_id": "1"}
        )
        assert response1.status_code == 200

        # Try to start second refinement while first is running
        response2 = client.post(
            "/api/training/refine",
            json={"experiment_id": "2"}
        )
        assert response2.status_code == 409
        assert "already running" in response2.json()["detail"].lower()


class TestRefinementStatus:
    """Tests for GET /api/training/refine/status endpoint."""

    def test_idle_when_no_refinement_running(self, client):
        """Verify idle status when no refinement is running."""
        response = client.get("/api/training/refine/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "idle"

    def test_running_status_when_refinement_active(self, client, mock_subprocess_popen):
        """Verify running status when refinement is active."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a refinement
        client.post(
            "/api/training/refine",
            json={"experiment_id": "1"}
        )

        # Check status
        response = client.get("/api/training/refine/status")
        data = response.json()
        assert data["status"] == "running"
        assert "pid" in data

    def test_completed_status_when_refinement_finished(self, client, mock_subprocess_popen):
        """Verify completed status when refinement has finished."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start a refinement
        client.post(
            "/api/training/refine",
            json={"experiment_id": "1"}
        )

        # Mark process as completed
        mock_process.poll.return_value = 0

        # Check status
        response = client.get("/api/training/refine/status")
        data = response.json()
        assert data["status"] == "completed"
        assert data["return_code"] == 0

    def test_status_returns_idle_after_completion(self, client, mock_subprocess_popen):
        """Verify status returns idle after detecting completion once."""
        mock_popen, mock_process = mock_subprocess_popen

        # Start a refinement
        client.post(
            "/api/training/refine",
            json={"experiment_id": "1"}
        )

        # Mark process as completed
        mock_process.poll.return_value = 0

        # First status check returns "completed"
        response1 = client.get("/api/training/refine/status")
        assert response1.json()["status"] == "completed"

        # Second status check should return "idle" (process was cleared)
        response2 = client.get("/api/training/refine/status")
        assert response2.json()["status"] == "idle"


class TestCancelRefinement:
    """Tests for POST /api/training/refine/cancel endpoint."""

    def test_404_when_no_refinement_running(self, client):
        """Verify 404 when trying to cancel with no refinement running."""
        response = client.post("/api/training/refine/cancel")
        assert response.status_code == 404

    def test_cancels_running_refinement(self, client, mock_subprocess_popen):
        """Verify running refinement can be cancelled."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a refinement
        client.post(
            "/api/training/refine",
            json={"experiment_id": "1"}
        )

        # Cancel it
        response = client.post("/api/training/refine/cancel")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "cancelled"

        # Verify terminate was called
        mock_process.terminate.assert_called_once()

    def test_status_idle_after_cancel(self, client, mock_subprocess_popen):
        """Verify status returns idle after cancelling a refinement."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = None  # Process is running

        # Start a refinement
        client.post(
            "/api/training/refine",
            json={"experiment_id": "1"}
        )

        # Cancel it
        client.post("/api/training/refine/cancel")

        # Status should now be idle (process was cleared)
        response = client.get("/api/training/refine/status")
        assert response.json()["status"] == "idle"
