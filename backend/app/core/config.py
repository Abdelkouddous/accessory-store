"""Application settings, read from environment variables (and an optional .env file)."""
from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Accessory Store API"
    environment: str = Field(default="development", description="development | test | production")

    # postgresql+psycopg://user:password@host:5432/dbname (plain postgres:// URLs are accepted too)
    database_url: str = "postgresql+psycopg://accessory:accessory@localhost:5432/accessory_store"

    # Auth: JWT for the admin dashboard. JWT_SECRET has no default on purpose in production.
    jwt_secret: str = Field(default="dev-only-change-me-dev-only-change-me", min_length=32)
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 8  # admin token in a browser tab: one working day (ADR-0003)

    # First admin account, created by `python -m app.seed` if it doesn't exist yet.
    admin_email: str = "admin@example.com"
    admin_password: str = "change-me-please"

    # Comma-separated list of browser origins allowed to call the API.
    cors_origins: str = "http://localhost:3000"

    # Rate limits (ADR-0005). Per address is generous: Algerian mobile customers often share one public IP.
    login_attempts_per_15_min: int = Field(default=10, ge=1)
    orders_per_ip_per_10_min: int = Field(default=15, ge=1)
    orders_per_phone_per_hour: int = Field(default=3, ge=1)

    # Telegram alert for each new order. Leave both empty to turn it off.
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""

    @field_validator("telegram_bot_token", "telegram_chat_id")
    @classmethod
    def _trim(cls, v: str) -> str:
        return v.strip()

    @field_validator("database_url")
    @classmethod
    def _use_psycopg_driver(cls, v: str) -> str:
        # Render/Heroku-style URLs use postgres:// or postgresql://; SQLAlchemy needs the driver name.
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    @property
    def telegram_enabled(self) -> bool:
        return bool(self.telegram_bot_token and self.telegram_chat_id)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def check_production_safety(self) -> None:
        """Refuse to start in production with development secrets."""
        if self.environment != "production":
            return
        if self.jwt_secret == "dev-only-change-me-dev-only-change-me":
            raise RuntimeError("JWT_SECRET must be set in production")
        if self.admin_password == "change-me-please":
            raise RuntimeError("ADMIN_PASSWORD must be set in production")


@lru_cache
def get_settings() -> Settings:
    return Settings()
