"""Phase 5.1 — Real OCR Validation / Smoke Tests.

These are integration tests that require the real rapidocr-onnxruntime engine
and the regression PDF. They are skipped gracefully when the dependency or
PDF is unavailable (CI stability). Deterministic unit tests remain in
tests/unit/test_ocr_detector.py with MockOcrEngine.

Covers Steps A-F from Phase 5.1 spec.
"""
import math
import pathlib
import time

import fitz
import numpy as np
import pytest

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect
from app.services.candidate_fusion import fuse_candidates
from app.services.detector_service import DetectorService

# ---------------------------------------------------------------------------
# Helpers / fixtures
# ---------------------------------------------------------------------------

REGRESSION_CANDIDATES = [
    pathlib.Path("/Users/ildarurazbahtin/Downloads/Exercise _20251218_125654_0000.pdf"),
    pathlib.Path("pdf-detector-service/tests/fixtures/Exercise _20251218_125654_0000.pdf"),
    pathlib.Path("tests/fixtures/Exercise _20251218_125654_0000.pdf"),
    pathlib.Path("tests/fixtures/Exercise _20251204_112116_0000.pdf"),
]

def _regression_pdf_path() -> pathlib.Path | None:
    for p in REGRESSION_CANDIDATES:
        if p.exists():
            return p
    # also search absolute Downloads again with correct encoding
    try:
        alt = pathlib.Path("/Users/ildarurazbahtin/Downloads") / "Exercise _20251218_125654_0000.pdf"
        if alt.exists():
            return alt
    except Exception:
        pass
    return None

def _is_rapid_available() -> bool:
    try:
        import rapidocr_onnxruntime  # noqa: F401
        from rapidocr_onnxruntime import RapidOCR  # noqa: F401
        return True
    except Exception:
        return False

requires_rapid = pytest.mark.skipif(not _is_rapid_available(), reason="rapidocr-onnxruntime not installed")
requires_regression = pytest.mark.skipif(_regression_pdf_path() is None, reason="regression PDF not found")

# ---------------------------------------------------------------------------
# Test A — real OCR engine availability
# ---------------------------------------------------------------------------

@requires_rapid
def test_A_real_ocr_engine_availability():
    """Step 1-2: RapidOCR engine can be instantiated and processes an image."""
    from rapidocr_onnxruntime import RapidOCR

    engine = RapidOCR()
    # CPU image
    img = np.ones((100, 300, 3), dtype=np.uint8) * 255
    # cv2 may not be available; draw via numpy is enough for empty test, but we add text via cv2 if present
    try:
        import cv2
        cv2.putText(img, "HelloWorld", (10, 50), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 0), 2)
    except Exception:
        pass
    result, _ = engine(img)
    # Should return list (may be None); and not crash on CPU/no GPU
    assert result is None or isinstance(result, list)
    # If result has entries, structure is [bbox,text,conf]
    if result:
        assert len(result) > 0
        first = result[0]
        assert len(first) >= 2
        bbox, text = first[0], first[1]
        assert isinstance(bbox, list) and len(bbox) == 4
        assert isinstance(text, str)

@requires_rapid
def test_A_ocr_adapter_uses_real_engine():
    """Detector abstraction must use RapidOcrAdapter when available."""
    from app.detectors.ocr.ocr_detector import _default_ocr_engine

    eng = _default_ocr_engine()
    # With rapid installed, should NOT be StubOcrEngine
    assert eng.__class__.__name__ != "StubOcrEngine"
    assert hasattr(eng, "recognize")
    img = np.ones((50, 100, 3), dtype=np.uint8) * 255
    words = eng.recognize(img, "en")
    assert isinstance(words, list)

# ---------------------------------------------------------------------------
# Test B — real OCR output structure
# ---------------------------------------------------------------------------

