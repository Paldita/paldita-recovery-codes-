from typing import Dict, Any
from app.agents.base_agent import BaseAgent
from app.services.google_client import GoogleAPIClient
from app.services.integrations import Settings


class EmailAgent(BaseAgent):
    name = "Email Agent"
    description = "Read, classify, summarize emails, draft replies, and auto-send safe messages."

    def __init__(self) -> None:
        super().__init__()
        self.google = GoogleAPIClient(Settings())

    def run(self, command: Dict[str, Any]) -> Dict[str, Any]:
        parameters = command.get("parameters") or {}
        action = parameters.get("action", "summary")

        if not self.google.enabled:
            return {
                "summary": "Gmail integration is not configured.",
                "enabled": False,
            }

        if action == "send":
            to = parameters.get("to")
            subject = parameters.get("subject", "No subject")
            body = parameters.get("body", command.get("command_text", ""))
            if not to:
                return {"error": "Recipient email address is required for sending."}
            return self.google.send_message(to=to, subject=subject, body=body)

        messages = self.google.list_messages(max_results=parameters.get("max_results", 5))
        return {
            "summary": f"Retrieved {len(messages)} recent email summaries.",
            "messages": messages,
        }
