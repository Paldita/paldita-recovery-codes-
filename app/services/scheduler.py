from typing import List
from app.services.memory import MemoryStore

class DailyPlanner:
    def __init__(self, memory: MemoryStore):
        self.memory = memory

    def generate_daily_brief(self) -> dict:
        return {
            "emails_summary": ["Inbox summary placeholder."],
            "upcoming_meetings": ["10:00 AM - Team sync", "3:00 PM - Partner review"],
            "today_tasks": ["Review email draft", "Approve automation plan"],
            "news_highlights": ["AI product launch insight", "Market trend summary"],
            "suggestions": ["Block 90 minutes for focus work", "Follow up on investor notes"],
        }

    def generate_night_summary(self) -> dict:
        return {
            "completed_tasks": ["Daily planning review", "Email triage"],
            "pending_tasks": ["Finalize roadmap", "Confirm tomorrow's calendar"],
            "notes": ["Monitor automation flow for next run."],
            "improvements": ["Adjust meeting buffer times", "Simplify approval workflow"],
        }

    def schedule_day(self, tasks: List[dict]) -> None:
        self.memory.write("planner.today_tasks", tasks)
