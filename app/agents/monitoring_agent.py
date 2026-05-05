from typing import Dict, Any
from app.agents.base_agent import BaseAgent

class MonitoringAgent(BaseAgent):
    name = "Monitoring Agent"
    description = "Track performance, detect issues, and report system status."

    def run(self, command: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "summary": f"Observed system health for: {command.get('command_text', 'status check')}",
            "alerts": ["No critical issues detected", "Memory store active"],
            "recommendations": ["Review pending approvals", "Check today’s automation workflows"],
        }
