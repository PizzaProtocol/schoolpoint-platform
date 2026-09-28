# ML IMAGE Field Detector — Stage 2 Report

Status: benchmark complete on synthetic basis. No production activation.

`ML_FIELD_DETECTOR_ENABLED = false` (unchanged).

## 1. Dataset

Generator: `pdf-detector-service/ml/dataset/generate.py` v1.0.0, seed 42, deterministic.

- Documents: 120 (one page each → 120 images)
- Instances: 1930 (CHECKBOX 1316, TEXT_FIELD 614)
- Splits (document-level, seeded shuffle): train 84 / val 18 / test 18
- Test documents: doc004, doc008, doc010, doc012, doc015, doc016, doc024,
  doc025, doc028, doc038, doc055, doc059, doc065, doc074, doc080, doc081,
  doc088, doc102
- Formats: PNG 40% / JPEG 40% / WebP 20% (seeded mix)
- Degradation profiles: clean 39, blur 17, perspective 15, jpeg 14,
  rotated 14, noise 8, lowcontrast 7, shadow 6
- Hard negatives as background (unannotated): glyphs O/0/D/e/a/C, circles,
  decorative rounded rects, bullets, icons, separators, table grids,
  page border frames
- QA (`ml/dataset/validate_qa.py`): PASS, 0 errors, 0 warnings
  (docs=120, images=120, anns=1930, CB=1316, TF=614)
- Split leakage: none (QA asserts document→single split; train.py asserts
  no test docs in coco_train/coco_val)
- COCO exports: coco_train 84 imgs/1335 anns, coco_val 18/296,
  coco_test 18/299 (benchmark-only)

Limitation (explicit): synthetic-only. `/mnt/data` real problematic JPEGs
unavailable in this environment, so results do NOT generalize to real
worksheets. No user/private images used.

## 2. Training

- Framework: MMDetection 3.3.0 / mmengine 0.10.7 / mmcv-lite 2.1.0 /
  torch 2.14.0 CPU (isolated `ml/.venv-train`, never in production image)
- Model: RTMDet-tiny, 640×640, num_classes=2 (0=CHECKBOX, 1=TEXT_FIELD)
- Init: pinned COCO `rtmdet_tiny_8xb32-300e_coco_20220902_112414-78e30dcc.pth`
  (Apache-2.0), sha256 `78e30dcc…8cc854a7fb`, backbone+neck strict=False,
  2-class head fresh
- Config: `ml/training/rtmdet_tiny_schoolpoint_template.py` (committed),
  AdamW lr=2e-4, weight_decay=0.05, batch 8 CPU, 24 epochs, val every 6,
  best-by-coco/bbox_mAP, seed 42
- Augmentation (document-safe only): keep-ratio resize, pad 114,
  RandomFlip 0.5, PhotoMetricDistortion. No mosaic/mixup/crop/stretch.
- Duration: ~990 s (~16.5 min) CPU; checkpoint
  `best_coco_bbox_mAP_epoch_24.pth` (38 MB)

## 3. Validation (COCO val, MMDetection)

| Epoch | mAP | mAP50 | mAP75 | mAP_s | mAP_m | mAP_l |
|---|---|---|---|---|---|---|
| 6 | 0.212 | 0.420 | 0.191 | 0.267 | 0.236 | 0.000 |
| 12 | 0.222 | 0.473 | 0.157 | 0.483 | 0.233 | 0.000 |
| 18 | 0.307 | 0.489 | 0.377 | 0.509 | 0.323 | 0.000 |
| 24 (best) | 0.357 | 0.493 | 0.455 | 0.583 | 0.372 | 0.000 |

mAP_l = 0.000: no large objects in val (expected — fields are small/medium).

## 4. ONNX

- Export: `ml/training/export_onnx.py` (torch.onnx.export, opset 17,
  trace-safe wrapper; MMDeploy blocked on macOS ARM — documented fallback,
  contract unchanged)
- File: `ml/work/run1/model.onnx`, 22.3 MB (gitignored artifact, local only)
- Contract verified live: CPUExecutionProvider, input (batch,3,640,640)
  float32, output (N,6) float32 x1,y1,x2,y2,score,class
- Zero-input → (0,6) valid empty; class map {0:CHECKBOX, 1:TEXT_FIELD}
- Parity (torch wrapper vs ORT, val/empty/dense probes): count exact,
  conf ≤1e-4, coords ≤1e-3 — PASS at export time
- ml_provider live check: 3 test images → ml_kept 12/4/7, all finite,
  valid classes, confidence-filtered; no-model → [] no exception;
  malformed/NaN/unknown-class → []

## 5. Benchmark (independent test split, 18 images, IoU 0.5)

| Detector | Class | P | R | F1 | TP | FP | FN | FP/page | FN/page |
|---|---|---|---|---|---|---|---|---|---|
| opencv | CHECKBOX | 0.975 | 0.847 | 0.907 | 194 | 5 | 35 | 0.28 | 1.94 |
| opencv | TEXT_FIELD | 0.055 | 0.057 | 0.056 | 4 | 69 | 66 | 3.83 | 3.67 |
| ml | CHECKBOX | 1.000 | 0.795 | 0.886 | 182 | 0 | 47 | 0.00 | 2.61 |
| ml | TEXT_FIELD | 0.000 | 0.000 | 0.000 | 0 | 0 | 70 | 0.00 | 3.89 |
| combined | CHECKBOX | 0.977 | 0.943 | 0.960 | 216 | 5 | 13 | 0.28 | 0.72 |
| combined | TEXT_FIELD | 0.055 | 0.057 | 0.056 | 4 | 69 | 66 | 3.83 | 3.67 |

