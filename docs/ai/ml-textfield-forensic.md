# TEXT_FIELD F1 = 0 — Forensic Audit Report

`ML_FIELD_DETECTOR_ENABLED = false` (unchanged). No production code changed.

## Executive Summary

**ROOT CAUSE: C — Model / training.**

The trained RTMDet-tiny head never emits class 1 (TEXT_FIELD). Its
classification branch sits at the bias floor (sigmoid ≈ 0.01) on all
feature levels and all probed images, so zero TEXT_FIELD predictions
exist at any confidence threshold — there is nothing for threshold,
NMS, ONNX, provider, or benchmark layers to drop or miscount. Those
layers are exonerated by measurement, not by assumption.

Mechanism: TEXT_FIELD boxes are 10px tall (median) on ~1100–2200px
pages → 2.9–8.5px tall at the 640 model input (median 3.8px); 99.5%
below the finest RTMDet stride (8px), 60.7% below 4px. The anchor-free
point generator (strides 8/16/32) has no usable vertical signal for
such objects, and per-class val AP for TEXT_FIELD is 0.000 at every
IoU band and size.

## Dataset Audit

Counts per split (CHECKBOX / TEXT_FIELD):
train 897/438, val 190/106, test 229/70. Present in all splits.

| Class | n | w min/med/max | h min/med/max | area med | aspect med/max |
|---|---|---|---|---|---|
| CHECKBOX (train) | 897 | 23.5/40.6/90.6 | 23.2/40/90.6 | 1620 | 1.0/1.0 |
| TEXT_FIELD (train) | 438 | 151/362/618 | 10/10/22.9 | 4006 | 31.3/61.5 |
| TEXT_FIELD (test) | 70 | 153/430/613 | 10/10/26.1 | 4875 | 37.2/61.3 |

Class ratio CB:TF ≈ 2.1:1 — mild, not a starvation case. No split
absence, no document leakage (QA PASS, train.py gate).

## Annotation Audit

30 TEXT_FIELD examples rendered (10 train / 10 val / 10 test) with GT
overlays: boxes tightly cover the line object (border included, no
extra margin) for solid, dotted, and underscore styles. CHECKBOX boxes
tight. Hard negatives (glyphs O/0/D/e/a/C, circles, bullets, icons,
separators, table grids, page frames) correctly unannotated.

Canonical definition is consistent across generator → annotation →
benchmark: TEXT_FIELD = the line itself plus a small vertical margin
(h ≈ 10–12px for 1–5px strokes). No semantic drift found.

## Raw Prediction Audit

ONNX Runtime, threshold 0.0, 18 test images: **5400/5400 predictions
are CHECKBOX, 0 TEXT_FIELD** — including the 0.00–0.10 band.
Confidence histogram (CHECKBOX): 4938 @ 0.0–0.1, 212 @ 0.1–0.2,
25/23/20 @ 0.2–0.5, 182 @ 0.5+. TEXT_FIELD histogram is empty.

PyTorch head pre-NMS (4 test images × 3 levels): CHECKBOX sigmoid max
0.78–0.88 (L0); TEXT_FIELD max 0.011, mean ≈ 0.010 — uniform bias
floor. argmax never selects class 1 anywhere.

## NMS / Threshold Audit

Exonerated: with zero TF-labeled predictions pre-NMS (argmax) and zero
TF rows in raw ONNX output at threshold 0.0, there is nothing for the
score threshold (export 0.001, provider 0.5) or per-class NMS
(IoU 0.65) to remove. Threshold sweep is moot — verified at 0.0.

## Class Mapping Audit

Chain verified: training `metainfo.classes = (CHECKBOX, TEXT_FIELD)` →
COCO category ids 0/1 → ONNX class column → `DEFAULT_CLASS_MAP`
{0:CHECKBOX, 1:TEXT_FIELD} → `candidateType` → benchmark `_pred_class`.
The 182 CHECKBOX TP prove the full chain works; TF uses the identical
code path. No swap, no misinterpretation (ONNX emits only class 0).

## Coordinate Audit