@requires_rapid
@requires_regression
def test_B_real_ocr_output_structure_on_scanned_page():
    """Step 4: Raw OCR boxes for pageIndex=1 have expected structure and quality."""
    pdf_path = _regression_pdf_path()
    assert pdf_path is not None
    pdf_bytes = pdf_path.read_bytes()
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    # page 1 must be raster-only (native text empty) and image present
    assert len(doc) >= 2
    assert len(doc[1].get_images(full=True)) > 0
    # Render page 1
    from rapidocr_onnxruntime import RapidOCR
    engine = RapidOCR()
    page = doc[1]
    scale = DetectorConfig().scale
    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
    if pix.n == 3:
        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
    else:
        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 4)[:, :, :3]
    doc.close()
    result, _ = engine(img)
    assert result is not None and len(result) > 0, "OCR should detect text on scanned page"
    # Collect diagnostics
    words = []
    for line in result:
        bbox, text = line[0], line[1]
        conf = line[2] if len(line) > 2 else 0.9
        words.append((text, float(conf) if isinstance(conf, (int, float)) else 0.9, bbox))
    confs = [c for _, c, _ in words]
    assert len(words) >= 10, f"Expected >=10 OCR boxes on page 1, got {len(words)}"
    assert min(confs) >= 0.5, f"Low confidence {min(confs)}"
    assert max(confs) <= 1.0
    avg = sum(confs) / len(confs)
    assert 0.85 <= avg <= 1.0, f"Avg confidence {avg:.3f} out of expected range"
    # All bboxes finite and positive
    for _, _, bbox in words:
        for pt in bbox:
            assert math.isfinite(pt[0]) and math.isfinite(pt[1])

@requires_rapid
@requires_regression
def test_B_no_underscore_in_raw_ocr_but_gaps_exist():
    """Step 5: Real OCR does NOT return '____' as text; blanks are gaps between words."""
    pdf_path = _regression_pdf_path()
    assert pdf_path is not None
    from rapidocr_onnxruntime import RapidOCR
    data = pdf_path.read_bytes()
    doc = fitz.open(stream=data, filetype="pdf")
    engine = RapidOCR()
    scale = DetectorConfig().scale
    pix = doc[1].get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
    img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3) if pix.n == 3 else np.zeros((pix.height, pix.width, 3), dtype=np.uint8)
    result, _ = engine(img)
    doc.close()
    texts = [line[1] for line in result if len(line) >= 2] if result else []
    has_underscore_text = any("___" in t or t.strip() == "_" for t in texts)
    # RapidOCR should NOT transcribe the underline itself; the blank is whitespace gap
    assert not has_underscore_text, f"OCR unexpectedly returned underscore text: {texts}"

# ---------------------------------------------------------------------------
# Test C — real OCR scanned page regression (full pipeline)
# ---------------------------------------------------------------------------

@requires_rapid
@requires_regression
def test_C_real_ocr_scanned_page_fusion_produces_12():
    """Steps 3,6,7: Full pipeline on regression PDF.

    Before OCR: OpenCV 9, Vector 0, Text 0, Fusion 9 on page 1.
    With real OCR: OCR 9 via gap inference, Fused 12 (9 + 3 missing inline blanks).
    This is the critical Phase 5.1 regression assertion.
    """
    pdf_path = _regression_pdf_path()
    assert pdf_path is not None
    data = pdf_path.read_bytes()
    svc = DetectorService()
    opencv = svc.detect_candidates(data)
    vector = svc.detect_vector_candidates(data)
    textc = svc.detect_text_candidates(data)
    ocr = svc.detect_ocr_candidates(data)
    fused = svc.detect_fused_candidates(data)

    # Per-page breakdown helpers
    def on_page(cands, pi):
        return [c for c in cands if c.pageIndex == pi]

    # Overall
    assert len(vector) == 0, f"Vector should be 0 for scanned PDF, got {len(vector)}"
    assert len(textc) == 0, f"TextContext should be 0 for scanned PDF, got {len(textc)}"

    # Page 1 specifics
    assert len(on_page(opencv, 1)) == 9, f"OpenCV page1 expected 9, got {len(on_page(opencv,1))}"
    assert len(on_page(ocr, 1)) == 9, f"OCR page1 expected 9, got {len(on_page(ocr,1))}"
    assert len(on_page(fused, 1)) == 12, f"Fused page1 expected 12, got {len(on_page(fused,1))}"

    # Check that 3 OCR-only candidates exist (the missing blanks)
    # Count fused sources
    ocr_only = [c for c in on_page(fused, 1) if c.sources == ["OCR"]]
    opencv_only = [c for c in on_page(fused, 1) if c.sources == ["OPENCV"]]
    both = [c for c in on_page(fused, 1) if set(c.sources) == {"OCR", "OPENCV"}]
    assert len(ocr_only) == 3, f"Expected 3 OCR-only (new) fields, got {len(ocr_only)}: {ocr_only}"
    assert len(opencv_only) == 3, f"Expected 3 OPENCV-only fields, got {len(opencv_only)}"
    assert len(both) == 6, f"Expected 6 shared fused fields, got {len(both)}"

    # All fused candidates have provenance and valid rects
    for c in fused:
        assert c.sources
        assert c.rect.width > 0 and c.rect.height > 0
        assert 0.0 <= c.confidence <= 1.0
        assert math.isfinite(c.rect.x) and math.isfinite(c.rect.y)

