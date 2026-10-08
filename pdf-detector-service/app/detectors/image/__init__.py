"""IMAGE-only field detection providers.

Stage 1 (benchmark/shadow): OpenCV provider = production, ML provider = shadow.
PDF pipeline never imports from this package.
"""
from __future__ import annotations

from app.detectors.image.base import ImageFieldCandidate, ImageFieldDetector

__all__ = ["ImageFieldCandidate", "ImageFieldDetector"]
