"""
Integration tests for Refinement Sets API - scenario_level parameter
"""
import pytest
import json
from unittest.mock import patch, MagicMock


class TestRefinementSetsScenarioLevel:
    """Tests for scenario_level parameter in refinement sets"""

    def test_accepts_scenario_level_override(self, client, mock_subprocess_popen, temp_data_dir):
        """POST with scenario_level should be accepted"""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json with parent experiment
        experiments_file = temp_data_dir / "experiments.json"
        data = {
            "experiment_history": [
                {"id": 42, "results": {"success_rate": 0.75, "avg_reward": 130.0}}
            ],
            "best_experiment": None,
            "refinement_sets": []
        }
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        response = client.post(
            "/api/refinement-sets/batch",
            json={
                "parent_experiment_id": 42,
                "train_steps": 2000000,
                "test_episodes": 100,
                "seeds": "101,202,303",
                "scenario_level": 0
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert data["scenario_level"] == 0

    def test_scenario_level_optional(self, client, mock_subprocess_popen, temp_data_dir):
        """POST without scenario_level should not include it in response"""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json with parent experiment
        experiments_file = temp_data_dir / "experiments.json"
        data = {
            "experiment_history": [
                {"id": 42, "results": {"success_rate": 0.75, "avg_reward": 130.0}}
            ],
            "best_experiment": None,
            "refinement_sets": []
        }
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        response = client.post(
            "/api/refinement-sets/batch",
            json={
                "parent_experiment_id": 42,
                "train_steps": 2000000,
                "test_episodes": 100,
                "seeds": "101,202"
            }
        )

        assert response.status_code == 200
        data = response.json()
        # scenario_level should be None when not provided (inherits from parent)
        assert data["scenario_level"] is None

    def test_scenario_level_in_subprocess_command(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify --scenario-level flag is in subprocess command when provided"""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json with parent experiment
        experiments_file = temp_data_dir / "experiments.json"
        data = {
            "experiment_history": [
                {"id": 42, "results": {"success_rate": 0.75, "avg_reward": 130.0}}
            ],
            "best_experiment": None,
            "refinement_sets": []
        }
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        response = client.post(
            "/api/refinement-sets/batch",
            json={
                "parent_experiment_id": 42,
                "train_steps": 2000000,
                "test_episodes": 100,
                "seeds": "101",
                "scenario_level": 1
            }
        )

        assert response.status_code == 200

        # Check that Popen was called with correct command
        args, kwargs = mock_popen.call_args
        command = args[0]

        # Verify --scenario-level flag is present
        assert "--scenario-level" in command
        scenario_idx = command.index("--scenario-level")
        assert command[scenario_idx + 1] == "1"

    def test_scenario_level_not_in_command_when_omitted(self, client, mock_subprocess_popen, temp_data_dir):
        """Verify --scenario-level flag is NOT in subprocess command when omitted"""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json with parent experiment
        experiments_file = temp_data_dir / "experiments.json"
        data = {
            "experiment_history": [
                {"id": 42, "results": {"success_rate": 0.75, "avg_reward": 130.0}}
            ],
            "best_experiment": None,
            "refinement_sets": []
        }
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        response = client.post(
            "/api/refinement-sets/batch",
            json={
                "parent_experiment_id": 42,
                "train_steps": 2000000,
                "test_episodes": 100,
                "seeds": "101"
            }
        )

        assert response.status_code == 200

        # Check that Popen was called with correct command
        args, kwargs = mock_popen.call_args
        command = args[0]

        # Verify --scenario-level flag is NOT present
        assert "--scenario-level" not in command

    def test_invalid_scenario_level_returns_422(self, client, mock_subprocess_popen, temp_data_dir):
        """POST with invalid scenario_level should return 422"""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json with parent experiment
        experiments_file = temp_data_dir / "experiments.json"
        data = {
            "experiment_history": [
                {"id": 42, "results": {"success_rate": 0.75, "avg_reward": 130.0}}
            ],
            "best_experiment": None,
            "refinement_sets": []
        }
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        response = client.post(
            "/api/refinement-sets/batch",
            json={
                "parent_experiment_id": 42,
                "train_steps": 2000000,
                "test_episodes": 100,
                "seeds": "101",
                "scenario_level": 5  # Invalid: outside [0, 2]
            }
        )

        assert response.status_code == 422

    def test_resume_mode_with_scenario_level(self, client, mock_subprocess_popen, temp_data_dir):
        """Resume mode should accept scenario_level parameter"""
        mock_popen, mock_process = mock_subprocess_popen

        # Create experiments.json with parent experiment and refinement set
        experiments_file = temp_data_dir / "experiments.json"
        data = {
            "experiment_history": [
                {"id": 42, "results": {"success_rate": 0.75, "avg_reward": 130.0}}
            ],
            "best_experiment": None,
            "refinement_sets": [
                {
                    "set_id": 1,
                    "parent_experiment_id": 42,
                    "training_config": {"train_steps": 2000000, "test_episodes": 100, "seeds": [101, 202]},
                    "experiment_ids": [],
                    "statistics": {}
                }
            ]
        }
        with open(experiments_file, "w") as f:
            json.dump(data, f)

        response = client.post(
            "/api/refinement-sets/batch",
            json={
                "resume_set_id": 1,
                "train_steps": 2000000,
                "test_episodes": 100,
                "seeds": "101,202",
                "scenario_level": 0
            }
        )

        # Should succeed - API accepts the parameter
        assert response.status_code == 200
        data = response.json()
        assert data["scenario_level"] == 0
