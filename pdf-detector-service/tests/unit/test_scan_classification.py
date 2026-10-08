"""Unit tests for the scan-aware page classifier (pure signal-level)."""
import pytest

from app.detectors.scan.classification import (
    PageClassifier,
    PageKind,
    PageSignals,
)


def _sig(*, native_words=0, native_chars=0, image_blocks=0, image_coverage=0.0,
         drawing_items=0, ink_coverage=0.0, ocr_words=0) -> PageSignals:
    return PageSignals(
        page_index=0,
        native_words=native_words,
        native_chars=native_chars,
        image_blocks=image_blocks,
        image_coverage_ratio=image_coverage,
        drawing_items=drawing_items,
        ink_coverage=ink_coverage,
        ocr_words=ocr_words,
    )


@pytest.fixture()
def classifier() -> PageClassifier:
    return PageClassifier()


class TestClassification:
    def test_blank_page_is_digital(self, classifier):
        assert classifier.classify(_sig()) == PageKind.DIGITAL

    def test_blank_with_tiny_speck_is_digital(self, classifier):
        # below INK_CONTENT_MIN is noise, docs treat it as blank -> digital
        assert classifier.classify(_sig(ink_coverage=0.0001)) == PageKind.DIGITAL

    def test_meaningful_native_text_no_image_is_digital(self, classifier):
        assert classifier.classify(
            _sig(native_words=12, native_chars=60, ink_coverage=0.004)
        ) == PageKind.DIGITAL

    def test_scanned_page_is_raster(self, classifier):
        assert classifier.classify(
            _sig(image_blocks=1, image_coverage=0.98, ink_coverage=0.03)
        ) == PageKind.RASTER

    def test_embedded_photo_smaller_than_scan_gate_stays_digital(self, classifier):
        # image present but covers < RASTER_MIN_IMAGE_RATIO -> ambiguous fallback
        assert classifier.classify(
            _sig(image_blocks=1, image_coverage=0.1, ink_coverage=0.02)
        ) == PageKind.DIGITAL

    def test_native_text_plus_full_page_image_is_mixed(self, classifier):
        assert classifier.classify(
            _sig(native_words=20, native_chars=120, image_blocks=1,
                 image_coverage=0.6, ink_coverage=0.02)
        ) == PageKind.MIXED

    def test_native_text_plus_small_photo_is_digital(self, classifier):
        assert classifier.classify(
            _sig(native_words=20, native_chars=120, image_blocks=1,
                 image_coverage=0.3, ink_coverage=0.02)
        ) == PageKind.DIGITAL

    def test_raster_requires_image_evidence_not_just_ocr(self, classifier):
        # A vector form whose OCR misreads shapes must NOT be treated as a scan.
        assert classifier.classify(
            _sig(ink_coverage=0.05, ocr_words=4)
        ) == PageKind.DIGITAL

    def test_meaningful_native_thresholds(self, classifier):
        # Exactly the meaningful-native floor is still DIGITAL when no image.
        assert classifier.classify(
            _sig(native_words=2, native_chars=10, ink_coverage=0.004)
        ) == PageKind.DIGITAL