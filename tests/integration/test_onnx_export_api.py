"""
Integration Tests for ONNX Export API
=====================================

Tests for the /api/onnx endpoints.
Uses FastAPI TestClient with mocked subprocess calls.
"""

import pytest
from pathlib import Path
from unittest.mock import MagicMock


class TestExportOnnx:
    """Tests for POST /api/onnx/export endpoint."""

    def test_export_succeeds_for_valid_experiment(self, client, mock_subprocess_run, temp_data_dir):
        """Verify ONNX export succeeds for valid experiment."""
        mock_run, mock_result = mock_subprocess_run
        mock_result.returncode = 0
        mock_result.stdout = "SUCCESS: Model exported successfully"

        response = client.post(
            "/api/onnx/export",
            json={"experiment_id": "1"}
        )

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        assert "output_path" in data

    def test_export_returns_404_for_nonexistent_experiment(self, client):
        """Verify 404 when experiment doesn't exist."""
        response = client.post(
            "/api/onnx/export",
            json={"experiment_id": "999"}
        )
        assert response.status_code == 404

    def test_export_returns_400_when_experiment_has_no_model_path(self, client, mock_experiments_file, temp_data_dir):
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

        # Try to export with experiment that has no model_path
        response = client.post(
            "/api/onnx/export",
            json={"experiment_id": "3"}
        )
        assert response.status_code == 400
        assert "no model path" in response.json()["detail"].lower()

    def test_export_handles_script_failure(self, client, mock_subprocess_run):
        """Verify proper handling when export script fails."""
        mock_run, mock_result = mock_subprocess_run
        mock_result.returncode = 1
        mock_result.stdout = ""
        mock_result.stderr = "UnicodeEncodeError: 'charmap' codec error"

        response = client.post(
            "/api/onnx/export",
            json={"experiment_id": "1"}
        )

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "failed"
        assert data["return_code"] == 1

    def test_export_passes_correct_arguments_to_script(self, client, mock_subprocess_run):
        """Verify export script is called with correct arguments."""
        mock_run, mock_result = mock_subprocess_run

        client.post(
            "/api/onnx/export",
            json={"experiment_id": "1"}
        )

        # Check the command includes model path and output path
        call_args = mock_run.call_args
        cmd = call_args[0][0]
        cmd_str = " ".join(cmd)
        assert "export_onnx.py" in cmd_str
        assert "model.zip" in cmd_str
        assert "--output" in cmd_str
        assert "model.onnx" in cmd_str

    def test_export_timeout_handling(self, client):
        """Verify proper handling of export timeout."""
        import subprocess
        from unittest.mock import patch

        def mock_run(*args, **kwargs):
            raise subprocess.TimeoutExpired(cmd=args[0], timeout=120)

        with patch("subprocess.run", side_effect=mock_run):
            response = client.post(
                "/api/onnx/export",
                json={"experiment_id": "1"}
            )

            assert response.status_code == 500
            detail = response.json()["detail"]
            assert "timeout" in detail.lower() or "timed out" in detail.lower()


class TestExportOnnxSync:
    """Tests for POST /api/onnx/export-sync endpoint."""

    def test_export_sync_succeeds(self, client, mock_subprocess_run):
        """Verify synchronous export endpoint works."""
        mock_run, mock_result = mock_subprocess_run
        mock_result.returncode = 0
        mock_result.stdout = "SUCCESS: Model exported"

        response = client.post(
            "/api/onnx/export-sync",
            json={"experiment_id": "1"}
        )

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        assert "output_path" in data
        assert "cmd" in data

    def test_export_sync_returns_command_in_response(self, client, mock_subprocess_run):
        """Verify the command is included in response for debugging."""
        mock_run, mock_result = mock_subprocess_run

        response = client.post(
            "/api/onnx/export-sync",
            json={"experiment_id": "1"}
        )

        data = response.json()
        assert "cmd" in data
        assert isinstance(data["cmd"], str)


class TestDeployOnnx:
    """Tests for POST /api/onnx/deploy endpoint."""

    def test_deploy_uses_selected_experiment(self, client, temp_data_dir, mock_experiments_file):
        """Verify deployment uses the ONNX file from the selected experiment."""
        import main
        import json

        # Read current experiments
        with open(mock_experiments_file, "r") as f:
            exp_data = json.load(f)

        # Create ONNX files next to the model.zip files for existing experiments
        # Experiment 1 has model_path: "models/exp_001/model.zip"
        model_dir_1 = temp_data_dir / "models" / "exp_001"
        onnx_file_1 = model_dir_1 / "model.onnx"
        onnx_file_1.write_text("experiment 1 onnx content")

        # Experiment 2 has model_path: "models/exp_002/model.zip"
        model_dir_2 = temp_data_dir / "models" / "exp_002"
        onnx_file_2 = model_dir_2 / "model.onnx"
        onnx_file_2.write_text("experiment 2 onnx content")

        # Patch PYTHON_DIR to point to temp_data_dir
        original_python_dir = main.PYTHON_DIR
        main.PYTHON_DIR = temp_data_dir

        try:
            # Deploy experiment 1
            response = client.post("/api/onnx/deploy", json={"experiment_id": "1"})

            assert response.status_code == 200
            data = response.json()
            assert data["status"] == "deployed"
            assert "target" in data
            assert "source" in data
            # Should deploy exp_001 (the selected one)
            assert "exp_001" in data["source"]
        finally:
            main.PYTHON_DIR = original_python_dir

    def test_deploy_returns_404_when_experiment_not_found(self, client):
        """Verify 404 when experiment doesn't exist."""
        response = client.post("/api/onnx/deploy", json={"experiment_id": "999"})
        assert response.status_code == 404
        assert "experiment not found" in response.json()["detail"].lower()

    def test_deploy_returns_404_when_no_onnx_file_for_experiment(self, client):
        """Verify 404 when ONNX file doesn't exist for the selected experiment."""
        # Experiment 1 exists but has no ONNX file
        response = client.post("/api/onnx/deploy", json={"experiment_id": "1"})
        assert response.status_code == 404
        assert "no onnx model found" in response.json()["detail"].lower()


class TestOnnxStatus:
    """Tests for GET /api/onnx/status endpoint."""

    def test_status_returns_idle_initially(self, client):
        """Verify status returns idle when no export has been run."""
        # Reset export_result state
        import main
        main.export_result = {"status": "idle", "output": "", "return_code": None, "output_path": None}

        response = client.get("/api/onnx/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "idle"

    def test_status_returns_completed_after_export(self, client, mock_subprocess_run):
        """Verify status returns completed after successful export."""
        mock_run, mock_result = mock_subprocess_run
        mock_result.returncode = 0

        # Run export
        client.post("/api/onnx/export", json={"experiment_id": "1"})

        # Check status
        response = client.get("/api/onnx/status")
        data = response.json()
        assert data["status"] == "completed"
        assert data["return_code"] == 0

    def test_status_includes_output_path(self, client, mock_subprocess_run):
        """Verify status includes output path after export."""
        mock_run, mock_result = mock_subprocess_run

        # Run export
        client.post("/api/onnx/export", json={"experiment_id": "1"})

        # Check status
        response = client.get("/api/onnx/status")
        data = response.json()
        assert "output_path" in data
