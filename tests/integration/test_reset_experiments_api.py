"""
Integration tests for POST /api/experiments/reset endpoint.
"""

import pytest
from pathlib import Path


class TestResetExperiments:
    """Tests for POST /api/experiments/reset endpoint."""

    def test_reset_creates_backup(self, client, temp_data_dir):
        """Reset creates backup file with timestamp."""
        response = client.post("/api/experiments/reset", json={"note": "Test reset"})
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        assert data["backup_path"] is not None
        assert "experiments_backup_" in data["backup_path"]

    def test_reset_clears_experiments(self, client, temp_data_dir):
        """Experiments are cleared after reset."""
        client.post("/api/experiments/reset", json={})
        response = client.get("/api/experiments")
        assert response.json() == []

    def test_reset_deletes_debug_images(self, client, temp_data_dir):
        """Debug images are deleted during reset."""
        # Create test images in debug_images_dir
        debug_images_dir = temp_data_dir / "debug_images"
        (debug_images_dir / "debug_episode1.png").write_text("test")
        (debug_images_dir / "debug_episode2.png").write_text("test")

        response = client.post("/api/experiments/reset", json={})
        assert response.json()["deleted_images"] == 2

    def test_reset_with_no_data(self, client_no_data):
        """Reset works when no experiments exist."""
        response = client_no_data.post("/api/experiments/reset", json={})
        assert response.status_code == 200
        assert response.json()["backup_path"] is None
