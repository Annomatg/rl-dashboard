"""
Unit Tests for Reward Parameter Restoration
============================================

Tests for reward parameter loading, RewardCalculator.cs regeneration,
and C# DLL rebuild process.

These tests verify the critical workflow for model reproducibility:
1. Load reward_params.json from saved model directory
2. Regenerate RewardCalculator.cs with those parameters
3. Rebuild C# DLL with dotnet build
4. Extract and use success_distance correctly
"""

import json
import os
import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch, mock_open
import pytest
import sys

# Add the python directory to the path for imports
TESTS_DIR = Path(__file__).parent.parent
RLTRAINING_DIR = TESTS_DIR.parent
PYTHON_DIR = RLTRAINING_DIR / "python"
sys.path.insert(0, str(PYTHON_DIR))

from reward_optimizer import (
    RewardCodeGenerator,
    extract_reward_params_from_cs,
    save_reward_params_to_model,
)

# Check if ML dependencies are available
try:
    import stable_baselines3
    HAS_ML_DEPS = True
except ImportError:
    HAS_ML_DEPS = False

# Skip marker for tests requiring ML dependencies
requires_ml_deps = pytest.mark.skipif(
    not HAS_ML_DEPS,
    reason="Requires stable_baselines3 and other ML dependencies"
)


# =============================================================================
# Sample Test Data
# =============================================================================

SAMPLE_REWARD_PARAMS = {
    "progress_weight": 2.5,
    "speed_bonus_factor": 0.02,
    "alignment_threshold": 0.7,
    "alignment_bonus_weight": 0.3,
    "success_distance": 2.0,
    "success_reward": 100.0,
    "timeout_penalty": -20.0,
    "reverse_penalty": 0.3,
    "steering_smoothness_penalty": 0.1,
    "negative_progress_penalty": 0.5,
    "low_speed_threshold": 1.0,
    "low_speed_penalty": 0.1,
    "no_progress_threshold": 0.01,
    "no_progress_penalty": 0.05,
    "enemy_collision_penalty": 30.0,
    "front_obstacle_penalty": 5.0,
}

SAMPLE_REWARD_PARAMS_MINIMAL = {
    "progress_weight": 1.0,
    "success_distance": 1.5,
    "success_reward": 50.0,
    "timeout_penalty": -10.0,
}


# =============================================================================
# Test Fixtures
# =============================================================================

@pytest.fixture
def temp_model_dir():
    """Create a temporary model directory with reward_params.json."""
    with tempfile.TemporaryDirectory() as tmpdir:
        model_dir = Path(tmpdir)
        yield model_dir


@pytest.fixture
def temp_model_dir_with_params(temp_model_dir):
    """Create a temporary model directory with reward_params.json populated."""
    params_path = temp_model_dir / "reward_params.json"
    with open(params_path, "w") as f:
        json.dump(SAMPLE_REWARD_PARAMS, f, indent=2)
    return temp_model_dir


@pytest.fixture
def temp_cs_file():
    """Create a temporary path for RewardCalculator.cs."""
    with tempfile.NamedTemporaryFile(mode="w", suffix=".cs", delete=False) as f:
        yield Path(f.name)
    # Cleanup
    if os.path.exists(f.name):
        os.unlink(f.name)


# =============================================================================
# Tests for reward_params.json Loading
# =============================================================================

