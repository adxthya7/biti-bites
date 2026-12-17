from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"
    database_url: str = "postgresql+psycopg://biti:biti@localhost:5432/biti"
    jwt_secret: str = "dev-only-secret-change-me-please-32chars"
    jwt_minutes: int = 60 * 24
    cors_origins: str = "http://localhost:5173"
    frontend_url: str = "http://localhost:5173"
    anthropic_api_key: str = ""
    anthropic_model: str = ""
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "no-reply@example.com"
    sentry_dsn: str = ""
    rate_limit_per_minute: int = 120
    auth_rate_limit_per_minute: int = 10

    @property
    def sqlalchemy_url(self) -> str:
        url = self.database_url
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url

    def check_production(self) -> None:
        if self.environment == "production" and (
            self.jwt_secret.startswith("dev-only") or len(self.jwt_secret) < 32
        ):
            raise RuntimeError("Set a strong JWT_SECRET (32+ chars) in production")


@lru_cache
def get_settings() -> Settings:
    return Settings()
