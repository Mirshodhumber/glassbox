import json
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration, read from ``GLASSBOX_*`` environment variables."""

    model_config = SettingsConfigDict(env_prefix="GLASSBOX_", env_file=".env", extra="ignore")

    environment: str = "local"
    # Comma-separated ("https://a.com,https://b.com") or a JSON list.
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:3000"]
    max_active_runs: int = 3
    max_stored_runs: int = 200
    # SQLite file locally; in production e.g. postgresql+asyncpg://user:pass@host/glassbox
    database_url: str = "sqlite+aiosqlite:///./glassbox.db"
    # Apply database migrations on startup (one API instance; no separate release step).
    auto_migrate: bool = True
    # Record one real run on startup when there are none, so the flow viewer is never empty.
    seed_run: bool = True

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            text = value.strip()
            if text.startswith("["):
                return json.loads(text)
            return [origin.strip() for origin in text.split(",") if origin.strip()]
        return value
