from dataclasses import dataclass
from typing import Any, Dict

@dataclass
class Task:
    title: str
    agent: str
    details: Dict[str, Any]
    priority: str = "medium"
    requires_approval: bool = False

    def to_dict(self) -> Dict[str, Any]:
        return {
            "title": self.title,
            "agent": self.agent,
            "details": self.details,
            "priority": self.priority,
            "requires_approval": self.requires_approval,
        }
