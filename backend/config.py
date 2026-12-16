from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "LIFEKEY API"
    environment: str = "development"
    database_url: str = "sqlite:///./lifekey.db"

    # WebAuthn / passkeys. Use "localhost" for local development.
    rp_id: str = "localhost"
    rp_name: str = "LIFEKEY"
    expected_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    session_ttl_seconds: int = 3600
    qr_session_ttl_seconds: int = 120

    stellar_horizon_url: str = "https://horizon-testnet.stellar.org"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def sqlalchemy_database_url(self) -> str:
        """Accept Render/Heroku-style postgres URLs and select the psycopg driver."""
        url = self.database_url
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        return url

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.expected_origins.split(",") if origin.strip()]

    @property
    def webauthn_origins(self) -> list[str]:
        return self.cors_origins


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
