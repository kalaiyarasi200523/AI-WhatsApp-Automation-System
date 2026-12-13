from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
AUDIO_SAMPLES_DIR = ROOT_DIR / "backend" / "data" / "audio_samples"


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    app_name: str = "AI-Powered WhatsApp Automation System"
    app_env: str = "development"
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    mongodb_uri: str = "mongodb://127.0.0.1:27017"
    mongodb_db_name: str = "ai_whatsapp_automation"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    whatsapp_api_enabled: bool = False
    whatsapp_access_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_verify_token: str = ""

    default_silence_timeout_seconds: int = 10
    max_silence_retries: int = 2
    default_language: str = "en"
    enable_demo_seed: bool = True

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def gemini_configured(self) -> bool:
        key = self.gemini_api_key.strip()
        return bool(key and key != "your_gemini_api_key_here")

    @property
    def whatsapp_live_configured(self) -> bool:
        token = self.whatsapp_access_token.strip()
        phone_id = self.whatsapp_phone_number_id.strip()
        return (
            self.whatsapp_api_enabled
            and bool(token and token != "your_whatsapp_cloud_api_token_here")
            and bool(phone_id and phone_id != "your_whatsapp_phone_number_id_here")
        )


settings = Settings()
AUDIO_SAMPLES_DIR.mkdir(parents=True, exist_ok=True)
