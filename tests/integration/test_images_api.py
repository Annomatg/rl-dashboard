"""
Integration Tests for Images API
================================

Tests for the /api/images endpoints.
Uses FastAPI TestClient with mocked data files.
"""

import pytest


class TestListImages:
    """Tests for GET /api/images endpoint."""

    def test_returns_empty_list_when_no_images(self, client):
        """Verify empty list when no debug images exist."""
        response = client.get("/api/images")
        assert response.status_code == 200
        assert response.json() == []

    def test_returns_image_list(self, client, create_debug_image):
        """Verify images are listed when they exist."""
        # Create some test images
        create_debug_image(0)
        create_debug_image(1)
        create_debug_image(2)

        response = client.get("/api/images")
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 3

    def test_images_sorted_by_episode(self, client, create_debug_image):
        """Verify images are sorted by episode number."""
        # Create images out of order
        create_debug_image(2)
        create_debug_image(0)
        create_debug_image(1)

        response = client.get("/api/images")
        data = response.json()

        # Should be sorted by episode number
        episode_numbers = [
            int(img["filename"].replace("debug_episode", "").replace(".png", ""))
            for img in data
        ]
        assert episode_numbers == [0, 1, 2]

    def test_image_has_filename_and_url(self, client, create_debug_image):
        """Verify each image entry has filename and URL."""
        create_debug_image(0)

        response = client.get("/api/images")
        data = response.json()

        assert len(data) == 1
        assert "filename" in data[0]
        assert "url" in data[0]
        assert data[0]["filename"] == "debug_episode0.png"
        assert data[0]["url"] == "/api/images/debug_episode0.png"


class TestGetImage:
    """Tests for GET /api/images/{filename} endpoint."""

    def test_returns_image(self, client, create_debug_image):
        """Verify image is returned with correct content type."""
        create_debug_image(0)

        response = client.get("/api/images/debug_episode0.png")
        assert response.status_code == 200
        assert response.headers["content-type"] == "image/png"

    def test_returns_valid_png_data(self, client, create_debug_image):
        """Verify returned data is a valid PNG."""
        create_debug_image(0)

        response = client.get("/api/images/debug_episode0.png")
        content = response.content

        # Check PNG signature
        expected_signature = bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
        assert content[:8] == expected_signature

    def test_404_for_nonexistent_image(self, client):
        """Verify 404 for non-existent image."""
        response = client.get("/api/images/nonexistent.png")
        assert response.status_code == 404

    def test_404_for_invalid_filename(self, client):
        """Verify 404 for invalid filename."""
        response = client.get("/api/images/../../etc/passwd")
        assert response.status_code == 404