Latency end-to-end (18 test images):
opencv mean 120.8 / p50 116.3 / p95 164.7 ms;
ml mean 98.0 / p50 91.9 / p95 128.0 ms;
combined mean 179.2 / p50 177.2 / p95 220.0 ms.

Reading: combined CHECKBOX F1 0.960 beats both singles (complementary
recall, ML adds zero FP). TEXT_FIELD is a failure on both sides: ML finds
zero, OpenCV F1 0.056. No aggregate-only claim is made; per-class table
above is the decision basis.

## 6. Six-checkbox regression (test-only, 3 pages × 6 CB)

- OpenCV: 18/18 (P=R=F1=1.0), per-page 6/6/6
- ML: 18/18 (P=R=F1=1.0), per-page 6/6/6
- Combined: 18/18, no duplicates, no wrong class
- Never used for training/validation/tuning (separate generator
  `ml/dataset/six_checkbox.py`, seed 20260706; QA PASS)

## 7. Runtime

- ORT CPU provider confirmed; cold import + warm inference included in
  end-to-end numbers above (decode+preprocess+letterbox+infer+postprocess).
- API runtime on sixcb_p0.jpg: 8 fields, 6 CHECKBOX (expected 6) with
  model present; identical 8 fields / 6 CHECKBOX with model absent
  (shadow invariant holds — production result unchanged at ENABLED=false).
- Shadow diagnostics live: ml_enabled False, ml_shadow True,
  ml_available True, ml_candidates 6, ml_checkbox 6, ml_text 0,
  ml_inference_ms ~56.

## 8. Browser

- API runtime: PASS (above, via `/api/detect-fields` on synthetic fixture).
- Full Chromium flow (backend+frontend open/create/upload/detect/apply/
  save/reload): BLOCKED — no IMAGE auto-detection E2E harness in this
  environment; frontend E2E covers lesson editor, not IMAGE exercise
  creation. No browser PASS is claimed.

## 9. License audit

| Package | Version | License | Source | Commercial use |
|---|---|---|---|---|
| mmdet | 3.3.0 | Apache-2.0 | PyPI/openmmlab | OK |
| mmengine | 0.10.7 | Apache-2.0 | PyPI/openmmlab | OK |
| mmcv-lite | 2.1.0 | Apache-2.0 | PyPI/openmmlab | OK (no compiled ops) |
| torch | 2.14.0 | BSD-style | PyPI | OK |
| torchvision | 0.29.0 | BSD-style | PyPI | OK |
| onnx | 1.23.0 | Apache-2.0 | PyPI | OK |
| onnxruntime | 1.30.0 | MIT | PyPI | OK (production runtime) |
| numpy / opencv | 2.5.3 / 5.0.0 | BSD/Apache-2.0 | PyPI | OK |
| COCO init weights | rtmdet_tiny…78e30dcc | Apache-2.0 (model zoo) | openmmlab CDN | OK, hash-pinned |
| Synthetic dataset | generator v1.0.0 | license-clean (no external assets/fonts) | this repo | OK |

Training-only deps stay out of the production image (production adds only
onnxruntime, already approved Stage 1). No Ultralytics/AGPL anywhere.
MMDeploy not installed (export fallback used).

## 10. Regression

- OpenCV baseline: byte-identical (`git diff` over
  `pdf-detector-service/app/` is empty; no thresholds/geometry/heuristics/
  fusion/PDF changes).
- New Stage 2 gate tests: 13/13 pass
  (`tests/unit/test_ml_stage2_gates.py`).
- ML/benchmark/fusion/shadow suites: 39 + 41 + 20 pass, 2 skipped.
- Full suite: 644 passed, 44 failed — all 44 are pre-existing baseline
  failures (PDF/count/OCR suites, e.g. `test_opencv_raw_count` expects 41
  gets 16 on unmodified code); zero new failures introduced by Stage 2
  (no production code changed).

## 11. Production recommendation

On the synthetic basis: combined CHECKBOX clearly best (F1 0.960 vs
0.907/0.886) with zero added FP; TEXT_FIELD unresolved on both detectors
(ML zero, OpenCV 0.056) — must be fixed before any activation discussion.
Real-worksheets generalization is unproven (no real fixtures available).

Decision: NO activation. Keep `ML_FIELD_DETECTOR_ENABLED=false`,
`ML_FIELD_DETECTOR_SHADOW=true`. Next steps for a future activation
proposal: real-document dataset, TEXT_FIELD root-cause work, full Chromium
E2E, then re-benchmark.

## Artifacts (local, gitignored)

- `ml/data/` (images, annotations, COCO splits, manifest, QA report)
- `ml/data-regression/` (6cb fixture + QA report)
- `ml/work/run1/` (checkpoints, config, training log, model.onnx)

Committed: `ml/dataset/*.py`, `ml/training/*.py`,
`tests/unit/test_ml_stage2_gates.py`, this report.
