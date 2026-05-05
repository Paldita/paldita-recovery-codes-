import base64
from datetime import datetime, timezone
from email.mime.text import MIMEText
from typing import Any, Dict, List, Optional

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from app.services.integrations import Settings

SCOPES = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.send",
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/calendar.readonly",
]


class GoogleAPIClient:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.creds: Optional[Credentials] = None
        self.calendar_id = settings.google_calendar_id
        if (
            settings.gmail_client_id
            and settings.gmail_client_secret
            and settings.google_refresh_token
        ):
            self.creds = Credentials(
                token=None,
                refresh_token=settings.google_refresh_token,
                token_uri="https://oauth2.googleapis.com/token",
                client_id=settings.gmail_client_id,
                client_secret=settings.gmail_client_secret,
                scopes=SCOPES,
            )
            self.request = Request()

    @property
    def enabled(self) -> bool:
        return self.creds is not None

    def refresh(self) -> None:
        if not self.creds:
            return
        if not self.creds.valid or self.creds.expired:
            self.creds.refresh(self.request)

    def gmail_service(self):
        if not self.enabled:
            raise RuntimeError("Gmail integration is not configured")
        self.refresh()
        return build("gmail", "v1", credentials=self.creds, cache_discovery=False)

    def calendar_service(self):
        if not self.enabled:
            raise RuntimeError("Calendar integration is not configured")
        self.refresh()
        return build("calendar", "v3", credentials=self.creds, cache_discovery=False)

    def list_messages(self, max_results: int = 5, label_ids: Optional[List[str]] = None) -> List[Dict[str, Any]]:
        if not label_ids:
            label_ids = ["INBOX"]
        try:
            service = self.gmail_service()
            response = (
                service.users()
                .messages()
                .list(userId="me", maxResults=max_results, labelIds=label_ids)
                .execute()
            )
            messages = response.get("messages", [])
            output: List[Dict[str, Any]] = []
            for message in messages:
                message_data = (
                    service.users()
                    .messages()
                    .get(userId="me", id=message["id"], format="metadata", metadataHeaders=["Subject", "From", "Date"])
                    .execute()
                )
                headers = {
                    header["name"]: header["value"]
                    for header in message_data.get("payload", {}).get("headers", [])
                }
                output.append(
                    {
                        "id": message["id"],
                        "snippet": message_data.get("snippet", ""),
                        "headers": headers,
                    }
                )
            return output
        except HttpError:
            return []

    def send_message(
        self,
        to: str,
        subject: str,
        body: str,
        cc: Optional[str] = None,
        bcc: Optional[str] = None,
    ) -> Dict[str, Any]:
        if not self.enabled:
            raise RuntimeError("Gmail integration is not configured")
        message = MIMEText(body)
        if self.settings.gmail_user_email:
            message["from"] = self.settings.gmail_user_email
        message["to"] = to
        message["subject"] = subject
        if cc:
            message["cc"] = cc
        if bcc:
            message["bcc"] = bcc

        raw_message = base64.urlsafe_b64encode(message.as_bytes()).decode()
        try:
            service = self.gmail_service()
            response = (
                service.users()
                .messages()
                .send(userId="me", body={"raw": raw_message})
                .execute()
            )
            return {"message_id": response.get("id"), "status": "sent"}
        except HttpError as exc:
            return {"error": str(exc)}

    def list_events(self, max_results: int = 10) -> List[Dict[str, Any]]:
        if not self.calendar_id:
            return []
        try:
            service = self.calendar_service()
            now = datetime.utcnow().replace(tzinfo=timezone.utc).isoformat()
            response = (
                service.events()
                .list(
                    calendarId=self.calendar_id,
                    timeMin=now,
                    maxResults=max_results,
                    singleEvents=True,
                    orderBy="startTime",
                )
                .execute()
            )
            events = response.get("items", [])
            return [
                {
                    "id": event.get("id"),
                    "summary": event.get("summary"),
                    "start": event.get("start", {}),
                    "end": event.get("end", {}),
                }
                for event in events
            ]
        except HttpError:
            return []

    def create_event(
        self,
        summary: str,
        start_time: str,
        end_time: str,
        attendees: Optional[List[str]] = None,
        description: Optional[str] = None,
    ) -> Dict[str, Any]:
        if not self.calendar_id:
            return {"error": "Calendar ID not configured"}
        try:
            service = self.calendar_service()
            body = {
                "summary": summary,
                "description": description or "",
                "start": {"dateTime": start_time, "timeZone": "UTC"},
                "end": {"dateTime": end_time, "timeZone": "UTC"},
            }
            if attendees:
                body["attendees"] = [{"email": email} for email in attendees]
            event = (
                service.events()
                .insert(calendarId=self.calendar_id, body=body, sendUpdates="all")
                .execute()
            )
            return {"status": "created", "event_id": event.get("id"), "summary": event.get("summary")}
        except HttpError as exc:
            return {"error": str(exc)}
