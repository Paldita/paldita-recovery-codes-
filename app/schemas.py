from pydantic import BaseModel
from typing import Any, Dict, List, Optional

class CommandRequest(BaseModel):
    command_text: str
    requester: Optional[str] = "user"
    context: Optional[Dict[str, Any]] = None

class AgentCommand(BaseModel):
    command_text: str
    parameters: Optional[Dict[str, Any]] = None
    priority: Optional[str] = "normal"

class AgentResponse(BaseModel):
    agent: str
    result: Any

class DailyBrief(BaseModel):
    emails_summary: List[str]
    upcoming_meetings: List[str]
    today_tasks: List[str]
    news_highlights: List[str]
    suggestions: List[str]

class NightSummary(BaseModel):
    completed_tasks: List[str]
    pending_tasks: List[str]
    notes: List[str]
    improvements: List[str]

class SystemStatus(BaseModel):
    system_status: Dict[str, Any]
    active_agents: List[str]
