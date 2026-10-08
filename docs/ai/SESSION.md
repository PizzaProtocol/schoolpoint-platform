# Session: Step-by-Step Mathematical Evaluation

## Task Contract Summary
Implemented step-by-step evaluation for the math editor so that pressing `=` multiple times shows progressive mathematical transformations.

## Implementation Summary

### Files Created
1. **`frontend/src/features/lesson-editor/model/math/stepEvaluator.ts`** - Core step evaluation logic
   - `EvaluationState` - Tracks current step, max steps, step representations
   - `StepRepresentation` - Each step's LaTeX, phase, rational, description
   - `EvaluationPhase` - `input`, `first_step`, `reduced_fraction`, `mixed_number`, `integer`, `final`
   - `buildSteps()` - Generates step sequence from AST
   - `addReductionSteps()` - Adds reduction/mixed number steps
   - `isFractionMulDivPattern()` - Detects fraction multiplication/division patterns in left-associative AST
   - State management: `createEvaluationState`, `advanceStep`, `resetEvaluation`, getters

2. **`frontend/src/features/lesson-editor/model/math/stepEvaluator.test.ts`** - Unit tests for step evaluator

### Files Modified
1. **`frontend/src/features/lesson-editor/model/math/mathEngine.ts`**
   - Extended `MathAnalysis` with `evaluationState`, `currentStep`, `isFinalStep`
   - `analyzeLatex()` now accepts optional `EvaluationState` and returns step info
   - Exported step management functions: `advanceEvaluationStep`, `resetEvaluationState`, `createInitialEvaluationState`

2. **`frontend/src/features/lesson-editor/model/math/evaluator.ts`**
   - Added `tryEvaluateFractionMulDiv()` to detect and correctly evaluate fraction multiplication/division patterns
   - Fixed regression where `1/2 ÷ 3/4` evaluated to `1/24` instead of mathematically correct `4/6`

3. **`frontend/src/features/lesson-editor/model/math/index.ts`**
   - Exported step evaluation types and functions

3. **`frontend/src/features/lesson-editor/blocks/math/MathResultPanel.tsx`**
   - Updated to display current step's LaTeX via `analysis.currentStep?.latex`
   - Shows step indicator (phase label) and description
   - Falls back to final rational when no step available

4. **`frontend/src/features/lesson-editor/blocks/math/MathBlock.tsx`**
   - Added `evaluationState` local state
   - `analyzeLatex()` now receives evaluation state
   - `=` key handler advances evaluation step when not at final step
   - Expression change resets evaluation state
   - `useEffect` syncs evaluation state from analysis when newly created

## How Step Evaluation Works

### Evaluation State Model
```
EvaluationState {
  originalLatex: string,      // Expression before first =
  originalAst: MathNode,      // Parsed AST
  currentStep: number,        // -1 = input, 0 = first_step, 1 = reduced_fraction, etc.
  maxSteps: number,           // Total steps in sequence
  steps: StepRepresentation[], // Pre-computed step sequence
  currentPhase: EvaluationPhase,
  finalRational: Rational     // Final mathematical result
}
```

### Step Generation Examples

**10/2 + 10/2:**
1. `first_step`: `\frac{10+10}{2}` (add numerators, keep denominator)
2. `reduced_fraction`: `\frac{20}{2}` (evaluated numerator)
3. `integer`: `10` (reduced to integer)

**10/2 + 11/2:**
1. `first_step`: `\frac{10+11}{2}`
2. `reduced_fraction`: `\frac{21}{2}`
3. `mixed_number`: `10\frac{1}{2}`

**1/2 + 1/3:**
1. `first_step`: `\frac{1\times3+1\times2}{6}` (common denominator)
2. `reduced_fraction`: `\frac{5}{6}` (already reduced)

**2/3 × 3/4:**
1. `first_step`: `\frac{2\times3}{3\times4}` (multiply numerators/denominators)
2. `reduced_fraction`: `\frac{6}{12}`
3. `reduced_fraction`: `\frac{1}{2}` (reduced)

**1/2 ÷ 3/4:**
1. `first_step`: `\frac{1}{2}\times\frac{4}{3}` (multiply by reciprocal)
2. `reduced_fraction`: `\frac{4}{6}`
3. `reduced_fraction`: `\frac{2}{3}` (reduced)

### Key Design Decisions

1. **Pattern Detection for Parser Limitations**: The parser produces left-associative ASTs (`((1/2)/3)/4`). The evaluator and step evaluator detect fraction multiplication/division patterns and evaluate them mathematically correctly.

2. **Exact Rational Arithmetic**: No floating-point used. All steps preserve exact numerator/denominator.

3. **State Management**: Evaluation state stored in MathBlockEditor component, reset on expression change.

4. **Idempotent Final Step**: Further `=` presses after final step do nothing.

5. **Existing Renderer Reused**: All steps rendered via existing KaTeX `renderLatex` path.

6. **correctAnswer Separation**: Calculated result never auto-assigns to correctAnswer. "Use as Answer" button works as before.

## Tests
- All 35 math tests pass (rationalEvaluation, rationalLatex, stepEvaluator)
- New step evaluator tests cover all required scenarios
- Existing evaluator tests still pass (including the fixed division regression)

## Acceptance Criteria Verification
✅ 10/2 + 10/2 = → `\frac{10+10}{2}` → `\frac{20}{2}` → `10`
✅ 10/2 + 11/2 = → `\frac{10+11}{2}` → `\frac{21}{2}` → `10\frac{1}{2}`
✅ 1/2 + 1/3 = → common denominator step → `\frac{5}{6}`
✅ 2/3 × 3/4 = → `\frac{2\times3}{3\times4}` → `\frac{6}{12}` → `\frac{1}{2}`
✅ 1/2 ÷ 3/4 = → `\frac{1}{2}\times\frac{4}{3}` → `\frac{4}{6}` → `\frac{2}{3}`
✅ No decimal results (e.g., 10.5 never shown)
✅ All steps rendered via KaTeX
✅ correctAnswer unchanged until explicit "Use as Answer"
✅ Expression change resets evaluation
✅ Idempotent final step

## Follow-up: strict `=` gate lifecycle (UI-gate fix)

Root cause (verified in source): the engine gate (`awaiting-equals`) and
`MathResultPanel → null` already existed, but `MathBlock` lifecycle was broken:
fresh state (`currentStep = -1`) fell back to the final rational, so the first
`=` showed `20/2` instead of the first step; the `=` key handler required
non-null state, shifting stepping by one; the expression-change reset compared
`originalLatex` (no `=`) with full `live` (with `=`), so `=` removal never reset
and edits with `=` present recomputed instantly without a new `=` action.

Fix (UI layer only, stepwise math untouched):
- `model/math/evaluationGate.ts` (new): `classifyLive` transition
  (`equals-absent` / `anchored` / `equals-introduced` / `expression-changed`)
  + `startEvaluationState` (first `=` lands on step 0, never the `-1` fallback).
- `MathBlock.tsx`: `evalAnchor` (left part explicitly started via `=`),
  result panel renders only while anchored; `pressEquals()` shared by keyboard
  `=` and toolbar `=` (advance / re-anchor / insert-through for `2+3=5`).
- Verified: no `=` → no result; 1st `=` → `(10+10)/2`; 2nd → `20/2`;
  3rd → `10`; `=` removal and post-`=` edits hide until a new explicit `=`.
- Regression tests: `evaluationGate.test.ts` (11) + `MathEqualsGate.test.tsx` (7,
  component-level via `MathBlockEditor`). `stepEvaluator`, parser, AST,
  evaluator, KaTeX renderer, `correctAnswer`, `QuestionComposer`, API untouched.

## Session: TEXT_BOX instant-create × N + resize (Interactive PDF/Image)

Task Contract: every "Тт" click immediately appends an independent TEXT_BOX
draft (no canvas click); committed boxes support move + 8-handle resize via a
frame stored in the existing `rects[0]` column (no backend/DTO change).

Root causes (verified in source + real Chromium):
1. Second Тт created nothing visible: singleton `pending` in
   `PdfTextAnnotationLayer` (each request replaced the uncommitted one; blur of
   an empty input actively wiped it), so clicks 1-2-3 left exactly one input
   and zero annotations. Additionally `InteractivePdfCard` never passed
   `onAnnotationUpdate`, so `PdfPage`'s gate kept the whole text layer
   unmounted in that card, and the length-divergence sync effect reverted local
   commits until server refetch.
2. Resize missing: no resize mechanism ever existed for TEXT_BOX annotations
   (handles existed only for FIELDS).

Fix (frontend only):
- `PdfTextAnnotationLayer`: multi-draft pendings keyed by request nonce
  (StrictMode-safe dedupe), newest-input autofocus, Enter/blur-commit of
  non-empty drafts, per-draft Escape, layer-side center+cascade placement from
  its live viewport; 8 resize handles (`data-textbox-resize`) with DOM-space
  drag → `withTextBoxRect` → single `onUpdate` on pointerup.
- `model/textBoxLogic`: `textBoxCascadeAnchor`, `textBoxFramePdf`,
  `withTextBoxRect`, frame-aware `withTextBoxAnchor`; `pencilLogic` eraser
  hit-test uses the frame when present.
- Parents (`InteractivePdfCard`, `PdfFormEditor`,
  `InteractivePdfFullscreenEditor`, IMAGE card/composer unchanged except shared
  helper reuse): every Тт click sends a fresh nonce; PDF keeps the tool armed
  like PENCIL/BRUSH (commit/cancel only clear the transient request).
- Cards: added missing `handleAnnotationUpdate` (PDF card) and replaced the
  reverting sync effect with server-snapshot adoption (both cards).

Verified: vitest 199 passed (incl. new `PdfTextInstantCreate` 14 +
`textBoxLogic` 12); tsc/eslint clean; vite build ok; Playwright Chromium 4/4
(`e2e/textbox-instant-create.spec.ts` + DEV harness `e2e/textbox-smoke.*`,
network mocked, in-page canvas-click counter = 0): 3× Тт → 3 boxes,
width/height/corner resize, PUT persist with frame, reload + resize again,
pencil/brush/eraser smoke, IMAGE no-regression. Pre-existing failures in
`PdfFieldWidget.*` suites are unrelated (field rendering, untouched).

## Session: IMAGE TEXT_BOX parity with PDF (top-left image pixels)

Task Contract: same TEXT_BOX UX as PDF on Interactive Image; only the
coordinate adapter differs (IMAGE top-left image px, PDF bottom-left points).

Root causes (verified in source + real Chromium):
1. IMAGE default anchor used the PDF helper (`textBoxTopLeftAnchor`,
   `ay = pageHeight - margin`) → through the pure-scale image adapter the box
   landed bottom-left instead of top-left.
2. `InteractiveImageCard` disarmed TEXT_BOX on commit/cancel → layer
   `enabled=false` → committed boxes frozen (no select/move/resize/edit/Delete);
   the PDF card keeps the tool armed.
3. No `onSelectionChange` wiring (`ImagePage`/`ImageViewer`) and no TEXT_BOX
   font-dropdown/color UI in the IMAGE card (only PENCIL/BRUSH colors + S/M/L).

Fix (frontend only, PDF behavior untouched):
- `model/textBoxLogic`: new `textBoxTopLeftAnchorImage()` → (16,16) image px,
  clamped; PDF helper byte-identical.
