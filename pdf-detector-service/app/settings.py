"""Application settings loaded from environment variables."""
from __future__ import annotations

import os


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_positive_int(name: str, raw: str) -> int:
    try:
        value = int(raw)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{name} must be a positive integer") from exc
    if value <= 0:
        raise ValueError(f"{name} must be a positive integer")
    return value


class Settings:
    """Application settings with defaults suitable for local development."""

    cors_allowed_origins: list[str]
    cors_allow_credentials: bool
    cors_max_age: int
    api_key: str
    max_pdf_pages: int
    max_pdf_page_pixels: int
    max_pdf_page_dimension_px: int
    table_cell_detection_enabled: bool
    bracket_blank_detection_enabled: bool
    insertion_point_detection_enabled: bool
    long_line_decorative_filter_enabled: bool

    def __init__(self) -> None:
        raw = os.getenv("CORS_ALLOWED_ORIGINS", "")
        origins = (
            [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
            if raw
            else []
        )
        self.cors_allowed_origins = origins or ["http://localhost:3000"]

        self.cors_allow_credentials = _parse_bool(
            os.getenv("CORS_ALLOW_CREDENTIALS"), default=False
        )
        if "*" in self.cors_allowed_origins and self.cors_allow_credentials:
            raise ValueError(
                "CORS_ALLOWED_ORIGINS cannot contain '*' when "
                "CORS_ALLOW_CREDENTIALS=true"
            )

        raw_max_age = os.getenv("CORS_MAX_AGE", "600")
        try:
            self.cors_max_age = int(raw_max_age)
        except ValueError as exc:
            raise ValueError("CORS_MAX_AGE must be an integer") from exc

        # Optional shared secret for direct API calls (X-API-Key).
        # Empty means authentication is delegated to the reverse proxy/gateway
        # (or the service is used locally without auth).
        self.api_key = os.getenv("DETECTOR_API_KEY", "").strip()

        self.max_pdf_pages = _parse_positive_int(
            "MAX_PDF_PAGES", os.getenv("MAX_PDF_PAGES", "100")
        )
        self.max_pdf_page_pixels = _parse_positive_int(
            "MAX_PDF_PAGE_PIXELS", os.getenv("MAX_PDF_PAGE_PIXELS", "50000000")
        )
        self.max_pdf_page_dimension_px = _parse_positive_int(
            "MAX_PDF_PAGE_DIMENSION_PX", os.getenv("MAX_PDF_PAGE_DIMENSION_PX", "20000")
        )

        # E4 informal-field heuristics (independent opt-out flags).
        self.table_cell_detection_enabled = _parse_bool(
            os.getenv("TABLE_CELL_DETECTION_ENABLED"), default=True
        )
        self.bracket_blank_detection_enabled = _parse_bool(
            os.getenv("BRACKET_BLANK_DETECTION_ENABLED"), default=True
        )
        self.insertion_point_detection_enabled = _parse_bool(
            os.getenv("INSERTION_POINT_DETECTION_ENABLED"), default=True
        )
        self.long_line_decorative_filter_enabled = _parse_bool(
            os.getenv("LONG_LINE_DECORATIVE_FILTER_ENABLED"), default=True
        )


settings = Settings()