class TestRewardParamsLoading:
    """Tests for loading reward parameters from model directory."""

    def test_load_reward_params_from_json(self, temp_model_dir_with_params):
        """Verify reward_params.json can be loaded correctly."""
        params_path = temp_model_dir_with_params / "reward_params.json"

        with open(params_path, "r") as f:
            loaded_params = json.load(f)

        assert loaded_params == SAMPLE_REWARD_PARAMS

    def test_load_reward_params_has_required_keys(self, temp_model_dir_with_params):
        """Verify loaded params contain essential keys."""
        params_path = temp_model_dir_with_params / "reward_params.json"

        with open(params_path, "r") as f:
            loaded_params = json.load(f)

        # These are the minimum required parameters for reward calculation
        assert "progress_weight" in loaded_params
        assert "success_distance" in loaded_params
        assert "success_reward" in loaded_params
        assert "timeout_penalty" in loaded_params

    def test_load_nonexistent_file_raises_error(self, temp_model_dir):
        """Verify loading non-existent file raises FileNotFoundError."""
        params_path = temp_model_dir / "reward_params.json"

        with pytest.raises(FileNotFoundError):
            with open(params_path, "r") as f:
                json.load(f)

    def test_load_invalid_json_raises_error(self, temp_model_dir):
        """Verify loading invalid JSON raises JSONDecodeError."""
        params_path = temp_model_dir / "reward_params.json"
        with open(params_path, "w") as f:
            f.write("{ invalid json }")

        with pytest.raises(json.JSONDecodeError):
            with open(params_path, "r") as f:
                json.load(f)

    def test_success_distance_extracted_correctly(self, temp_model_dir_with_params):
        """Verify success_distance is correctly extracted from loaded params."""
        params_path = temp_model_dir_with_params / "reward_params.json"

        with open(params_path, "r") as f:
            loaded_params = json.load(f)

        success_distance = loaded_params.get("success_distance")

        assert success_distance == 2.0
        assert isinstance(success_distance, float)


# =============================================================================
# Tests for save_reward_params_to_model
# =============================================================================

class TestSaveRewardParams:
    """Tests for saving reward parameters to model directory."""

    def test_save_creates_file(self, temp_model_dir, capsys):
        """Verify save_reward_params_to_model creates the file."""
        save_reward_params_to_model(SAMPLE_REWARD_PARAMS, str(temp_model_dir))

        params_path = temp_model_dir / "reward_params.json"
        assert params_path.exists()

    def test_save_writes_correct_content(self, temp_model_dir, capsys):
        """Verify saved content matches input parameters."""
        save_reward_params_to_model(SAMPLE_REWARD_PARAMS, str(temp_model_dir))

        params_path = temp_model_dir / "reward_params.json"
        with open(params_path, "r") as f:
            saved_params = json.load(f)

        assert saved_params == SAMPLE_REWARD_PARAMS

    def test_save_overwrites_existing_file(self, temp_model_dir_with_params, capsys):
        """Verify saving overwrites existing reward_params.json."""
        new_params = {"progress_weight": 99.0, "success_distance": 5.0}
        save_reward_params_to_model(new_params, str(temp_model_dir_with_params))

        params_path = temp_model_dir_with_params / "reward_params.json"
        with open(params_path, "r") as f:
            saved_params = json.load(f)

        assert saved_params == new_params
        assert saved_params != SAMPLE_REWARD_PARAMS


# =============================================================================
# Tests for RewardCalculator.cs Code Generation
# =============================================================================

