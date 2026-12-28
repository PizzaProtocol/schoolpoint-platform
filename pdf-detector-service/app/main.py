import logging
import secrets

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.datastructures import Headers

from app.api.detect import router as detect_router
from app.api.detect_text import router as text_router
from app.api.pdf import router as pdf_router
from app.settings import Settings, settings

logger = logging.getLogger(__name__)

PROTECTED_API_PATHS = frozenset(
    {
        "/api/detect-fields",
        "/api/pdf/detect-fields",
        "/api/detect-text",
    }
)


class ApiKeyMiddleware:
    """Require X-API-Key on detector endpoints when DETECTOR_API_KEY is set.

    This middleware is mounted *inside* CORSMiddleware, so:
    - CORS preflight OPTIONS is answered by CORSMiddleware before auth runs;
    - 401 responses still receive Access-Control-Allow-Origin / Vary headers.
    """

    def __init__(self, app, api_key: str) -> None:
        self.app = app
        self.api_key = api_key

    async def __call__(self, scope, receive, send) -> None:
        if (
            self.api_key
            and scope["type"] == "http"
            and scope["method"] != "OPTIONS"
            and scope["path"] in PROTECTED_API_PATHS
        ):
            headers = Headers(scope=scope)
            supplied = headers.get("x-api-key")
            if not supplied or not secrets.compare_digest(
                supplied.encode("utf-8"), self.api_key.encode("utf-8")
            ):
                response = JSONResponse(
                    status_code=401,
                    content={
                        "detail": {
                            "code": "UNAUTHORIZED",
                            "message": "Missing or invalid API key",
                        }
                    },
                    headers={"WWW-Authenticate": "ApiKey"},
                )
                await response(scope, receive, send)
                return
        await self.app(scope, receive, send)


def create_app(settings_override: Settings | None = None) -> FastAPI:
    cfg = settings_override or settings
    if not cfg.api_key:
        logger.warning(
            "DETECTOR_API_KEY is not set: pdf-detector-service is running WITHOUT "
            "request authentication (X-API-Key is not required). Configure "
            "DETECTOR_API_KEY and keep this service behind the SchoolPoint backend "
            "proxy / trusted private network."
        )
    app = FastAPI(
        title="SchoolPoint PDF Detector",
        description="Detects blank input fields in flat/scanned PDF and raster image documents",
        version="0.1.0",
    )

    # Starlette inserts each add_middleware() call at index 0, so the last
    # added middleware is outermost. Add auth first and CORS last: CORS must
    # wrap auth to keep CORS headers on 401 and to answer OPTIONS before auth.
    app.add_middleware(ApiKeyMiddleware, api_key=cfg.api_key)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_allowed_origins,
        allow_credentials=cfg.cors_allow_credentials,
        allow_methods=["*"],
        allow_headers=["*"],
        max_age=cfg.cors_max_age,
    )

    app.include_router(pdf_router)
    app.include_router(detect_router)
    app.include_router(text_router)
    return app


app = create_app()
