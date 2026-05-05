import logging
from contextlib import asynccontextmanager
from fastapi import BackgroundTasks, FastAPI, HTTPException
from pathlib import Path

from app.core import LeaderAI, ManagerAI, PersonalAIOperatingSystem
from app.schemas import (AgentCommand, AgentResponse, CommandRequest,
                         DailyBrief, NightSummary, SystemStatus)
from app.services.memory import MemoryStore
from app.services.scheduler import DailyPlanner
from app.services.integrations import Settings
from app.services.telegram_bot import TelegramBotService
from app.agents import agent_registry

logger = logging.getLogger("personal_ai_os")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

memory = MemoryStore(Path(__file__).resolve().parent.parent / ".memory.json")
settings = Settings()
leader = LeaderAI(memory=memory)
manager = ManagerAI(memory=memory)
system = PersonalAIOperatingSystem(leader=leader, manager=manager)
planner = DailyPlanner(memory=memory)
telegram_service = TelegramBotService(settings=settings, leader=leader, manager=manager)

@asynccontextmanager
async def lifespan(app: FastAPI):
    memory.initialize()
    memory.write("system.status", {"initialized": True})
    logger.info("Personal AI Operating System started and memory initialized.")
    logger.info("Loaded agents: %s", list(agent_registry.keys()))
    if telegram_service.enabled:
        await telegram_service.start()
        logger.info("Telegram bot polling started.")
    try:
        yield
    finally:
        if telegram_service.enabled:
            await telegram_service.stop()
            logger.info("Telegram bot stopped.")

app = FastAPI(title="Personal AI Operating System", lifespan=lifespan)

@app.get("/")
def root():
    return {"status": "running", "service": "Personal AI Operating System"}

@app.post("/leader/command", response_model=AgentResponse)
def leader_command(command: CommandRequest, background_tasks: BackgroundTasks):
    summary = leader.filter_input(command.command_text)
    if leader.needs_escalation(summary):
        decision = leader.escalate(summary)
        response = {"agent": "leader", "result": decision}
    else:
        task = leader.decide_priority(summary)
        background_tasks.add_task(manager.assign_task, task)
        response = {"agent": "leader", "result": task}
    return response

@app.post("/manager/task", response_model=AgentResponse)
def manager_task(command: AgentCommand):
    assignment = manager.assign_task(command)
    return {"agent": "manager", "result": assignment}

@app.post("/agents/{agent_name}/execute", response_model=AgentResponse)
def execute_agent(agent_name: str, command: AgentCommand):
    agent = agent_registry.get(agent_name.lower())
    if not agent:
        raise HTTPException(status_code=404, detail=f"Agent '{agent_name}' not found")
    result = agent.run(command.model_dump())
    return {"agent": agent_name, "result": result}

@app.get("/daily-brief", response_model=DailyBrief)
def daily_brief():
    brief = planner.generate_daily_brief()
    return brief

@app.get("/night-summary", response_model=NightSummary)
def night_summary():
    summary = planner.generate_night_summary()
    return summary

@app.get("/status", response_model=SystemStatus)
def status():
    status_data = memory.read("system.status") or {}
    agents = list(agent_registry.keys())
    return SystemStatus(system_status=status_data, active_agents=agents)
