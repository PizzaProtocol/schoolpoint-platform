# Stage 3.4 — Input 960 (single-variable experiment)

`ML_FIELD_DETECTOR_ENABLED = false` (unchanged). No production code changed.

## Verdict

**Case B — input 960 is insufficient. TP = 0, AP50 = 0. No
benchmark / 6CB / ONNX. Next hypothesis: stride-4 feature level
(input 1280 only with new evidence, not automatically).**

## Setup (one variable)

- Representation: C@32 (selected pre-training: TF max 0.19 vs 0.10,
  CB AP50 0.988 vs 0.985 — selection only, not a quality ranking).
- Input: 640 → 960 via new `__INPUT_SIZE__` template token +
  `--input-size` (default 640; 640 render verified byte-equivalent).
- Locked: RTMDet-tiny, H32 data/split, 24ep, batch 8 (no OOM, no
  infra change), seed 42, same init, optimizer, augmentation.

## Scale at 960

TF H32 (32px orig) → 14.0–20.5px at input (median ~16.7px): 2×
stride-8, fully clear of the Stage 3.1/3.2 bottleneck.

## Training

45.9 min CPU, best mAP 0.350 (same band as all 640 runs 0.356–0.366).

## Early evaluation gate

| Metric | C@32@960 | C@32@640 (ref) |
|---|---|---|
| TF AP / AP50 | 0.000 / 0.000 | 0.000 / 0.000 |
| TF TP / FP (val, default thr) | 0 / 97 | 0 / 553 |
| TF max conf (val) | 0.017 | 0.19 |
| Head TF sigmoid (test probes) | 0.011–0.015 all levels | 0.011–0.18 (L2) |
| CB AP / AP50 | 0.699 / 0.999 | 0.726 / 0.988 |

Resolution increase moved the TF branch *backwards* (fewer, weaker
FPs; head uniformly at bias floor) while CHECKBOX stayed intact.
TP = 0: no ground-truth match at any IoU.

## Conclusion

Spatial size at input is eliminated as the sufficient cause: objects
at 2× stride still produce zero matches. Remaining isolated
hypothesis: stride-4 (P2) feature level for thin high-aspect objects
(GIoU/assigner behavior on 30–60:1 boxes, background confusion with
text/table lines). Input 1280 requires fresh evidence; not authorized
by this result.

## Safety / regression

- `git diff` over `pdf-detector-service/app/` empty; all prior
  artifacts untouched; OpenCV/PDF/OCR/API/frontend untouched.
- Unit suites 32/32 pass (incl. new render-640 test).
- Work dir `ml/work/repr-c32-960` gitignored; committed: template +
  train.py input-size parametrization, render test, this report.

## Wall-clock

- Train 45.9 min; eval ~4 min. Skipped: benchmark, 6CB, ONNX+parity.
