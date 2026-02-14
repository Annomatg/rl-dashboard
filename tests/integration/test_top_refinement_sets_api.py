"""
Integration Tests for Top Refinement Sets API
==============================================

Tests for the /api/top-refinement-sets endpoints.
Uses FastAPI TestClient with mocked subprocess calls.
"""

import json
import pytest
from pathlib import Path


# ================== Sample Data ==================

SAMPLE_EXPERIMENTS = [
    {"id": 1, "results": {"success_rate": 0.75, "avg_reward": 130.0, "score": 0.70}},
    {"id": 2, "results": {"success_rate": 0.82, "avg_reward": 145.0, "score": 0.76}},
    {"id": 3, "results": {"success_rate": 0.90, "avg_reward": 160.0, "score": 0.82}},
]

SAMPLE_EXPERIMENT_SET = {
    "set_id": 1,
    "median_success_rate": 0.85,
    "median_avg_reward": 150.0,
    "score": 0.78
}

SAMPLE_REFINEMENT_SET = {
    "set_id": 1,
    "parent_experiment_id": 42,
    "median_success_rate": 0.88,
    "median_avg_reward": 155.0,
    "score": 0.80
}


# ================== Test Classes ==================

class TestStartTopRefinementSets:
    """Tests for POST /api/top-refinement-sets/start endpoint."""

    def test_starts_with_experiments_source_successfully(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify top refinement sets can be started with experiments source."""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {
            "experiment_history": SAMPLE_EXPERIMENTS,
            "best_experiment": None
        }
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        request_data = {
            "top_n": 2,
            "train_steps": 2000000,
            "test_episodes": 100,
            "source": "experiments",
            "sort_by": "score",
            "seeds": "101,202,303,404"
        }

        response = client.post("/api/top-refinement-sets/start", json=request_data)

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "started"
        assert "pid" in data
        assert data["top_n"] == 2
        assert data["source"] == "experiments"
        assert data["seeds_count"] == 4
        assert data["train_steps"] == 2000000
        assert data["test_episodes"] == 100

        # Verify subprocess was called with correct arguments
        mock_popen.assert_called_once()
        call_args = mock_popen.call_args[0][0]
        assert "run_top_refinement_sets.py" in str(call_args[2])
        assert "--yes" in call_args
        assert "--top" in call_args
        assert "--train-steps" in call_args
        assert "--source" in call_args
        assert call_args[call_args.index("--source") + 1] == "experiments"
        assert "--sort-by" in call_args
        assert call_args[call_args.index("--sort-by") + 1] == "score"

    def test_starts_with_experiment_sets_source(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify top refinement sets can be started with experiment-sets source."""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {
            "experiment_history": [],
            "best_experiment": None,
            "experiment_sets": [SAMPLE_EXPERIMENT_SET]
        }
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        request_data = {
            "top_n": 1,
            "train_steps": 3000000,
            "test_episodes": 50,
            "source": "experiment-sets",
            "sort_by": "score",
            "seeds": "101,202"
        }

        response = client.post("/api/top-refinement-sets/start", json=request_data)

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "started"
        assert data["source"] == "experiment-sets"

        # Verify correct CLI arguments
        call_args = mock_popen.call_args[0][0]
        assert "--source" in call_args
        assert call_args[call_args.index("--source") + 1] == "experiment-sets"

    def test_starts_with_refinement_sets_source(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify top refinement sets can be started with refinement-sets source."""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {
            "experiment_history": [],
            "best_experiment": None,
            "refinement_sets": [SAMPLE_REFINEMENT_SET]
        }
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        request_data = {
            "top_n": 1,
            "train_steps": 1000000,
            "source": "refinement-sets",
            "sort_by": "score",
            "seeds": "101"
        }

        response = client.post("/api/top-refinement-sets/start", json=request_data)

        assert response.status_code == 200
        data = response.json()
        assert data["source"] == "refinement-sets"

    def test_returns_409_when_already_running(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify 409 when top refinement sets are already running."""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {
            "experiment_history": SAMPLE_EXPERIMENTS,
            "best_experiment": None
        }
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        request_data = {
            "top_n": 1,
            "train_steps": 1000000,
            "source": "experiments",
            "seeds": "101"
        }

        # Start first request
        response1 = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response1.status_code == 200

        # Try to start second request (should fail)
        response2 = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response2.status_code == 409
        assert "already running" in response2.json()["detail"].lower()

    def test_validates_top_n_range(self, client, temp_data_dir):
        """Verify top_n validation (must be 1-50)."""
        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        # Test too low
        request_data = {"top_n": 0, "train_steps": 1000000, "source": "experiments"}
        response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response.status_code == 422

        # Test too high
        request_data = {"top_n": 51, "train_steps": 1000000, "source": "experiments"}
        response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response.status_code == 422

    def test_validates_source_enum(self, client, temp_data_dir):
        """Verify source validation (must be experiments, experiment-sets, or refinement-sets)."""
        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        request_data = {"top_n": 5, "train_steps": 1000000, "source": "invalid_source"}
        response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response.status_code == 422

    def test_validates_sort_by_enum(self, client, temp_data_dir):
        """Verify sort_by validation (must be score, success, or reward)."""
        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        request_data = {
            "top_n": 5,
            "train_steps": 1000000,
            "source": "experiments",
            "sort_by": "invalid_sort"
        }
        response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response.status_code == 422

    def test_validates_train_steps_range(self, client, temp_data_dir):
        """Verify train_steps validation (10000 to 10000000)."""
        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        # Test too low
        request_data = {"top_n": 5, "train_steps": 5000, "source": "experiments"}
        response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response.status_code == 422

        # Test too high
        request_data = {"top_n": 5, "train_steps": 20000000, "source": "experiments"}
        response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response.status_code == 422

    def test_includes_ppo_parameters_in_command(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify PPO parameters are passed to the command."""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        request_data = {
            "top_n": 2,
            "train_steps": 1000000,
            "source": "experiments",
            "learning_rate": 0.0001,
            "batch_size": 128,
            "n_epochs": 15,
            "clip_range": 0.3
        }

        response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response.status_code == 200

        # Verify PPO flags in command (using shortened flag names)
        call_args = mock_popen.call_args[0][0]
        assert "--lr" in call_args
        assert "--batch-size" in call_args
        assert "--n-epochs" in call_args
        assert "--clip-range" in call_args

    def test_includes_scenario_level_in_command(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify scenario_level parameter is passed to the command."""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        request_data = {
            "top_n": 2,
            "train_steps": 1000000,
            "source": "experiments",
            "scenario_level": 1
        }

        response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response.status_code == 200

        # Verify scenario_level flag in command
        call_args = mock_popen.call_args[0][0]
        assert "--scenario-level" in call_args
        assert "1" in call_args

    def test_includes_resume_flag_when_requested(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify --resume flag is included when resume=True."""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        request_data = {
            "top_n": 2,
            "train_steps": 1000000,
            "source": "experiments",
            "resume": True
        }

        response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response.status_code == 200

        # Verify --resume flag in command
        call_args = mock_popen.call_args[0][0]
        assert "--resume" in call_args

    def test_always_includes_yes_flag(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify --yes flag is always included for non-interactive execution."""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        request_data = {
            "top_n": 1,
            "train_steps": 1000000,
            "source": "experiments"
        }

        response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert response.status_code == 200

        # Verify --yes flag in command
        call_args = mock_popen.call_args[0][0]
        assert "--yes" in call_args


class TestTopRefinementSetsStatus:
    """Tests for GET /api/top-refinement-sets/status endpoint."""

    def test_returns_idle_when_not_running(self, client):
        """Verify status is 'idle' when no process is running."""
        response = client.get("/api/top-refinement-sets/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "idle"

    def test_returns_running_with_progress(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify status returns 'running' with progress when active."""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        # Start top refinement sets
        request_data = {
            "top_n": 2,
            "train_steps": 1000000,
            "source": "experiments",
            "seeds": "101,202"
        }
        start_response = client.post("/api/top-refinement-sets/start", json=request_data)
        assert start_response.status_code == 200

        # Check status
        status_response = client.get("/api/top-refinement-sets/status")
        assert status_response.status_code == 200
        data = status_response.json()
        assert data["status"] == "running"
        assert "pid" in data

    def test_returns_completed_when_process_finishes_successfully(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify status returns 'completed' when process exits with code 0."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = 0  # Process completed successfully

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        # Start and immediately check status
        request_data = {"top_n": 1, "train_steps": 1000000, "source": "experiments"}
        client.post("/api/top-refinement-sets/start", json=request_data)

        status_response = client.get("/api/top-refinement-sets/status")
        assert status_response.status_code == 200
        data = status_response.json()
        assert data["status"] == "completed"
        assert data["return_code"] == 0

    def test_returns_failed_when_process_exits_with_error(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify status returns 'failed' when process exits with non-zero code."""
        mock_popen, mock_process = mock_subprocess_popen
        mock_process.poll.return_value = 1  # Process failed

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        # Start and immediately check status
        request_data = {"top_n": 1, "train_steps": 1000000, "source": "experiments"}
        client.post("/api/top-refinement-sets/start", json=request_data)

        status_response = client.get("/api/top-refinement-sets/status")
        assert status_response.status_code == 200
        data = status_response.json()
        assert data["status"] == "failed"
        assert data["return_code"] == 1


class TestCancelTopRefinementSets:
    """Tests for POST /api/top-refinement-sets/cancel endpoint."""

    def test_returns_404_when_not_running(self, client):
        """Verify 404 when trying to cancel when nothing is running."""
        response = client.post("/api/top-refinement-sets/cancel")
        assert response.status_code == 404
        assert "running" in response.json()["detail"].lower()

    def test_cancels_running_process_successfully(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify running process can be cancelled."""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json
        experiments_file = temp_data_dir / "experiments.json"
        data = {"experiment_history": SAMPLE_EXPERIMENTS, "best_experiment": None}
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        # Start top refinement sets
        request_data = {"top_n": 1, "train_steps": 1000000, "source": "experiments"}
        client.post("/api/top-refinement-sets/start", json=request_data)

        # Cancel
        cancel_response = client.post("/api/top-refinement-sets/cancel")
        assert cancel_response.status_code == 200
        data = cancel_response.json()
        assert data["status"] == "cancelled"

        # Verify terminate was called
        mock_process.terminate.assert_called_once()


class TestTopRefinementSetsLogs:
    """Tests for GET /api/top-refinement-sets/logs endpoint."""

    def test_returns_log_content(self, client, temp_data_dir):
        """Verify log file content is returned."""
        # Create log file
        log_file = temp_data_dir / "top_refinement_sets_output.log"
        log_content = "Top refinement sets running...\nProgress: 50%\n"
        with open(log_file, "w") as f:
            f.write(log_content)

        response = client.get("/api/top-refinement-sets/logs")
        assert response.status_code == 200
        data = response.json()
        assert "logs" in data
        assert log_content in data["logs"]

    def test_returns_empty_logs_when_file_missing(self, client, temp_data_dir):
        """Verify empty logs returned when log file doesn't exist yet (better UX)."""
        response = client.get("/api/top-refinement-sets/logs")
        assert response.status_code == 200
        data = response.json()
        assert data["logs"] == ""
        assert data["metadata"]["total_lines"] == 0
        assert data["metadata"]["showing_lines"] == 0
        assert data["metadata"]["truncated"] is False
