from typing import Any, Dict
from app.tasks import Task
from app.services.memory import MemoryStore

class LeaderAI:
    def __init__(self, memory: MemoryStore):
        self.memory = memory

    def filter_input(self, command_text: str) -> str:
        filtered = command_text.strip()
        self.memory.write("leader.last_input", filtered)
        return filtered

    def decide_priority(self, summary: str) -> Dict[str, Any]:
        if "urgent" in summary.lower() or "asap" in summary.lower():
            priority = "high"
        else:
            priority = "medium"

        agent = self.route_agent(summary)
        task = Task(
            title=summary,
            agent=agent,
            details={"summary": summary},
            priority=priority,
            requires_approval=False,
        )
        task_data = task.to_dict()
        self.memory.write("leader.last_task", task_data)
        return task_data

    def route_agent(self, summary: str) -> str:
        text = summary.lower()
        routing = [
            (["email", "inbox", "reply", "send"], "email"),
            (["calendar", "meeting", "schedule", "reminder"], "calendar"),
            (["message", "text", "investor", "communication"], "communication"),
            (["research", "trend", "news", "data"], "research"),
            (["idea", "opportunity", "improve", "innovation"], "idea"),
            (["strategy", "plan", "roadmap", "prioritize"], "strategy"),
            (["automation", "automate", "workflow", "form"], "automation"),
            (["code", "script", "build", "api"], "development"),
            (["social", "post", "content", "engagement"], "social_media"),
            (["monitor", "status", "health", "issue"], "monitoring"),
        ]
        for keywords, agent_name in routing:
            if any(keyword in text for keyword in keywords):
                return agent_name
        return "general"

    def needs_escalation(self, summary: str) -> bool:
        return any(keyword in summary.lower() for keyword in ["approval", "important", "escalate", "urgent decision"])

    def escalate(self, summary: str) -> Dict[str, Any]:
        self.memory.write("leader.escalation", {"summary": summary})
        return {
            "decision": "requires_user_review",
            "reason": "This instruction was classified as high impact or requiring approval.",
            "summary": summary,
        }

class ManagerAI:
    def __init__(self, memory: MemoryStore):
        self.memory = memory

    def assign_task(self, agent_command: Any) -> Dict[str, Any]:
        if isinstance(agent_command, dict):
            payload = agent_command
        elif hasattr(agent_command, "to_dict"):
            payload = agent_command.to_dict()
        elif hasattr(agent_command, "dict"):
            payload = agent_command.dict()
        else:
            payload = {"command_text": str(agent_command)}

        task = {
            "assigned_agent": payload.get("parameters", {}).get("agent", payload.get("agent", "general")),
            "command_text": payload.get("command_text"),
            "priority": payload.get("priority", "normal"),
            "requires_approval": payload.get("parameters", {}).get("requires_approval", payload.get("requires_approval", False)),
            "details": payload.get("details", {}),
        }
        self.memory.write("manager.last_assignment", task)
        return {
            "status": "assigned",
            "task": task,
        }

    def track_progress(self, task_id: str, status: str) -> None:
        self.memory.write(f"manager.progress.{task_id}", {"status": status})

    def prevent_conflicts(self, task: Dict[str, Any]) -> bool:
        return task.get("assigned_agent") not in [None, ""]

class PersonalAIOperatingSystem:
    def __init__(self, leader: LeaderAI, manager: ManagerAI):
        self.leader = leader
        self.manager = manager

    def execute_command(self, command_text: str) -> Dict[str, Any]:
        filtered = self.leader.filter_input(command_text)
        if self.leader.needs_escalation(filtered):
            return self.leader.escalate(filtered)
        task = self.leader.decide_priority(filtered)
        return self.manager.assign_task(task)
