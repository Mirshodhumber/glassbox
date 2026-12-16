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

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            text = value.strip()
            if text.startswith("["):
                return json.loads(text)
            return [origin.strip() for origin in text.split(",") if origin.strip()]
        return value
