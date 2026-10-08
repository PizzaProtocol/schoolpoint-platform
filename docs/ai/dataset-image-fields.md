# IMAGE Field Detection Dataset — Specification (Stage 1)

Scope: training/benchmark dataset for the ML IMAGE Field Detector
(`pdf-detector-service/app/detectors/image/`). Test-only regression use for
real problematic images; training must never rely on a single document.

## 1. Volume and diversity

Minimum: **100–300+ document pages/images** (more if available).

Required variety (each axis must be represented, no single-axis dataset):

- scanned worksheets, textbook pages, workbook pages, photographed pages
- formats: JPEG, PNG, WebP (decode paths differ; see image_preprocessing)
- quality: low quality (blur, JPEG artifacts, low contrast) + high quality
- color: colored pages + black/white pages
- geometry: flat scans + perspective/photographed pages

## 2. Annotation classes (only these two)

- `CHECKBOX` — empty square/box input (thin/thick/colored/rounded borders)
- `TEXT_FIELD` — horizontal answer line / underline blank to write on

Do NOT annotate body text, headings, or every text line. One record per
physical object:

```json
{"image_id": "doc12/p03", "class": "CHECKBOX", "bbox": [x, y, width, height]}
```

`bbox` in original image pixels, top-left origin. Tight boxes around the
visible border (border included, no extra margin).

## 3. Dataset format

Minimal JSON (benchmark-native; convertible to COCO):

```json
{
  "images": [
    {"id": "doc12/p03", "file": "doc12_p03.jpg", "width": 2000, "height": 3000,
     "document_id": "doc12", "split": "train"}
  ],
  "annotations": [
    {"image_id": "doc12/p03", "class": "CHECKBOX", "bbox": [120, 300, 42, 40]}
  ]
}
```

COCO export (`images/annotations/categories`) is accepted for training tools;
the benchmark loader reads the minimal format above.

## 4. Document-level split (mandatory)

Split by `document_id`, never by object:

- `train` ≈ 70%, `validation` ≈ 15%, `test` ≈ 15%
- the same document MUST NOT appear in train and test simultaneously
- object-level random split of one image is forbidden (inflates benchmark)

`test` is owned by the benchmark runner (`app/benchmark/image_benchmark.py`);
training scripts must refuse `split=test` files.

## 5. Hard negatives (mandatory checklist)

The dataset MUST include these as background (no box) — they caused OpenCV
false positives historically and the benchmark must punish regressions:

- glyphs: O, 0, D, e, a, C (hollow/round letters)
- circles, rounded decorative rectangles
- table cells and table borders
- image/page borders
- underlines and long horizontal lines
- icons and bullet glyphs

A test image containing ONLY hard negatives with zero annotations is valid
(any detection there is FP).

## 6. Real problematic images (test-only regression)

Known real cases (6 visual checkboxes, mixed colors, thin borders, rounded
corners, JPEG, blur, low contrast):

- `/mnt/data/EBBA674C-9E23-4154-9A28-1AF3AECA2EF8.jpeg`
- `/mnt/data/361FF517-551B-4610-9982-63991A6E3473.jpeg`
- `/mnt/data/5EA14BE2-9727-4192-95C0-6E9DFBDF366F.jpeg`

Rules:

- use as **test-only** regression fixtures when available in the environment
- NEVER as the sole training examples; NEVER train on a single image
- annotate all 6 checkboxes + any TEXT_FIELD lines per §2
- if files are unavailable (e.g. `/mnt/data` missing), record that fact in
  the benchmark report instead of inventing results

## 7. Model preprocessing contract (training MUST conform)

Export must expect exactly what `ml_provider.py` feeds:

- input: RGB, `ML_FIELD_DETECTOR_INPUT_SIZE`², NCHW float32 [0,1],
  letterboxed (aspect preserved, top-left, pad constant 114), no mean/std norm
- output: `(N,6) x1,y1,x2,y2,score,class` (or `(N,5)+labels`, or
  boxes+scores+labels triple), coordinates in model-input pixels
- class ids: `0=CHECKBOX`, `1=TEXT_FIELD` (extend `DEFAULT_CLASS_MAP` with the
  model card when adding RADIO/SIGNATURE/IMAGE_REGION/TABLE_CELL)
- runtime: ONNX via ONNX Runtime CPU; no PyTorch/Paddle runtime in production

## 8. Licensing

- dataset images must be licensed for commercial ML training (own scans,
  licensed textbooks, or public-domain/CC0 sources with provenance log)
- training-only dependencies stay OUT of the production Docker image
- production runtime addition approved for Stage 1: `onnxruntime` (MIT)
- training framework selected for Stage 2: MMDetection 3.x (Apache-2.0);
  rejected: Ultralytics (AGPL-3.0, commercial risk), Detectron2 (no clean
  ONNX export, weak Python 3.12 story); reserve: PaddleDetection (Apache-2.0)