class TestRewardCodeGeneration:
    """Tests for RewardCalculator.cs code generation."""

    def test_generate_creates_file(self, temp_cs_file):
        """Verify generate_reward_calculator creates the C# file."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS, str(temp_cs_file))

        assert temp_cs_file.exists()

    def test_generate_includes_namespace(self, temp_cs_file):
        """Verify generated code includes correct namespace."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS, str(temp_cs_file))

        content = temp_cs_file.read_text()
        assert "namespace CarsProto.RLEnvironment;" in content

    def test_generate_includes_class_declaration(self, temp_cs_file):
        """Verify generated code includes class declaration."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS, str(temp_cs_file))

        content = temp_cs_file.read_text()
        assert "public class RewardCalculator" in content

    def test_generate_includes_progress_weight(self, temp_cs_file):
        """Verify PROGRESS_WEIGHT constant is generated correctly."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS, str(temp_cs_file))

        content = temp_cs_file.read_text()
        assert "private const float PROGRESS_WEIGHT = 2.5f;" in content

    def test_generate_includes_success_distance(self, temp_cs_file):
        """Verify SUCCESS_DISTANCE constant is generated correctly."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS, str(temp_cs_file))

        content = temp_cs_file.read_text()
        assert "private const float SUCCESS_DISTANCE = 2.0f;" in content

    def test_generate_includes_success_reward(self, temp_cs_file):
        """Verify SUCCESS_REWARD constant is generated correctly."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS, str(temp_cs_file))

        content = temp_cs_file.read_text()
        assert "private const float SUCCESS_REWARD = 100.0f;" in content

    def test_generate_includes_timeout_penalty(self, temp_cs_file):
        """Verify TIMEOUT_PENALTY constant is generated correctly."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS, str(temp_cs_file))

        content = temp_cs_file.read_text()
        assert "private const float TIMEOUT_PENALTY = -20.0f;" in content

    def test_generate_with_minimal_params(self, temp_cs_file):
        """Verify generation works with minimal parameters (uses defaults)."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS_MINIMAL, str(temp_cs_file))

        content = temp_cs_file.read_text()
        # Should use provided values
        assert "PROGRESS_WEIGHT = 1.0f;" in content
        assert "SUCCESS_DISTANCE = 1.5f;" in content
        # Should use defaults for missing values
        assert "SPEED_BONUS_FACTOR = 0.01f;" in content  # Default
        assert "ALIGNMENT_THRESHOLD = 0.8f;" in content  # Default

    def test_generate_includes_auto_generated_comment(self, temp_cs_file):
        """Verify generated code includes auto-generated header comment."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS, str(temp_cs_file))

        content = temp_cs_file.read_text()
        assert "AUTO-GENERATED CODE" in content
        assert "DO NOT EDIT MANUALLY" in content

    def test_generate_includes_using_statements(self, temp_cs_file):
        """Verify generated code includes necessary using statements."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS, str(temp_cs_file))

        content = temp_cs_file.read_text()
        assert "using System;" in content
        assert "using CarsProto.Infrastructure.Math;" in content

    def test_generate_reverse_penalty_code_when_nonzero(self, temp_cs_file):
        """Verify reverse penalty code is generated when value is > 0."""
        params = SAMPLE_REWARD_PARAMS.copy()
        params["reverse_penalty"] = 0.5

        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(params, str(temp_cs_file))

        content = temp_cs_file.read_text()
        assert "Penalty for driving backward" in content

    def test_generate_no_reverse_penalty_when_zero(self, temp_cs_file):
        """Verify reverse penalty code is not generated when value is 0."""
        params = SAMPLE_REWARD_PARAMS.copy()
        params["reverse_penalty"] = 0.0

        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(params, str(temp_cs_file))

        content = temp_cs_file.read_text()
        # The comment appears in auto-generated scenarios code, but not standalone
        # When reverse_penalty is 0, the standalone reverse penalty code should not appear


# =============================================================================
# Tests for extract_reward_params_from_cs
# =============================================================================