- `PdfTextAnnotationLayer`: new `coordinateOrigin?: 'pdf'|'image'` (default
  `'pdf'`); only the default-anchor branch reads it. Move/resize/render/Delete
  guards already flow through the viewport adapter (verified, incl. macOS
  Backspace mapping + input/textarea/select/contenteditable guards).
- `ImagePage`/`ImageViewer`: forward `onTextBoxSelectionChange` + pass
  `coordinateOrigin="image"`.
- `InteractiveImageCard`: `selectedTextBoxId` mirror, dual-write font/color
  handlers (`withTextBoxFontSize`/`withTextBoxColor` via `applyAnnotationsRef`
  → history + `replaceAnnotations`), TEXT_BOX stays armed after commit/cancel
  (mirror `InteractivePdfCard`), dropdown pt (`TEXT_BOX_FONT_SIZE_OPTIONS`) +
  color swatches visible when tool armed or a box is selected, selection
  cleared on delete/mode/doc-switch. `ImageQuestionComposer` out of scope
  (separate explicit-Save flow).

Verified: new `textBoxLogic` parity tests 4/4 (16/16 file); card/toolbar suites
74/74 (`InteractiveImageCard.design`, `ImageDesignToolbar`,
`FormEditorToolbar`, `previewRole`, `StudentPreviewIsolation`); eslint clean on
all touched files; typecheck clean for all touched source files (remaining
errors are pre-existing in untouched working-tree files). Real Chromium
(temporary command-model spec over the DEV harness, mocked network, since
removed): IMAGE instant create top-left (16,16 px, canonical PUT points
`[{"x":16,"y":16}]`), 2× Тт → 2 independent boxes, select, font 16→24 (×1.5
visual, PUT carries `fontSize: 24` + red), red isolated to selected box, drag
move, E-resize (width +80, left fixed), dblclick edit + Enter, Escape cancel,
Backspace-in-input guard, Delete removal, OCR `text-layer-image` intact,
reload restores; PDF regression (instant create top-left, ×2, pencil/eraser
mount, zero canvas clicks). Stale suites (`PdfTextInstantCreate`,
`ImagePage`, `ImageQuestionComposer.integration` TEXT_BOX cases,
`InteractiveImageCard.mappers` PENCIL case) target the superseded
pending-input model (`Новый текстовый блок` exists only in tests, zero
production source) and fail identically with and without this change.

## Session: IMAGE TEXT_BOX real-mouse interaction forensic + SELECT-mode fix

User report: visible IMAGE TEXT_BOX immovable + uneditable in production;
the previous command-model spec was rejected as proof.

Forensic audit (live Chromium, zero production-code changes first):
- `elementFromPoint(box center)` → the box's own SPAN (parent DIV z-index 5,
  absolute, pointer-events auto, above OCR layer z-index 1): NO hit-test /
  pointer-events / z-index defect. OCR word deliberately placed UNDER the box
  does not intercept.
- Page-level capture tap: real click/drag/dblclick reach SPAN→DIV with the
  correct `data-text-box-id`; select + drag-move (+100/+50 exact, PUT points
  `(81.79, 48.89)` = top-left image px, no Y-flip) + dblclick-edit (input
  focused) all PASS with real mouse while TEXT_BOX is armed.
- Earlier script "failures" root-caused to stale/below-fold coordinates
  (async PDF-canvas layout shift above + 720px viewport vs 912px image), never
  to app behavior — verified via scrollY/bbox logging.
- ACTUAL ROOT CAUSE (state model, not hit-testing): committed boxes were
  interactive ONLY while TEXT_BOX stayed armed (`enabled=isTextActive`). The
  natural flow — create via Тт, then pick "Выбор" (or any draw tool/mode
  change) — sets `enabled=false` → display-only frozen box: visible, but no
  select/move/edit/Delete. Reproduces the report exactly.

Fix (frontend, IMAGE-only, PDF untouched):
- `ImagePage`: exported pure `isImageTextBoxInteractable()` — armed TEXT_BOX
  or SELECT-with-no-creation-drag (+FILL ui-mode, non-preview) → interactive;
  field/stroke/eraser/highlight gestures keep boxes display-only.
- `PdfTextAnnotationLayer`: `deselectTransparent` (default false) — SELECT
  mode renders NO overlay (OCR spans stay directly hittable, field drags
  proceed); deselect happens in a capture-phase pointerdown listener scoped
  to the page container and outside `[data-text-box-id]`, with no
  preventDefault/stopPropagation. Armed mode keeps the existing overlay div.
- Regression guard found during verification: a full-area overlay in SELECT
  mode would sit above OCR spans and break text selection — the transparent
  design avoids it (proven by OCR select/Copy/Search cases below).

Verified (live Chromium, trusted `page.mouse`/`dblclick`/`keyboard` events,
mocked HTTP only, 1280×1000 viewport, temp specs removed after run — 3/3):
CASE 1–4 (move armed, dblclick edit + focus + Enter, VYBOR-flow drag+dblclick
while disarmed, A-moves/B-unchanged + B-edits/A-unchanged), CASE 5–8 (OCR
drag-select FarAway + Copy popup + Search panel match, E-resize width+/left
fixed, font 24 + red isolated + PUT `fontSize: 24`/red/`rects.width`, reload
restores all, Delete removes), REGRESSION (TEXT field drag beside boxes
creates field + box unmoved, pencil stroke commits, PDF create×2/move/edit).
Unit: 96/96 (new `imageTextBoxInteraction` 6 + `textBoxLogic` 16 + card suites
74); eslint/tsc clean on touched files. Side note: OCR mock lines require the
real `text` field or `usePdfSearch` crashes (`line.text.toLowerCase`) —
mock-shape issue, not app code.

## Session: IMAGE TEXT_BOX font/color PDF parity (no prod change needed)

Task: bring IMAGE TEXT_BOX color/font-size UX to exact PDF parity, reusing
PDF SSOT (no Image-specific UX).

PDF reference studied (production):
- `PdfToolbar` TEXT_BOX block: `ANNOTATION_COLORS` swatches (effective color
  wins, `aria-pressed`, 18px) + `Размер:` native `Select` over
  `TEXT_BOX_FONT_SIZE_OPTIONS` (+ non-preset fallback option), shown when the
  TEXT_BOX tool is armed.
- `PdfFormEditor` / `InteractivePdfFullscreenEditor`: `selectedTextBoxId`
  from layer `onSelectionChange`; effective size/color = selected box wins
  else tool style; dual-write (`SET_ANNOTATION_STYLE` + `UPDATE_ANNOTATION`
  via `withTextBoxFontSize`/`withTextBoxColor`); persist via
  `replaceAnnotations`; defaults 16pt `#000000` from `ANNOTATION_DEFAULTS`.

Gap analysis verdict: IMAGE card already implements all of the above
(swatches + dropdown + effective selected-wins values + selection mirror +
dual-write through history + `replaceAnnotations`, same SSOT imports, same
labels/aria). Deliberate-plus: IMAGE UI also stays visible when a box is
selected under Выбор (required by the A/B/Выбор scenarios; PDF editors have
no Выбор tool). No production code changed (minimal-change rule).

Added regression coverage (`InteractiveImageCard.design.test.tsx`, real card
render, mocked docs): toolbar mirrors selected box (14pt Black), 24pt+red
applies immediately (rendered `15px` @ scale 0.625) and persists for A only
(B keeps 18pt blue); A-red/B-blue switch swaps the mirror; with nothing
selected the dropdown retargets only the tool default (existing box stays
16pt, next Тт box is 20pt). New: 3 tests, file 29/29 green.

Browser verification (live Chromium, trusted mouse/keyboard, mocked HTTP,
temp spec removed): CASE 1 font 16→24 (×1.5 visual, toolbar shows 24);
CASE 2 red isolated; CASE 3 A=24+red / B default; CASE 4 A-red/B-blue switch
follows toolbar; CASE 5 drag keeps style; CASE 6 E-resize keeps style and
grows width; CASE 7 dblclick edit + Enter keeps style; CASE 8 PUT carries
text/fontSize/color/rects, reload restores all incl. geometry. Noted PDF
dual-write semantic (confirmed identical): a box created AFTER styling
inherits the current tool style — B-before-styling stays default.
Stale suites (`PdfTextInstantCreate` draft-model, `ImagePage` TEXT_BOX cases,
mappers PENCIL `textContent`) fail identically with and without this work.

## Session: IMAGE font/color UI on the COMPOSER surface (screenshot surface)

User evidence: production IMAGE toolbar shows only Undo/Redo/Выбор/Текст/
Флажок/Pencil/Brush/Eraser/Тт/Zoom — no palette, no size. Forensic: that
toolbar is `ImageQuestionComposer` (`FormEditorToolbar` with
`showModes={false} showDetect={false}`), NOT the lesson card. The previous
font/color UI went only to `InteractiveImageCard` — right logic, wrong
surface. The composer (exercise-creation flow) never received visible
controls, although its model/update/persist path already supported TEXT_BOX.

Fix (frontend, PDF untouched; no new UX — reuse):
- New shared `pdf-form/components/TextBoxStyleControls.tsx`: palette +
  `Размер:` dropdown over the PDF SSOT (`ANNOTATION_COLORS`,
  `TEXT_BOX_FONT_SIZE_OPTIONS`, + non-preset fallback), selected-wins
  display, dual-write callbacks. Unit-tested (5/5).
- `InteractiveImageCard`: inline block replaced by the shared component
  (render/testids 1:1; card suite still 29/29).
