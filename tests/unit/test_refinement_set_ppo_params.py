"""
Unit Tests for Refinement Set PPO Parameter Persistence
========================================================

Tests the functionality added to store and retrieve PPO parameters
in refinement sets, including statistics computation.
"""

import sys
from pathlib import Path

import pytest

# Add python directory to path for imports
TESTS_DIR = Path(__file__).parent.parent
RLTRAINING_DIR = TESTS_DIR.parent
PYTHON_DIR = RLTRAINING_DIR / "python"
sys.path.insert(0, str(PYTHON_DIR))

from reward_optimizer import RefinementSetManager, ExperimentTracker


@pytest.fixture
def temp_experiments_file(tmp_path):
    """Create a temporary experiments.json file."""
    import json
    experiments_file = tmp_path / "experiments.json"
    data = {
        "experiment_history": [
            {
                "id": 1,
                "timestamp": "2024-01-15T10:30:00",
                "parameters": {"learning_rate": 0.0003},
                "results": {"success_rate": 0.85, "avg_reward": 150.5},
                "model_path": "models/exp_001/model.zip"
            }
        ],
        "best_experiment": None,
        "refinement_sets": []
    }
    experiments_file.write_text(json.dumps(data))
    return experiments_file


@pytest.fixture
def tracker(temp_experiments_file):
    """Create an ExperimentTracker with temporary file."""
    return ExperimentTracker(str(temp_experiments_file))


@pytest.fixture
def refinement_manager(tracker):
    """Create a RefinementSetManager."""
    return RefinementSetManager(tracker)


class TestRefinementSetPPOParameters:
    """Test PPO parameter storage and retrieval in refinement sets."""

    def test_create_refinement_set_without_ppo_params(self, refinement_manager):
        """Test creating refinement set without PPO parameters (backward compatibility)."""
        set_id = refinement_manager.create_refinement_set(
            parent_id=1,
            reward_params={"progress_weight": 1.5},
            train_steps=2000000,
            test_episodes=100,
            seeds=[101, 202, 303]
        )

        refinement_set = refinement_manager.get_refinement_set(set_id)

        assert refinement_set is not None
        assert refinement_set['set_id'] == set_id
        assert refinement_set['parent_experiment_id'] == 1
        assert refinement_set['training_config']['train_steps'] == 2000000
        assert refinement_set['training_config']['test_episodes'] == 100
        assert refinement_set['training_config']['seeds'] == [101, 202, 303]

        # PPO parameters should not be present
        assert 'learning_rate' not in refinement_set['training_config']
        assert 'batch_size' not in refinement_set['training_config']
        assert 'n_epochs' not in refinement_set['training_config']
        assert 'clip_range' not in refinement_set['training_config']

    def test_create_refinement_set_with_all_ppo_params(self, refinement_manager):
        """Test creating refinement set with all PPO parameters."""
        set_id = refinement_manager.create_refinement_set(
            parent_id=1,
            reward_params={"progress_weight": 1.5},
            train_steps=2000000,
            test_episodes=100,
            seeds=[101, 202, 303],
            learning_rate=0.0001,
            batch_size=128,
            n_epochs=20,
            clip_range=0.3
        )

        refinement_set = refinement_manager.get_refinement_set(set_id)

        assert refinement_set is not None
        config = refinement_set['training_config']

        # All PPO parameters should be stored
        assert config['learning_rate'] == 0.0001
        assert config['batch_size'] == 128
        assert config['n_epochs'] == 20
        assert config['clip_range'] == 0.3

    def test_create_refinement_set_with_partial_ppo_params(self, refinement_manager):
        """Test creating refinement set with only some PPO parameters."""
        set_id = refinement_manager.create_refinement_set(
            parent_id=1,
            reward_params={"progress_weight": 1.5},
            train_steps=2000000,
            test_episodes=100,
            seeds=[101, 202, 303],
            learning_rate=0.0001,
            batch_size=128
            # n_epochs and clip_range not provided
        )

        refinement_set = refinement_manager.get_refinement_set(set_id)
        config = refinement_set['training_config']

        # Only provided PPO parameters should be stored
        assert config['learning_rate'] == 0.0001
        assert config['batch_size'] == 128
        assert 'n_epochs' not in config
        assert 'clip_range' not in config

    def test_create_refinement_set_with_none_ppo_params(self, refinement_manager):
        """Test that None values are not stored."""
        set_id = refinement_manager.create_refinement_set(
            parent_id=1,
            reward_params={"progress_weight": 1.5},
            train_steps=2000000,
            test_episodes=100,
            seeds=[101, 202, 303],
            learning_rate=None,
            batch_size=None,
            n_epochs=None,
            clip_range=None
        )

        refinement_set = refinement_manager.get_refinement_set(set_id)
        config = refinement_set['training_config']

        # None values should not be stored
        assert 'learning_rate' not in config
        assert 'batch_size' not in config
        assert 'n_epochs' not in config
        assert 'clip_range' not in config

    def test_refinement_set_structure(self, refinement_manager):
        """Test that refinement set has correct structure."""
        set_id = refinement_manager.create_refinement_set(
            parent_id=1,
            reward_params={"progress_weight": 1.5},
            train_steps=2000000,
            test_episodes=100,
            seeds=[101, 202, 303],
            name="test_set",
            learning_rate=0.0001
        )

        refinement_set = refinement_manager.get_refinement_set(set_id)

        # Verify complete structure
        assert 'set_id' in refinement_set
        assert 'parent_experiment_id' in refinement_set
        assert 'name' in refinement_set
        assert 'created_at' in refinement_set
        assert 'reward_params' in refinement_set
        assert 'training_config' in refinement_set
        assert 'experiment_ids' in refinement_set
        assert 'statistics' in refinement_set
        assert 'status' in refinement_set

        # Verify training_config structure
        config = refinement_set['training_config']
        assert 'train_steps' in config
        assert 'test_episodes' in config
        assert 'seeds' in config
        assert 'learning_rate' in config

    def test_multiple_refinement_sets_with_different_ppo_params(self, refinement_manager):
        """Test creating multiple refinement sets with different PPO parameters."""
        # Create first set with low learning rate
        set_id_1 = refinement_manager.create_refinement_set(
            parent_id=1,
            reward_params={"progress_weight": 1.5},
            train_steps=2000000,
            test_episodes=100,
            seeds=[101, 202],
            learning_rate=0.00001
        )

        # Create second set with high learning rate
        set_id_2 = refinement_manager.create_refinement_set(
            parent_id=1,
            reward_params={"progress_weight": 1.5},
            train_steps=2000000,
            test_episodes=100,
            seeds=[303, 404],
            learning_rate=0.001
        )

        # Verify both sets have different parameters
        set_1 = refinement_manager.get_refinement_set(set_id_1)
        set_2 = refinement_manager.get_refinement_set(set_id_2)

        assert set_1['training_config']['learning_rate'] == 0.00001
        assert set_2['training_config']['learning_rate'] == 0.001
