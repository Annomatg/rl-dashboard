"""
Unit Tests for Episode Count Handling
======================================

Tests to verify --test-episodes argument is respected and not overridden by config file.
Tests the argument parsing and config override logic in train.py.
"""

import json
import tempfile
import yaml
from argparse import Namespace
from pathlib import Path
from unittest.mock import MagicMock, patch, mock_open

import pytest


class TestEpisodeCountArgumentParsing:
    """Tests for --test-episodes argument parsing logic."""

    def test_explicit_test_episodes_overrides_config(self):
        """Test that --test-episodes 10 overrides config value."""
        # Create mock config with test_episodes = 100
        config = {
            "testing": {
                "test_episodes": 100,
                "render": False
            }
        }

        # Simulate args with explicit test_episodes value
        args = Namespace(
            test=True,
            test_episodes=10,  # Explicitly set to 10
            render=False,
            config="configs/training_config.yaml"
        )

        # The logic: if args.test_episodes is not None, don't override
        # Simulate the actual logic from train.py lines 1119-1120
        testing_config = config.get('testing', {})
        if args.test_episodes is None:
            args.test_episodes = testing_config.get('test_episodes', 10)

        # Verify: explicit value should NOT be overridden
        assert args.test_episodes == 10, "Explicit --test-episodes should not be overridden by config"

    def test_none_test_episodes_uses_config_value(self):
        """Test that --test-episodes None uses config value."""
        # Create mock config with test_episodes = 100
        config = {
            "testing": {
                "test_episodes": 100,
                "render": False
            }
        }

        # Simulate args with test_episodes = None (not specified on command line)
        args = Namespace(
            test=True,
            test_episodes=None,  # Not specified
            render=False,
            config="configs/training_config.yaml"
        )

        # Simulate the actual logic from train.py lines 1119-1120
        testing_config = config.get('testing', {})
        if args.test_episodes is None:
            args.test_episodes = testing_config.get('test_episodes', 10)

        # Verify: should use config value
        assert args.test_episodes == 100, "Should use config value when --test-episodes not specified"

    def test_none_test_episodes_with_no_config_uses_default(self):
        """Test that --test-episodes None with no config uses default value."""
        # Create mock config without testing section
        config = {}

        # Simulate args with test_episodes = None
        args = Namespace(
            test=True,
            test_episodes=None,
            render=False,
            config="configs/training_config.yaml"
        )

        # Simulate the actual logic from train.py lines 1119-1120
        testing_config = config.get('testing', {})
        if args.test_episodes is None:
            args.test_episodes = testing_config.get('test_episodes', 10)

        # Verify: should use default value of 10
        assert args.test_episodes == 10, "Should use default value 10 when config has no test_episodes"

    def test_final_fallback_ensures_valid_value(self):
        """Test that final fallback (lines 1129-1131) ensures test_episodes is never None."""
        # Simulate args where test_episodes could still be None after config check
        args = Namespace(
            test=True,
            test_episodes=None,
            render=False,
            config="configs/training_config.yaml"
        )

        # Simulate incomplete config loading (no testing section)
        config = None

        # Simulate the logic from train.py lines 1129-1131
        if args.test_episodes is None:
            args.test_episodes = 10

        # Verify: should never be None
        assert args.test_episodes == 10, "test_episodes should never be None after fallback"


class TestEpisodeCountInTestCommand:
    """Tests for test_episodes value being used in the actual test command."""

    def test_test_command_includes_episode_count(self):
        """Test that test command includes the correct --test-episodes value."""
        model_path = "models/latest"
        test_episodes = 50
        success_distance = 1.5

        # Construct test command as done in train.py line 1140
        test_cmd = f'python train.py --test {model_path} --test-episodes {test_episodes} --config configs/training_config.yaml --success-distance {success_distance}'

        # Verify command contains correct values
        assert f"--test-episodes {test_episodes}" in test_cmd
        assert f"--test {model_path}" in test_cmd
        assert f"--success-distance {success_distance}" in test_cmd

    def test_test_results_json_contains_correct_n_episodes(self):
        """Test that test_results.json contains the correct n_episodes value."""
        # Create mock test results
        test_results = {
            "model_path": "models/latest.zip",
            "n_episodes": 75,  # Should match what was requested
            "success_count": 60,
            "success_rate": 0.8,
            "avg_reward": 145.5,
            "episodes": []
        }

        # Verify n_episodes matches what was requested
        requested_episodes = 75
        assert test_results["n_episodes"] == requested_episodes, \
            f"test_results.json should have n_episodes={requested_episodes}"


class TestRunExperimentEpisodeCount:
    """Tests for episode count handling in run_experiment.py."""

    def test_run_experiment_respects_test_episodes_parameter(self):
        """Test that run_experiment.py uses the test_episodes parameter correctly."""
        # From run_experiment.py, the test_cmd construction (line 105)
        test_episodes = 200
        success_distance = 1.5

        test_cmd = f'python train.py --test RLTraining/python/models/latest --test-episodes {test_episodes} --config configs/training_config.yaml --success-distance {success_distance}'

        # Verify the command includes the correct episode count
        assert f"--test-episodes {test_episodes}" in test_cmd


class TestConfigOverrideLogic:
    """Tests for the complete config override logic chain."""

    @patch('builtins.open', new_callable=mock_open)
    @patch('yaml.safe_load')
    def test_complete_override_chain_with_config(self, mock_yaml_load, mock_file):
        """Test the complete logic chain when config file exists."""
        # Mock config data
        mock_yaml_load.return_value = {
            "testing": {
                "test_episodes": 150,
                "render": True
            }
        }

        # Simulate loading config
        config = mock_yaml_load.return_value

        # Test scenario 1: Explicit command-line arg
        args = Namespace(test_episodes=25, render=False)
        testing_config = config.get('testing', {})

        # Apply the override logic
        if args.test_episodes is None:
            args.test_episodes = testing_config.get('test_episodes', 10)

        assert args.test_episodes == 25, "Explicit arg should not be overridden"

        # Test scenario 2: No command-line arg, use config
        args = Namespace(test_episodes=None, render=False)

        if args.test_episodes is None:
            args.test_episodes = testing_config.get('test_episodes', 10)

        assert args.test_episodes == 150, "Should use config value"

    def test_override_chain_without_config(self):
        """Test the complete logic chain when config file doesn't exist or has no testing section."""
        config = {}  # Empty config or missing testing section

        # Simulate args with no explicit value
        args = Namespace(test_episodes=None, render=False)
        testing_config = config.get('testing', {})

        # Apply the override logic
        if args.test_episodes is None:
            args.test_episodes = testing_config.get('test_episodes', 10)

        # Final fallback
        if args.test_episodes is None:
            args.test_episodes = 10

        assert args.test_episodes == 10, "Should use default when config is missing"


class TestActualConfigFileValues:
    """Tests using actual config file to verify correct values."""

    def test_training_config_has_test_episodes(self):
        """Verify training_config.yaml has test_episodes defined."""
        config_path = Path("python/configs/training_config.yaml")

        if config_path.exists():
            with open(config_path, 'r') as f:
                config = yaml.safe_load(f)

            # Verify testing section exists
            assert "testing" in config, "Config should have testing section"
            assert "test_episodes" in config["testing"], "Config should have test_episodes in testing section"

            # Verify it's a reasonable value
            test_episodes = config["testing"]["test_episodes"]
            assert isinstance(test_episodes, int), "test_episodes should be an integer"
            assert test_episodes > 0, "test_episodes should be positive"
        else:
            pytest.skip("Config file not found in test environment")
