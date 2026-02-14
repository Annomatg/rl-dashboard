"""
Integration Tests for Refinement Set API with PPO Parameters
=============================================================

Tests the backend API endpoints for refinement sets, particularly
the statistics computation and PPO parameter handling.
"""

import json
from pathlib import Path
from unittest.mock import patch

import pytest


# Sample refinement sets with different states
SAMPLE_REFINEMENT_SET_INCOMPLETE = {
    "set_id": 1,
    "parent_experiment_id": 42,
    "name": "refinement_of_exp_42",
    "created_at": "2024-01-15T10:30:00",
    "reward_params": {"progress_weight": 1.5},
    "training_config": {
        "train_steps": 2000000,
        "test_episodes": 100,
        "seeds": [101, 202, 303, 404, 505, 606, 707, 808]
    },
    "experiment_ids": [100, 101, 102],  # 3 out of 8 completed
    "statistics": {},  # Empty initially
    "status": "running"
}

SAMPLE_REFINEMENT_SET_WITH_PPO = {
    "set_id": 2,
    "parent_experiment_id": 43,
    "name": "refinement_with_ppo",
    "created_at": "2024-01-16T11:00:00",
    "reward_params": {"progress_weight": 1.75},
    "training_config": {
        "train_steps": 3000000,
        "test_episodes": 200,
        "seeds": [101, 202, 303, 404, 505],
        "learning_rate": 0.0001,
        "batch_size": 128,
        "n_epochs": 20,
        "clip_range": 0.3
    },
    "experiment_ids": [200, 201],  # 2 out of 5 completed
    "statistics": {},
    "status": "running"
}

SAMPLE_REFINEMENT_SET_COMPLETE = {
    "set_id": 3,
    "parent_experiment_id": 44,
    "name": "completed_refinement",
    "created_at": "2024-01-17T09:00:00",
    "reward_params": {"progress_weight": 2.0},
    "training_config": {
        "train_steps": 2000000,
        "test_episodes": 100,
        "seeds": [101, 202, 303]
    },
    "experiment_ids": [300, 301, 302],  # All 3 completed
    "statistics": {
        "median_success_rate": 0.95,
        "median_avg_reward": 200.5
    },
    "status": "completed"
}


@pytest.fixture
def mock_experiments_with_refinement_sets(tmp_path):
    """Create mock experiments.json with refinement sets."""
    experiments_file = tmp_path / "experiments.json"
    data = {
        "experiment_history": [],
        "best_experiment": None,
        "refinement_sets": [
            SAMPLE_REFINEMENT_SET_INCOMPLETE,
            SAMPLE_REFINEMENT_SET_WITH_PPO,
            SAMPLE_REFINEMENT_SET_COMPLETE
        ]
    }
    experiments_file.write_text(json.dumps(data))
    return experiments_file


class TestRefinementSetStatisticsComputation:
    """Test that statistics are computed correctly when loading refinement sets."""

    def test_load_refinement_sets_computes_statistics(self, client, mock_experiments_with_refinement_sets):
        """Test that load_refinement_sets computes total_runs and completed_runs."""
        with patch('main.EXPERIMENTS_FILE', Path(mock_experiments_with_refinement_sets)):
            response = client.get("/api/refinement-sets")

        assert response.status_code == 200
        sets = response.json()

        assert len(sets) == 3

        # Check first set (incomplete)
        set_1 = sets[0]
        assert set_1['set_id'] == 1
        assert set_1['statistics']['total_runs'] == 8
        assert set_1['statistics']['completed_runs'] == 3

        # Check second set (with PPO params)
        set_2 = sets[1]
        assert set_2['set_id'] == 2
        assert set_2['statistics']['total_runs'] == 5
        assert set_2['statistics']['completed_runs'] == 2

        # Check third set (complete)
        set_3 = sets[2]
        assert set_3['set_id'] == 3
        assert set_3['statistics']['total_runs'] == 3
        assert set_3['statistics']['completed_runs'] == 3

    def test_load_refinement_sets_preserves_existing_statistics(self, client, mock_experiments_with_refinement_sets):
        """Test that existing statistics fields are preserved."""
        with patch('main.EXPERIMENTS_FILE', Path(mock_experiments_with_refinement_sets)):
            response = client.get("/api/refinement-sets")

        assert response.status_code == 200
        sets = response.json()

        # Complete set should preserve its existing statistics
        set_3 = sets[2]
        assert set_3['statistics']['median_success_rate'] == 0.95
        assert set_3['statistics']['median_avg_reward'] == 200.5
        # But should also have computed statistics
        assert set_3['statistics']['total_runs'] == 3
        assert set_3['statistics']['completed_runs'] == 3

    def test_load_refinement_sets_handles_empty_seeds(self, client, tmp_path):
        """Test that empty seeds list results in 0 total_runs."""
        experiments_file = tmp_path / "experiments.json"
        data = {
            "experiment_history": [],
            "best_experiment": None,
            "refinement_sets": [
                {
                    "set_id": 1,
                    "parent_experiment_id": 42,
                    "training_config": {
                        "train_steps": 2000000,
                        "test_episodes": 100,
                        "seeds": []  # Empty seeds
                    },
                    "experiment_ids": [],
                    "statistics": {}
                }
            ]
        }
        experiments_file.write_text(json.dumps(data))

        with patch('main.EXPERIMENTS_FILE', Path(experiments_file)):
            response = client.get("/api/refinement-sets")

        assert response.status_code == 200
        sets = response.json()

        assert sets[0]['statistics']['total_runs'] == 0
        assert sets[0]['statistics']['completed_runs'] == 0

    def test_load_refinement_sets_handles_missing_fields(self, client, tmp_path):
        """Test that missing fields are handled gracefully."""
        experiments_file = tmp_path / "experiments.json"
        data = {
            "experiment_history": [],
            "best_experiment": None,
            "refinement_sets": [
                {
                    "set_id": 1,
                    "parent_experiment_id": 42,
                    "training_config": {},  # Missing seeds
                    "statistics": {}
                    # Missing experiment_ids
                }
            ]
        }
        experiments_file.write_text(json.dumps(data))

        with patch('main.EXPERIMENTS_FILE', Path(experiments_file)):
            response = client.get("/api/refinement-sets")

        assert response.status_code == 200
        sets = response.json()

        # Should handle missing fields
        assert sets[0]['statistics']['total_runs'] == 0
        assert sets[0]['statistics']['completed_runs'] == 0