Exonerated: the 182 CHECKBOX TP at IoU ≥ 0.5 prove letterbox →
provider → benchmark coordinate chain. Overlay on doc012 shows 9 ML
predictions landing exactly on checkboxes while 12 TF lines stand bare.
TF shares the same transform — coordinates cannot fail with zero inputs.

## Benchmark Matcher Audit

Exonerated by manual calculation: synthetic near-perfect TF prediction
→ (TP=1, FP=0, FN=0); empty predictions → (0, 0, 1) — exactly our case.
Unit tests pin both behaviors.

## Training Audit

Per-class val AP (classwise eval of best checkpoint):
CHECKBOX 0.715 (AP50 0.986), TEXT_FIELD **0.000** (all bands/sizes).
Overall mAP 0.357 is carried entirely by CHECKBOX. Config: AdamW
2e-4, batch 8, 24 epochs, seed 42, document-safe augmentation.
Head: RTMDetSepBNHead, MlvlPointGenerator strides [8,16,32],
QualityFocalLoss + GIoU. The head had capacity (CB 0.715) and TF
samples (438 train) — it still learned nothing for class 1.

## Object Scale Audit

TEXT_FIELD height at 640px input: min 2.91 / p50 3.84 / p95 6.08 /
max 8.51. Below stride-8 cell: 99.5%. Below 4px: 60.7%. A 3.8px-tall
object on an 8px feature grid cannot be localized by center priors,
and GIoU on such boxes is hypersensitive to sub-pixel shifts.
CHECKBOX (≈13px at 640) spans 1–2 stride-8 cells — learnable, learned.

## Synthetic Generator Audit

Line rendering is realistic in style (thickness 1–5px, solid/dotted/
underscore, color variants, blur/JPEG/noise/rotation/perspective
profiles). The defect is not realism but scale semantics: the
generator draws real-world-thin lines that collapse below the model
stride after letterbox to 640. Generator was not modified (audit only).

## Root Cause

**Category C (Model / training) — primary and sufficient.**

Evidence chain:
GT correct (viz) → dataset healthy (counts/splits/QA) → PyTorch head
TF sigmoid ≈ 0.01 everywhere (dead branch) → per-class val AP TF =
0.000 → raw ONNX 5400 CB / 0 TF at threshold 0.0 → provider 0 TF
candidates → benchmark 0 TP / 70 FN.

Eliminated with evidence: A (annotations tight, splits healthy),
B (2:1 ratio, 438 train instances), D (nothing exists at thr 0.0),
E (PyTorch equally empty; CB proves export+provider+coords),
F (matcher returns TP=1 on synthetic TF input).

## What Was NOT Changed

RTMDet architecture, OpenCV (thresholds/geometry/heuristics),
fusion, ml_provider, confidence/NMS production config, coordinate
transform, benchmark matcher, PDF pipeline, OCR/TextLayer, training
config, generator. Diagnostics only: /tmp scripts and overlays,
plus one committed test file below.

## Tests

New `tests/unit/test_ml_textfield_forensic.py` (7 tests, all pass):
matcher TF behavior (2), mapping chain (2), sub-stride scale + split
presence (2, skip without data), raw-ONNX zero-TF pin (1, skip
without model). Full ML/IMAGE regression: 120 passed, 2 skipped.
Full-suite baseline failures (44) are pre-existing; production diff
is empty.

## Regression

IMAGE/ML/benchmark/fusion/shadow suites green; 6-checkbox regression
unaffected (CHECKBOX path untouched); PDF pipeline untouched.

## NEXT STAGE RECOMMENDATION (separate task, not this audit)

The failure is scale-architectural, not a tuning accident. Minimal
candidate directions (each its own proposal + re-benchmark):
1. Thicken TEXT_FIELD GT semantics (e.g. fixed-minimum-height bands)
   so lines survive to ≥8px at 640 — dataset+retrain, no arch change.
2. Higher input resolution (e.g. 960–1280) or a P2 stride-4 level —
   arch/latency trade-off, breaks the 640 contract.
3. Separate line-specialized detector (segmentation/projection-based)
   fused as a third provider — new component.

No retraining, re-annotation, or activation is authorized by this audit.
