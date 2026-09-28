# Stage 3.3 — H32 Representation Experiment (final in series)

`ML_FIELD_DETECTOR_ENABLED = false` (unchanged). No production code changed.

## Verdict

**Case B — H32 does not revive TEXT_FIELD. Representation-only
hypothesis refuted. No H40/H48/H64. No benchmark / 6CB / ONNX
(nothing meaningful to validate).**

## Setup (locked, same transformer + protocol as 3.2)

- B@32: line = top edge, growth downward; C@32: symmetric; width
  preserved; clip to image. Only H: 24 → 32.
- Same images, 84/18/18 split, CHECKBOX byte-identical, QA PASS both,
  no leakage. RTMDet-tiny 640, 24ep, batch 8, seed 42, same init
  (sha 78e30dcc), same augmentation/optimizer.

## Scale (spatial bottleneck fully removed)

| Variant | TF h @640 min/med/max | < 8px | > 10px |
|---|---|---|---|
| A | 2.91 / 3.84 / 8.51 | 99.5% | 0% |
| B/C@24 | 6.98 / 8.38 / 10.23 | 37.3% | 4.1% |
| B/C@32 | 9.31 / 11.16 / 13.64 | 0.0% | 82.6% |

## Training

- B@32: 15.5 min, best mAP 0.356
- C@32: 13.0 min, best mAP 0.363
- (3.2 reference: B@24 14.9 min / 0.366, C@24 15.8 min / 0.359)

## Early evaluation gate

| Model | TF AP / AP50 | CB AP / AP50 | Head TF max | Val TF preds (default thr) |
|---|---|---|---|---|
| A | 0 / 0 | 0.715 / 0.986 | 0.011 | 0 |
| B@24 | 0 / 0 | 0.732 / 0.988 | ~0.011 | — (not counted; AP 0) |
| C@24 | 0 / 0 | 0.718 / 0.986 | 0.011–0.017 | — (not counted; AP 0) |
| B@32 | 0 / 0 | 0.712 / 0.985 | — | 459, max conf 0.10 |
| C@32 | 0 / 0 | 0.726 / 0.988 | 0.011–0.18 (L2 only) | 553, max conf 0.19 |

Honest nuance: at H=32 the TF branch is no longer absolutely dead —
a few hundred low-confidence TF-labeled predictions appear (max
0.10–0.19). But per-class AP is 0.000 at every IoU band: zero of
them match ground truth, i.e. all false positives. This is not a
meaningful detection signal — the decision threshold for "revived"
(AP50 > 0 / matched predictions) is not met by either variant.

## Decision

Case B. Representation experiments stopped. Skipped by gate: full
benchmark (both), 6CB regression, ONNX export (both).

## Conclusion

Even with 0% sub-stride objects (min 9.31px at input), RTMDet-tiny
at 640 produces no matched TEXT_FIELD. Spatial size was necessary
but not sufficient — the remaining blockers are architectural
(extreme 30–60:1 aspect on square priors, GIoU hypersensitivity on
thin boxes, background confusion with text/table lines), not
fixable by further bbox inflation. Next hypotheses in order:
1. input scale 960/1280; 2. stride-4 (P2) level; 3. dedicated line
detector. No claim beyond synthetic; no test-driven changes were made
(H32 was pre-registered before seeing any test metric).

## Safety / regression

- `git diff` over `pdf-detector-service/app/` empty; A/B@24/C@24
  artifacts untouched; OpenCV/PDF/OCR/API/frontend untouched.
- Transformer + forensic + gate tests pass (31/31).
- Variant dirs and work dirs gitignored; committed: this report only
  (transformer/tests committed in 3.2).

## Wall-clock

- B@32 train 15.5 min + C@32 train 13.0 min ≈ 28.5 min sequential.
- Evaluation ≈ 5 min (2× classwise + head probes + val pred counts).
- Skipped: benchmarks, 6CB, 2× ONNX export+parity.
