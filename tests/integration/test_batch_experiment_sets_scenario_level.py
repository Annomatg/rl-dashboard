"""
Integration tests for Batch Experiment Sets API - scenario_level parameter
"""
import pytest
from unittest.mock import patch, MagicMock


class TestBatchExperimentSetsScenarioLevel:
    """Tests for scenario_level parameter in batch experiment sets"""

    def test_default_scenario_level_is_2(self, client, mock_subprocess_popen):
        """POST without scenario_level should default to 2"""
        response = client.post(
            "/api/experiment-sets/batch",
            json={
                "num_sets": 5,
                "train_steps": 200000,
                "test_episodes": 100,
                "seeds": "101,202,303",
                "name_prefix": "test_set"
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "started"
        assert data["scenario_level"] == 2  # Default value

    def test_custom_scenario_level(self, client, mock_subprocess_popen):
        """POST with scenario_level=0 should be accepted"""
        response = client.post(
            "/api/experiment-sets/batch",
            json={
                "num_sets": 3,
                "train_steps": 200000,
                "test_episodes": 100,
                "seeds": "101,202",
                "name_prefix": "easy_set",
                "scenario_level": 0
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert data["scenario_level"] == 0

    def test_scenario_level_in_subprocess_command(self, client, mock_subprocess_popen):
        """Verify --scenario-level flag is in subprocess command"""
        mock_popen, mock_process = mock_subprocess_popen

        response = client.post(
            "/api/experiment-sets/batch",
            json={
                "num_sets": 2,
                "train_steps": 200000,
                "test_episodes": 100,
                "seeds": "101",
                "name_prefix": "test",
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

    def test_invalid_scenario_level_returns_422(self, client, mock_subprocess_popen):
        """POST with scenario_level outside valid range should return 422"""
        # Test scenario_level = -1
        response = client.post(
            "/api/experiment-sets/batch",
            json={
                "num_sets": 3,
                "train_steps": 200000,
                "test_episodes": 100,
                "seeds": "101",
                "scenario_level": -1
            }
        )
        assert response.status_code == 422

        # Test scenario_level = 3
        response = client.post(
            "/api/experiment-sets/batch",
            json={
                "num_sets": 3,
                "train_steps": 200000,
                "test_episodes": 100,
                "seeds": "101",
                "scenario_level": 3
            }
        )
        assert response.status_code == 422

    def test_scenario_level_with_resume(self, client, mock_subprocess_popen):
        """Resume mode should respect scenario_level from stored config"""
        response = client.post(
            "/api/experiment-sets/batch",
            json={
                "num_sets": 2,
                "train_steps": 200000,
                "test_episodes": 100,
                "seeds": "101,202",
                "name_prefix": "resume_test",
                "scenario_level": 0,
                "resume": True
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert data["scenario_level"] == 0