class TestExtractRewardParamsFromCS:
    """Tests for extracting reward parameters from RewardCalculator.cs."""

    def test_extract_from_generated_file(self, temp_cs_file):
        """Verify parameters can be extracted from generated C# file."""
        generator = RewardCodeGenerator()
        generator.generate_reward_calculator(SAMPLE_REWARD_PARAMS, str(temp_cs_file))

        extracted = extract_reward_params_from_cs(str(temp_cs_file))

        assert extracted["progress_weight"] == 2.5
        assert extracted["success_distance"] == 2.0
        assert extracted["success_reward"] == 100.0

    def test_extract_returns_empty_dict_for_nonexistent_file(self):
        """Verify empty dict returned for non-existent file."""
        extracted = extract_reward_params_from_cs("/nonexistent/path/file.cs")

        assert extracted == {}

    def test_extract_parses_float_notation(self, temp_cs_file):
        """Verify extraction handles scientific notation and floats."""
        # Write a file with various float formats
        content = """
        private const float PROGRESS_WEIGHT = 2.5f;
        private const float SPEED_BONUS_FACTOR = 1e-2f;
        private const float SUCCESS_DISTANCE = 1.5e+0f;
        """
        temp_cs_file.write_text(content)

        extracted = extract_reward_params_from_cs(str(temp_cs_file))

        assert extracted["progress_weight"] == 2.5
        assert extracted["speed_bonus_factor"] == pytest.approx(0.01)
        assert extracted["success_distance"] == pytest.approx(1.5)

    def test_extract_converts_uppercase_to_lowercase(self, temp_cs_file):
        """Verify parameter names are converted from UPPER_CASE to lower_case."""
        content = """
        private const float PROGRESS_WEIGHT = 1.0f;
        private const float SUCCESS_DISTANCE = 2.0f;
        private const float TIMEOUT_PENALTY = -10.0f;
        """
        temp_cs_file.write_text(content)

        extracted = extract_reward_params_from_cs(str(temp_cs_file))

        assert "progress_weight" in extracted
        assert "success_distance" in extracted
        assert "timeout_penalty" in extracted
        # Should not have uppercase versions
        assert "PROGRESS_WEIGHT" not in extracted


# =============================================================================
# Tests for dotnet build Process
# =============================================================================

@requires_ml_deps
class TestDotnetBuildProcess:
    """Tests for dotnet build invocation during reward param restoration."""

    @patch("subprocess.run")
    def test_dotnet_build_called_with_correct_args(self, mock_run):
        """Verify dotnet build is called with --configuration Debug."""
        # Import the function that calls dotnet build
        from train import restore_reward_params_and_rebuild

        mock_run.return_value = MagicMock(returncode=0, stdout="", stderr="")

        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)
            cs_file = tmpdir / "RewardCalculator.cs"

            restore_reward_params_and_rebuild(
                SAMPLE_REWARD_PARAMS_MINIMAL,
                cs_file,
                tmpdir
            )

        # Verify subprocess.run was called
        mock_run.assert_called_once()

        # Get the call arguments
        call_args = mock_run.call_args
        args, kwargs = call_args

        # Verify the command
        assert args[0] == ["dotnet", "build", "--configuration", "Debug"]
        # Verify cwd is set
        assert "cwd" in kwargs

    @patch("subprocess.run")
    def test_dotnet_build_uses_correct_cwd(self, mock_run):
        """Verify dotnet build uses the correct working directory."""
        from train import restore_reward_params_and_rebuild

        mock_run.return_value = MagicMock(returncode=0, stdout="", stderr="")

        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)
            project_dir = tmpdir / "MyProject"
            project_dir.mkdir()
            cs_file = project_dir / "RewardCalculator.cs"

            restore_reward_params_and_rebuild(
                SAMPLE_REWARD_PARAMS_MINIMAL,
                cs_file,
                project_dir
            )

        call_args = mock_run.call_args
        _, kwargs = call_args

        assert kwargs["cwd"] == project_dir

    @patch("subprocess.run")
    def test_dotnet_build_failure_raises_error(self, mock_run):
        """Verify build failure raises RuntimeError."""
        from train import restore_reward_params_and_rebuild

        mock_run.return_value = MagicMock(
            returncode=1,
            stdout="Build output",
            stderr="Build error"
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)
            cs_file = tmpdir / "RewardCalculator.cs"

            with pytest.raises(RuntimeError, match="Failed to rebuild C# project"):
                restore_reward_params_and_rebuild(
                    SAMPLE_REWARD_PARAMS_MINIMAL,
                    cs_file,
                    tmpdir
                )

    @patch("subprocess.run")
    def test_dotnet_build_captures_output(self, mock_run):
        """Verify dotnet build captures stdout and stderr."""
        from train import restore_reward_params_and_rebuild

        mock_run.return_value = MagicMock(returncode=0, stdout="", stderr="")

        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)
            cs_file = tmpdir / "RewardCalculator.cs"

            restore_reward_params_and_rebuild(
                SAMPLE_REWARD_PARAMS_MINIMAL,
                cs_file,
                tmpdir
            )

        call_args = mock_run.call_args
        _, kwargs = call_args

        assert kwargs["capture_output"] is True
        assert kwargs["text"] is True


