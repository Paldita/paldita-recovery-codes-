from typing import Dict, Any
from app.agents.base_agent import BaseAgent

class IdeaAgent(BaseAgent):
    name = "Idea Agent"
    description = "Generate ideas, suggest improvements, and create opportunity insights."

    def run(self, command: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "summary": f"Generated opportunity ideas based on: {command.get('command_text')}",
            "ideas": ["Create a weekly investor updates digest", "Build an AI automation template library"],
        }
