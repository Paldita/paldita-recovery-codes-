from typing import Dict, Any
from app.agents.base_agent import BaseAgent

class StrategyAgent(BaseAgent):
    name = "Strategy Agent"
    description = "Convert ideas into plans, build roadmaps, and prioritize actions."

    def run(self, command: Dict[str, Any]) -> Dict[str, Any]:
        goal = command.get("command_text")
        return {
            "summary": f"Built strategy outline for: {goal}",
            "roadmap": ["Phase 1: research", "Phase 2: prototype", "Phase 3: launch"],
        }
