try:
    from pydantic import BaseSettings
except ImportError:
    from pydantic_settings import BaseSettings

from typing import Optional

class Settings(BaseSettings):
    gmail_client_id: Optional[str] = None
    gmail_client_secret: Optional[str] = None
    google_refresh_token: Optional[str] = None
    gmail_user_email: Optional[str] = None
    google_calendar_id: Optional[str] = None
    telegram_bot_token: Optional[str] = None
    twilio_account_sid: Optional[str] = None
    twilio_auth_token: Optional[str] = None
    elevenlabs_api_key: Optional[str] = None
    openai_api_key: Optional[str] = None

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
    }
