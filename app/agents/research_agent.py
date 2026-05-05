from typing import Dict, Any
from app.agents.base_agent import BaseAgent

class ResearchAgent(BaseAgent):
    name = "Research Agent"
    description = "Find daily AI/tech/business news, identify trends, and gather data."

    def run(self, command: Dict[str, Any]) -> Dict[str, Any]:
        query = command.get("command_text")
        return {
            "summary": f"Collected research insights for: {query}",
            "trends": ["AI productivity tools", "automation in startups"],
        }
