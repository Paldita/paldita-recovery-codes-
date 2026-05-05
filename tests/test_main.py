from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_root_health():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["status"] == "running"


def test_execute_email_agent():
    response = client.post(
        "/agents/email/execute",
        json={"command_text": "Reply to investor email", "parameters": {"tone": "professional"}},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["agent"] == "email"
    assert "summary" in payload["result"]
