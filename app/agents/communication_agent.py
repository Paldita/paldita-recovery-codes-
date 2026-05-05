from typing import Dict, Any
from app.agents.base_agent import BaseAgent

class CommunicationAgent(BaseAgent):
    name = "Communication Agent"
    description = "Draft replies for messages, handle investor/general communication, and maintain professionalism."

    def run(self, command: Dict[str, Any]) -> Dict[str, Any]:
        tone = command.get("parameters", {}).get("tone", "professional")
        return {
            "summary": f"Crafted message with tone {tone}.",
            "draft": f"Reply draft for: {command.get('command_text')}",
        }