class TestRefinementSetPPOParameters:
    """Test that PPO parameters are correctly returned in API responses."""

    def test_get_refinement_sets_returns_ppo_params(self, client, mock_experiments_with_refinement_sets):
        """Test that refinement sets with PPO params include them in response."""
        with patch('main.EXPERIMENTS_FILE', Path(mock_experiments_with_refinement_sets)):
            response = client.get("/api/refinement-sets")

        assert response.status_code == 200
        sets = response.json()

        # Find the set with PPO parameters
        set_with_ppo = next(s for s in sets if s['set_id'] == 2)

        config = set_with_ppo['training_config']
        assert config['learning_rate'] == 0.0001
        assert config['batch_size'] == 128
        assert config['n_epochs'] == 20
        assert config['clip_range'] == 0.3

    def test_get_refinement_sets_without_ppo_params(self, client, mock_experiments_with_refinement_sets):
        """Test that refinement sets without PPO params work correctly."""
        with patch('main.EXPERIMENTS_FILE', Path(mock_experiments_with_refinement_sets)):
            response = client.get("/api/refinement-sets")

        assert response.status_code == 200
        sets = response.json()

        # Find sets without PPO parameters
        set_1 = next(s for s in sets if s['set_id'] == 1)
        set_3 = next(s for s in sets if s['set_id'] == 3)

        # Should not have PPO parameters
        assert 'learning_rate' not in set_1['training_config']
        assert 'learning_rate' not in set_3['training_config']

    def test_get_refinement_set_by_id_with_ppo_params(self, client, mock_experiments_with_refinement_sets):
        """Test getting a specific refinement set with PPO parameters."""
        with patch('main.EXPERIMENTS_FILE', Path(mock_experiments_with_refinement_sets)):
            response = client.get("/api/refinement-sets/2")

        assert response.status_code == 200
        refinement_set = response.json()

        # Verify statistics are computed
        assert refinement_set['statistics']['total_runs'] == 5
        assert refinement_set['statistics']['completed_runs'] == 2

        # Verify PPO parameters are present
        config = refinement_set['training_config']
        assert config['learning_rate'] == 0.0001
        assert config['batch_size'] == 128
        assert config['n_epochs'] == 20
        assert config['clip_range'] == 0.3


class TestBackwardCompatibility:
    """Test backward compatibility with existing refinement sets."""

    def test_old_refinement_sets_without_ppo_params(self, client, tmp_path):
        """Test that old refinement sets without PPO params still work."""
        experiments_file = tmp_path / "experiments.json"
        data = {
            "experiment_history": [],
            "best_experiment": None,
            "refinement_sets": [
                {
                    "set_id": 1,
                    "parent_experiment_id": 10,
                    "training_config": {
                        "train_steps": 1000000,
                        "test_episodes": 50,
                        "seeds": [101, 202]
                        # No PPO parameters
                    },
                    "experiment_ids": [100],
                    "statistics": {}
                }
            ]
        }
        experiments_file.write_text(json.dumps(data))

        with patch('main.EXPERIMENTS_FILE', Path(experiments_file)):
            response = client.get("/api/refinement-sets")

        assert response.status_code == 200
        sets = response.json()

        # Should work without errors
        assert len(sets) == 1
        assert sets[0]['statistics']['total_runs'] == 2
        assert sets[0]['statistics']['completed_runs'] == 1
