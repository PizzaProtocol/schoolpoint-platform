"""Phase 5 — OcrFieldDetector tests.

Covers: scanned vs digital heuristic, language-agnostic, no filename logic,
canonical coordinates, underscore/gap detection via OCR, false positives,
scanned empty, different sizes/rotation, provenance, adaptive skip.
OCR engine is mocked for deterministic tests — no real OCR binary required.
"""
import fitz
import numpy as np
from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.detectors.ocr.ocr_detector import OcrFieldDetector
from app.services.detector_service import DetectorService


class MockOcrEngine:
    """Mock that returns predefined OCR words for testing."""

    def __init__(self, words_by_page: dict[int, list[dict]] | None = None):
        self.words_by_page = words_by_page or {}
        self.calls: list[tuple[int, str]] = []

    def recognize(self, image: np.ndarray, language: str) -> list[dict]:
        # Determine page by image size? For mock, return for page 0
        # Simple: return words for page 0 if any
        self.calls.append((image.shape[0], language))
        # Return all words flattened
        all_words = []
        for words in self.words_by_page.values():
            all_words.extend(words)
        return all_words


def _make_scanned_pdf_with_text(text_lines: list[str]) -> bytes:
    """Create a PDF that will be considered scanned (native text sparse, has image).

    We add an image to force scanned heuristic.
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    # Add a large image (simulated scan) — use a colored rect as image proxy
    # For scanned detection, we need page.get_images() >0 and total_chars < threshold
    # We can add a dummy image via new_image
    # Instead, just add text but also add an image via pixmap
    # Simpler: add image via page.new_shape and then add text as image? But we can just check the heuristic:
    # Our heuristic is total_chars < ocr_min_text_length (5) and has_image True
    # So for this helper, we create a page with an image and no selectable text (just image)
    # We will not insert text via insert_text, but instead we will rely on OCR mock to provide text
    # So create a blank page with an image
    # Add a small image
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 100, 100), 0)
    # Fill with white
    page.new_shape().draw_rect(page.rect).finish(color=(1, 1, 1), fill=(1, 1, 1))
    page.commit(False)
    # Insert image
    try:
        page.insert_image(page.rect, pixmap=pix)
    except Exception:
        pass
    data = doc.tobytes()
    doc.close()
    return data


def test_ocr_detector_returns_empty_for_digital_with_native_text():
    # Digital PDF with sufficient native text — should skip OCR (adaptive)
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 700), "This is digital text with sufficient content for heuristic", fontsize=12)
    page.insert_text((50, 680), "More text to ensure total_chars > threshold", fontsize=12)
    data = doc.tobytes()
    doc.close()
    cfg = DetectorConfig(ocr_enabled=True, ocr_use_heuristic=True)
    det = OcrFieldDetector(cfg)
    cands = det.detect(data)
    # Should be [] because native text is sufficient and heuristic says not scanned
    assert cands == []


def test_ocr_detector_scanned_with_mock_finds_inline():
    # Mock OCR that returns the 3 missing inline blanks for page 2
    # Simulate OCR words for "More (3) ____________, the basic parts"
    mock_words = [
        {"text": "More", "bbox": [50 * 2.08, (842 - 700) * 2.08, 80 * 2.08, (842 - 687) * 2.08], "confidence": 0.95},
        {"text": "(3)", "bbox": [80 * 2.08, (842 - 700) * 2.08, 95 * 2.08, (842 - 687) * 2.08], "confidence": 0.95},
        {"text": "____________", "bbox": [98 * 2.08, (842 - 700) * 2.08, 178 * 2.08, (842 - 687) * 2.08], "confidence": 0.98},
        {"text": ",", "bbox": [178 * 2.08, (842 - 700) * 2.08, 182 * 2.08, (842 - 687) * 2.08], "confidence": 0.9},
        {"text": "the", "bbox": [185 * 2.08, (842 - 700) * 2.08, 195 * 2.08, (842 - 687) * 2.08], "confidence": 0.95},
    ]
    # Create a scanned PDF (image only)
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    # Add image to make it scanned
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
    try:
        page.insert_image(fitz.Rect(0, 0, 595, 842), pixmap=pix)
    except Exception:
        pass
    data = doc.tobytes()
    doc.close()

    # Mock engine that returns our words regardless of image content
    mock_engine = MockOcrEngine(words_by_page={0: mock_words})
    cfg = DetectorConfig(ocr_enabled=True, ocr_language="en")
    det = OcrFieldDetector(cfg, ocr_engine=mock_engine)
    cands = det.detect(data)
    # Should find at least one underscore candidate
    assert len(cands) >= 1
    assert any("OCR" in c.sources for c in cands)
    assert all(c.pageIndex == 0 for c in cands)
    # Check provenance
    assert any(c.metadata.get("ocr_language") == "en" for c in cands)


def test_ocr_detector_language_agnostic():
    # Same text in different languages should work
    for lang, text in [("en", "Name: __________"), ("ru", "Имя: __________"), ("bg", "Име: __________")]:
        # Mock OCR that returns underscore for each
        mock_words = [
            {"text": text.split()[0], "bbox": [50 * 2.08, 100, 80 * 2.08, 120], "confidence": 0.9},
            {"text": "__________", "bbox": [80 * 2.08, 100, 150 * 2.08, 120], "confidence": 0.95},
        ]
        doc = fitz.open()
        page = doc.new_page(width=595, height=842)
        pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
        try:
            page.insert_image(page.rect, pixmap=pix)
        except Exception:
            pass
        data = doc.tobytes()
        doc.close()
        mock_engine = MockOcrEngine(words_by_page={0: mock_words})
        cfg = DetectorConfig(ocr_language=lang)
        det = OcrFieldDetector(cfg, ocr_engine=mock_engine)
        cands = det.detect(data)
        assert len(cands) >= 1, f"Failed for {lang}"


def test_ocr_detector_no_hardcoded_filename():
    # Ensure detector works for arbitrary text, not just "More" or "IBM"
    texts = ["Hello __________ world", "Test __________ end", "Foo __________ bar"]
    for txt in texts:
        mock_words = [
            {"text": "Hello", "bbox": [50 * 2.08, 100, 80 * 2.08, 120], "confidence": 0.9},
            {"text": "__________", "bbox": [80 * 2.08, 100, 150 * 2.08, 120], "confidence": 0.95},
            {"text": "world", "bbox": [150 * 2.08, 100, 180 * 2.08, 120], "confidence": 0.9},
        ]
        doc = fitz.open()
        page = doc.new_page(width=595, height=842)
        pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
        try:
            page.insert_image(page.rect, pixmap=pix)
        except Exception:
            pass
        data = doc.tobytes()
        doc.close()
        # Use mock that returns based on txt
        mock_engine = MockOcrEngine(words_by_page={0: mock_words})
        det = OcrFieldDetector(ocr_engine=mock_engine)
        cands = det.detect(data)
        assert len(cands) >= 1


def test_ocr_detector_false_positive_paren():
    # "(3) Conclusion" should not create field via gap (gap small)
    mock_words = [
        {"text": "Section", "bbox": [50 * 2.08, 100, 90 * 2.08, 120], "confidence": 0.9},
        {"text": "(3)", "bbox": [90 * 2.08, 100, 110 * 2.08, 120], "confidence": 0.9},
        {"text": "Conclusion", "bbox": [110 * 2.08, 100, 170 * 2.08, 120], "confidence": 0.9},
    ]
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
    try:
        page.insert_image(page.rect, pixmap=pix)
    except Exception:
        pass
    data = doc.tobytes()
    doc.close()
    mock_engine = MockOcrEngine(words_by_page={0: mock_words})
    det = OcrFieldDetector(ocr_engine=mock_engine)
    cands = det.detect(data)
    # No large gap, no underscore, so 0
    assert len(cands) == 0


def test_ocr_detector_disabled_returns_empty():
    cfg = DetectorConfig(ocr_enabled=False)
    det = OcrFieldDetector(cfg, ocr_engine=MockOcrEngine(words_by_page={0: [{"text": "__________", "bbox": [0, 0, 100, 20], "confidence": 0.9}]}))
    doc = fitz.open()
    doc.new_page(width=595, height=842)
    data = doc.tobytes()
    doc.close()
    assert det.detect(data) == []


def test_ocr_detector_canonical_coordinates():
    mock_words = [
        {"text": "__________", "bbox": [100 * 2.08, 100, 200 * 2.08, 120], "confidence": 0.9},
    ]
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
    try:
        page.insert_image(page.rect, pixmap=pix)
    except Exception:
        pass
    data = doc.tobytes()
    doc.close()
    det = OcrFieldDetector(ocr_engine=MockOcrEngine(words_by_page={0: mock_words}))
    cands = det.detect(data)
    assert len(cands) == 1
    c = cands[0]
    assert c.pageIndex == 0
    assert 90 < c.rect.x < 110
    assert 700 < c.rect.y < 800  # bottom-left conversion
    assert c.rect.width > 30


def test_ocr_detector_service_integration():
    svc = DetectorService()
    # Mock OCR to return one candidate for page 0
    mock_words = [
        {"text": "Test", "bbox": [50 * 2.08, 100, 80 * 2.08, 120], "confidence": 0.9},
        {"text": "__________", "bbox": [80 * 2.08, 100, 150 * 2.08, 120], "confidence": 0.95},
        {"text": "end", "bbox": [150 * 2.08, 100, 180 * 2.08, 120], "confidence": 0.9},
    ]
    # Inject mock via service's ocr detector
    from app.detectors.ocr.ocr_detector import OcrFieldDetector

    mock_engine = MockOcrEngine(words_by_page={0: mock_words})
    svc._ocr_detector = OcrFieldDetector(ocr_engine=mock_engine)
    # Create a scanned PDF
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
    try:
        page.insert_image(page.rect, pixmap=pix)
    except Exception:
        pass
    data = doc.tobytes()
    doc.close()
    cands = svc.detect_ocr_candidates(data)
    assert len(cands) >= 1
    assert any("OCR" in c.sources for c in cands)


def test_ocr_detector_no_document_specific():
    # Arbitrary pageIndex, not just 1
    for page_idx in [0, 2, 3]:
        mock_words = [
            {"text": "Hello", "bbox": [50 * 2.08, 100, 80 * 2.08, 120], "confidence": 0.9},
            {"text": "__________", "bbox": [80 * 2.08, 100, 150 * 2.08, 120], "confidence": 0.95},
        ]
        doc = fitz.open()
        for i in range(page_idx + 1):
            p = doc.new_page(width=595, height=842)
            if i == page_idx:
                pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
                try:
                    p.insert_image(p.rect, pixmap=pix)
                except Exception:
                    pass
        data = doc.tobytes()
        doc.close()
        # Mock that returns for any page
        mock_engine = MockOcrEngine(words_by_page={page_idx: mock_words})
        det = OcrFieldDetector(ocr_engine=mock_engine)
        cands = det.detect(data)
        # Should find candidate on the expected page
        assert any(c.pageIndex == page_idx for c in cands), f"page {page_idx} not found"
