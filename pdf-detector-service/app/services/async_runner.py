from __future__ import annotations

import asyncio
from collections.abc import Callable
from typing import Any, TypeVar

T = TypeVar("T")


class DetectionTimeoutError(Exception):
    """Raised when a blocking detector/OCR call exceeds its timeout."""

    def __init__(self, timeout_ms: int) -> None:
        super().__init__(f"Operation exceeded {timeout_ms}ms timeout")
        self.timeout_ms = timeout_ms


async def run_blocking_with_timeout(
    fn: Callable[..., T],
    *args: Any,
    timeout_ms: int,
    **kwargs: Any,
) -> T:
    """Run a CPU/IO-blocking function in a worker thread with a hard timeout.

    Keeps the FastAPI event loop free while bounding detector/OCR execution.
    """
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(fn, *args, **kwargs),
            timeout=max(0.001, timeout_ms / 1000),
        )
    except asyncio.TimeoutError as exc:
        raise DetectionTimeoutError(timeout_ms) from exc
