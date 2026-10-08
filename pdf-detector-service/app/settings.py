"""Application settings loaded from environment variables."""
from __future__ import annotations

import os


class Settings:
    """Application settings with defaults suitable for local development."""

    cors_allowed_origins: list[str]

    def __init__(self) -> None:
        raw = os.getenv("CORS_ALLOWED_ORIGINS", "")
        self.cors_allowed_origins = (
            [o.strip() for o in raw.split(",") if o.strip()]
            if raw
            else ["http://localhost:3000"]
        )


settings = Settings()
