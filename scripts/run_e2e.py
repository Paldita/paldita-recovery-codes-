import os
import subprocess
import sys
from pathlib import Path
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from app.main import app
from app.services.integrations import Settings
from app.services.google_client import GoogleAPIClient


def perform_api_checks():
    client = TestClient(app)
    print("[1/4] Verifying API endpoints...")

    root = client.get("/")
    assert root.status_code == 200
    print("  / => OK")

    status = client.get("/status")
    assert status.status_code == 200
    print("  /status => OK")

    email = client.post(
        "/agents/email/execute",
        json={"command_text": "Check latest email", "parameters": {"action": "summary"}},
    )
    assert email.status_code == 200
    assert "summary" in email.json()["result"]
    print("  /agents/email/execute => OK")

    calendar = client.post(
        "/agents/calendar/execute",
        json={"command_text": "List upcoming events", "parameters": {"action": "list"}},
    )
    assert calendar.status_code == 200
    assert "summary" in calendar.json()["result"]
    print("  /agents/calendar/execute => OK")


def perform_config_checks():
    print("[2/4] Verifying integration configuration...")
    settings = Settings()
    google_client = GoogleAPIClient(settings)

    print(f"  Telegram enabled: {bool(settings.telegram_bot_token)}")
    print(f"  Gmail enabled: {google_client.enabled}")
    print(f"  Calendar ID configured: {bool(settings.google_calendar_id)}")

    assert hasattr(settings, "gmail_client_id")
    assert hasattr(settings, "google_refresh_token")
    assert hasattr(settings, "google_calendar_id")
    assert isinstance(google_client.enabled, bool)


def perform_pytest():
    print("[3/4] Running pytest suite...")
    result = subprocess.run(
        [sys.executable, "-m", "pytest", "-q"],
        capture_output=True,
        text=True,
    )
    print(result.stdout)
    print(result.stderr, file=sys.stderr)
    if result.returncode != 0:
        raise SystemExit(result.returncode)


def main():
    print("Personal AI OS end-to-end verification")
    perform_api_checks()
    perform_config_checks()
    perform_pytest()
    print("[4/4] End-to-end verification complete. Project is ready for deployment.")


if __name__ == "__main__":
    main()
