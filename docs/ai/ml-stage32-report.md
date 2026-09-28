# Stage 3.2 — TEXT_FIELD Representation Experiment (accelerated completion)

`ML_FIELD_DETECTOR_ENABLED = false` (unchanged). No production code changed.

## Verdict

**RESULT C — representation does not help. B@24 = unsuccessful,
C@24 = unsuccessful. No winner. Full benchmark, 6CB regression and
ONNX export skipped per early decision gate.**

## Experiment definition (locked, unchanged mid-run)

- A = current bbox (baseline = Stage 2 run1, not retrained)
- B = min-height H=24, line = top edge of answer area, growth downward
- C = H=24 symmetric around line center; width never changed; clip to image
- Same images, same 84/18/18 document split, same RTMDet-tiny 640,
  same config/optimizer/lr/batch/epochs(24)/aug/seed(42)/init —
  only TEXT_FIELD geometry differs; CHECKBOX byte-identical.

## Scale statistics (analytical, pre-training)

| Variant | TF h orig (min/med/max) | TF h @640 (min/med/max) | < 8px | > 10px |
|---|---|---|---|---|
| A | 10 / 10 / 26.1 | 2.91 / 3.84 / 8.51 | 99.5% | 0% |
| B@24 | 24 / 24 / 26.1 | 6.98 / 8.38 / 10.23 | 37.3% | 4.1% |
| C@24 | 24 / 24 / 26.1 | 6.98 / 8.38 / 10.23 | 37.3% | 4.1% |

H=24 puts the median exactly on stride 8 — the critical test.

## Training (identical protocol, sequential CPU)

- B@24: 895.7 s (~14.9 min), best mAP 0.366, init sha pinned 78e30dcc
- C@24: 947.3 s (~15.8 min), best mAP 0.359, same init
- Visual sheets A|B|C for 20 TF examples confirmed correct geometry
  (B extends below into answer zone, occasionally touching background
  text bars — documented label-noise risk, part of the result).

## Early evaluation gate

| Model | TEXT_FIELD AP / AP50 | CHECKBOX AP / AP50 | Raw TF head max |
|---|---|---|---|
| A (run1) | 0.000 / 0.000 | 0.715 / 0.986 | 0.011 (bias floor) |
| B@24 | 0.000 / 0.000 | 0.732 / 0.988 | dead (AP 0.000 all bands) |
| C@24 | 0.000 / 0.000 | 0.718 / 0.986 | 0.011–0.017 all levels |

TEXT_FIELD AP is 0.000 at every IoU band and size for B and C;
CHECKBOX shows no degradation (0.715 → 0.732/0.718).
TF sigmoid never leaves the bias floor — no meaningful predictions
at any threshold, same signature as the Stage 3.1 forensic baseline.

## Decision

Case 1: both variants unsuccessful. Expensive ops skipped:
full A/B/C benchmark, 6-checkbox regression, ONNX export (both),
extra integration tests.

## Conclusion

Semantically correct 24px spatial representation is insufficient:
median 8.38px at input sits exactly on the stride-8 boundary and
37.3% of TF boxes remain sub-stride (large pages scale to 6.98px).
The failure is now bounded: representation helps only if the object
reliably exceeds the stride. Recommended next hypothesis, in order:
1. H=32 (median ~11px, fully above stride) — cheapest, same protocol;
2. input-scale experiment (960/1280) or stride-4 level;
3. dedicated line detector. Real-worksheets validation still requires
   a real annotated dataset. No claim beyond synthetic is made.

## Regression / safety

- `git diff` over `pdf-detector-service/app/` empty; A artifacts,
  OpenCV, PDF, OCR, API, frontend untouched.
- Transformer tests 11/11 + forensic tests 7/7 pass.
- Variant dirs (`ml/data-repr-*`, `ml/work/repr-*`) gitignored local
  artifacts; committed: `ml/dataset/represent.py`,
  `tests/unit/test_ml_representation.py`, this report.

## Wall-clock accounting

- Training B 14.9 min + C 15.8 min ≈ 30.7 min (sequential; parallel
  rejected — single workstation CPU, contention would hurt wall-clock).
- Early eval ≈ 3 min (2× classwise val + head probes).
- Skipped by gate: 3× full benchmark, 6CB regression, 2× ONNX
  export+parity (≈ 30–45 min + integration time).
