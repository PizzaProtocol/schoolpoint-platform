from __future__ import annotations

import logging
import time

import fitz
import pytest
from fastapi.testclient import TestClient

from app.exceptions import PdfLimitExceededError
from app.main import create_app
from app.services.pdf_renderer import render_page_to_grayscale, render_pdf_pages_to_grayscale
from app.settings import Settings, settings


def _make_pdf(pages: int = 1, width: float = 595, height: float = 842) -> bytes:
    doc = fitz.open()
    try:
        for _ in range(pages):
            doc.new_page(width=width, height=height)
        return doc.tobytes()
    finally:
        doc.close()


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("DETECTOR_API_KEY", "")
    monkeypatch.setenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000")
    monkeypatch.setattr(settings, "max_pdf_pages", 100)
    monkeypatch.setattr(settings, "max_pdf_page_pixels", 50_000_000)
    monkeypatch.setattr(settings, "max_pdf_page_dimension_px", 20_000)
    return TestClient(create_app(Settings()))


class TestPdfSafetyLimits:
    def test_settings_parse_limits_from_env(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("MAX_PDF_PAGES", "7")
        monkeypatch.setenv("MAX_PDF_PAGE_PIXELS", "12345")
        monkeypatch.setenv("MAX_PDF_PAGE_DIMENSION_PX", "999")
        cfg = Settings()
        assert cfg.max_pdf_pages == 7
        assert cfg.max_pdf_page_pixels == 12345
        assert cfg.max_pdf_page_dimension_px == 999

    def test_invalid_limit_env_is_rejected(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("MAX_PDF_PAGES", "0")
        with pytest.raises(ValueError, match="MAX_PDF_PAGES"):
            Settings()

    def test_too_many_pages_rejected_on_all_pdf_endpoints(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(settings, "max_pdf_pages", 2)
        pdf = _make_pdf(pages=3)
        for path in ("/api/detect-fields", "/api/pdf/detect-fields", "/api/detect-text"):
            response = client.post(
                path,
                files={"file": ("many.pdf", pdf, "application/pdf")},
            )
            assert response.status_code == 413, (path, response.text)
            assert response.json()["detail"]["code"] == "PDF_TOO_MANY_PAGES"

    def test_oversized_page_rejected_before_rendering(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        # 5000x5000pt @ 150 DPI ≈ 108M px > default 50M limit.
        pdf = _make_pdf(pages=1, width=5000, height=5000)
        for path in ("/api/detect-fields", "/api/pdf/detect-fields", "/api/detect-text"):
            response = client.post(
                path,
                files={"file": ("huge.pdf", pdf, "application/pdf")},
            )
            assert response.status_code == 413, (path, response.text)
            assert response.json()["detail"]["code"] == "PDF_PAGE_TOO_LARGE"

    def test_renderer_direct_limits(self, monkeypatch: pytest.MonkeyPatch) -> None:
        pdf = _make_pdf(pages=3, width=100, height=100)
        monkeypatch.setattr(settings, "max_pdf_pages", 1)
        with pytest.raises(PdfLimitExceededError) as exc_info:
            list(render_pdf_pages_to_grayscale(pdf))
        assert exc_info.value.code == "PDF_TOO_MANY_PAGES"

        monkeypatch.setattr(settings, "max_pdf_pages", 10)
        huge = _make_pdf(pages=1, width=4000, height=4000)
        with pytest.raises(PdfLimitExceededError) as exc_info2:
            render_page_to_grayscale(huge, 0)
        assert exc_info2.value.code == "PDF_PAGE_TOO_LARGE"


class TestLegacyPdfEndpointTimeout:
    def test_legacy_detect_all_uses_timeout_and_returns_504(
        self, client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        import app.api.pdf as pdf_api

        monkeypatch.setattr(pdf_api, "DETECTION_TIMEOUT_MS", 20)

        def slow_detect(_pdf_bytes: bytes):
            time.sleep(0.25)
            return [], {}

        monkeypatch.setattr(pdf_api._detector_service, "detect_all", slow_detect)
        pdf = _make_pdf(pages=1)
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("slow.pdf", pdf, "application/pdf")},
        )
        assert response.status_code == 504
        assert response.json()["detail"]["code"] == "DETECTION_TIMEOUT"


class TestApiKeyWarningAndProtection:
    def test_startup_warns_when_api_key_missing(
        self, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
    ) -> None:
        monkeypatch.setenv("DETECTOR_API_KEY", "")
        with caplog.at_level(logging.WARNING):
            create_app(Settings())
        assert any("DETECTOR_API_KEY is not set" in record.getMessage() for record in caplog.records)

    def test_detect_text_requires_api_key_when_configured(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setenv("DETECTOR_API_KEY", "secret-key")
        monkeypatch.setenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000")
        secured_client = TestClient(create_app(Settings()))
        response = secured_client.post(
            "/api/detect-text",
            files={"file": ("doc.pdf", _make_pdf(1), "application/pdf")},
        )
        assert response.status_code == 401
        assert response.json()["detail"]["code"] == "UNAUTHORIZED"
