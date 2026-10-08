"""Scan-aware PDF detection composition layer (Phase 10).

Purpose
-------
The PDF pipeline (``DetectorService.detect_all``) is built for *digital*
PDFs: OpenCV, VECTOR, TEXT_CONTEXT, DOTTED, UNDERSCORE and CHECKBOX all
operate on native content or the raw rendered page. Scanned worksheets —
where each page is an embedded raster and native text is absent — largely
fall through those detectors, so nearly-empty results come back for pages
that visibly contain answer blanks.

This package composes the existing IMAGE-side raster detectors into a new
per-page path used only for pages that a deterministic classifier labels
RASTER or MIXED:

- ``app.detectors.image.LineBlankImageFieldDetector`` — geometry-first
  TEXT_FIELD blanks (solid / dashed / fragmented horizontal rules);
- the shared grayscale checkbox raster path
  (``CheckboxDetector._raster_page_candidates``) already used by the PDF
  CHECKBOX pipeline, applied on the enhanced render for faint-border boxes;
- OCR-as-context from the already-computed ``TextLayer`` (never a new OCR
  engine, never geometry decisions, never removals).

Sanctioned boundary exception
-----------------------------
``app/detectors/scan/`` is the ONLY layer outside ``app/detectors/image/``
authorized to import ``app.detectors.image.text_field_detector`` and
``app.detectors.image.rules`` helpers. The vector/digital PDF pipeline must
not depend on ``app/detectors/image/`` directly. This package is a thin
composition/orchestration layer: it does not copy any IMAGE detector
internals and does not introduce a new coordinate system / fusion engine /
OCR engine / ML model.

Coordinate contract
-------------------
Shape is preserved end-to-end (shape-preserving CLAHE only — no resize,
deskew or perspective), so candidate rects are produced directly in
canonical PDF points (bottom-left origin) via the same ``dpi/72`` render
scale the existing PDF detectors use. No inverse mapping is required.

Safety
------
- DIGITAL and blank/ambiguous pages are never touched (existing pipeline).
- The toggle ``DetectorConfig.scan_aware_detection_enabled`` is the master
  kill switch; ``False`` reproduces the pre-scan baseline exactly.
- New fields are emitted as ``source="LINEBLANK"`` (TEXT) and
  ``"CHECKBOX"`` (recovered faint boxes) and flow through the existing
  ``_deduplicate_fields`` and grouping; ``LINEBLANK`` has the lowest dedup
  priority so it never displaces an existing detector's candidate.
- No module-level mutable request state; one request-local instance per
  ``DetectorService``.
"""
from app.detectors.scan.pipeline import ScanAwarePdfDetector

__all__ = ["ScanAwarePdfDetector"]