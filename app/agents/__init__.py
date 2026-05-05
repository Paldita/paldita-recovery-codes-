from app.agents.email_agent import EmailAgent
from app.agents.calendar_agent import CalendarAgent
from app.agents.communication_agent import CommunicationAgent
from app.agents.research_agent import ResearchAgent
from app.agents.idea_agent import IdeaAgent
from app.agents.strategy_agent import StrategyAgent
from app.agents.automation_agent import AutomationAgent
from app.agents.development_agent import DevelopmentAgent
from app.agents.social_media_agent import SocialMediaAgent
from app.agents.monitoring_agent import MonitoringAgent

agent_registry = {
    "email": EmailAgent(),
    "calendar": CalendarAgent(),
    "communication": CommunicationAgent(),
    "research": ResearchAgent(),
    "idea": IdeaAgent(),
    "strategy": StrategyAgent(),
    "automation": AutomationAgent(),
    "development": DevelopmentAgent(),
    "social_media": SocialMediaAgent(),
    "monitoring": MonitoringAgent(),
}
