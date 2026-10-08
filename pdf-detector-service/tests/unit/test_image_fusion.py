"""Unit tests for the experimental OpenCV+ML fusion layer."""
from __future__ import annotations

from app.detectors.base import PdfFieldCandidate
from app.detectors.image.fusion import (
    fuse_image_candidates,
    merge_ml_dicts_into_pool,
    ml_candidate_to_dict,
    rect_iou,
    shadow_compare_dicts,
)
from app.schemas.detection import PdfRect


def _cand(x, y, w, h, ctype, sources, conf=0.9, page=0):
    return PdfFieldCandidate(
        pageIndex=page,
        rect=PdfRect(x=x, y=y, width=w, height=h),
        candidateType=ctype,
        sources=list(sources),
        confidence=conf,
        metadata={},
    )


class TestRectIou:
    def test_identical(self):
        assert rect_iou((0, 0, 10, 10), (0, 0, 10, 10)) == 1.0

    def test_disjoint(self):
        assert rect_iou((0, 0, 10, 10), (20, 20, 10, 10)) == 0.0

    def test_partial(self):
        iou = rect_iou((0, 0, 10, 10), (5, 0, 10, 10))
        assert 0.0 < iou < 1.0


class TestFuse:
    def test_matched_merges_provenance_winner_confidence(self):
        oc = _cand(10, 10, 20, 20, "CHECKBOX", ["CHECKBOX"], conf=0.8)
        ml = _cand(11, 11, 20, 20, "CHECKBOX", ["ML"], conf=0.95)
        res = fuse_image_candidates([oc], [ml])
        assert len(res.matched) == 1
        assert res.ml_only == [] and res.opencv_only == []
        assert len(res.combined) == 1  # one object -> one candidate
        c = res.combined[0]
        assert sorted(c.sources) == ["CHECKBOX", "ML"]
        assert c.confidence == 0.95  # winner stands, no score math

    def test_unmatched_go_to_only_lists(self):
        oc = _cand(0, 0, 10, 10, "HORIZONTAL_LINE", ["OPENCV"])
        ml = _cand(100, 100, 10, 10, "CHECKBOX", ["ML"])
        res = fuse_image_candidates([oc], [ml])
        assert res.matched == []
        assert len(res.ml_only) == 1 and len(res.opencv_only) == 1
        assert len(res.combined) == 2

    def test_class_disagreement_flagged_but_merged(self):
        oc = _cand(10, 10, 20, 20, "HORIZONTAL_LINE", ["OPENCV"], conf=0.9)
        ml = _cand(10, 10, 20, 20, "CHECKBOX", ["ML"], conf=0.7)
        res = fuse_image_candidates([oc], [ml], iou_threshold=0.5)
        assert res.class_disagreements == 1
        assert len(res.combined) == 1

    def test_different_pages_never_match(self):
        oc = _cand(10, 10, 20, 20, "CHECKBOX", ["CHECKBOX"], page=0)
        ml = _cand(10, 10, 20, 20, "CHECKBOX", ["ML"], page=1)
        res = fuse_image_candidates([oc], [ml])
        assert res.matched == [] and len(res.combined) == 2

    def test_empty_inputs(self):
        res = fuse_image_candidates([], [])
        assert res.combined == [] and res.matched == []


class TestDictHelpers:
    def test_ml_candidate_to_dict_shape(self):
        c = _cand(1, 2, 3, 4, "TEXT_FIELD", ["ML"], conf=0.6)
        d = ml_candidate_to_dict(c)
        assert d["source"] == "ML" and d["type"] == "TEXT"
        assert d["candidateType"] == "TEXT_FIELD"

    def test_merge_dedups_same_object(self):
        pool = [{"page": 0, "rect": {"x": 10, "y": 10, "width": 20, "height": 20},
                 "confidence": 0.8, "source": "CHECKBOX", "type": "CHECKBOX", "candidateType": "CHECKBOX"}]
        ml = [{"page": 0, "rect": {"x": 10, "y": 10, "width": 20, "height": 20},
               "confidence": 0.95, "source": "ML", "type": "CHECKBOX", "candidateType": "CHECKBOX"}]
        stats: dict = {}
        out = merge_ml_dicts_into_pool(pool, ml, stats=stats)
        assert len(out) == 1  # not 2 fields
        assert out[0]["confidence"] == 0.95
        assert stats["ml_merged_duplicates"] == 1

    def test_merge_tie_keeps_opencv(self):
        pool = [{"page": 0, "rect": {"x": 10, "y": 10, "width": 20, "height": 20},
                 "confidence": 0.8, "source": "CHECKBOX", "type": "CHECKBOX", "candidateType": "CHECKBOX"}]
        ml = [{"page": 0, "rect": {"x": 10, "y": 10, "width": 20, "height": 20},
               "confidence": 0.8, "source": "ML", "type": "CHECKBOX", "candidateType": "CHECKBOX"}]
        out = merge_ml_dicts_into_pool(pool, ml)
        assert out[0]["source"] == "CHECKBOX"

    def test_merge_class_mismatch_not_merged(self):
        pool = [{"page": 0, "rect": {"x": 10, "y": 10, "width": 20, "height": 20},
                 "confidence": 0.9, "source": "OPENCV", "type": "TEXT", "candidateType": "HORIZONTAL_LINE"}]
        ml = [{"page": 0, "rect": {"x": 10, "y": 10, "width": 20, "height": 20},
               "confidence": 0.9, "source": "ML", "type": "CHECKBOX", "candidateType": "CHECKBOX"}]
        out = merge_ml_dicts_into_pool(pool, ml)
        assert len(out) == 2

    def test_shadow_compare_counts(self):
        oc = [{"page": 0, "rect": {"x": 0, "y": 0, "width": 10, "height": 10},
               "confidence": 0.9, "source": "CHECKBOX", "type": "CHECKBOX", "candidateType": "CHECKBOX"}]
        ml = [{"page": 0, "rect": {"x": 0, "y": 0, "width": 10, "height": 10},
               "confidence": 0.9, "source": "ML", "type": "CHECKBOX", "candidateType": "CHECKBOX"},
              {"page": 0, "rect": {"x": 50, "y": 50, "width": 10, "height": 10},
               "confidence": 0.9, "source": "ML", "type": "CHECKBOX", "candidateType": "CHECKBOX"}]
        assert shadow_compare_dicts(oc, ml) == {"overlap": 1, "ml_only": 1, "opencv_only": 0}