# ---------------------------------------------------------------------------
# Test C2 — all 4 pages checked (Step 12)
# ---------------------------------------------------------------------------

@requires_rapid
@requires_regression
def test_C2_all_pages_behaviour():
    """Step 12: OCR behaves reasonably on all pages with different content."""
    pdf_path = _regression_pdf_path()
    assert pdf_path is not None
    data = pdf_path.read_bytes()
    svc = DetectorService()
    opencv = svc.detect_candidates(data)
    vector = svc.detect_vector_candidates(data)
    textc = svc.detect_text_candidates(data)
    ocr = svc.detect_ocr_candidates(data)
    fused = svc.detect_fused_candidates(data)

    def count_on(cands, pi): return len([c for c in cands if c.pageIndex == pi])

    # Table expectations from smoke run (allow small variance but check structure)
    # page0: vocab list — no blanks
    # page1: 9/0/0/9/12
    # page2: 6/0/0/0/6 (OCR finds 0 because gaps are not blank-like)
    # page3: 18/0/0/16/18
    expected = {
        0: {"opencv": 0, "ocr": 0, "fused": 0},
        1: {"opencv": 9, "ocr": 9, "fused": 12},
        2: {"opencv": 6, "ocr": 0, "fused": 6},
        3: {"opencv": 18, "ocr": 16, "fused": 18},
    }
    for pi, exp in expected.items():
        assert count_on(opencv, pi) == exp["opencv"], f"page {pi} opencv mismatch"
        assert count_on(ocr, pi) == exp["ocr"], f"page {pi} ocr mismatch {count_on(ocr,pi)} vs {exp['ocr']}"
        assert count_on(fused, pi) == exp["fused"], f"page {pi} fused mismatch"

    # Vector always 0 for this scanned doc
    assert len(vector) == 0
    assert len(textc) == 0

# ---------------------------------------------------------------------------
# Test D — OCR + OpenCV duplicate correctly fused (Step 8, 9)
# ---------------------------------------------------------------------------

def test_D_ocr_opencv_same_geometry_fuses_to_one():
    """Step 8: One physical field seen by both detectors must fuse to ONE."""
    cfg = DetectorConfig()
    a = PdfFieldCandidate(
        pageIndex=1,
        rect=PdfRect(x=100, y=200, width=80, height=10),
        candidateType="HORIZONTAL_LINE",
        sources=["OPENCV"],
        confidence=0.80,
        metadata={},
    )
    b = PdfFieldCandidate(
        pageIndex=1,
        rect=PdfRect(x=102, y=201, width=82, height=11),
        candidateType="INLINE_BLANK",
        sources=["OCR"],
        confidence=0.85,
        metadata={},
    )
    fused = fuse_candidates([a, b], cfg)
    assert len(fused) == 1
    assert set(fused[0].sources) == {"OPENCV", "OCR"}
    assert fused[0].confidence == 0.85  # max
    assert "fusionReason" in fused[0].metadata

