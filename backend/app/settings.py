from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL


class Settings(BaseSettings):
    """Application settings loaded from the local backend/.env file."""

    db_user: str = "postgres"
    db_password: str
    db_host: str = "127.0.0.1"
    db_port: int = 5432
    db_name: str = "civiclens"
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"
    admin_session_secret: str | None = None
    admin_cookie_secure: bool = False
    admin_session_ttl_seconds: int = 14400
    openai_api_key: str | None = None
    openai_model: str = "gpt-6.2-astra"

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def database_url(self) -> URL:
        """Build the URL safely, including passwords with reserved characters."""
        return URL.create(
            drivername="postgresql+psycopg",
            username=self.db_user,
            password=self.db_password,
            host=self.db_host,
            port=self.db_port,
            database=self.db_name,
        )

    @property
    def allowed_origins(self) -> list[str]:
        """Return the explicit browser origins permitted to call the API."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
