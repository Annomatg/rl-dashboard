"""
Unit Tests for Helper Functions
===============================

Tests for the helper functions in the FastAPI backend.
These tests use mocked file system access.
"""

import json
import pytest
from pathlib import Path


class TestSampleData:
    """Tests to verify the sample data fixtures work correctly."""

    def test_sample_experiment_has_required_fields(self, sample_experiment):
        """Verify sample experiment contains all required fields."""
        assert "id" in sample_experiment
        assert "timestamp" in sample_experiment
        assert "parameters" in sample_experiment
        assert "results" in sample_experiment
        assert "model_path" in sample_experiment

    def test_sample_experiment_results_structure(self, sample_experiment):
        """Verify the results structure of sample experiment."""
        results = sample_experiment["results"]
        assert "success_rate" in results
        assert "avg_reward" in results
        assert "std_reward" in results
        assert "avg_length" in results
        assert "n_episodes" in results

    def test_sample_experiments_data_structure(self, sample_experiments_data):
        """Verify the experiments data contains history and best experiment."""
        assert "experiment_history" in sample_experiments_data
        assert "best_experiment" in sample_experiments_data
        assert len(sample_experiments_data["experiment_history"]) == 2

    def test_sample_test_results_structure(self, sample_test_results):
        """Verify the test results structure."""
        assert "model_path" in sample_test_results
        assert "n_episodes" in sample_test_results
        assert "success_rate" in sample_test_results
        assert "episodes" in sample_test_results
        assert len(sample_test_results["episodes"]) > 0


class TestTempDataDir:
    """Tests for the temporary data directory fixture."""

    def test_temp_dir_exists(self, temp_data_dir):
        """Verify temp directory is created."""
        assert temp_data_dir.exists()
        assert temp_data_dir.is_dir()

    def test_temp_dir_has_debug_images_folder(self, temp_data_dir):
        """Verify debug_images subdirectory is created."""
        debug_dir = temp_data_dir / "debug_images"
        assert debug_dir.exists()
        assert debug_dir.is_dir()

    def test_temp_dir_has_models_folders(self, temp_data_dir):
        """Verify models subdirectories are created."""
        models_dir = temp_data_dir / "models"
        assert models_dir.exists()
        assert (models_dir / "exp_001").exists()
        assert (models_dir / "exp_002").exists()


class TestMockFiles:
    """Tests for mock file fixtures."""

    def test_mock_experiments_file_exists(self, mock_experiments_file):
        """Verify mock experiments.json is created."""
        assert mock_experiments_file.exists()

    def test_mock_experiments_file_contents(self, mock_experiments_file):
        """Verify mock experiments.json has correct content."""
        with open(mock_experiments_file) as f:
            data = json.load(f)
        assert "experiment_history" in data
        assert "best_experiment" in data

    def test_mock_test_results_file_exists(self, mock_test_results_file):
        """Verify mock test_results.json is created."""
        assert mock_test_results_file.exists()

    def test_mock_test_results_file_contents(self, mock_test_results_file):
        """Verify mock test_results.json has correct content."""
        with open(mock_test_results_file) as f:
            data = json.load(f)
        assert "model_path" in data
        assert "episodes" in data


class TestCreateDebugImage:
    """Tests for the debug image factory fixture."""

    def test_create_single_image(self, create_debug_image, temp_data_dir):
        """Verify a debug image can be created."""
        image_path = create_debug_image(0)
        assert image_path.exists()
        assert image_path.name == "debug_episode0.png"

    def test_create_multiple_images(self, create_debug_image, temp_data_dir):
        """Verify multiple debug images can be created."""
        paths = [create_debug_image(i) for i in range(3)]
        for i, path in enumerate(paths):
            assert path.exists()
            assert path.name == f"debug_episode{i}.png"

    def test_image_is_valid_png(self, create_debug_image):
        """Verify the created file has PNG signature."""
        image_path = create_debug_image(0)
        with open(image_path, "rb") as f:
            signature = f.read(8)
        # PNG signature bytes
        expected = bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
        assert signature == expected
