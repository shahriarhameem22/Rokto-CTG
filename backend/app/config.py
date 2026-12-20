"""All settings come from environment variables (see .env.example)."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"  # "production" on Render
    database_url: str = "postgresql://postgres@localhost:5432/rokto"
    redis_url: str = ""
    secret_key: str = "dev-only-secret-change-me-in-production-please"
    document_key: str = ""  # Encrypts uploaded documents. Never change it once in use.
    frontend_url: str = "http://localhost:3000"
    run_worker_in_web: bool = True

    admin_email: str = ""
    admin_password: str = ""

    brevo_api_key: str = ""
    email_from: str = ""

    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = ""

    anthropic_api_key: str = ""
    anthropic_model: str = "claude-haiku-5-5"

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def sqlalchemy_url(self) -> str:
        url = self.database_url
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url

    def check(self) -> None:
        """Refuse to start in production with unsafe settings."""
        if not self.is_production:
            return
        if self.secret_key.startswith("dev-only") or len(self.secret_key) < 32:
            raise RuntimeError("SECRET_KEY must be a random value of 32+ characters")
        if len(self.document_key) < 32:
            raise RuntimeError("DOCUMENT_KEY must be a random value of 32+ characters")


@lru_cache
def get_settings() -> Settings:
    return Settings()
