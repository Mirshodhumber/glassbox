from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration, read from ``GLASSBOX_*`` environment variables."""

    model_config = SettingsConfigDict(env_prefix="GLASSBOX_", env_file=".env", extra="ignore")

    environment: str = "local"
    cors_origins: list[str] = ["http://localhost:3000"]
    max_active_runs: int = 3
    max_stored_runs: int = 200