- `ImageQuestionComposer`: `selectedTextBoxId` mirror via the existing
  `onTextBoxSelectionChange` plumbing, `selectedTextBox` memo, effective
  size/color, dual-write font/color handlers (tool style + selected box via
  the composer's refs/history pattern), shared controls in `meta` visible
  when armed or a box is selected, selection cleared on delete. Composer
  keeps its disarm-on-commit + explicit-Save flow; SELECT-interactive boxes
  come from the existing `ImagePage` gating.

Verified: unit 56/56 (new component 5 + card design 29 + interaction 6 +
textBox 16); composer integration file unchanged (14 pass / same 3 stale
draft-model fails). Live Chromium on the COMPOSER (real 800×600 PNG upload
through the real decode path, trusted mouse/keyboard, mocked OCR HTTP,
temp harness+spec removed): palette + `Размер: 16 pt` VISIBLE in toolbar
(the exact complaint), 16→24 (×1.5), red isolated, A styled / B default,
switch follows each box, move/resize/edit keep 24+red, Save draft carries
`fontSize: 24`, red, frame width. Defaults stay PDF-identical (16pt black);
a box created after styling inherits the tool style (PDF dual-write
semantics, same as card).

## Session: IMAGE resize-right forensic (no runtime — tests forbidden)

User report: real right-resize dead in production after the SELECT-mode fix,
while move/edit keep working. Constraint for this session: do not write or
run any tests — forensic by code reading only, no code changes without a
rooted defect.

Audit result (all verified against current source, PDF untouched throughout):
- Handle exists: 8 handles incl. `e` render iff `enabled && !isEditing &&
  !isResizing && isSelected` (`PdfTextAnnotationLayer.tsx:694`); handle div
  `position:absolute 10×10 zIndex:8`, pointer-events default (auto), no global
  CSS overrides it (grep over `src/**/*.css` — no matches), nothing with
  higher z covers the E edge (× button z9 sits top-right, OCR spans z1,
  svg layers pointer-events none, previews pointer-events none).
- Routing: handle `onPointerDown → beginResize` stops propagation, so body
  `beginDrag` (MOVE) never fires from a handle (`:456-505`); body/dblclick
  paths unchanged.
- SELECT-mode enablement: `isImageTextBoxInteractable()` (`ImagePage.tsx`)
  returns true for TEXT_BOX-armed and for SELECT-with-no-creation-drag;
  field/stroke/eraser/highlight keep boxes display-only. Transparent mode
  renders NO overlay (`:758`) + capture-phase deselect scoped to container
  and outside `[data-text-box-id]` — cannot swallow handle presses (handles
  are descendants of the box div, explicitly skipped).
- Math: EAST keeps left/top/height, grows width, min 40px display, image
  boundary clamp, scale division (no Y-flip); live preview via rAF +
  latest-pointer ref, single commit on pointerup (`:509-604`); commit uses
  existing `withTextBoxRect` + `replaceAnnotations` (no model/DTO/API change).
- Armed (Тт) mode is byte-identical in behavior to the pre-fix code
  (`deselectTransparent=false`, same div, same handlers).

Verdict: NO code defect found in the tree that breaks SELECT-resize while
sparing move/edit — the path reads correct and was runtime-green in both
modes before. Per stop condition #10 no guess-patch was shipped. Single
consistent explanation: production serves a bundle WITHOUT the
SELECT-interaction fix — with old `enabled=isTextActive`, disarmed boxes
render zero handles (`{enabled && ...}`), i.e. exactly "visible box, move
and edit armed-OK, resize-after-Vybor dead". Decisive next step: rebuild/
redeploy frontend from this tree and re-check; if the symptom survives on a
fresh build, run one instrumented browser probe (elementFromPoint on the E
handle + `[IMAGE_TEXT_BOX_RESIZE]` pointerdown log) — ~10 min, needs the
test ban lifted.
## Session: TEXT_BOX placeholder lifecycle (shared PDF/IMAGE)

Requirement: fresh TEXT_BOX shows "Текст"; first double-click opens an empty
focused input; user text (incl. a deliberately typed "Текст") is never
cleared; identical in PDF and IMAGE.

Implementation (shared `PdfTextAnnotationLayer`, no PDF/IMAGE forks, no
model/DTO/backend/coordinate changes): session-scoped `userEditedIdsRef`
set. `startEdit` opens `''` only while text still equals
`TEXT_BOX_DEFAULT_TEXT` AND the id was never edit-committed; `commitEdit`
marks the id on successful content update or on closing with the current
text intact (explicit "Текст" confirm). Blank/overlong closes mark nothing
(existing cancel semantics: fresh stays fresh, no phantom empty box).
Escape never marks. Per-id → A/B/C independent. Existing autofocus effect
covers cursor-in-empty-input. Known session-scope edge (documented, no
persistence field per constraints): a never-edited default "Текст" saved
and reloaded clears again on first post-reload edit — indistinguishable
from default without a schema change.

Verified: new `PdfTextPlaceholder.test.tsx` 5/5 (fresh-clear + focus,
Enter-commit + re-edit preserve, explicit-"Текст" preserved, pre-existing
"Привет" preserved, Escape-keeps-fresh + A/B independence); suites 32/32
with textBox/interaction/style-controls; eslint/tsc clean. Live Chromium
(temp spec removed): PDF (Тт → Текст → dblclick → empty focused → Hello →
Enter → re-edit shows Hello; typed-"Текст" preserved; 3rd box fresh while
A/B intact) and IMAGE (same with "Привет") — 2/2 green with trusted mouse
and keyboard. Move/Resize/Delete/Color/Font/OCR/persistence untouched.

## Session: TEXT_BOX commit-revert forensic (Hello → Текст report)

User report: typed Hello + Enter reverts to Текст in prod (PDF+IMAGE).
Constraint: forensic first; the tree was already runtime-green for this flow.

Elimination (current source read + prior proofs):
- Variant A (stale commit value): ELIMINATED. Controlled input guarantees
  `editText` state == displayed text; Enter closure is from the same render;
  `commitEdit` guard only trips when editing already closed; unit test proves
  `onUpdate({text:'Hello'})`. Single `startEdit` caller (dblclick), no
  `setEditText` reset path (`grep startEdit|setEditText` — only
  startEdit/onChange). Compact preview passes no annotation handlers, so its
  layer never mounts — no cross-instance fight.
- Variant B (factory substitution): ELIMINATED. `createTextBoxAnnotation`
  runs only at creation; edit uses pure `withTextBoxContent`. Backend
  `bulkReplaceAnnotations` stores `dto.textContent()` verbatim; validation
  only rejects blank (no "Текст" fallback anywhere in `PdfFieldService`).
- Variant C (state overwrite): ELIMINATED. Server snapshot adopted only on
  identity change, which follows PUTs carrying latest state; history is
  commit-only; `usePdfExerciseDocuments` has `staleTime: Infinity`,
  `refetchOnWindowFocus/Mount: false` — no background refetch can land
  pre-PUT server text mid-edit.
- Variant D (mapper): ELIMINATED. DTO reads `a.text`; `toImageAnnotations`
  reads `textContent`; prior e2e asserted PUT body `textContent='Persist Me'`.
- Variant E (placeholder misclassify): ELIMINATED. Marking happens only on
  successful commit or explicit confirm of current text; blank/overlong
  closes and Escape never mark; 5/5 unit tests incl. explicit-"Текст" and
  A/B independence.

Verdict: no defect in the tree explains a deterministic revert while
sparing font/color (same `handleAnnotationUpdate` path, prod-verified).
No guess-patch shipped (stop condition #10). Remaining hypotheses are all
runtime/deploy-state: stale or mixed prod bundle; post-deploy change
outside this tree; environment event ordering. Decisive probe (needs the
test ban lifted): instrumented Chromium run capturing PUT bodies +
`annotation.text` display timeline across Enter on both surfaces.

## Session: outside-click commits like Enter (blur/deselect fix)

User report: typing + ЛКМ on empty area lost the text (reverted to stored
value); Enter worked. Forensic (reading only): both deselect paths (armed
overlay `handleEmptyAreaPointerDown`, transparent capture listener) cleared
`editingActiveRef`/`editingId`/selection WITHOUT committing; the follow-up
blur-commit then hit the cleared liveness guard and no-opped — typed
`editText` was intact, only the ordering was wrong. First divergence point:
the deselect handler, not the input/factory/state/mapper/placeholder.

Fix (shared layer, PDF+IMAGE, Enter flow byte-identical): both deselect
paths now call the canonical `commitEdit(editingId)` FIRST (live `editText`
state, same function as Enter/blur), then close + deselect — commit →
close editor → deselect. No duplicated commit logic, no new source of
truth, no model/DTO/backend/coordinate/toolbar changes. Blank closes still
no-op (existing empty semantics), Escape still cancels, toolbar/outside-
container/in-box presses never deselect-or-commit.

Verified: `PdfTextPlaceholder.test.tsx` +4 (armed outside-commit with
close+deselect order, transparent-mode commit with no overlay, blank
no-op, re-edit + user-"Текст"-via-outside-click) — file 9/9; suites 65/65
with textBox/interaction/style-controls/card-design; eslint/tsc clean.
Live Chromium (temp spec removed): PDF + IMAGE — outside-click commits
typed text with editor closed + deselected, Enter regression, re-edit
outside-click, user-"Текст" preserved, move-after-commit, PUT body +
reload restore. 2/2 green with trusted mouse/keyboard.

## Session: Stage 4 — Production IMAGE TEXT_FIELD detector (geometry-first)

Task Contract: RTMDet for TEXT_FIELD is a dead branch (Stages 3.1-3.4:
AP50=0, head sigmoid at bias floor, TP=0 at any threshold/input size).
Production IMAGE TEXT_FIELD is now a specialized geometric provider, not
an object-detection box. ML CHECKBOX untouched, ML TEXT_FIELD stays
disabled (`ML_FIELD_DETECTOR_ENABLED=false` default, verified in
diagnostics `ml_shadow.ml_enabled=false`).

Implementation (IMAGE-only, PDF/API/DB/frontend untouched):
- NEW `pdf-detector-service/app/detectors/image/text_field_detector.py`:
  `LineBlankImageFieldDetector` implements the existing
  `ImageFieldDetector` protocol (no duplicate protocol, no parallel
  candidate format, no new coordinate system). Candidates are
  `candidateType="HORIZONTAL_LINE"`, `sources=["LINEBLANK"]` in det-pt
  bottom-left — the engine maps them to original-image px top-left, and
  the existing `_deduplicate_fields` (IoU + cross-source,
  CHECKBOX-isolated) removes overlaps with OPENCV/DOTTED (unknown source
  = lowest priority, so the new provider only adds recall, never
  duplicates and never displaces existing geometry).
- Reused directly: `geometry.find_line_contours`/`extract_candidates`
  (binarization, morphology, min-length/max-width/aspect/margin gates),
  `DetectorConfig` thresholds (no config change), `DottedBlankDetector`
  (dotted path — not duplicated), `UnderscoreBlankDetector` concept for
  text-adjacent runs.
- New evidence (all scale-aware, pt×scale or page-relative, zero absolute
  px / filename / text / layout / fixture knowledge): dashed/fragmented
  collinear bridging + merge; column-ink profile (coverage + area-based
  thickness, rotation-tolerant); straightness RMS gate 0.6px (measured:
  true lines 0.00-0.28 incl. 1° rotation / JPEG-q60 / 0.5x, glyph edges
  0.97-2.06); T-junction/table suppression via vertical mask; glyph-body
  contact (immediate-band density) + short-fragment horizontal-embedding
  (`-`/`=`) suppression; multi-evidence confidence gate 0.5.
- Wiring: `OpenCVImageFieldDetector` runs LINEBLANK after blank+dotted,
  before checkbox raster, so TEXT-in-CHECKBOX resolution still lets the
  box win. Additive diagnostics keys only (`LINEBLANK`,
  `raster_lineblank`). `CandidateFusion` contracts, `DetectorConfig`,
  PDF `DetectorService`, API/frontend DTOs unchanged. New `source`
  value `LINEBLANK` is additive; frontend maps by `type` (TEXT), verified
  source-agnostic in `detectorClient.ts`.
- Known tradeoff (documented, constraint-driven): production line type
  stays `HORIZONTAL_LINE`/`TEXT` (existing contract); `TEXT_FIELD`
  remains the ML class name in `DEFAULT_CLASS_MAP`/shadow path and
  merges with line candidates same-class if ML is ever enabled.

Tests: NEW `tests/unit/test_image_text_field_detector.py` (24 tests:
solid/short/underscore/fragmented/dashed/dotted/rotated/low-contrast/
JPEG positives; text/math/table/border/decorative/glyph negatives incl.
0.5x; 0.5/1/1.5/2x scale invariance; coordinates/type/confidence/dedup/
protocol-garbage contract). Synthetic benchmark (18 deterministic cases,
IoU>=0.25, temp script, TestClient): BASELINE TEXT P=1.000 R=0.692
F1=0.818 → NEW TEXT P=1.000 R=0.846 F1=0.917 (remaining FN = pre-existing
logical-grouping merge of a 3-line stack, identical in baseline);
FP=0 on all negative classes; CHECKBOX unchanged (3/3, 0 FP);
p50 ~258ms / p95 ~314ms (no ML, CPU-only, no CHECKBOX regression).
Suites: 221 passed, 3 skipped (pre-existing model/data skips) across
IMAGE universal/checkbox/api + fusion/dedup/dotted/benchmark/ML-forensic.
PDF `test_detector.py` (2) + `test_candidate_fusion.py` (1) failures are
pre-existing and provably disjoint (those suites import only
`app.detector.*`/`DetectorService`, never the changed IMAGE modules;
failure modes are PDF fixture-count/SLA, plus the forensic report's
recorded baseline failures). Real-worksheet IMAGE fixtures unavailable
(`/mnt/data` missing) — recorded, not invented; next gap if the
specialized detector underperforms on real worksheets: state actual
quality, no per-document tuning.

## Session: CHECKBOX grayscale raster robustness (thin/pale/broken borders)

Task Contract: auto field search missed part of checkbox squares on test
pages (thin/pale borders, background texture, border gaps). Required:
adaptive binarization/brightness prefilter, noise cleanup, contour
area/aspect tuning, hierarchy analysis (empty vs filled), debug
visualization. Scope: `CheckboxDetector` grayscale raster path only
(shared by PDF + IMAGE); vector path, color-edge path, TEXT_FIELD,
API/DTO/DB/frontend untouched. No migration, no contract change.

Gap analysis (verified in source): single adaptive pass (block 15/C 8),
`MORPH_OPEN(3x3)` after CLOSE (deletes 1px thin borders — the color-edge
path already documents this), fixed `area < 10` speckle gate (not
scale-aware), child-hole contours evaluated as candidates, filled squares
accepted (adaptive renders them as hollow rings), zero rejection logging.

Implementation (frontend/backend/API unchanged):
- `app/detectors/checkbox_detector.py`: `_raster_page_candidates` now
  delegates to `_raster_page_candidates_with_debug`. Two binarization
  passes (adaptive Gaussian + Otsu brightness fallback, merged at
  candidate level with IoU dedup, never OR of masks); Gaussian blur 3x3
  prefilter; CLOSE-only morphology (OPEN removed); scale-aware speckle
  gate `(min_size_pt*scale)^2*0.15` (floor 10px); child-hole contours
  (`parent != -1`) skipped explicitly; filled-area veto — candidate kept
  by adaptive but solid on the Otsu map (`solid_ratio > 0.50`) is dropped
  as filled, not empty (true hollow + checked-with-tick boxes survive);
  every gate records a rejection reason; new `render_checkbox_debug()`
  overlay (green kept / red rejected); `SCHOOLPOINT_CHECKBOX_DEBUG=1`
  or `checkbox_debug=true` enables debug logging. Metadata gains
  `hollow_class` (HOLLOW/FRAGMENT) + `binarization` (additive only).
- `app/detector/config.py`: `checkbox_enable_otsu_fallback`,
  `checkbox_enable_blur`, `checkbox_debug` (all default-safe, validated
  in `__post_init__`).

Tests: NEW `tests/unit/test_checkbox_raster_improvements.py` (9 tests:
thin 1px / pale-gray / Otsu-off parity / broken-gap CLOSE recovery /
filled-veto / child-hole single-count / circle negative / debug
counters+overlay / config flag). Suites: 81 passed, 3 skipped
(real-image fixtures not mounted) across both checkbox suites + new
file + image API. Broader run: 6 failures proven causally disjoint
— 2x `PdfBlankDetector`-direct (untouched class), 2x FileNotFoundError
missing fixtures, 2x panel TEXT from long-line recovery (conf 0.75,
800pt+ wide lines that a 50pt-max checkbox cannot suppress);
SESSION already recorded test_detector (2) + fusion (1) as pre-existing.

## Session: Right-column deduplication — steps into the single explanation field

Task: remove the duplicate `ПОШАГОВОЕ РЕШЕНИЕ` block and the duplicate
`МАТЕМАТИЧЕСКИЙ РЕЗУЛЬТАТ` card from the QuestionComposer right column
(`ОТВЕТ И ОБЪЯСНЕНИЕ`); integrate Math Engine output into the existing
`ОБЪЯСНЕНИЕ` field and `ПРАВИЛЬНЫЙ ОТВЕТ` context. Math Engine untouched.

Audit (source-verified):
- `ПОШАГОВОЕ РЕШЕНИЕ` source: `MathStepsExplanation`
  (`QuestionComposer.tsx:1614-1662`), rendered under the explanation field.
- `МАТЕМАТИЧЕСКИЙ РЕЗУЛЬТАТ` source: `MathComputedAnswer` (`:1532-1612`),
  rendered above `AnswerPanel` with repeated assigned/stored lines.
- `ОБЪЯСНЕНИЕ`: single `ComposerState.explanation: string`, one TextField,
  already persisted/loaded (`explanation` in create/update payloads).
- `Использовать как ответ` already assigned the FINAL payload only
  (`getMathFinalPayload` = last step) — kept as is.

Changes:
- `frontend/.../QuestionComposer.tsx`: deleted `MathStepsExplanation`;
  replaced `MathComputedAnswer` with compact `MathAnswerAssist` (no header
  card, no assigned/stored duplication — `Вычислено:` + final formula +
  `Использовать как ответ`; error/hint states kept); added
  `MathExplanationAssist` (`Вставить пошаговое решение`, explicit and
  non-destructive: empty → fill, user text → append, never auto-write);
  added `handleInsertStepsAsExplanation`; removed `getStoredAnswerForMath`.
- `frontend/.../lesson-editor/model/math/mathAnswerView.ts`: added pure
  selector `buildStepsExplanationText` (steps → `$…$` plain text for the
  existing explanation format; `null` on error/empty, e.g. `1/0`).
- Tests: `MathCalculatedVsCorrectAnswer.test.tsx` rewritten to the new
  contract (no `math-steps`/assigned/stored testids; insert-button flow;
  user-explanation preservation); `mathAnswerView.test.ts` gains 6 unit
  tests for `buildStepsExplanationText`.

Not executed per explicit user instruction (`не запускай тесты`): vitest
suites, typecheck, eslint, manual browser verification. Baseline working
tree was already dirty (unrelated modules) before this change.

## Session: Explanation KaTeX preview via existing ExplanationEditor

Problem: after «Вставить пошаговое решение» the ОБЪЯСНЕНИЕ field showed raw
LaTeX (`$\frac{10}{2}$…`) literally — the QuestionComposer explanation input
was a plain MUI textarea with no preview step anywhere in the column.

Root cause: presentation gap, not data — storage (`explanation: string` with
`$…$`, produced by `buildStepsExplanationText` from `CalculationStep.latex`)
already matched the project contract; nothing ever rendered it.

Reuse (no new parser/renderer/editor):
- `task-editor/components/ExplanationEditor` (Editor + Предпросмотр tabs,
  `value/onChange/readOnly`) — already used by `ExplanationSidebar`.
- Preview path: `parseExplanation` (mixed text + `$…$`/`$$…$$`/`\[…\]`/`\(…\)`)
  → single `renderLatex` (KaTeX, `throwOnError:false` + try/catch → raw-text
  fallback, so invalid LaTeX never crashes).
- Same render path already serves `QuestionCard` and `QuestionReferenceBlock`.

Change (`QuestionComposer.tsx` only): non-SENTENCE_BUILDER explanation input
replaced by `<ExplanationEditor value={state.explanation} …>` in a blending
wrapper; SENTENCE_BUILDER keeps its tailored plain input + grammar hint.
Insert logic, storage model, save payload, correctAnswer, `=`-gate, Math
Engine untouched. No step panel, no second field/model, no new dependency.

Known follow-up (tests deferred per user instruction `не пиши пока тесты`):
existing component-test mocks render `ExplanationEditor` as a
placeholder-less textarea, so placeholder-based explanation queries from the
previous session need mock updates when tests are (re)written. Suites,
typecheck, eslint, and browser verification NOT executed.

## Session: Single-pane visual explanation editor (no raw LaTeX as primary UI)

Problem: ОБЪЯСНЕНИЕ showed raw `$\frac{…}$` as the working UI (plain textarea,
then Editor/Preview tabs). Tabs rejected as the fix — Content Manager must not
juggle source/preview modes.

Audit (source-verified):
- Storage MUST stay string: backend `explanation TEXT` (V7), `String` in
  entity/DTOs, `@Size(max=5000)` — structured storage = migration + Level 3,
  out of scope.
- No MathLive/visual mathfield anywhere: formula editing in this project =
  LaTeX field + live KaTeX preview (canvas BlockEditor pattern).
- Sanctioned precedents: `parseQuestionTextToBlocks` (`$…$` ⇄ math blocks),
  `parseExplanation` segments + single `renderLatex` path, `EquationPreview`
  visual card with safe fallback.
- No existing single-pane mixed text+visual-math editor → new presentational
  component composing existing primitives is justified (no new parser,
  renderer, engine, panel, or model).

Change:
- NEW `task-editor/components/ExplanationVisualEditor.tsx`: string ⇄
  text/formula blocks (via `parseExplanation`); text = inline editable
  fields; formulas = visual `EquationPreview` cards (✎ = latex + live
  preview, 🗑 = delete); `+` gap dividers and [+ Текст][+ Формула] bottom
  buttons; empty blocks skipped on serialize; external sync via
  last-emitted ref (own keystrokes never re-parse → caret stable);
  readOnly renders plain paragraphs + KaTeX; explicit light colors (dark
  dialog readable in both app themes).
- `parseExplanation.ts`: additive `display: boolean` on latex segments
  (existing consumers use only type/content/html — unaffected).
- `QuestionComposer.tsx`: non-SENTENCE_BUILDER explanation now uses the
  visual editor (same `value`/`onChange` string contract); insert logic,
  storage, save payload, correctAnswer, Math Engine untouched.

Verification: eslint clean on new/changed infra files; `tsc -p
tsconfig.app.json` reports NO errors in touched files — one pre-existing
error at QuestionComposer:646 (BlockEditor analysis lift, untouched lines)
and 10 pre-existing react-compiler eslint errors at :605–783 (untouched).
Tests NOT written/run per user instruction — previous-session mocks
(ExplanationEditor as placeholder-less textarea, placeholder queries) will
need updates when tests are (re)written. Browser verification NOT done.

## Session: Per-example explanations (accordion per math example, single-string storage)

Task: bind step explanations to individual canvas examples (Формула 1/2…)
instead of one shared list. User decisions (approval gate): (A) frontend-only
sections inside the single `explanation` string — no backend/DTO/migration;
(B) scope = QuestionComposer right panel for math-bearing questions, student
view untouched; (C) legacy single texts live in a collapsible `Общее
объяснение` section on top.

Evidence driving the design:
- Storage is one string end-to-end (`ComposerState.explanation`,
  DTO `@Size(max=5000)`, `QuestionVersionEntity.explanation` TEXT, 8+
  readers) — structured storage would be Level 3.
- Canvas math block ids are regenerated on every load
  (`deserializeContentBlocks`, `parseQuestionTextToBlocks`) — binding is
  POSITIONAL (section N ↔ N-th math block), never id-keyed.
- Reused precedents: `focusedMathBlockId` (canvas focus), gap-sync
  (`gapCardRefs` + smooth `scrollIntoView`), per-section `ExplanationVisualEditor`.

Change (frontend only):
- NEW `exercises/components/explanationSections.ts`: pure
  split/join/set section helpers (`Формула N:` markers; orphans preserved
  verbatim, never destroyed; empty bodies not serialized) + `buildMathExamples`
  (all math blocks in canvas order, insights joined where present).
- NEW `exercises/components/MathExampleExplanations.tsx`: one accordion per
  example (collapsed by default; single example auto-expanded) + `Общее
  объяснение`; per-example «Вставить шаги Формулы N» (generator output minus
  its title line); canvas click → expand + smooth scroll (reduced-motion
  aware); tab click → focuses the canvas block too.
- `QuestionComposer.tsx`: right-panel wiring (math blocks → accordions,
  otherwise previous single editor 1:1); removed superseded global
  `MathExplanationAssist` + `handleInsertStepsAsExplanation`; generator, Math
  Engine, storage, save payload untouched.

Verification: 13 new unit tests green (sections round-trip/orphans/merge +
targets); `ExplanationVisualEditor` suite 11/11; tsc/eslint clean on touched
files (only pre-existing QuestionComposer:646 + :605–783). Adjacent suites
(`MathCalculatedVsCorrectAnswer`, `QuestionComposer.test`) are flaky at
baseline (9–13 fails across runs); normalized before/after diff + a
disabled-UI control experiment prove the disputed failures (`=`-gate,
fraction hints) occur identically without the new UI. Browser verification
NOT done.

## Session: Comment DnD with locked step order (ExplanationVisualEditor)

Task: drag-and-drop for TEXT comments, hard lock on FORMULA step order.
Repo precedent reused: @dnd-kit (`DndContext` + `SortableContext` +
`useSortable`, PointerSensor distance 4) as in LessonBlock/HomeworkItemRow.

Change (`task-editor/components/ExplanationVisualEditor.tsx` only):
- Cards split into `StepCard` / `CommentCard` / `StaticBlockCard` sharing a
  `CardFrame`. Steps register as sortables (valid drop anchors) but spread NO
  activators/listeners — a drag can never start from a step; step headers
  carry no move markers ([+ Текст] [✎/done] [🗑] only).
- Comments get a ⋮⋮ grip (`CommentDragHandle`, cursor grab, touch-action
  none); drop placeholder = the gap shifted cards open (dragged opacity 0.4).
  ↑/↓ stay on comments as the keyboard/touch reorder path. readOnly renders
  no DnD at all. Cross-example drags are no-ops (separate DndContexts).
- Pure `reorderBlocksOnDrop` (double-guards the step lock, arrayMove commit)
  + 5 unit tests; storage path untouched.

Verification: 36/36 green (both local suites); tsc/eslint clean;
`QuestionComposer.test.tsx` 47/50 — only the 3 pre-existing fraction-hint
failures. Browser verification NOT done.

## Session: Free step structure (text + several formulas per step)

Task: a step is no longer «one formula»; inside one step the teacher writes any
sequence of text lines and formulas. Plus: bigger step-editor fonts, the
«Формула N:» → «Пример N:» rename (example entity only), and annotation
support. User decisions (approved): marker `Шаг N:`; annotations = step content
+ `\overset`/`\underset` (no floating layer); font change scoped to the step
editor; the rename does NOT touch `EXPRESSION → Формула` or other canvas
aria-labels.

Storage contract (unchanged, plain `explanation` string — no DB/API change):
```
Шаг 1:
Находим общий знаменатель
$$\frac{2\times2}{3\times2}$$
Шаг 2:
Складываем числители
$$\frac{7}{6}$$
```

Changes:
- `task-editor/components/ExplanationVisualEditor.tsx`: model is now
  `ExplanationVisualNode = step | comment`, a step owns `blocks: (text |
  formula)[]`. `splitStepGroups` + `STEP_MARKER_RE` / `isStepMarker` read the
  two formats of the SAME string: a marked group keeps all its blocks in one
  step; an UNMARKED group (legacy / `buildStepsExplanationText` / hand-written)
  keeps the previous meaning — each formula its own step, text a free comment —
  so nothing existing changes on open. `serializeNodes` re-derives numbers from
  order and never persists empty steps/blocks (no marker litter), so the first
  edit self-migrates a legacy string to the marker format; idempotent
  (`serialize(parse(x))` stable on the second pass).
- Step header: `[+ Текст] [+ Формула] [🗑]`, no move markers. A fresh formula
  opens straight in edit mode. Block-level controls appear on block
  hover/focus; step fields 1rem / LaTeX 0.95rem (editor only).
- `cleanTextBlock`: text segments from `parseExplanation` carry the line break
  of the delimiter that followed them — leading/trailing blank lines are now
  dropped at parse (inner blank lines and indentation preserved). Found by the
  new round-trip tests.
- `mathCommands.ts`: new category «Пометки над и под» — `\overset{}{}` /
  `\underset{}{}` with tab stops (offsets 9/11 and 10/12), KaTeX-verified.
- `explanationSections.ts` / `MathExampleExplanations.tsx`: `Формула N:` →
  `Пример N:` on first write, legacy headings still recognized on read.

Verification: `ExplanationVisualEditor.test.ts` rewritten for the new model —
32/32 green (marker/legacy parsing, free structure, round-trip + idempotence,
empty-skip, numbering across interleaved comments, `moveNode`, comments-drag /
steps-locked `reorderNodesOnDrop`, immutability); `mathCommands.test.ts` 32/32
(previews render with `throwOnError: true`); eslint clean on the 3 touched
files; `tsc -p tsconfig.app.json` reports nothing for them (the repo has ~985
lines of unrelated pre-existing errors from in-progress work elsewhere).
Neighbour suites vs baseline JSON (`/tmp/baseline-expl.json` →
`/tmp/after-neighbours.json`): `QuestionComposer.test.tsx` 3 failed (was 6),
`MathCalculatedVsCorrectAnswer.test.tsx` 10 failed (was 12) — the remaining
failures are the pre-existing `=`-gate / fraction-hint set, subset of baseline,
0 new. Browser verification NOT done; `QuestionComposer.tsx:647`
(`MathAnalysis | null`) is a pre-existing diagnostic in an untouched file.

## Session: Phase 10 — Scan-aware PDF detection (per-page RASTER/MIXED composition)

Task: add scan-aware blank/checkbox recall to `POST /api/pdf/detect-fields`
for scanned/mixed PDFs while keeping digital documents byte-identical; no
new test failures beyond the 46 pre-existing baseline.

Architecture (approved: Option A composition layer + Q2 resolution):
- NEW sanctioned boundary `pdf-detector-service/app/detectors/scan/` composes
  existing IMAGE raster detectors (`LineBlankImageFieldDetector`,
  `CheckboxDetector._raster_page_candidates`) for RASTER/MIXED pages — no
  duplicated internals, no new ML/OCR engine, no new coordinate system, no
  module state. Documented in `app/detectors/scan/__init__.py` as an explicit
  exception to the feature-boundary rule.
- `app/detectors/scan/classification.py`: deterministic per-page
  DIGITAL/RASTER/MIXED. RASTER requires embedded-image evidence
  (`image_coverage_ratio >= 0.25`, no bare-OCR branch); MIXED requires
  meaningful native text (>=2 words, >=10 chars) AND coverage >= 0.45;
  blank/ambiguous falls back to DIGITAL.
- `app/detectors/scan/preprocessing.py`: shape-preserving CLAHE only (reuses
  `app.services.image_preprocessing._needs_illumination_normalization` /
  `_apply_clahe`); no resize/deskew/perspective -> coordinates map with plain
  `dpi/72`; exception-safe fallback to the original render.
- `app/detectors/scan/ocr_context.py`: conservative OCR-as-context confidence
  boost (+0.05, cap 0.90) only with OCR words on both sides of a blank at the
  same vertical band, from the shared TextLayer (never a second OCR pass);
  never creates/removes candidates.
- `app/detectors/scan/pipeline.py`: `ScanAwarePdfDetector` — CLASSIFICATION,
  renders only image-bearing pages (pages with zero embedded images cannot be
  RASTER/MIXED -> DIGITAL without rendering, keeping digital documents within
  baseline performance bounds), runs LINEBLANK + shared-ramp checkbox on the
  enhanced render, drops TEXT candidates contained in a detected checkbox
  (`_is_text_contained_in_checkbox`), emits canonical-PT dicts
  (`source="LINEBLANK"`, `candidateType="HORIZONTAL_LINE"`; `"CHECKBOX"`).
- Integration (`app/services/detector_service.py`): `_SOURCE_PRIORITY` gains
  `"LINEBLANK": 99` (lowest priority — recall-only, never displaces an
  existing candidate); `detect_all` computes the shared TextLayer once when
  `cfg.scan_aware_detection_enabled` (new toggle, default True) and appends
  scan fields LAST so dedup keeps existing winners; scan diagnostics
  (`scan_enabled/page_classification/scan_text/scan_checkbox/…`) merged
  additively. Toggle `False` reproduces the pre-scan baseline exactly.
- Measured performance (synthetic, 150dpi): digital 3p p50 1.28s toggle-on vs
  1.47s off (scan path skips non-image pages); scanned 1p +~290ms, MIXED 1p
  +~310ms (one extra render for raster detectors) — within existing bounds.

Tests: NEW `tests/unit/test_scan_classification.py` (13), `test_scan_preprocessing.py`
(7), `test_scan_ocr_context.py` (12), `tests/integration/test_scan_aware_detection.py`
(12: classification incl. multipage MIXED, LINEBLANK/CHECKBOX recovery,
canonical-coordinate bounds, toggle parity on digital, scanned-vs-baseline,
single-OCR-pass sharing, grid/border/letter-row negatives, OCR no-op).
Full-suite regression split: expected exactly the 46 pre-existing failures in
`tests/integration/test_comprehensive_regression.py`, 0 new.
Manual: TestClient POST `/api/pdf/detect-fields` — digital.pdf returns
UNDERSCORE only with `page_classification {0: DIGITAL}`; scanned.pdf returns 3
LINEBLANK + 1 CHECKBOX with `{0: RASTER}`.

## Session: Isolation from third-party browser extensions (root guard + async)

Task: stop editor/app crashes caused by browser extensions injecting scripts
(`Uncaught (in promise) … reading 'useCache' at content.js:18`). No new deps,
no backend/DB/API change. USER DECISION: tests neither written nor run.

Verified up front (FACT): `useCache` — 0 matches in `frontend/src`; React
19.2.6 exposes only `unstable_useCacheRefresh`; extension content scripts run in
an isolated world, so their own exceptions never reach the page's
`error`/`unhandledrejection` listeners or the React tree. That specific console
line is therefore NOT interceptable — the achievable scope (approved by user)
is protecting OUR code from extensions that patch shared globals.

Changes:
- NEW `shared/lib/browser/thirdPartyExtensionErrors.ts`:
  `isThirdPartyExtensionError` (strict signatures: `chrome|moz|safari-web
  -extension://`, `content|background|popup|page.js` frames, canary-only
  `\buseCache\b`, DevTools global hook) + shared `reportAsyncFailure` →
  `console.warn` for foreign, `console.error` for ours.
- NEW `shared/lib/browser/globalErrorHandlers.ts`: ref-counted
  `error`/`unhandledrejection` listeners; `preventDefault()` (kills the
  `Uncaught (in promise)` entry) for extension-signed failures only, everything
  else keeps the browser default.
- NEW `app/layouts/AppErrorBoundary.tsx` + `AppCrashScreen.tsx`: boundary at
  the app root in `AppRouter` ABOVE `AppProviders` (provider failures covered),
  and in the workspace slot; `WorkspaceErrorBoundary` reduced to a thin subclass
  (one implementation). Extension signature → `console.warn` + bounded silent
  remount (`MAX_EXTENSION_RECOVERIES = 2`, forced by bumping the children `key`);
  our bug → `console.error` + crash screen with «Перезагрузить» (replaces the
  misleading `WorkspaceNotFoundPage`, which stays only for an unknown workspace
  path). New `appError` i18n dictionary (ru/en); the screen is provider-free
  (i18n degrades to EN above the providers).
- Async hardening, task-editor only: `TaskEditorPage.handleSaveAndExit` gained
  the missing `catch` (was `try/finally` only → escaped rejection), Ctrl/Cmd+S
  `flush()` now consumes its rejection, autosave debounce `runSave()` and the
  stale in-flight `await` in `flush` are guarded, canvas `zoomIn/zoomOut/
  fitView` chain `.catch`. `doRunSave` untouched (already try/catch).

Verification: `tsc -p tsconfig.app.json` output diffed against the pre-change
log — IDENTICAL (985 lines, all pre-existing), 0 new; eslint clean on all new
files (the 12 remaining `no-explicit-any` errors are pre-existing lines in the
touched editor files). `AppRouter.test.tsx` does not render `AppRouter`, so it is
unaffected. NOT verified: runtime behaviour in a browser and under a real
extension; no unit test for the classifier/boundary (skipped per instruction).

## Session: OCR TextLayer incomplete copy (selection → clipboard)

Task Contract (user-approved scope A–D): выделенный OCR-текст на
интерактивных изображениях копировался не полностью.

Root causes (verified in source):
1. `extractWordIdsFromRange` (`usePdfTextSelection.ts`) claimed boundary
   word spans only when the clone carried zero ids — multi-word selections
   relied solely on the ±3px geometry rescue for their edge words.
2. Ranges touching `field_...` widgets (zIndex 2 above TextLayer zIndex 1)
   have a commonAncestor outside `[data-testid="text-layer-image"]` /
   `[data-page-index]` → hook returned null (no popup), native copy fell
   back to the browser default (truncated, spaceless).
3. Backend: RapidOCR emits one record per text LINE; `OcrTextExtractor`
   stored it as one TextWord → line-level spans; partial-line selections
   copied whole lines, per-word hit geometry wrong.

Fix:
- A (frontend): boundary spans always unioned into word ids (additive;
  order restored by `orderSelectedWords`).
- B (frontend): `geometryWordIdsForRange` + `inferPageIndexFromGeometry`
  (new exports); hook falls back to page inference when DOM ancestry is
  empty; `ImagePage` native onCopy resolves geometrically in the same case
  (never hijacks: returns without preventDefault when no words intersect).
- C (audit, no behavior change): auto-TEXT-over-prose already guarded
  (marker gate in `TextContextDetector`, glyph-contact reject in LINEBLANK,
  TEXT-in-CHECKBOX resolution in scan pipeline) — threading TextLayer into
  field detection would be architectural; copy-path hardening (B) covers
  the field-touching selection mechanism instead.
- D (backend, TextLayer-scope only): `_split_line_into_words` partitions a
  line bbox proportionally to token lengths (full coverage, no gaps);
  applied in both `extract_image` and `extract_pdf` loops; single-token
  (incl. CJK) records byte-identical; field heuristics untouched
  (`RapidOcrAdapter`/`OcrFieldDetector` unchanged).

Verified: vitest `usePdfTextSelection` 19/19 (4 new); neighbours 96/102 —
6 fails are the documented stale TEXT_BOX placement suites, zero code-path
overlap with this diff. tsc: 0 errors in touched files; eslint clean
(incl. one pre-existing `no-useless-assignment` fixed opportunistically in
`ImagePage`). pytest: new `test_ocr_word_split.py` 6/6; OCR/text suites
62 passed total (`extractor/adapter/engine/legacy_parity/thread_safety/
document_text_service`); 4 fails elsewhere are disjoint and pre-existing
(missing `Exercise _20251211` fixture, hand-crafted native page assert,
2 LINEBLANK panel API asserts — none execute `OcrTextExtractor`).
NOT verified: live-browser drag over a real field widget; real-RapidOCR
line→words end-to-end (stub-engine only).

## Session: ImagePage TextLayer span styles (space-aware selection)

Follow-up request: smooth per-word selection via span styles
(`whiteSpace: pre` + trailing space + `overflow: visible`).

Evidence check (source-verified): the copied string never comes from DOM —
`resolveRangeText → buildSelectionText` rebuilds it from the TextLayer model
(the A+B+D fix), so span styles cannot change the Copy/popup output.
Verified effect of this change: browser-default copy (fallback when model
resolution misses) and the selection highlight become space-aware.
Absolute spans stay out-of-flow islands — trailing spaces live inside each
span and cannot bridge boxes; geometry pickup (border boxes) is unchanged.

Change (`ImagePage.tsx` OCR overlay only): render per `lines.map` (not
`flatMap`), `whiteSpace: 'pre'`, `overflow: 'visible'`, trailing `' '`
for every word except the line-final one (the proposed flat-index variant
would have wrongly spaced line ends). data-attrs/keys/selectability logic
byte-identical.

Verified: new `space-aware` test 1/1 (trailing-space placement per line +
styles); `ImagePage.test` otherwise unchanged (same 6 stale TEXT_BOX
placement fails, zero overlap); hook suite 19/19; eslint clean; tsc 0 in
touched files. NOT verified: visual highlight continuity in a real browser.

## Session: NUMBER question payload follows the backend contract (`content` removed)

Reported symptom: saving a `NUMBER` question built with the math editor returned
`400 NUMBER question must not have content. Use correctAnswer instead.`
(`POST /api/v1/questions`).

Root cause (FACT): `QuestionComposer.handleSave` chose the payload shape with a
**UI** predicate — "does this format render the block canvas" — as if it were a
**payload** predicate. `NUMBER` renders that same canvas, so every math-editor
NUMBER question shipped a serialized `content` document next to `correctAnswer`.
That `else if` branch also ran ahead of the `SENTENCE_BUILDER` / choice branches,
so those types could receive a `content` document they never intended to send.

Fix: one builder, `buildQuestionPayloadFields` (`questionPayload.ts`), is now the
single source of truth for create and update (they differ only by `exerciseId` /
`expectedVersion`); `handleSave` no longer knows about serialization at all. The
three entities stay separate — expression → `questionText` as `$…$`, computed
result → `correctAnswer` only via the explicit «Использовать как ответ» click,
step solution → the single top-level `explanation` string. Reopen is the round
trip of the same projection (`parseQuestionTextToBlocks` + `options[].text`).
Backend, math engine, parser/evaluator, Rational, step engine and equals gate
untouched; no API, DB or authorization change.

Verified: `questionPayload.test.ts` 25/25 (new); 5 new end-to-end composer tests
driving the real math editor — `2/5 × 3/7 =` → `6/35`, `10/2 + 10/2 =` → `10`,
computed result alone never becomes the answer (save stays disabled), step
solution lands in `explanation`, math-block removal still sends no `content`.
Composer file 51/55 (the 4 remaining are pre-existing: 3 fraction-hint suites
fail at baseline, Test 8 is timing-flaky under parallel load and passes 3/3 in
isolation). Full baseline comparison over `src/features/content-studio` +
`src/features/lesson-editor/model/math`: 98 → 69 failures, every remaining name
present at baseline except 2 in the known-flaky `FILL_GAPS — inline rendering`
group (14/14 in isolation, 3×). tsc 533 errors, byte-identical set to baseline
(0 new). eslint clean on all new/changed files except 10 pre-existing errors in
the composer's `BlockEditor` region (606–810), outside this diff.
NOT verified: manual browser run against a live backend.

Found, reported, deliberately NOT changed (out of authorized scope):
ISSUE-016 (`EXPRESSION`/`FILL_IN_BLANKS` still send a rejected `content` — needs
a product/contract decision) and ISSUE-018 (`FILL_GAPS` `explanation` is
suppressed by the frontend and therefore silently dropped on save — the backend
stores `request.explanation()` verbatim, so this is frontend-only data loss).

## Phase 3 — Reusable audio player (`frontend/src/shared/audio/`)

Delivered a standalone `SchoolPointAudioPlayer` with progressive authenticated
streaming, waveform, seek, time, status/error states and keyboard/ARIA support.
No lesson/exercise integration, no backend, DB, API-contract or authorization
change — Phase 2's `GET /api/v1/assets/{assetUuid}/stream` is consumed as-is.

Root problem: backend auth is a stateless `Authorization: Bearer` header, so
`<audio src>` can never reach the stream endpoint (same limitation
`useLessonAsset` hits for image/PDF previews), and buffering the whole asset
first is unacceptable for long recordings. Fix: Media Source Extensions —
`fetch` owns the request, response chunks are appended to a `SourceBuffer` while
the body is still arriving, and playback starts after the first segment. The
response is consumed without a `Range` header because `Content-Range` is not
CORS-safelisted and the backend sets no `Access-Control-Expose-Headers`.

wavesurfer.js 8.0.1 (BSD-3-Clause, added to `THIRD_PARTY_LICENSES`) is
dynamically imported and used for rendering and click/drag seeking only. It is
constructed WITHOUT a url, with precomputed `peaks` + `duration` and the
transport's `<audio>` passed as `media`: `load(url)` calls `Fetcher.fetchBlob`
(downloads the entire file) and `Player.setSrc` removes `src` whenever the URL
differs, which would detach the MediaSource. Both facts were verified in the
installed package source, not assumed. `play()`/`pause()` and keyboard seeking go
straight to the media element so a renderer failure cannot break playback.

Peaks come from a pluggable `PeaksProvider`; Phase 3 ships only the client-side
one (one deferred fetch, `OfflineAudioContext` decode at 8 kHz, 2000 buckets,
24 MB budget, small LRU cache, flat-waveform fallback, abortable). Server-side
peaks can replace it without touching the adapter or the UI.

Verified: `tsc --noEmit` clean for every `shared/audio` file and for the new
i18n dictionaries (repo-wide pre-existing errors unchanged); eslint clean on all
new/changed files. NOT verified (no tests and no browser run per task
constraints): real MSE playback, codec support (notably MP3/Safari), cross-origin
MIME readability, seek beyond the buffered range, and quota eviction.

Out of scope and deliberately not started: lesson/exercise AUDIO block
integration, server-side waveform generation.

## Phase 4 — Lesson AUDIO block (native block type)

Phase 3 built the player but no lesson document could reference an audio asset.
Discovery proved the block type list is a closed contract on both sides: the
backend `BlockType` enum, the `lesson-document.json` `type.enum`
(`additionalProperties: false`), `BlockRegistry`, `MeaningfulContentPolicy` and
`BlockAssetKeys.extract`. A frontend-only block would be rejected on save
(`Unknown block type: 'AUDIO'`) and silently dropped on reload by
`payloadToDocument`. That made this a Level 3 API-contract change, so it was
stopped and approved explicitly by the user before implementation (ADR-010).

Backend (additive, no migration, no auth change):
`BlockType.AUDIO`; new `document-schema/block-audio.json` (required `assetId`
UUID + optional `title`, mirroring `block-file.json`); `"AUDIO"` added to the
`lesson-document.json` enum; `SimpleBlockValidators.AUDIO` reusing
`AssetRefValidator("AUDIO", false)`; `BlockRegistry` entry with
enabled/publishable/meaningful = true; `MeaningfulContentPolicy` treats a
non-blank `assetId` as meaningful (an audio-only lesson can be published);
`BlockAssetKeys.extract` now includes AUDIO — security-relevant, because
`LessonDocumentCommandService`/`LessonDocumentPublicationService` feed it to
`MediaAssetOwnershipGuard`, so leaving AUDIO out would have allowed a document
to reference an asset owned by another lesson.

Decision taken with the user: the persisted key is `assetId` holding the asset
UUID (the IMAGE/FILE convention) rather than `assetUuid`, which is only the
storage-key name used by the media endpoints.

Frontend: `AudioBlock` type + union/`LessonBlockByType` entry in
`model/types.ts`; `createAudioBlock`, sanitize/serialize/clone/meaningful cases
in `model/adapters.ts` (asset-less shells are omitted from the payload so a
cancelled pick cannot 400 the whole document, same rule as IMAGE);
`blocks/audio/AudioBlock.tsx` (definition, editor, renderer),
`audioValidation.ts`, `audioPickRequest.ts`; `components/AudioNode.tsx` plus
the `audio` canvas kind in `model/canvasAdapter.ts` and `nodeTypes`; palette
(`AddBlockTool` `'AUDIO'`, `BLOCK_TOOL_REGISTRY` MEDIA/`['LESSON']`,
`addBlockToolToLessonType`) and one-click picker in `BlockPalette` /
`CanvasViewport`; AUDIO case in `LessonDocumentRenderer`.

Two traps found and handled:
- `StaticBlockNode` renders the registry *renderer* and is deliberately
  read-only, so an AUDIO mapped to the generic `block` canvas kind would never
  expose the upload dropzone and the Add flow's pending picker would never be
  consumed. AUDIO therefore gets its own canvas kind that hosts the registry
  editor permanently, like `ImageNode`.
- `registry/backendParity.test.ts` parses `BlockType.java` up to the first `}`,
  so a Javadoc comment containing `{assetUuid}` would have truncated the enum
  body and broken the parity guard. The comment was rewritten and the parser
  was replayed statically: enum members == `LESSON_BLOCK_TYPES` ==
  `getRegisteredDefinitions()` order, disabled set = EXCALIDRAW, CALCULATOR.

Verified: eslint clean on every new/changed file; `tsc --noEmit` reports no
error in any touched file (repo-wide pre-existing baseline errors, mostly test
files, untouched). NOT verified (no tests, no build, no browser run per task
constraints): real upload + playback in the browser, MSE codec support, drag/resize
feel with the waveform, and publish of an audio-only lesson.

Out of scope and deliberately not started: Exercise/assessment audio,
`document-export` mapping for AUDIO (returns `null` like DRAWING), captions,
server-side peaks or transcoding, audio cleanup on block delete (the asset is
left untouched by design — only the document reference is removed).

## Session: Phase 3 — PDF Tool + Upload + Asset/Persistence Integration

Task Contract: Tool Panel → native .pdf picker → existing lesson-asset
upload → MediaAsset → committed PDF LessonBlock → save/reload. No page
rendering (Phase 4).

Evidence driving the design (all source-verified):
- Tool insertion has two surfaces (BlockPalette panel, CanvasViewport Add
  menu) sharing one-click `request*Pick` consumed by the block editor on
  mount (IMAGE/AUDIO precedent) — reused, not reinvented.
- Canvas `StaticBlockNode` renders only `renderBlock` (never the editor), so
  the upload dropzone needs a host: minimal `PdfNode` (AUDIO precedent, no
  resize controls per out-of-scope) + `canvasAdapter` PDF → `pdf` kind.
- Backend chain needs NO changes: `POST /lessons/{id}/assets` is
  lesson-scoped, `pdf → AssetType.FILE` + `application/pdf` magic bytes
  (`FileTypePolicy`, tested), save AND publish run `validateContent`
  (schema + `PdfBlockValidator`) then `assertOwnedByLesson` over
  `BlockAssetKeys.extract` (PDF included).
- No orphan-cleanup infra exists platform-wide (same for IMAGE/AUDIO/FILE).

Changes (frontend unless noted):
- `blockToolTypes` +`PDF`; `blockToolRegistry` PDF entry (MEDIA,
  LESSON-only, PictureAsPdf); `addBlockToolAdapter` PDF→PDF; palette +
  canvas one-click `requestPdfPick`; PDF excluded from canvas `focusBlock`
  (no caret surface, like AUDIO).
- NEW `blocks/pdf/pdfValidation.ts` (.pdf + 50 MB, server magic bytes),
  `pdfPickRequest.ts`, `components/PdfNode.tsx`.
- `blocks/pdf/PdfBlock.tsx` +`PdfBlockEditor`: shell dropzone → upload →
  commit `{assetId, title=filename≤255, fields:[], annotations:[]}`;
  committed shows metadata placeholder + replace/delete. Cancel of a fresh
  pick DELETES the shell (spec: cancel creates nothing); validation/upload
  errors keep the transient shell + inline Alert (shell omitted from save
  payload, so persistence never sees it). StrictMode-safe cancel listener.
- Backend: production code untouched. Tests only: `BlockAssetKeysTest`
  (new, PDF extract + IMAGE regression), PDF ownership case in
  `LessonDocumentCommandServiceTest`, AUDIO+PDF in export unsupported
  ValueSource.
- Export contract (verified, unchanged): PDF NOT SUPPORTED — backend throws
  explicit `UnsupportedOperationException` (DRAWING precedent), frontend
  mapper skips with `null`.
- Live harness: `e2e/pdf-tool-smoke.{html,entry}.tsx` (upload transport
  stubbed, everything above it production) + `pdf-tool-smoke.spec.ts`.

Verified: vitest 131/131 (pdf 23 + neighbors); backend 97/97;
eslint/tsc clean on touched files; live Chromium 4/4 (tool present,
upload→node→persisted assetId w/o runtime leakage, reload restores,
invalid .txt → error + no upload + nothing persisted). Cancel proved by
unit tests (jsdom change-empty + window-focus). Pre-existing failures
reported, not hidden: e2e TEXT baseline 10/10 red + vitest
CanvasViewport/autosave/drawing suites (broken xyflow mock era);
one `InteractivePdfOverlayLayer` setState-in-render warning fires for ANY
block insert (TEXT baseline identical) — filtered by signature in the PDF
spec, documented, fix out of scope.

## Session: Phase 3 one-click picker audit (user activation + StrictMode + cancel)

Task: audit and prove the Add → PDF → auto-picker flow in real Chromium;
fix only if the browser user activation or StrictMode breaks it.

Audit verdict (read-only over PdfNode/PdfBlock/pdfPickRequest/BlockPalette/
CanvasViewport): NO production fix required.
- User activation is a non-issue by construction: the flow calls
  `input.click()` on a classic `<input type=file>`, which — unlike
  `window.open()`/`showOpenFilePicker()` — needs NO transient activation.
  Empirically proven: real toolbar click → React render/mount/effect →
  native dialog observed via Playwright `filechooser` in real Chromium.
- StrictMode double-effects are safe: run 1 consumes the one-shot request +
  clicks + arms the cancel listener; cleanup removes it; run 2 re-arms via
  the `awaitingFirstPickRef` gate (no re-consume). Same-tick second click is
  a browser no-op; exactly one `change` → exactly one upload.
- Cancel has two real paths: empty-selection `change` (deletes fresh shell)
  and window-focus fallback (no `change` on native dismiss). Replace-cancel
  is scoped out by `awaitingFirstPickRef` + committed `assetId` guards.
- Rapid double Add → last-write-wins (IMAGE/AUDIO-identical singleton):
  shell A never consumes, shell B works; stale ids never leak. No
  IMAGE/AUDIO file touched.

Proof added (no production code changed in this task):
- `pdfPickRequest.test.ts` (3): once-only, other-id, stale replacement.
- `pdfUploadFlow.test.tsx` +3: double-pick single picker, replace-cancel
  keeps asset, oversize rejected.
- `e2e/pdf-tool-smoke.spec.ts` +3 (now 6/6 green): filechooser count == 1
  after grace period; cancel via real empty-selection change → no node, no
  upload, nothing persisted; Replace → empty selection → asset unchanged.
  Native-dialog dismissal itself cannot be automated (no
  `FileChooser.cancel` in Playwright JS) — recorded as a technical
  limitation; the no-change-event path is component-tested.

Verified: vitest pdf 29/29 + neighbors 131-file set green except the
pre-existing drawing trio (blockLayout 1 / drawing 5 / editorStore.drawing
19 — byte-identical counts to the Phase 3 baseline); eslint clean; live
Chromium 6/6. Backend untouched → backend suites not re-run (Phase 3:
97/97). Pre-existing e2e TEXT red + overlay warning unchanged, out of scope.

## Session: Phase 4 — PDF Node + first-page rendering

Task Contract: committed PDF blocks show physical page 0 inside the normal
canvas node via the existing PDF.js pipeline. No navigation/fields/
annotations/resize/zoom controls.

Audit-driven integration (no second pipeline):
- `usePdfDocument` reused as-is (bytes in → proxy/lifecycle out; owns
  task cancellation + unmount destroy). AcroForm extraction results ignored.
- `PdfViewer`/`PdfPage` NOT reused: every one of their props requires the
  exercise domain (`PdfExerciseField[]`, fill callbacks, annotation/search
  layers) — wiring them would couple the generic lesson block to exercises.
  New thin `LessonPdfFirstPage` renders the SAME `react-pdf` `<Page>`
  `PdfPage` itself uses, with text + annotation layers OFF (clean node drag;
  selection/forms are later phases, not this one).
- Bytes via existing `GET /assets/{uuid}/download` → ArrayBuffer (never
  stored); fixed `PDF_NODE_PAGE_WIDTH` (480 CSS px, never × ReactFlow zoom);
  page = `sourcePageIndices?.[0] ?? 0` clamped, `initialPageIndex` ignored;
  `pageCount` NOT synced back (revision/autosave churn for zero need);
  published `render` stays a placeholder (out of scope).

Changes (frontend only): NEW `blocks/pdf/LessonPdfFirstPage.tsx`
(+ `resolveLessonPdfPageIndex`); `PdfBlock.tsx` +`CommittedPdfPage`
(download → load → loading/page/error; reset-before-load on replace;
cancel-flag + destroy on unmount).

Verified: vitest 152 (new 15 + neighbors 137 — pdf/model/registry/
palette/image suites); eslint/tsc clean on touched files; live Chromium
12/12 on `pdf-tool-smoke.spec.ts` (Phase 3 six intact + first-page canvas,
multi-page single canvas, two independent blocks, zoom-independent raster
via offsetWidth-vs-boundingRect, replace swap single canvas, reload
restore). Backend untouched → suites not re-run. Pre-existing failures
unchanged (drawing trio, xyflow mock, TEXT e2e, overlay warning).

## Session: Phase 4 fix — PDF node drag interaction boundary

Finding (code review): `PdfBlockEditor` wrapped upload UI AND the rendered
page in one `nodrag nopan` root, so presses on the PDF page could never
start a ReactFlow node drag.

Root cause: the Phase 3 shell contract (dropzone IS the control → whole
root nodrag, AUDIO precedent) was carried over verbatim to the committed
branch, where the page is content, not a control.

Fix (interaction boundary only, `PdfBlock.tsx` committed branch):
- `pdf-content` zone (title + `CommittedPdfPage`): NO nodrag/nopan →
  presses on the page drag the node like any canvas block (IMAGE precedent:
  selective nodrag only on interactive elements).
- `pdf-controls` zone (Replace/Delete buttons): `nodrag nopan` → buttons
  never start drag/pan.
- Asset-less shell: unchanged, fully nodrag (dropzone stays the control).
- `PdfNode`, rendering pipeline, persistence model, layers config untouched.
  No resize/navigation/fields/annotations/text-selection. No backend.

Verified: new DOM-contract component tests (content clean / controls
guarded / shell guarded); vitest 155/155 across pdf/model/registry/
palette/image suites; eslint clean; live Chromium 15/15 on
`pdf-tool-smoke.spec.ts` — incl. NEW real-gesture proofs: hit-test lands on
CANVAS with no nodrag ancestor + drag moves the node + page keeps
rendering; drag-gesture from Replace moves nothing (asset intact);
node-level Delete removes without dragging; two-blocks delete-one-keeps-
other. Debug detour recorded: below-fold press coordinates and
boundingRect-vs-offsetWidth zoom assertions are test artifacts, fixed in
the spec (taller viewport, offsetWidth for raster size).
Pre-existing failures unchanged. Phase 5 NOT started.

## Session: Phase 4 close-out — top delete button nodrag nopan

Finding: node-level floating delete (`.block-delete-button` in `PdfNode`)
had `onPointerDownCapture stopPropagation` but no `nodrag nopan` —
inconsistent with the declared ReactFlow contract used by all PDF controls.

Fix (one class): `className="block-delete-button nodrag nopan"`,
stopPropagation kept as extra defense. No behavior change to deleteBlock;
no model/rendering/backend/zoom changes. No Phase 5.

Verified: new `PdfNode.test.tsx` (3: button guarded, content draggable,
node renders + selectable); vitest 158/158 across pdf/node/model/registry/
palette/image suites; eslint/tsc clean; live Chromium 15/15 — incl. the
top-delete gesture proof (down → +80/+60 excursion with position provably
unchanged mid-gesture → release completes the delete; store clean) and all
prior drag/replace/zoom/reload proofs intact. Pre-existing failures
unchanged. Phase 4 CLOSED.

## Session: Phase 5 — runtime page navigation

Task Contract: Prev/Next + indicator over the effective page list, strictly
runtime (no persistence change), same react-pdf pipeline, existing pager
conventions, real-Chromium proof.

Investigation first (no parallel model invented):
- `sourcePageIndices` (null = all; else logical→physical subset, PdfViewer +
  PdfToolbar evidence) and `currentPageIndex` (always LOGICAL in
  editorReducer/PdfToolbar) reused verbatim — `initialPageIndex` interpreted
  as logical (pairs with the logical current page; backend `< pageCount`
  check stays exact for the full-document case, clamping covers subsets).
- `PdfToolbar` pager NOT extracted (would drag zoom/exercise callbacks);
  minimal `PdfPageNavigation` copies its conventions (chevrons, aria-labels,
  boundary disabling, `sourcePageIndices?.length ?? numPages` count).

Changes (frontend only): `LessonPdfFirstPage.tsx` +`effectiveLessonPageCount`
/ `resolveInitialLogicalPage` / `lessonLogicalToPhysicalPage` (single
normalization point; legacy `resolveLessonPdfPageIndex` kept as a thin
wrapper, old tests byte-identical) + NEW `PdfPageNavigation.tsx`
(`Страница N из M`, hidden ≤1 page, `nodrag nopan`); `CommittedPdfPage`
+runtime `currentPage` (adopted from persisted initial on load only;
replace resets via assetId effect; unmount destroys).

Verified: vitest 170/170 (incl. 12 acceptance checks: initial/indicator/
Next/Prev/boundaries/single-page/runtime-only/no-updateBlock/no-persist/
contract); eslint/tsc clean; live Chromium 20/20 (Phase 4 fifteen intact +
A-G: raster swap proven by canvas toDataURL digests, boundaries incl.
forced-click clamp, no-persist + initial-reload, drag-after-nav + single
scale, replace-reset). Harness extended (download/upload overrides,
real 3-page fixture copy). Regression sweep: failing set identical to
baseline (89 vs 93 — EditableRichBlock flake improved, nothing new).
Backend untouched. Phase 6 NOT started.

## Session: Phase 6 — per-page interactive state (annotations-only creation)

Scope decision (user): annotations-only creation (draw/select/move/delete
PENCIL+BRUSH+HIGHLIGHT+TEXT_BOX) + fields display-only. No field authoring
UI, no grading/fill coupling.

Investigation: `PdfAnnotationLayer` is exercise-free (PdfAnnotation[] +
viewport) → reused for stroke/highlight display; `PdfFieldOverlay` is typed
on `PdfExerciseField` → NOT reused, thin lesson display overlay instead;
`pdfCoordinates` conversion suite reused wholesale; persisted `pageIndex`
is PHYSICAL (validator compares against document pageCount) → overlays
filter by the Phase 5 physical page; `initialPageIndex` interpreted as
LOGICAL (pairs with the logical current page).

Changes (frontend only, no backend/model/migration):
- `LessonPdfFirstPage`: +`onViewportChange` plumbing (geometry only).
- NEW `LessonPdfAnnotationLayer`: page+stale filtering, draw/highlight/
  textbox gestures committing canonical PDF points, select/move (single
  commit on release, live delta preview), TEXT_BOX draft with explicit
  Enter/Escape lifecycle (no autoFocus/blur — ReactFlow node focus steals
  blur; proven live), zonal nodrag (armed cover vs transparent SELECT with
  per-shape opt-in).
- NEW `LessonPdfFieldOverlay` (display-only, pointer-events none),
  NEW `PdfAnnotationToolbar` (SELECT/PENCIL/BRUSH/HIGHLIGHT/TEXT_BOX +
  delete, nodrag nopan).
- `PdfBlock`: viewport/tool/selection runtime state + updateBlockData
  routing (fresh reads, no stale closures) in `CommittedPdfPage`.
- Replace preserves annotations by contract (no silent loss); stale pages
  render-filtered; delete/unmount safe.

Verified: vitest 184/184; live Chromium 27/27 (all Phase 3–5 intact + 7 new
per-page scenarios incl. raster-digest page-swap proof); eslint/tsc clean.
Backend untouched (Phase 2 contract already covers fields/annotations).
Live-debugged: ReactFlow node-focus vs draft autofocus; below-fold presses;
boundingRect-vs-offsetWidth zoom assertions. Pre-existing failures
unchanged. Phase 7 NOT started.

## Session: Suspense relocation — workspace shell survives lazy-chunk suspend

Task: kill the full WorkspaceRouter/Layout/Guard/Page remount on every chunk
suspend (prod ids 1→16+, `[hydrate-skip] already-applied` per generation).

Evidence (headless Chrome, real login, lesson-edit route):
- No `useSuspenseQuery` / `suspense:true` / `use()` / thrown promises anywhere
  in `src`; all `React.lazy` are module-scope (resolve once). `useLesson` +
  `useLessonDocument` are plain `useQuery` (staleTime 60s, no suspense).
- `useLesson.ts` does not exist (only `useLessons.ts` + `useLessonDocument.ts`).
- Cold load without StrictMode: every id mounts exactly once, 2 fallback
  show/hide (outer workspace chunk, inner page chunk), then silence — zero
  unmounts. With StrictMode: same + dev replay pairs only. The dev "cycle" is
  StrictMode + nested-lazy; no in-tree infinite driver found for a stable
  lesson (navigation is all user-action driven; error-boundary recovery is
  bounded at MAX_EXTENSION_RECOVERIES=2).
- Structural defect (fixed): `<Suspense>` sat ABOVE `WorkspaceRouter`, so ANY
  suspend swapped the whole shell (layout + guards + editor → PDF re-download,
  canvas re-hydration) for the fallback.

Fix (frontend only, no API/DB/auth):
- NEW `app/layouts/PageLoader.tsx` (shared fallback, `data-testid`).
- `WorkspaceLayout`: `<Suspense fallback>` around outlet `{children}` only.
- `AppRouter`: outer `<Suspense><WorkspaceRouter/></Suspense>` removed.
- Regression: `WorkspaceRouter.suspense.test.tsx` — layout title stays mounted
  next to the loader during suspend + after resolve.

Verified: new test 1/1; headless cold-load silent after chunk resolve
(StrictMode replay pairs only); tsc/eslint clean on touched files.
`AppRouter.test.tsx` (8) + `ContentStudioRoutes.test.tsx` (3) failures are
baseline (AuthProvider `useAuthState` mock gap / navigation-data issues —
neither suite imports the changed modules; neighbour flakiness already
recorded). For a prod infinite cycle the discriminating logs are
`protected-branch` / `route-location` / `page-loader` sequences per cycle.

## Session: PDF remount loop — root cause + local Suspense fix (2026-10-06)

Task: find the real root cause of the React remount loop on PDF add/open in
Lesson Editor (no PDF renderer refactor this phase).

ROOT CAUSE (runtime-proven, headless Chromium, real login + real upload):
react-pdf v11 `<Page>` suspends by default (`suspense=true`) on a
per-`PDFDocumentProxy` WeakMap page cache (`getPageCache(pdf)`,
`useSuspenseResource` → `use(promise)`). The only Suspense boundary was the
workspace one in `WorkspaceLayout`, so one suspending PDF node unmounted the
whole editor subtree; the remount created a NEW document proxy (cold cache)
and re-suspended — ~0.7 s metronome, 34–47 full remounts / 30 s. The
`AcademicContextProvider` `updatePrefs` dep hypothesis was falsified
(dep array restored to include `updatePrefs`). `AcademicContextGuard`
`satisfied` never flaps (stays `PROGRAM+grade+subject`), no navigation,
no auth flap. The per-cycle `PUT document → 403 "User 1 does not have owner
access to lesson 403"` is environmental backend authz on the fixture lesson
(autosave unmount-flush side effect), not the driver.

Fix (frontend only, 1 boundary, no renderer/backend/workaround changes):
`LessonPdfHost` (`features/lesson-editor/blocks/pdf/LessonPdfHost.tsx`)
wraps `<PdfEditorCore>` in a local `<Suspense>` with the existing spinner
fallback, below the `pdf`-proxy owner — a suspend now swaps only the editor
surface, the proxy stays stable, the cache populates, the loop cannot recur.
Exercise PDF pipeline untouched.

Verified: 30 s lifecycle after fix — initial mounts only (StrictMode pairs +
one guard EmptyState→children transition), then silence; single PUT→403,
no repetition; PDF renders. tsc clean, eslint 0 errors. PDF suites
(PdfNode/pdfUploadFlow/hydration/pdfBlock) 50/50 after repairing their
`useLessonAsset` mocks (missing `downloadAssetBufferShared`) + 2 stale
refs in pdfUploadFlow.test (`stage`/`clickSpy` leftovers).

Caveats: (1) fixture lesson 403 is not owner-editable by user 1 — 403s on
save are expected here, loop absence is the verified criterion;
(2) `CanvasViewport.tsx` uncommitted hardening (~433 lines: projection
guards, TEXT canonical sizing, extra remount-hunt logs) was lost to an
accidental `git checkout` during bisecting and could not be recovered from
git/IDE storage — file is at HEAD + restored media nodeTypes/pick flows +
minimal mount diagnostics. CanvasViewport/autosave suites fail identically
on pure HEAD (41) vs restored (40). Restore the rest via WebStorm Local
History (file → Local History → Show History → pre-2026-10-06-19:00
revision) before relying on canvas hardening/tests.
