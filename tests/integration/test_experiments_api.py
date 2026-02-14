"""
Integration Tests for Experiments API
=====================================

Tests for the /api/experiments endpoints.
Uses FastAPI TestClient with mocked data files.
"""

import pytest


class TestGetExperiments:
    """Tests for GET /api/experiments endpoint."""

    def test_returns_list(self, client):
        """Verify endpoint returns a list of experiments."""
        response = client.get("/api/experiments")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)

    def test_returns_all_experiments(self, client):
        """Verify all experiments from mock data are returned."""
        response = client.get("/api/experiments")
        data = response.json()
        assert len(data) == 2

    def test_experiment_has_required_fields(self, client):
        """Verify each experiment has required fields."""
        response = client.get("/api/experiments")
        data = response.json()
        for exp in data:
            assert "id" in exp
            assert "timestamp" in exp
            assert "parameters" in exp
            assert "results" in exp
            assert "model_path" in exp

    def test_empty_response_when_no_data(self, client_no_data):
        """Verify empty list when no experiments file exists."""
        response = client_no_data.get("/api/experiments")
        assert response.status_code == 200
        assert response.json() == []


class TestGetBestExperiment:
    """Tests for GET /api/experiments/best endpoint."""

    def test_returns_best_experiment(self, client):
        """Verify best experiment is returned."""
        response = client.get("/api/experiments/best")
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == 2  # Experiment 2 is best in mock data

    def test_best_experiment_has_highest_success_rate(self, client):
        """Verify best experiment has the highest success rate."""
        best_response = client.get("/api/experiments/best")
        all_response = client.get("/api/experiments")

        best = best_response.json()
        all_experiments = all_response.json()

        best_success_rate = best["results"]["success_rate"]
        for exp in all_experiments:
            assert exp["results"]["success_rate"] <= best_success_rate

    def test_404_when_no_best_experiment(self, client_no_data):
        """Verify 404 when no best experiment exists."""
        response = client_no_data.get("/api/experiments/best")
        assert response.status_code == 404


class TestGetExperimentById:
    """Tests for GET /api/experiments/{id} endpoint."""

    def test_returns_experiment_by_id(self, client):
        """Verify specific experiment is returned by ID."""
        response = client.get("/api/experiments/1")
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == 1

    def test_returns_second_experiment(self, client):
        """Verify second experiment can be retrieved."""
        response = client.get("/api/experiments/2")
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == 2

    def test_404_for_nonexistent_id(self, client):
        """Verify 404 for non-existent experiment ID."""
        response = client.get("/api/experiments/999")
        assert response.status_code == 404

    def test_404_for_invalid_id(self, client):
        """Verify 404 for invalid experiment ID."""
        response = client.get("/api/experiments/invalid")
        assert response.status_code == 404


class TestHealthCheck:
    """Tests for GET /api/health endpoint."""

    def test_health_check_returns_ok(self, client):
        """Verify health check returns OK status."""
        response = client.get("/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"

    def test_health_check_includes_version(self, client):
        """Verify health check includes version."""
        response = client.get("/api/health")
        data = response.json()
        assert "version" in data
