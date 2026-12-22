import json
from typing import Annotated, Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration, read from ``GLASSBOX_*`` environment variables."""

    model_config = SettingsConfigDict(env_prefix="GLASSBOX_", env_file=".env", extra="ignore")

    environment: str = "local"
    # Comma-separated ("https://a.com,https://b.com") or a JSON list.
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:3000"]
    # Also allow origins matching this pattern in full, for hosts that give each deploy an address.
    cors_origin_regex: str | None = None
    max_active_runs: int = 3
    # Live runs (training, or the token engine writing) one visitor may start in an hour. 0: any.
    live_runs_per_hour: int = 0
    # False on a public server: runs that contain what a visitor typed are left off the runs list.
    # They still open for anyone with their link.
    list_visitor_text: bool = True
    max_stored_runs: int = 200
    # SQLite file locally; in production e.g. postgresql+asyncpg://user:pass@host/glassbox
    database_url: str = "sqlite+aiosqlite:///./glassbox.db"
    # Apply database migrations on startup (one API instance; no separate release step).
    auto_migrate: bool = True
    # Record one real run on startup when there are none, so the flow viewer is never empty.
    seed_run: bool = True

    # Ask Glassbox. The Anthropic API key is read from ANTHROPIC_API_KEY, never from these settings.
    # None: the assistant is on when ANTHROPIC_API_KEY (or ANTHROPIC_AUTH_TOKEN) is set.
    assistant_enabled: bool | None = None
    assistant_model: str = "claude-sonnet-5-5"  # or claude-opus-5-5
    assistant_effort: Literal["low", "medium", "high"] = "low"
    assistant_max_tokens: int = 1500  # per model call
    assistant_daily_budget_usd: float = 0.50  # past it, the assistant switches to replays
    assistant_questions_per_hour: int = 10  # per visitor
    assistant_max_active: int = 3  # answers in progress at once
    # The header in which the host puts the visitor's address, overwriting anything the visitor sent
    # (Render, behind Cloudflare: CF-Connecting-IP). Only set it where the host does that.
    visitor_header: str | None = None
    # Otherwise: how many proxies in front of the API append to X-Forwarded-For. 0 trusts none and
    # counts visitors by the connecting address.
    trusted_proxy_hops: int = 0

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            text = value.strip()
            if text.startswith("["):
                return json.loads(text)
            return [origin.strip() for origin in text.split(",") if origin.strip()]
        return value
