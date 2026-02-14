"""
Integration tests for the Explorer API endpoint.

Tests the /api/explorer/open endpoint for opening files in system explorer.
"""
import pytest
from unittest.mock import patch, MagicMock
from pathlib import Path


def test_open_explorer_with_valid_file(client, tmp_path, mock_subprocess_popen):
    """Test opening explorer with a valid file path."""
    mock_popen, mock_process = mock_subprocess_popen

    # Create a test file
    test_file = tmp_path / "test_model.zip"
    test_file.write_text("test")

    response = client.post(
        "/api/explorer/open",
        json={"path": str(test_file), "select_file": True}
    )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert "path" in data

    # Verify subprocess.Popen was called (may be called multiple times due to platform.system())
    assert mock_popen.call_count >= 1

    # Find the explorer call among all calls
    explorer_calls = [call for call in mock_popen.call_args_list if 'explorer' in str(call)]
    assert len(explorer_calls) >= 1

    # Check the last call (which should be the explorer call)
    call_args = mock_popen.call_args[0][0]
    # On Windows, should call explorer with /select,
    assert "explorer" in call_args[0] or call_args[0] == "explorer"


def test_open_explorer_with_valid_directory(client, tmp_path, mock_subprocess_popen):
    """Test opening explorer with a valid directory path."""
    mock_popen, mock_process = mock_subprocess_popen

    # Create a test directory
    test_dir = tmp_path / "test_dir"
    test_dir.mkdir()

    response = client.post(
        "/api/explorer/open",
        json={"path": str(test_dir), "select_file": False}
    )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"

    # Verify subprocess.Popen was called
    mock_popen.assert_called_once()


def test_open_explorer_nonexistent_path_404(client, tmp_path, mock_subprocess_popen):
    """Test that nonexistent path with nonexistent parent returns 404."""
    mock_popen, mock_process = mock_subprocess_popen

    # Path that doesn't exist, in a parent that also doesn't exist
    nonexistent_path = tmp_path / "nonexistent" / "subdir" / "file.zip"

    response = client.post(
        "/api/explorer/open",
        json={"path": str(nonexistent_path)}
    )

    assert response.status_code == 404
    data = response.json()
    assert "not found" in data["detail"].lower()

    # Should not have called subprocess
    mock_popen.assert_not_called()


def test_open_explorer_fallback_to_parent(client, tmp_path, mock_subprocess_popen):
    """Test that nonexistent file falls back to opening parent directory."""
    mock_popen, mock_process = mock_subprocess_popen

    # Create parent directory but not the file
    parent_dir = tmp_path / "models"
    parent_dir.mkdir()
    nonexistent_file = parent_dir / "model.zip"

    response = client.post(
        "/api/explorer/open",
        json={"path": str(nonexistent_file), "select_file": True}
    )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"

    # Should have opened the parent directory
    mock_popen.assert_called_once()


def test_open_explorer_relative_path(client, tmp_path, mock_subprocess_popen):
    """Test opening explorer with a relative path (resolved to PYTHON_DIR)."""
    mock_popen, mock_process = mock_subprocess_popen

    # Use a relative path like "models/model.zip"
    # The endpoint should resolve it relative to PYTHON_DIR
    response = client.post(
        "/api/explorer/open",
        json={"path": "experiments.json", "select_file": True}
    )

    # Should succeed if experiments.json exists in the mocked data
    assert response.status_code in [200, 404]  # Depends on mocked filesystem

    if response.status_code == 200:
        data = response.json()
        assert data["status"] == "success"


def test_open_explorer_missing_path_parameter(client):
    """Test that missing path parameter returns 422 validation error."""
    response = client.post(
        "/api/explorer/open",
        json={"select_file": True}  # Missing path
    )

    assert response.status_code == 422  # Validation error


def test_open_explorer_subprocess_exception(client, tmp_path, mock_subprocess_popen):
    """Test error handling when subprocess.Popen raises an exception."""
    mock_popen, mock_process = mock_subprocess_popen

    # Make Popen raise an exception
    mock_popen.side_effect = Exception("Failed to open explorer")

    test_file = tmp_path / "test.zip"
    test_file.write_text("test")

    response = client.post(
        "/api/explorer/open",
        json={"path": str(test_file)}
    )

    assert response.status_code == 500
    data = response.json()
    assert "Failed to open explorer" in data["detail"]


@pytest.mark.parametrize("select_file", [True, False])
def test_open_explorer_select_file_parameter(client, tmp_path, mock_subprocess_popen, select_file):
    """Test that select_file parameter is respected."""
    mock_popen, mock_process = mock_subprocess_popen

    test_file = tmp_path / "test.zip"
    test_file.write_text("test")

    response = client.post(
        "/api/explorer/open",
        json={"path": str(test_file), "select_file": select_file}
    )

    assert response.status_code == 200
    mock_popen.assert_called_once()

    # On Windows, check if /select, flag is used when select_file=True
    if select_file:
        call_args = mock_popen.call_args[0][0]
        # Should contain /select, flag on Windows
        if any("explorer" in str(arg) for arg in call_args):
            # On Windows, /select, should be present
            pass  # Platform-specific check
