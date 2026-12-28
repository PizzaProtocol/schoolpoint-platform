from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "fixtures")
ALLOWED_ORIGIN = "http://localhost:3000"
FOREIGN_ORIGIN = "https://evil.example"
API_KEY = "test-secret-key"


def _make_app(monkeypatch: pytest.MonkeyPatch, *, api_key: str = "") -> TestClient:
    monkeypatch.setenv(
        "CORS_ALLOWED_ORIGINS", f"{ALLOWED_ORIGIN},https://schoolpoint.example"
    )
    monkeypatch.setenv("CORS_ALLOW_CREDENTIALS", "false")
    monkeypatch.setenv("CORS_MAX_AGE", "600")
    monkeypatch.setenv("DETECTOR_API_KEY", api_key)
    return TestClient(create_app(Settings()))


def _simple_pdf() -> bytes:
    with open(os.path.join(FIXTURES_DIR, "simple_underline.pdf"), "rb") as stream:
        return stream.read()


def _assert_cors_headers(response, origin: str = ALLOWED_ORIGIN) -> None:
    assert response.headers["access-control-allow-origin"] == origin
    assert "origin" in response.headers.get("vary", "").lower()
    assert "access-control-allow-credentials" not in response.headers


class TestCorsPreflight:
    def test_allowed_origin_preflight_succeeds_without_auth(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        client = _make_app(monkeypatch, api_key=API_KEY)
        response = client.options(
            "/api/detect-fields",
            headers={
                "Origin": ALLOWED_ORIGIN,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type,x-api-key",
            },
        )
        assert response.status_code in (200, 204)
        assert response.status_code != 401
        _assert_cors_headers(response)
        assert "post" in response.headers["access-control-allow-methods"].lower()
        allow_headers = response.headers["access-control-allow-headers"].lower()
        assert "content-type" in allow_headers
        assert "x-api-key" in allow_headers
        assert response.headers["access-control-max-age"] == "600"
        assert "www-authenticate" not in response.headers

    def test_foreign_origin_preflight_rejected_without_allow_origin(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        client = _make_app(monkeypatch)
        response = client.options(
            "/api/detect-fields",
            headers={
                "Origin": FOREIGN_ORIGIN,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert response.status_code == 400
        assert "access-control-allow-origin" not in response.headers
        assert "origin" in response.headers.get("vary", "").lower()


class TestApiKeyAuth:
    def test_post_without_key_returns_401_with_cors_headers(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        client = _make_app(monkeypatch, api_key=API_KEY)
        response = client.post(
            "/api/detect-fields",
            headers={"Origin": ALLOWED_ORIGIN},
            files={"file": ("test.pdf", _simple_pdf(), "application/pdf")},
        )
        assert response.status_code == 401
        assert response.json()["detail"]["code"] == "UNAUTHORIZED"
        assert response.headers["www-authenticate"] == "ApiKey"
        _assert_cors_headers(response)

    def test_post_with_invalid_key_returns_401_with_cors_headers(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        client = _make_app(monkeypatch, api_key=API_KEY)
        response = client.post(
            "/api/detect-fields",
            headers={"Origin": ALLOWED_ORIGIN, "X-API-Key": "wrong-key"},
            files={"file": ("test.pdf", _simple_pdf(), "application/pdf")},
        )
        assert response.status_code == 401
        _assert_cors_headers(response)

    def test_post_with_valid_key_succeeds(self, monkeypatch: pytest.MonkeyPatch) -> None:
        client = _make_app(monkeypatch, api_key=API_KEY)
        response = client.post(
            "/api/detect-fields",
            headers={"Origin": ALLOWED_ORIGIN, "X-API-Key": API_KEY},
            files={"file": ("test.pdf", _simple_pdf(), "application/pdf")},
        )
        assert response.status_code == 200
        _assert_cors_headers(response)


class TestCorsHeadersOnErrors:
    def test_422_has_cors_headers(self, monkeypatch: pytest.MonkeyPatch) -> None:
        client = _make_app(monkeypatch)
        response = client.post(
            "/api/detect-fields",
            headers={"Origin": ALLOWED_ORIGIN},
            files={"file": ("empty.pdf", b"", "application/pdf")},
        )
        assert response.status_code == 422
        _assert_cors_headers(response)

    def test_404_has_cors_headers(self, monkeypatch: pytest.MonkeyPatch) -> None:
        client = _make_app(monkeypatch)
        response = client.get(
            "/api/does-not-exist",
            headers={"Origin": ALLOWED_ORIGIN},
        )
        assert response.status_code == 404
        _assert_cors_headers(response)

    def test_500_has_cors_headers(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        client = _make_app(monkeypatch)
        import app.api.detect as detect_module

        def _boom(_data: bytes):
            raise RuntimeError("boom")

        monkeypatch.setattr(
            detect_module._detector_service, "detect_all", _boom
        )
        response = client.post(
            "/api/detect-fields",
            headers={"Origin": ALLOWED_ORIGIN},
            files={"file": ("test.pdf", _simple_pdf(), "application/pdf")},
        )
        assert response.status_code == 500
        _assert_cors_headers(response)


class TestSettings:
    def test_origins_are_parsed_from_comma_separated_env(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setenv(
            "CORS_ALLOWED_ORIGINS",
            "https://schoolpoint.example, https://admin.schoolpoint.example/",
        )
        settings = Settings()
        assert settings.cors_allowed_origins == [
            "https://schoolpoint.example",
            "https://admin.schoolpoint.example",
        ]

    def test_wildcard_with_credentials_is_rejected(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setenv("CORS_ALLOWED_ORIGINS", "*")
        monkeypatch.setenv("CORS_ALLOW_CREDENTIALS", "true")
        with pytest.raises(ValueError):
            Settings()
