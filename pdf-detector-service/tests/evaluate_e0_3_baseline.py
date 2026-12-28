"""Evaluate current detector precision/recall on the E0.3 control corpus.

Run from ``pdf-detector-service``::

    .venv/bin/python tests/evaluate_e0_3_baseline.py

Predictions are matched one-to-one against ground-truth positive boxes.
Every unmatched prediction (including detections on negative decoys) is a
false positive.
"""
from __future__ import annotations

import json
import os
from typing import Any

from app.services.detector_service import DetectorService

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "fixtures", "e0_3")
TYPES = [
    "UNDERLINE",
    "LONG_LINE",
    "TABLE_CELL",
    "BRACKET_BLANK",
    "INSERTION_POINT",
]


def _rect(field: dict[str, Any]) -> tuple[float, float, float, float]:
    r = field["rect"]
    return float(r["x"]), float(r["y"]), float(r["width"]), float(r["height"])


def _matches(field: dict[str, Any], expected: dict[str, Any], tol: float = 10.0) -> bool:
    if int(field.get("page", -1)) != int(expected.get("page", -1)):
        return False
    fx, fy, fw, fh = _rect(field)
    er = expected["rect"]
    ex, ey, ew, eh = float(er["x"]), float(er["y"]), float(er["width"]), float(er["height"])
    inter = max(0.0, min(fx + fw, ex + ew) - max(fx, ex))
    min_w = min(fw, ew)
    if min_w <= 0 or (inter / min_w) < 0.5:
        return False
    # Field baseline/rect must lie in or touch the expected vertical band.
    return not ((fy + fh) < (ey - tol) or fy > (ey + eh + tol))


def evaluate_fixture(json_path: str, service: DetectorService) -> dict[str, Any]:
    with open(json_path, encoding="utf-8") as f:
        gt = json.load(f)
    pdf_path = os.path.join(os.path.dirname(json_path), gt["fixture"])
    with open(pdf_path, "rb") as f:
        pdf_bytes = f.read()
    fields, _diag = service.detect_all(pdf_bytes)

    expected = list(gt.get("expected", []))
    negatives = list(gt.get("negatives", []))
    used: set[int] = set()
    matched_expected: set[int] = set()
    tp = 0
    for pi, field in enumerate(fields):
        if pi in used:
            continue
        for ei, exp in enumerate(expected):
            if ei in matched_expected:
                continue
            if _matches(field, exp):
                used.add(pi)
                matched_expected.add(ei)
                tp += 1
                break
    fp = len(fields) - tp
    fn = len(expected) - tp
    negative_hits = sum(
        1
        for field in fields
        if any(_matches(field, neg) for neg in negatives)
    )
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / len(expected) if expected else 0.0
    return {
        "type": gt["type"],
        "fixture": gt["fixture"],
        "expected": len(expected),
        "predicted": len(fields),
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "negative_hits": negative_hits,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "predicted_fields": [
            {
                "source": f.get("source"),
                "candidateType": f.get("candidateType"),
                "rect": f.get("rect"),
            }
            for f in fields
        ],
    }


def main() -> None:
    service = DetectorService()
    results = []
    for field_type in TYPES:
        name = {
            "UNDERLINE": "e0_3_underlines",
            "LONG_LINE": "e0_3_long_lines",
            "TABLE_CELL": "e0_3_table_cells",
            "BRACKET_BLANK": "e0_3_brackets",
            "INSERTION_POINT": "e0_3_insertion_points",
        }[field_type]
        path = os.path.join(FIXTURES_DIR, f"{name}.expected.json")
        results.append(evaluate_fixture(path, service))

    out_path = os.path.join(FIXTURES_DIR, "baseline_results.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
        f.write("\n")

    print("| Тип | Expected | Predicted | TP | FP | FN | Precision | Recall |")
    print("|---|---:|---:|---:|---:|---:|---:|---:|")
    for r in results:
        print(
            f"| {r['type']} | {r['expected']} | {r['predicted']} | {r['tp']} | "
            f"{r['fp']} | {r['fn']} | {r['precision']:.2f} | {r['recall']:.2f} |"
        )
    print(f"\nBaseline JSON saved to {out_path}")


if __name__ == "__main__":
    main()
