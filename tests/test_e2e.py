import os
from fastapi.testclient import TestClient

from app.main import app
from app.services.google_client import GoogleAPIClient
from app.services.integrations import Settings

client = TestClient(app)


def test_root_endpoint_is_available():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["status"] == "running"


def test_status_endpoint_exposes_system_info():
    response = client.get("/status")
    assert response.status_code == 200
    payload = response.json()
    assert "system_status" in payload
    assert "active_agents" in payload


def test_email_agent_returns_summary():
    response = client.post(
        "/agents/email/execute",
        json={"command_text": "Check latest email", "parameters": {"action": "summary"}},
    )
    assert response.status_code == 200
    assert response.json()["agent"] == "email"
    assert "summary" in response.json()["result"]


def test_calendar_agent_returns_events_or_fallback():
    response = client.post(
        "/agents/calendar/execute",
        json={"command_text": "List upcoming events", "parameters": {"action": "list"}},
    )
    assert response.status_code == 200
    assert response.json()["agent"] == "calendar"
    assert "summary" in response.json()["result"]


def test_google_api_client_is_configurable():
    settings = Settings()
    google_client = GoogleAPIClient(settings)
    assert isinstance(google_client.enabled, bool)
    if google_client.enabled:
        assert google_client.calendar_id is not None


def test_environment_readiness():
    settings = Settings()
    assert hasattr(settings, "telegram_bot_token")
    assert hasattr(settings, "gmail_client_id")
    assert hasattr(settings, "google_refresh_token")
    assert hasattr(settings, "google_calendar_id")
