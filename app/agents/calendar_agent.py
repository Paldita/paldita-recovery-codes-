from typing import Dict, Any
from app.agents.base_agent import BaseAgent
from app.services.google_client import GoogleAPIClient
from app.services.integrations import Settings


class CalendarAgent(BaseAgent):
    name = "Calendar Agent"
    description = "Schedule meetings, resolve conflicts, and manage reminders."

    def __init__(self) -> None:
        super().__init__()
        self.google = GoogleAPIClient(Settings())

    def run(self, command: Dict[str, Any]) -> Dict[str, Any]:
        parameters = command.get("parameters") or {}
        action = parameters.get("action", "list")

        if not self.google.enabled:
            return {
                "summary": "Google Calendar integration is not configured.",
                "enabled": False,
            }

        if action == "create":
            summary = parameters.get("summary", command.get("command_text", "Meeting"))
            start_time = parameters.get("start_time")
            end_time = parameters.get("end_time")
            attendees = parameters.get("attendees", [])
            if not start_time or not end_time:
                return {"error": "start_time and end_time are required to create a calendar event."}
            return self.google.create_event(
                summary=summary,
                start_time=start_time,
                end_time=end_time,
                attendees=attendees,
                description=parameters.get("description"),
            )

        events = self.google.list_events(max_results=parameters.get("max_results", 5))
        return {
            "summary": f"Fetched {len(events)} upcoming events.",
            "events": events,
        }
