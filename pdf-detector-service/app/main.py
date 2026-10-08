from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.detect import router as detect_router
from app.api.detect_text import router as text_router
from app.api.pdf import router as pdf_router
from app.settings import settings

app = FastAPI(
    title="SchoolPoint PDF Detector",
    description="Detects blank input fields in flat/scanned PDF and raster image documents",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(pdf_router)
app.include_router(detect_router)
app.include_router(text_router)