@requires_rapid
@requires_regression
def test_D_real_duplicate_analysis_shared_count():
    """Step 9: On real PDF, OCR and OpenCV share ~6 fields, 3 OCR-only."""
    pdf_path = _regression_pdf_path()
    assert pdf_path is not None
    data = pdf_path.read_bytes()
    svc = DetectorService()
    fused = svc.detect_fused_candidates(data)
    # For page 1, fused already proves deduplication happened
    page1 = [c for c in fused if c.pageIndex == 1]
    # No duplicate geometry left unfused: all fused rects should be distant enough
    for i in range(len(page1)):
        for j in range(i + 1, len(page1)):
            a, b = page1[i], page1[j]
            # Heuristic: same page fields should not be within 5pt center distance with high overlap unless fused
            # If they were duplicates, they would have been fused, so verify none are close duplicates
            dx = abs((a.rect.x + a.rect.width/2) - (b.rect.x + b.rect.width/2))
            dy = abs((a.rect.y + a.rect.height/2) - (b.rect.y + b.rect.height/2))
            if dx < 5 and dy < 5:
                assert False, f"Duplicate unfused fields {a.rect} vs {b.rect}"

# ---------------------------------------------------------------------------
# Test E — OCR unavailable / disabled fallback (Step 14)
# ---------------------------------------------------------------------------

def test_E_ocr_disabled_graceful_fallback():
    """Step 14: Disabling OCR must not break other detectors."""
    doc = fitz.open()
    doc.new_page(width=595, height=842)
    doc[0].insert_text((50, 700), "Some content", fontsize=12)
    data = doc.tobytes()
    doc.close()

    cfg_off = DetectorConfig(ocr_enabled=False)
    svc_off = DetectorService(cfg_off)
    # Should return empty OCR but not crash, and fused from other detectors still works
    ocr_cands = svc_off.detect_ocr_candidates(data)
    assert ocr_cands == []
    fused = svc_off.detect_fused_candidates(data)
    assert isinstance(fused, list)

    # Also detector service direct with Stub
    from app.detectors.ocr.ocr_detector import OcrFieldDetector, StubOcrEngine

    det = OcrFieldDetector(DetectorConfig(ocr_enabled=True), ocr_engine=StubOcrEngine())
    # Stub returns [] even for scanned PDF; should not crash
    doc2 = fitz.open()
    p = doc2.new_page(width=595, height=842)
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
    try:
        p.insert_image(p.rect, pixmap=pix)
    except Exception:
        pass
    data2 = doc2.tobytes()
    doc2.close()
    assert det.detect(data2) == []

# ---------------------------------------------------------------------------
# Test F — digital page skip (Step 13)
# ---------------------------------------------------------------------------

@requires_rapid
def test_F_synthetic_digital_pdf_ocr_skipped_no_duplicate():
    """Step 13: Digital PDF with native text should skip OCR and avoid duplicate."""
    svc = DetectorService()
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 700), "More (3) ____________, the basic parts", fontsize=12)
    data = doc.tobytes()
    doc.close()

    text_cands = svc.detect_text_candidates(data)
    assert len(text_cands) == 1, f"TextContext should find 1, got {len(text_cands)}"
    ocr_cands = svc.detect_ocr_candidates(data)
    assert len(ocr_cands) == 0, f"OCR should be skipped on digital page, got {len(ocr_cands)}"
    fused = svc.detect_fused_candidates(data)
    assert len(fused) == 1, f"Fused should be 1 (no duplicate), got {len(fused)}"
    assert fused[0].sources == ["TEXT_CONTEXT"] or fused[0].sources == ["OPENCV"] or "TEXT_CONTEXT" in fused[0].sources

# ---------------------------------------------------------------------------
# Performance sanity (Step 11) — not strict, just ensures not absurd
# ---------------------------------------------------------------------------

@requires_rapid
@requires_regression
def test_performance_not_absurd():
    """Step 11: Whole-document OCR+fusion should complete in <15s on CPU."""
    pdf_path = _regression_pdf_path()
    assert pdf_path is not None
    data = pdf_path.read_bytes()
    svc = DetectorService()
    t0 = time.time()
    svc.detect_fused_candidates(data)
    elapsed = time.time() - t0
    # On Mac CPU we saw ~3-7s; allow 15s in CI
    assert elapsed < 15.0, f"Too slow: {elapsed:.1f}s"