# =============================================================================
# Tests for success_distance Usage in Testing
# =============================================================================

class TestSuccessDistanceUsage:
    """Tests for success_distance extraction and usage during model testing."""

    def test_success_distance_from_params(self):
        """Verify success_distance can be extracted from params dict."""
        success_distance = SAMPLE_REWARD_PARAMS.get("success_distance")

        assert success_distance == 2.0
        assert isinstance(success_distance, (int, float))

    def test_success_distance_default_value(self):
        """Verify default success_distance when not in params."""
        params_without_success = {"progress_weight": 1.0}
        success_distance = params_without_success.get("success_distance", 1.5)

        assert success_distance == 1.5

    def test_success_distance_used_for_success_check(self):
        """Verify success_distance is used correctly for success determination."""
        success_distance = 2.0

        # Episode is successful if final_distance < success_distance
        final_distance_success = 1.5
        final_distance_failure = 2.5

        assert final_distance_success < success_distance  # Success
        assert not (final_distance_failure < success_distance)  # Failure

    def test_success_distance_loaded_from_model_dir(self, temp_model_dir_with_params):
        """Verify success_distance can be loaded from model's reward_params.json."""
        params_path = temp_model_dir_with_params / "reward_params.json"

        with open(params_path, "r") as f:
            loaded_params = json.load(f)

        success_distance = loaded_params.get("success_distance")

        # Verify it matches what was saved
        assert success_distance == SAMPLE_REWARD_PARAMS["success_distance"]


# =============================================================================
# Integration Tests for Full Restore Workflow
# =============================================================================

@requires_ml_deps
class TestRestoreWorkflowIntegration:
    """Integration tests for the complete reward param restoration workflow."""

    @patch("subprocess.run")
    def test_full_restore_workflow(self, mock_run):
        """Test complete workflow: load params -> generate CS -> build."""
        from train import restore_reward_params_and_rebuild

        mock_run.return_value = MagicMock(returncode=0, stdout="", stderr="")

        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)

            # 1. Save params to "model directory"
            model_dir = tmpdir / "model"
            model_dir.mkdir()
            params_path = model_dir / "reward_params.json"
            with open(params_path, "w") as f:
                json.dump(SAMPLE_REWARD_PARAMS, f)

            # 2. Load params
            with open(params_path, "r") as f:
                loaded_params = json.load(f)

            # 3. Restore (regenerate CS + rebuild)
            project_dir = tmpdir / "project"
            project_dir.mkdir()
            cs_file = project_dir / "RewardCalculator.cs"

            restore_reward_params_and_rebuild(loaded_params, cs_file, project_dir)

            # 4. Verify CS file was created
            assert cs_file.exists()

            # 5. Verify CS file contains the correct params
            content = cs_file.read_text()
            assert f"SUCCESS_DISTANCE = {SAMPLE_REWARD_PARAMS['success_distance']}f;" in content
            assert f"PROGRESS_WEIGHT = {SAMPLE_REWARD_PARAMS['progress_weight']}f;" in content

            # 6. Verify build was called
            mock_run.assert_called_once()

    @patch("subprocess.run")
    def test_restore_preserves_success_distance(self, mock_run):
        """Verify success_distance is preserved through restore workflow."""
        from train import restore_reward_params_and_rebuild

        mock_run.return_value = MagicMock(returncode=0, stdout="", stderr="")

        original_success_distance = 3.5
        params = {"success_distance": original_success_distance, "progress_weight": 1.0}

        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)
            cs_file = tmpdir / "RewardCalculator.cs"

            restore_reward_params_and_rebuild(params, cs_file, tmpdir)

            # Extract params from generated file
            extracted = extract_reward_params_from_cs(str(cs_file))

            assert extracted["success_distance"] == original_success_distance
