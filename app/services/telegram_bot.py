import asyncio
import logging
from typing import Optional

from telegram import Update
from telegram.ext import (
    Application,
    ApplicationBuilder,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    filters,
)

from app.core import LeaderAI, ManagerAI
from app.services.integrations import Settings

logger = logging.getLogger("telegram_bot")


class TelegramBotService:
    def __init__(self, settings: Settings, leader: LeaderAI, manager: ManagerAI):
        self.settings = settings
        self.leader = leader
        self.manager = manager
        self.application: Optional[Application] = None
        self.task: Optional[asyncio.Task] = None
        self.enabled = bool(settings.telegram_bot_token)

        if self.enabled:
            self.application = ApplicationBuilder().token(settings.telegram_bot_token).build()
            self.application.add_handler(CommandHandler("start", self.command_start))
            self.application.add_handler(CommandHandler("help", self.command_help))
            self.application.add_handler(CommandHandler("plan", self.command_plan))
            self.application.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, self.handle_message))

    async def command_start(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        await update.message.reply_text(
            "Welcome to the Personal AI Operating System. Send a command and I will assign it to the appropriate agent."
        )

    async def command_help(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        await update.message.reply_text(
            "/start - initialize the bot\n"
            "/plan - get a daily planning prompt\n"
            "Send any message and the leader AI will route it to the right agent."
        )

    async def command_plan(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        await update.message.reply_text(
            "I can help plan your day. Send me a command like 'Plan my day' or 'Schedule a meeting'."
        )

    async def handle_message(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        user_text = update.message.text
        task_text = self.leader.filter_input(user_text)
        if self.leader.needs_escalation(task_text):
            decision = self.leader.escalate(task_text)
            await update.message.reply_text(
                f"⚠️ This requires your approval: {decision['reason']}"
            )
            return

        task = self.leader.decide_priority(task_text)
        self.manager.assign_task(task)
        await update.message.reply_text(
            f"✅ Assigned to {task['agent']} with priority {task['priority']}."
        )

    async def start(self) -> None:
        if not self.application:
            return
        logger.info("Starting Telegram bot polling")
        self.task = asyncio.create_task(self.application.run_polling())

    async def stop(self) -> None:
        if self.task:
            self.task.cancel()
        if self.application:
            await self.application.stop()
            await self.application.shutdown()
