"""ML field detector configuration (env-driven, Stage 1: shadow/benchmark).

    ML_FIELD_DETECTOR_ENABLED=false   # production inclusion (default OFF)
    ML_FIELD_DETECTOR_SHADOW=true     # shadow diagnostics (default ON)
    ML_FIELD_DETECTOR_MODEL_PATH=...  # path to model.onnx (default: unset)
    ML_FIELD_DETECTOR_CONFIDENCE=0.5  # min ML confidence kept as candidate
    ML_FIELD_DETECTOR_INPUT_SIZE=640  # square model input (letterboxed)

Stage 1 semantics:
    enabled=false            -> ML never touches final fields.
    shadow=true (+ model)    -> ML runs, results land ONLY in diagnostics.
    enabled=true,shadow=false(+ model) -> ML candidates join the pre-dedup
                               pool (experimental; requires benchmark evidence).
    no model file            -> provider unavailable, returns [], diagnostics
                               record ml_available=false. Never an error.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field


def _getenv_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _getenv_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return float(raw)
    except ValueError:
        return default


def _getenv_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw)
    except ValueError:
        return default


# Model class ids (training contract, see docs/ai/dataset-image-fields.md).
# Extend here (and in the model card) when RADIO/SIGNATURE/... are added —
# no detector-service rewrite required.
DEFAULT_CLASS_MAP: dict[int, str] = {
    0: "CHECKBOX",
    1: "TEXT_FIELD",
}


@dataclass(frozen=True)
class MLDetectorConfig:
    """Resolved ML detector settings."""

    enabled: bool = False
    shadow: bool = True
    model_path: str | None = None
    min_confidence: float = 0.5
    input_size: int = 640
    class_map: dict[int, str] = field(default_factory=lambda: dict(DEFAULT_CLASS_MAP))

    @property
    def active(self) -> bool:
        """Whether the provider may run at all (shadow or production)."""
        return self.enabled or self.shadow

    @classmethod
    def from_env(cls) -> "MLDetectorConfig":
        path = os.getenv("ML_FIELD_DETECTOR_MODEL_PATH", "").strip() or None
        conf = _getenv_float("ML_FIELD_DETECTOR_CONFIDENCE", 0.5)
        conf = max(0.0, min(1.0, conf))
        size = _getenv_int("ML_FIELD_DETECTOR_INPUT_SIZE", 640)
        size = max(128, min(2048, size))
        return cls(
            enabled=_getenv_bool("ML_FIELD_DETECTOR_ENABLED", False),
            shadow=_getenv_bool("ML_FIELD_DETECTOR_SHADOW", True),
            model_path=path,
            min_confidence=conf,
            input_size=size,
        )
