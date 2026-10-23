# Lesson PDF Architecture

> Canonical document for Lesson PDF in the Lesson Editor.
> Primary rule: this document describes the **actual current implementation**.
> When in doubt, current source code wins over this text
> (see `AGENTS.md` → Hierarchy of Truth).
> The short history in `lesson-editor.md` (PDF tool + upload, first-page
> rendering, navigation, shared-pipeline phases) is intentionally not repeated
> here — this file is the deep reference.

## Current Implementation

### 1. Where Lesson PDF starts and ends

**Starts:** a `PDF` block inside `LessonDocument.blocks`
(`frontend/src/features/lesson-editor/model/types.ts` → `PdfBlock` /
`PdfBlockData`), created from the block palette (`PDF` tool, MEDIA,
LESSON-only) or the canvas Add menu.

**Ends:** at three hard boundaries it never crosses:

1. **Exercise domain** — Lesson PDF never touches
   `pdf_exercise_documents` / `pdf_exercise_fields`, answer submission,
   grading, or `correctAnswers`. See §14.
2. **Persistence** — only the `fields` / `annotations` /
   `sourcePageIndices` slice plus block metadata reach `LessonDocument`.
   Runtime state (proxy, page, zoom, selection, history, fill values) never
   does. See §4–§5.
3. **Canvas** — position/size/drag/resize/selection belong to ReactFlow and
   the layout overlay, never to `PdfBlockData`. See §5.

**Runtime chain (verified):**

```
LessonDocument (editorStore)
  → documentBlocksToCanvasNodes (canvasAdapter)
    → ReactFlow node (kind 'pdf')
      → PdfNode
        → PdfBlockEditor (PdfBlock.tsx)
          → LessonPdfHost (LessonPdfHost.tsx)
            → downloadAssetBufferShared → usePdfDocument → PDFDocumentProxy
            → PdfEditorCore (shared, pdf-form)
              → PdfToolbar + PdfViewer
                → PdfPage → shared layers
                  (PdfFieldOverlay / PdfFieldWidget / PdfFormFillLayer /
                   PdfAnnotationLayer / PdfTextAnnotationLayer /
                   stroke+eraser layers / TextLayerOverlay)
            → onRuntimeSliceChange → updateBlockData → LessonDocument
```

There is exactly **one** PDF runtime per mounted `LessonPdfHost`
(no second reducer, no Lesson-specific viewer/page/toolbar/coordinate
module). `pdf-form` production code imports nothing from `lesson-editor`.

### 2. Creation flow (upload → block → document)

```
User (palette / canvas Add menu)
  ↓ requestPdfPick(blockId) — native picker opened SYNCHRONOUSLY
  ↓   in the click handler (browser user-activation requirement)
  ↓ consumePdfPick(block.id) in PdfBlockEditor mount effect
  ↓ validatePdfFileMeta (extension + size, sync)
  ↓ useLessonAssetUpload → POST /lessons/{lessonId}/assets
  ↓ commitPdfBlockAsset(blockId, assetUuid, fileName)
  ↓ updateBlockData → revision++ → autosave (debounced 500 ms)
  ↓ PUT /api/v1/topics/{t}/lessons/{id}/document
```

Details (all verified in source):

- **One-click flow** (`blocks/pdf/pdfPickRequest.ts`): the toolbar owns an
  ephemeral hidden `<input type=file>`, clicks it synchronously, and stores
  a per-block promise. The freshly created shell editor consumes it once.
  A deferred `input.click()` (effect/timeout/promise) would run outside
  transient activation and Chrome would reject it — hence this split.
- **Cancel semantics:** dismissing the picker for a *fresh* asset-less shell
  deletes the shell (no block created). Dismissing Replace on a committed
  block changes nothing. Validation/upload errors keep the shell with an
  inline error.
- **Commit target is always the CURRENT store block**
  (`blocks/pdf/pdfBlockCommands.ts` → `commitPdfBlockAsset`): the upload
  outlives renders, so committing into a stale render-prop snapshot could
  clobber concurrent field/annotation commits. Title is
  `fileName.slice(0, 255)`. An identical commit is a no-op (pointwise
  comparison, no `JSON.stringify`) so it never bumps `revision`.
- **Asset-less shells never reach the backend:** `blockForPayload` /
  `documentToPayload` (`model/adapters.ts`) omit a PDF block whose `assetId`
  is not a UUID; `isLocalOnlyBlock` (same file) is the single predicate for
  "the backend cannot know this block yet". `editorStore.setDocument`
  preserves such shells across passive server-snapshot applies (own-save
  echo, background refetch) so an autosave racing an upload cannot delete
  the shell; only an explicit `force` apply (user chose server version) or
  `reset` (lesson context gone) drops them.

### 3. Data model (`PdfBlockData`)

Source: `frontend/src/features/lesson-editor/model/types.ts`
(`PdfBlockData`, `PdfBlockField`, `PdfBlockFieldType`);
backend mirror: `backend/src/main/resources/document-schema/block-pdf.json`
+ `PdfBlockValidator.java` + `DocumentLimits.java`.

| Field | Required | Meaning |
|---|---|---|
| `assetId` | **yes**, UUID | Storage key of the lesson media asset holding the PDF bytes. Same abstraction as IMAGE/FILE/AUDIO. Bytes never live in the document. |
| `title` | no, ≤255 | Display name (upload filename by default). |
| `pageCount` | no, 1..2000 | Cached page count. Absent = unknown. Deliberately **not** synced back after load (avoids revision/autosave churn). |
| `sourcePageIndices` | no (absent/null = all pages) | Subset of source pages, unique entries, each < `pageCount` when `pageCount` is known. Single normalization point; logical ↔ physical mapping lives in the adapter. |
| `initialPageIndex` | no, logical | Authoring default for the first visible page. **Not** the runtime current page. |
| `fields` | array, ≤1000 | Authored form fields (see §9). Each: `id` UUID, `pageIndex`, `rect`, `fieldType` (`TEXT`/`CHECKBOX`), `name` 1..128, optional `required`/`readOnly`/`value` (string ≤2000 / boolean) / `fontSize` (positive finite ≤200; UI clamps 8..48) / `textColor` (1..64). |
| `annotations` | array, ≤2000 | Authored annotations (see §9). Each: `id` UUID, `pageIndex`, `type` (`PENCIL`/`BRUSH`/`HIGHLIGHT`/`TEXT_BOX`), `color`, `opacity` 0..1, optional `width`/`points`/`rects`/`text`/`fontSize`, `sortOrder`. Budgets: ≤5000 points/annotation, ≤500 rects/annotation, ≤20000 points total, TEXT_BOX `text` 1..2000 (required non-blank), coordinates within ±100000. |

Geometry is always canonical `PdfRect` in **PDF page coordinates (points,
bottom-left origin)** — there is no second coordinate system (§10).

Three states, never mixed:

- **PERSISTED** — the table above. Canonical, serializable only.
  `updateBlockData` is the single write path; `revision++` → autosave.
- **RUNTIME-ONLY** — `PDFDocumentProxy`, loading tasks, blob/ArrayBuffer
  copies, `PageViewport`, current page, zoom, mode, tool, selection,
  undo/redo stacks, fill values (`FillValuesMap`), dimensions, DOM refs,
  loading/error state. Live in `LessonPdfHost` / `PdfEditorCore` /
  `usePdfDocument` / `usePdfFormFill`. Never enter `block.data`
  (re-sanitization in `adapters.ts` strips any runtime junk on load).
- **CANVAS / TRANSIENT** — node position at rest lives in
  `block.position` (persisted); *during* a drag, per-frame positions live
  in the `blockLayout` localStorage overlay and are projected only while
  the block id is in `livePositions` (§5). Node *size* lives **only** in
  the overlay (client-side, never in `PdfBlockData` / backend / DB).
  Asset-less shells and panel state (§11) are editor-transient.

### 4. Source of truth: `LessonDocument`, not ReactFlow

- **Canonical block position** = `block.position` in `editorStore.document`
  (persisted in `lesson_document.content` JSONB). `canvasAdapter.
  documentBlocksToCanvasNodes` projects it onto ReactFlow nodes; the layout
  overlay overrides it **only** while a live gesture owns the block.
- **During drag:** frames go overlay → node; on drag-stop the commit goes
  through the canonical `setBlockPositions()` path (same path used by the
  «Переместить наверх» command, `blocks/pdf/pdfMoveToTop.ts` — pure
  resolver: the card goes to the padded top-left corner of the CURRENT visible
  React Flow pane (`visiblePaneRect` → `visiblePaneInterior`,
  `INSERTION_PADDING` = 16) and the first FREE row scanning down; every
  overlapping rect pushes the candidate below its bottom edge plus `STACK_GAP`
  (16), clamped to the pane's last valid row, so existing blocks never overlap
  and are never moved. The pane DOM excludes the sidebar/header/toolbar and the
  px → flow conversion inverts pan/zoom, so flow `x = 0` is not the visible
  left edge. Without live pane geometry (preview/unit surfaces) the legacy
  content-origin fallback is preserved. Real size precedence: live measured
  card size → overlay size → per-type floor; height is used to clear a lower
  block inside the candidate's span. An already-reached target returns `null`,
  so repeated presses are a no-op). The caller then merges the result into the
  layout overlay (entry merged, never replaced by a bare position).
- **What is saved:** `block.position` via the document PUT.
  **What is NOT saved:** overlay x/y at rest, ReactFlow viewport, PDF
  internal zoom/page (§10).
- **PDF-specific implication:** PDF zoom changes the raster width inside
  the node container (width-driven re-raster in `PdfPage`) and never
  canonical coordinates; resize changes the overlay entry only. A PDF page
  zoom must never be derived from — nor written into — canvas geometry.

### 5. PDF runtime lifecycle (`LessonPdfHost`)

File: `frontend/src/features/lesson-editor/blocks/pdf/LessonPdfHost.tsx`
(thin Lesson boundary; no PDF engine, no coordinate math, no drawing logic).

1. **Isolation key:** the outer component renders
   `<LessonPdfHostInner key={block.id:assetId}>`. Replace always mounts a
   fresh runtime; navigation/zoom/tool/resize keep the key stable (no
   remount, no reload).
2. **Asset download:** `downloadAssetBufferShared(assetId)` — shared
   content-addressed cache (asset UUID ⇒ immutable bytes), single-flight
   for concurrent mounts, every caller receives its **own** `ArrayBuffer`
   copy (`slice`) so PDF.js buffer detachment can never poison the cache.
   Endpoint: `GET /assets/{assetUuid}/download` (auth header; blob fetch,
   not `<img src>`).
3. **Document creation:** the private buffer copy feeds
   `usePdfDocument().loadDocument`, which validates the `%PDF-` header,
   creates the `pdfjs.getDocument` task, publishes `PDFDocumentProxy` +
   `numPages` + fingerprint, and runs AcroForm extraction **after**
   rendering (non-blocking). Teardown (`destroy()`/`cleanup()`) is owned
   by the hook.
4. **Stale-async protection (generation guard):** `usePdfDocument` bumps
   `loadSeqRef` on every `loadDocument()`/`resetDocument()`. Async
   continuations apply **only** when their sequence is still latest — a
   stale load neither writes state nor destroys the newer task/document.
   The host effect additionally uses a `cancelled` flag and calls
   `resetDocument()` on unmount/replace. This is why a slow PDF A can never
   render inside PDF B after replace / lesson switch.
5. **Seeding:** `initialFields` / `initialAnnotations` /
   `initialSourcePageIndices` / `initialPageIndex` map from `PdfBlockData`
   through `lessonPdfAdapter` (Lesson → Exercise direction). The runtime
   clones the seed at mount (`structuredClone`).
6. **Runtime state machine:** the existing shared `editorReducer`
   (modes `VIEW`/`FILL`/`DESIGN`; actions `SET_MODE`, `SET_CURRENT_PAGE`,
   field CRUD `ADD/DELETE/MOVE/RESIZE/RENAME/SET_FIELD_TYPE/SET_FONT_SIZE/
   SET_TEXT_COLOR/UPDATE_FIELD_VALUE`, annotation CRUD
   `ADD/DELETE/UPDATE/CLEAR_PAGE`, tools/styles, `UNDO`/`REDO`, page
   add/delete). No Lesson-specific reducer exists.
7. **Commit back:** `onRuntimeSliceChange` projects
   `{fields, annotations, sourcePageIndices}` through
   `exerciseFieldToLessonField` + `clonePdfAnnotations` into
   `updateBlockData`. Pointwise equality (`arePersistedSlicesEqual`, no
   `JSON.stringify`) skips identical commits — no `revision` bump, no
   autosave, no projection rebuild. `lastCommittedRef` distinguishes local
   commits from external moves; purely external moves (explicit
   server-version load, hydration replace) are adopted via
   `externalFields`/`externalAnnotations` props. `sourcePageIndices: null`
   is omitted from the commit (backend schema is array-only).
8. **Fill values never persist:** the host passes
   `fillPersistence="ephemeral"`, so FILL inputs live exclusively in
   `usePdfFormFill` and never dispatch `UPDATE_FIELD_VALUE`. Student
   answers never reach the lesson document.
9. **Zoom:** runtime `useState` in `PdfEditorCore`, 0.5…2 in 0.1 steps,
   resettable to 1. PDF zoom ≠ ReactFlow zoom (§10).
10. **readOnly:** passed through; `PdfEditorCore` forces `mode = VIEW`
    (authoring gestures are no-ops by reducer construction) while keeping
    the toolbar for navigation/zoom. The asset-less shell renders no
    picker in read-only, and Replace/Delete/MoveTop controls are hidden
    (store also guards: `updateBlockData`/`setBlockPositions`/
    `deleteBlock` are no-ops when `readOnly`).
11. **Rendering safety:** `PdfEditorCore` is wrapped in a **local**
    `Suspense` boundary — react-pdf `<Page>` suspends on cache miss, and
    without it the suspend would reach the workspace `Suspense`,
    unmount/remount the editor subtree, and loop forever on a fresh proxy.
12. **Cleanup:** unmount / asset replace / lesson switch → effect cleanup
    (`cancelled = true`, `resetDocument()` destroys task + proxy).
    `PdfPanelDock` unmount is presentation-only and never destroys the
    runtime (the host lives in the canvas node, see §12).

### 6. Shared runtime inventory (what Lesson reuses, not owns)

All under `frontend/src/features/pdf-form/`:

| Piece | File | Lesson usage |
|---|---|---|
| Runtime assembly | `components/PdfEditorCore.tsx` | Rendered directly. Lesson passes `initialMode="DESIGN"`, `fillPersistence="ephemeral"`, `enableLessonActions` (the same authoring sections as Exercise — detect, add/delete pages, export/preview, field properties; TRUE_FALSE excluded via `allowedTypes`; `readOnly` ⇒ `false` so read-only sessions stay view-only; Exercise callers are byte-identical), `textLayer` (search/selection), `onPdfBytesChange` (add-pages asset swap), `onRuntimeSliceChange`, external overrides. |
| State machine | `model/editorReducer.ts` | Used as-is (see action list in §5.6). |
| Toolbar | `components/PdfToolbar.tsx` | Reused directly; no `LessonPdfToolbar` exists. Export actions are optional props — omitted ⇒ section hidden. |
| Viewer | `components/PdfViewer.tsx` | Continuous page container; props: `pdf`, `fields`, `annotations`, `mode`, `sourcePageIndices`, `currentPageIndex`, field/annotation/fill callbacks, `zoom`, `annotationTool`, placement requests. |
| Page | `components/PdfPage.tsx` | react-pdf `<Page>` + `PageViewport` provider + layers; responsive width × zoom (width-driven re-raster). |
| Layers | `PdfFieldOverlay`, `PdfFieldWidget`, `PdfFormFillLayer`, `PdfAnnotationLayer`, `PdfTextAnnotationLayer`, `PdfStrokeInteractionLayer`, `PdfEraserInteractionLayer`, `TextLayerOverlay`, `PdfSearchPanel` | Shared rendering/interaction; no Lesson forks. `HIGHLIGHT` has no authoring tool (same as Exercise) but existing highlights display/select/delete. |
| Document lifecycle | `hooks/usePdfDocument.ts` | Owned per host instance; generation guard + teardown (§5.4). |
| Fill values | `hooks/usePdfFormFill.ts` | Ephemeral `FillValuesMap` keyed by field id; reset on field-composition change. |
| History | `hooks/usePdfHistory.ts` | Cmd+Z / Cmd+Shift+Z over the reducer. |
| Coordinates | `pdf/pdfCoordinates.ts` | Single conversion authority: `pdfRectToDomRect`, `domRectToPdfRect`, `domDragToPdfRect`, `domResizeToPdfRect`, `domMoveToPdfRect`, `clampRectToPage`, `pdfPageDimensions`, `pdfPointToViewportPoint`, … No inline coordinate math in components. |
| Serialization | `pdf/pdfSerializer.ts` | Fillable/flatten export + preview — shared surface, enabled for Lesson through `enableLessonActions`. |
| Detection client | `api/detectorClient.ts` | Auto-field search — shared surface, enabled for Lesson through `enableLessonActions` (results cross the adapter as `TEXT`/`CHECKBOX` only). |
| Text layer client | `api/textLayerClient.ts` | `LessonPdfHost` fetches the layer once per asset (react-query, content-addressed cache) and forwards it as `textLayer` — search/selection work in the Lesson viewer (incl. read-only). |
| Page merge | `pdf/pdfMerger.ts` + `components/AddPagesDialog.tsx` | "Add pages" merge — shared surface; the host uploads the merged bytes as a new asset and commits `assetId`/`pageCount`/`sourcePageIndices` together (`commitPdfBlockMergedPages`). |

Constraint: changes to any shared file must stay backward-compatible
with **both** consumers (Lesson host + Exercise composer/card). See §15.

### 7. Adapter layer (`blocks/pdf/lessonPdfAdapter.ts`)

Pure module (imports only shared model types + annotation equality).
No React, no ReactFlow, no store, no API. `LessonPdfHost` must never learn
Exercise-model details — everything crosses here:

- `lessonFieldToExerciseField` / `exerciseFieldToLessonField`:
  `PdfBlockField` ↔ `PdfExerciseField`. Only the shared authoring subset
  crosses: geometry (`rect`, `pageIndex`), `fieldType`/`type`
  (`TEXT`/`CHECKBOX`), `name`, `required`, `readOnly`, prefill `value`
  (empty string ⇒ absent, booleans kept — mirrors sanitize shape so
  commits never produce phantom diffs), additive display typography
  (`fontSize`, `textColor` round-tripped, never reset).
- **Never crosses:** grading, `correctAnswers`, `caseSensitive`,
  `exactMatch`, points, explanations, detector/import metadata, runtime
  fill values.
- `clonePdfAnnotations`: fresh copies so persisted store objects never
  alias runtime state.
- Equality (commit semantics): `isPdfRectEqual`,
  `arePdfBlockFieldsEqual`, `areSourcePageIndicesEqual`,
  `arePersistedSlicesEqual`, `isPersistedSliceEqual` — scalar by value,
  arrays by length + per-item values, **never `JSON.stringify`**.
  Identical commits must not bump the lesson `revision`
  (revision → autosave → projection rebuild → potential remount loop).

### 8. Annotations vs fields vs fill values

Three concepts, three storages — do not conflate:

- **ANNOTATION** (`PdfAnnotation`, `model/annotationTypes.ts`): freeform
  authoring ink. Types: `PENCIL` (stroke `points`, min distance 2pt, min
  2 points), `BRUSH` (wide translucent stroke), `HIGHLIGHT` (selection
  `rects`; no authoring tool — display/select/delete only), `TEXT_BOX`
  (`text` + `fontSize`, position = frame/`points[0]`, 8-handle move/resize,
  instant-create via toolbar nonce requests, placeholder lifecycle).
  All coordinates in PDF points, bottom-left origin. Persisted in
  `block.data.annotations`; tools `SELECT/PENCIL/BRUSH/ERASER/HIGHLIGHT/
  TEXT_BOX`; eraser hit-test radius 12px screen (8pt fallback).
- **FORM FIELD** (`PdfBlockField` / `PdfExerciseField`): named interactive
  input geometry. Types `TEXT`/`CHECKBOX` only (Exercise additionally
  knows `TRUE_FALSE` at the composer edge, mapped at the boundary).
  Authored in `DESIGN`, filled in `FILL`. Persisted in
  `block.data.fields` (prefill default only).
- **FILL VALUE** (`FillValuesMap`, `usePdfFormFill`): what a user typed.
  Ephemeral, keyed by field id, reset when field composition changes.
  In Lesson (`fillPersistence="ephemeral"`) it never enters the reducer
  nor the document. Answers belong to the Exercise pipeline (§14), never
  to `LessonDocument`.

### 9. Coordinates

- **PDF space:** points, bottom-left origin — the only persisted geometry.
- **Page space:** `PageViewport` from PDF.js (scale, rotation, CropBox
  handled by the viewport, never by manual formulas).
- **DOM space:** CSS pixels inside the page container; conversions only
  via `pdfCoordinates.ts` (`viewport.convertToPdfPoint` under the hood).
- **Canvas space:** ReactFlow flow coordinates for `block.position`
  (survive zoom/pan; persisted). **Screen space:** browser pixels (never
  persisted).
- **Hard rule:** ReactFlow zoom and PDF internal zoom are independent
  levels. PDF zoom multiplies the measured container width before raster;
  it must never change `block.position`, overlay size semantics, or the
  viewport. Canvas resize changes the container (overlay entry); the page
  re-rasterizes width-driven at native aspect (corner handles +
  `keepAspectRatio` — never stretched/squeezed/clipped).

### 10. ReactFlow integration

- `model/canvasAdapter.ts` → `documentBlocksToCanvasNodes`: PDF blocks
  project to canvas kind `'pdf'`; node `position` = canonical
  `block.position` at rest, overlay position only while the id is in
  `livePositions` (active drag).
- `components/PdfNode.tsx`: hosts `PdfBlockEditor` permanently (AUDIO
  precedent — the upload dropzone lives in the editor). While its block is
  expanded, the node renders `display: none` **but stays mounted** (editor
  + host + runtime survive; portal target in the panel keeps working).
  Resize: four corner `NodeResizeControl`s only (no side handles — a side
  drag cannot preserve page aspect), `keepAspectRatio`, min 260×200,
  gated on selected + SELECT tool + not panning + not read-only. Node-level
  floating delete button carries `nodrag nopan` + pointerdown
  stopPropagation.
- **Drag contract** (verified): the grab affordance lives ONLY on the
  explicit drag strip (`.pdf-drag-handle` — grip + title, no nodrag).
  The viewer subtree carries `nodrag nopan` (`data-testid="lesson-pdf-
  viewer"`), so field drag-create, strokes, and TEXT_BOX move/resize never
  start a node drag. The `pdf-controls` row (MoveTop/Replace/Delete) is
  `nodrag nopan`. The asset-less shell is fully `nodrag` (the dropzone IS
  the control). Breaking this contract freezes PDF gestures into node
  drags or makes buttons drag the canvas.
- «Переместить наверх» (`pdfMoveToTop.ts` → shared `commitMoveToTop`):
  canonical `setBlockPositions()` + overlay merge, sizes and runtime
  untouched, read-only guarded. The command places the card at the padded
  top-left corner of the CURRENT visible React Flow pane (`visiblePaneRect` →
  `visiblePaneInterior`, `INSERTION_PADDING` = 16), then the first free row
  scanning down. The pane already excludes the sidebar/header/toolbar and the
  transform inverts pan/zoom, so neither the card's previous `x` nor flow
  `x = 0` (a document coordinate that can be off-screen/under the sidebar)
  determines the result. Collisions are cleared by pushing the candidate below
  the bottom edge of every overlapped rect plus `STACK_GAP`; when that row
  would leave the working area, a free slot inside the pane is searched first
  and only then the row below the content is used (the no-overlap invariant
  wins over the "inside the pane" preference — the canvas is pannable). Only
  the selected block moves. Without live pane geometry the legacy
  content-origin fallback remains. The resolver reads the live measured card
  size first, so a tall card cannot overlap a lower block that sits inside its
  span; a neighbour whose painted size is UNKNOWN is never shrunk to its
  per-type floor (the question card paints far taller than its 640 × 400
  floor) — it is extended to the tallest measured card of its type and down to
  the bottom of the known content (`conservativeCollisionRects`). A card that
  paints in another plane (the pinned band, the panel's expanded PDF) occupies
  no canvas space and is excluded via `options.isCanvasBlock`. A pinned
  SENTENCE_BUILDER (flex `order = position.y`, no canvas node) uses the
  pinned-specific branch: above the current top row, `x` preserved, so the
  command never moves it DOWN the pinned order. Shared by the canvas cards that
  expose the button (`PDF`, `QUESTION_REFERENCE`, `ACTIVITY_REFERENCE`,
  `EPUB`); the interactive-PDF/Image pin is presentation-only and is NOT routed
  here (see §10a).

### 10a. Two PDF scenarios — do not mix the models

| | Standalone Lesson PDF | Interactive PDF inside an exercise |
|---|---|---|
| Canvas block | `type: 'PDF'` (`PdfBlockData`: `assetId`, fields, annotations) | `type: 'QUESTION_REFERENCE'` (`activityId` + `questionId` only) |
| PDF bytes / fields | Lesson media asset + `PdfBlockData` | Exercise (`question.exerciseId` + `pdf_exercise_documents`); never in `lesson_document` |
| Renderer | `PdfNode` → `PdfBlockEditor` → `LessonPdfHost` | `QuestionReferenceNode` (anchor only) + `InteractivePdfOverlayLayer` → `InteractivePdfCard` |
| Pin / move-top | «Переместить наверх» (`ArrowUpward`) → `commitMoveToTop` — writes canonical `block.position` + `saveBlockLayout` | Pin (`PushPin` «Закрепить PDF сверху») → `PdfCardStateContext.togglePinned` — presentation only: card between overlay anchor and the pinned area; enables the full editor workspace; never writes `block.position` / `blockLayout` |
| Wrong coupling | — | Wiring this pin to `commitMoveToTop` would move the *exercise question card* as if it were a PDF block (or an invisible 2×2 pinned placeholder) — the wrong object |

Interactive Image uses the same presentation pin (`togglePinned`) and is
unrelated to `commitMoveToTop`.

### 11. Panel (`pdfPanelStore` + `PdfPanelDock` + `LessonEditor`)

**Store** (`model/pdfPanelStore.ts`, Zustand, optimistic local mirror of the
server editor state — never document state, never touches `editorStore`,
never bumps `revision`):

- Exactly one expanded PDF per lesson: `open(blockId)` replaces the
  previous id. `expandedBlockId: string | null` is the single in-memory
  source of truth for "open in panel" (read by `PdfNode`, `PdfBlockEditor`,
  `LessonPdfHost`, `LessonEditor`); the durable source of truth is the
  backend per-user editor state (`lesson_editor_state`, one row per
  (user, lesson), see `hooks/useLessonEditorStateSync.ts`).
- `dock: 'LEFT' | 'RIGHT' | 'TOP'` (default `'RIGHT'`).
- `panelEl: HTMLDivElement | null` — portal target owned by `PdfPanelDock`;
  runtime-only, never persisted (explicit field selection in `persist()`).
- **Visual modes** (mutually exclusive; every writer clears the other
  flag — `isMaximized && isCollapsed` must never exist):
  - `NORMAL` — `{false, false}` → panel ~40% of editor area;
  - `MAXIMIZED` — `{true, false}` → panel 100% (takeover), canvas wrapper
    stays mounted with `display: none` (ReactFlow instance, nodes,
    viewport survive; no viewport operation fires);
  - `COLLAPSED` — `{false, true}` → dock unmounted; the block renders as
    an ordinary compact canvas node (48px strip in the chain, tight
    adjacency below its neighbours — no panel strip anywhere), while the
    viewer runtime parks invisibly through the transplant fallback (no
    remount, page/zoom/annotations/fields/history survive).
- Transitions: `NORMAL → MAXIMIZED` via `toggleMaximized()`;
  `MAXIMIZED → COLLAPSED` via `collapsePanel()` (atomic
  `{isMaximized: false, isCollapsed: true}` — deliberately NOT a toggle);
  `COLLAPSED → MAXIMIZED` via `expandPanel()`; anything → closed via
  `close()` (resets both flags). Opening a block from the node
  (`toggleExpanded`) calls `open(id)` + `setMaximized(true)`.
- **Persistence:** server per-user editor state (`GET/PUT
  /api/v1/topics/{topicId}/lessons/{lessonId}/editor-state`,
  `LESSON_VIEW` + readable lesson; missing row reads as collapsed).
  `open()`/`close()` apply instantly and sync via a chained PUT
  (`useLessonEditorStateSync`: server value applied once per lesson unless
  locally touched; responses never overwrite local state; failures surface
  as `syncError` in the dock and retry on the next toggle). localStorage
  per lesson, key `schoolpoint:lesson-pdf-panel:{lessonId}`, stores **only**
  `{dock}` (per-browser chrome). `isMaximized`/`isCollapsed` are never
  persisted — reload reopens in NORMAL split. `bindLesson(lessonId)` loads
  the dock entry and resets presentation flags; best-effort (storage errors
  swallowed). Legacy `{expandedBlockId, dock}` entries are migrated
  one-way on bind (expanded id dropped, dock preserved).

**State diagram (verified against the store):**

```
CLOSED (expandedBlockId = null)
  │ open(id) + setMaximized(true)   [node toggle]
  ▼
MAXIMIZED ── collapsePanel() ──► COLLAPSED (inline compact node)
  │ ▲                              │ │
  │ └── expandPanel() ─────────────┘ │
  │ close()                            │ close()
  ▼                                    ▼
CLOSED                              CLOSED
NORMAL ◄── reload ── any maximized/collapsed (flags not persisted)
  │ toggleMaximized()
  ▼
MAXIMIZED
```

(Note: the steady entry state after `open()` from the node is MAXIMIZED,
not NORMAL — NORMAL is reached after reload or `toggleMaximized()`.)

**Dock** (`components/PdfPanelDock.tsx`, presentation only, owns no
runtime): header (title, ⋮ menu with Replace/Delete via the **same**
`pdfBlockCommands` functions as the node — never a second implementation;
toolbar-visibility toggle `isToolbarHidden`, persisted per lesson),
presentation-state buttons, error line, and the portal target
(`data-testid="pdf-panel-target"`). Hiding the toolbar unmounts only the
`PdfToolbar` subtree inside the docked viewer (`PdfEditorCore`
`toolbarHidden` prop) so the document takes the freed space — page, zoom,
tool, annotations and fields stay mounted and return untouched. A deleted/unknown block auto-collapses
while the dock is mounted; deleting the expanded block ALSO closes the
panel from the shared `deletePdfBlock` command (the dock is unmounted in
COLLAPSED, so its guard cannot run there — no stale expanded id lingers).
COLLAPSED unmounts the dock — runtime, page, zoom, annotations, fields,
history all survive parked invisibly in the inline anchor (transplant
fallback, no remount).

**Slot** (`components/LessonEditor.tsx`): the panel slot is a flex sibling
of the canvas (never an overlay, never a ReactFlow node), rendered only
while docked (expanded, not collapsed): NORMAL `flex: 0 1 40%`, takeover
`1 1 100%`. Exactly ONE `PdfPanelDock` at a stable tree position (first
child of the content row/column) while docked; dock placement is CSS only
(`flexDirection` + `order`) so switching docks never remounts the dock nor
flaps `panelEl`. COLLAPSED renders no slot at all — the block lives as a
compact canvas node in document order (an audio node above the PDF block
stays visually above it, zero panel chrome). Collapse/expand remounts the
dock itself, which is safe by design: the viewer lives in the host-owned
stable portal box, so only the target div identity changes. Canvas keeps
its key/position in every state.

### 12. Portal / presentation architecture

Runtime and presentation are different things. The PDF runtime exists in
**one instance** (`LessonPdfHost` inside its canvas node, even when that
node is `display: none`). Panel presentation must never create a second
runtime, and moving between canvas/panel must not reset page, zoom,
annotations, fields, history, or document.

Mechanism (`blocks/pdf/pdfPortalTransplant.ts` → `useStablePortalBox`,
verified against the installed React reconciler and covered by
`pdfPortalTransplant.test.tsx`):

- `createPortal(viewer, expanded ? panelEl : inlineEl)` **remounts**
  `PdfEditorCore` on every expand/collapse — `ReactChildFiber.updatePortal`
  reuses the `HostPortal` fiber **only** when key AND `containerInfo`
  identity match; any container swap takes the Insert branch (full subtree
  remount). "One createPortal call = one runtime" is therefore FALSE and
  must never be used as a guarantee.
- Instead: ONE `div` per host instance, created once (`useState`
  initializer, `display: contents` so it is layout-transparent), passed as
  the portal container for life → the reconciler always takes the Update
  branch. Expand/collapse/dock/restore only `appendChild` that div between
  the inline anchor and the dock target in `useLayoutEffect` (pre-paint,
  no flash). The move is idempotent (`parentNode` check, StrictMode-safe);
  unmount detaches the div.
- The inline anchor (`data-testid="lesson-pdf-inline-target"`) is
  permanently `display: none`: a closed block renders as a compact strip
  (placeholder + controls), so a never-expanded PDF can never overlap its
  neighbours. The viewer parks invisibly there whenever it is not in the
  dock — closed AND collapsed alike (the same parked mode, full runtime
  preserved across close/open without remount or re-download). The dock
  target exists only while docked. Neither transition touches the runtime.

### 13. Multiple blocks, lesson switching, deletion

- **Several PDF blocks per lesson:** each committed block mounts its own
  `LessonPdfHost` (own download, proxy, reducer). Only one can be expanded
  (`open()` replaces). Switching expansion transplants each host's own
  box; the previously expanded host collapses back to its inline anchor
  (its runtime is untouched — page/zoom/drafts survive re-expansion).
- **Lesson switching:** `bindLesson` rebinds panel state (persisted
  `{expandedBlockId, dock}` per lesson; flags reset). Hosts unmount with
  the canvas → `resetDocument()` destroys proxies/tasks. Returning to a
  lesson re-downloads through the shared cache (one network fetch per
  asset UUID).
- **Deletion:** standard `deleteBlock` from `editorStore` (single
  implementation in `pdfBlockCommands`, called identically from node and
  panel header). The dock auto-collapses when its block disappears
  (deleted or stale id after server-version load). No orphan-asset cleanup
  exists platform-wide (same for IMAGE/AUDIO/FILE) — the asset row stays,
  the document reference is gone.
- **Replace:** same hook + same commit as initial upload; block id,
  position, and panel binding unchanged; the outer `key={block.id:assetId}`
  remounts a fresh runtime for the new asset (PDF A can never render
  inside PDF B's state).

### 14. Persistence

| Layer | Stored where | Content |
|---|---|---|
| Lesson document | `lesson_document.content` JSONB via `PUT …/document` (optimistic `expectedDocumentVersion`, 409 on mismatch; autosave debounced 500 ms on `revision` change) | `PdfBlockData` (§3) + canonical `block.position`. Asset-less shells omitted. |
| Panel expanded id | `lesson_editor_state` per (user, lesson) via `GET/PUT …/editor-state` (`LESSON_VIEW` + readable; missing row = collapsed; chained PUT, last-wins, no versioning) | `expandedPdfBlockId` (UUID string or null). Unknown/missing blocks collapse the panel. |
| Panel chrome | `localStorage schoolpoint:lesson-pdf-panel:{lessonId}` | `{dock}` only (per-browser placement). |
| Runtime | nowhere | §3 “RUNTIME-ONLY” list. |
| Canvas size | `blockLayout` localStorage overlay | Width/height (client-side; canonical position restored from document at rest). |

### 15. Upload / asset flow

- **Picker:** native file input, `accept=".pdf,application/pdf"`.
- **Client validation** (`pdfValidation.ts`): extension allowlist (`.pdf`
  only) + 50 MB cap (`MAX_PDF_BYTES`, mirrors backend
  `MediaProperties.fileMaxBytes` default). MIME intentionally unchecked
  client-side.
- **Upload:** `POST /api/v1/lessons/{lessonId}/assets` (multipart, 120 s
  timeout), requires `LESSON_EDIT`. Returns `MediaAssetDto`
  (`assetUuid`, …). PDF bytes are stored as a **FILE-type** `MediaAsset`
  (`pdf → FILE`, `application/pdf`) — no `PdfAsset` type, no new endpoint.
- **Server validation:** extension allowlist + magic-bytes verification
  (`FileTypePolicy.verifyMagicBytes`; browser `Content-Type` and filename
  are not trusted) + size limits.
- **Download:** `GET /api/v1/assets/{assetUuid}/download` (also a
  lesson-scoped route), requires `LESSON_VIEW`; ownership/lesson resolved
  from the asset itself (`requireAccessibleAssetByStorageKey`), so the
  request cannot widen scope. Frontend fetches with `Authorization` header
  into a blob/`ArrayBuffer` (media elements cannot attach headers).
- **Ownership:** `BlockAssetKeys.extract` includes PDF `assetId`;
  `MediaAssetOwnershipGuard` rejects cross-lesson asset references on
  draft save **and** publish. `PdfBlockValidator` runs in
  `validateContent` for both. `MeaningfulContentPolicy`: a PDF block is
  meaningful iff `assetId` is non-blank (annotations/fields irrelevant).
- **Errors:** client shows inline errors (picker validation, upload
  failure); server rejects with validation errors (400-shape) or 409 on
  version conflict (`ConflictDialog`); asset-less shells can never 400 the
  whole document because they are omitted from the payload.
- **Add pages:** the shared core merges the selected pages client-side
  (`pdfMerger.ts`), then the host uploads the merged bytes as a NEW asset
  (same `POST /lessons/{lessonId}/assets` as Replace) and commits
  `assetId` + `pageCount` + `sourcePageIndices` in ONE store write
  (`commitPdfBlockMergedPages`) — the validator cross-checks
  `sourcePageIndices[i] < pageCount`, so a split commit could 400. The
  assetId change remounts the host (keyed by block+asset), which
  re-downloads and reseeds from the committed data. The pre-merge asset
  is orphaned (platform-wide, same as Replace).

### 16. ReadOnly behavior

Verified in `PdfBlock.tsx` / `LessonPdfHost.tsx` / `PdfEditorCore.tsx` /
`editorStore.ts`:

- No picker, no dropzone affordance (same visual shell, no click target).
- No Replace/Delete/MoveTop controls; node delete button hidden.
- No resize handles; store writes are no-ops under `readOnly`.
- Viewer works (pages, navigation, zoom, text selection, search — the
  text layer is fetched regardless of `readOnly`); toolbar stays for
  navigation/zoom; runtime is forced to `VIEW` and `enableLessonActions`
  is `false`, so every structural dispatch is a no-op — no authoring, no
  field edits, no annotation mutations, no commits.

### 17. Security / authorization boundaries

Existing boundaries only (no new requirements invented):

- Upload: `LESSON_EDIT` (`MediaAssetController.upload`).
- Asset download: `LESSON_VIEW` + lesson readability resolved from the
  asset (`MediaDownloadService.requireAccessibleAsset*`); UUID knowledge
  alone grants nothing.
- Document read: `LESSON_VIEW` + `LessonAccessGuard.requireLessonReadable`.
- Document write: `LESSON_EDIT` + `LessonAccessGuard.requireOwnership`.
- Cross-lesson asset reuse blocked by `MediaAssetOwnershipGuard` on save
  and publish (relies on PDF staying in `BlockAssetKeys.extract`).
- Content validation is defense-in-depth: JSON Schema
  (`block-pdf.json`, `additionalProperties: false`) + `PdfBlockValidator`
  (UUID shape, finite numbers, range/cross/budget checks the schema cannot
  express). Never weaken these to make a client flow pass; never expose
  secrets/tokens in logs or docs.

### 18. Performance (existing mechanisms — architectural constraints)

- One network fetch per asset UUID (content-addressed cache +
  single-flight in `downloadAssetBufferShared`); per-caller buffer copies.
- No `pageCount` write-back, no identical-commit write-back (pointwise
  equality at two levels: `pdfBlockCommands` for asset commits,
  adapter + `lastCommittedRef` for runtime slices) — prevents
  revision → autosave → projection-rebuild → remount storms.
- `updateBlockData`/`setBlockPositions` with identical content are
  reference-preserving no-ops in the store itself.
- Stable dock/tree positions + stable portal box: expand/collapse/dock/
  takeover/maximize never remount the runtime, the dock, or ReactFlow.
- Local `Suspense` around `PdfEditorCore` (no workspace-level remount
  loop); `resetDocument` state setters bail out on identical values
  (StrictMode mount-storm guard).
- `ResizeObserver`-driven / width-driven re-raster in `PdfPage`; page
  rendering is per-page with shared layers (no duplicate runtimes).
- Takeover keeps the canvas mounted (`display: none`) instead of
  unmounting — cheaper than rebuilding ReactFlow + viewport + nodes.

### 19. Lesson PDF vs Exercise PDF (mandatory boundary)

Two different domain flows share one PDF runtime. The shared part is
`PdfEditorCore → PdfToolbar → PdfViewer → PdfPage → layers` over
`editorReducer`, plus `usePdfDocument`, `usePdfFormFill`, `usePdfHistory`,
`pdfCoordinates`, and the annotation/field models.

**Lesson PDF** (this document):

```
Palette/canvas Add → PdfNode → PdfBlockEditor → LessonPdfHost
  → (adapter) → PdfEditorCore → PdfViewer
Persistence: LessonDocument (fields/annotations/sourcePageIndices only,
  via updateBlockData). Fill values ephemeral. No answers, no grading,
  no exercise tables.
```

**Exercise PDF** (verified entry points):

```
PdfQuestionComposer (content-studio/exercises, dialog)
  → PdfFormEditor (thin wrapper, enableExerciseActions)
    → PdfEditorCore → PdfViewer
Persistence: PdfExerciseDraft { id, exerciseId, fileName, pageCount,
  fields, sourcePageIndices, pdfBuffer } via onSaveDraft / onSaveExisting
  → pdfExerciseDocumentApi (pdf_exercise_documents / pdf_exercise_fields).
Runtime/answer pipeline in lessons: InteractivePdfCard
  (question-reference block) renders PdfPage + PdfViewer directly, fills via
  usePdfFormFill, checks via PdfFieldAnswersSidebar, persists via
  usePdfExerciseDocuments bulk-replace (PUT) — with exercise-only metadata
  (correctAnswers, caseSensitive, exactMatch, TRUE_FALSE mapping).
```

Explicit rules (all verified in code):

1. Lesson PDF is not Exercise PDF. Do not route Lesson fills into answer
   APIs and do not read Exercise tables for Lesson blocks.
2. Exercise answer persistence (`pdfExerciseDocumentApi`, answer sidebars,
   `FillValuesMap` submitted anywhere) does not apply to Lesson PDF.
3. Exercise-only field metadata (`correctAnswers`, `caseSensitive`,
   `exactMatch`, detector metadata, grading) must never cross
   `lessonPdfAdapter` — the adapter is the single choke point, and the
   lesson schema (`additionalProperties: false`) rejects unknown keys.
4. `pdf-form` production code imports nothing from `lesson-editor`
   (verified); the dependency direction is one-way.
5. Shared-runtime changes must be backward-compatible with both consumers:
   keep `PdfFormEditor` props/behavior byte-identical for Exercise and
   keep the `PdfEditorRuntimeSlice` / `externalFields` contract stable for
   Lesson. When changing shared layers, run both suites
   (lesson `pdf*` + `pdf-form` component suites).

### 20. File map

| Layer | File | Responsibility |
|---|---|---|
| Lesson block | `frontend/src/features/lesson-editor/blocks/pdf/PdfBlock.tsx` | Block definition, placeholder + drag strip, editor (upload shell / committed view), panel toggle, MoveTop |
| Lesson runtime boundary | `…/blocks/pdf/LessonPdfHost.tsx` | Asset download, `usePdfDocument`, reducer seed, `PdfEditorCore` wiring, runtime-slice commits, portal |
| Lesson adapter | `…/blocks/pdf/lessonPdfAdapter.ts` | Pure Lesson ↔ Exercise field/page/annotation mapping + commit equality |
| Lesson commands | `…/blocks/pdf/pdfBlockCommands.ts` | Single `deletePdfBlock` / `commitPdfBlockAsset` for node + panel |
| Lesson validation | `…/blocks/pdf/pdfValidation.ts` | Extension + size client check |
| Lesson pick flow | `…/blocks/pdf/pdfPickRequest.ts` | Sync native picker + per-block outcome handoff |
| Lesson move-top | `…/blocks/pdf/pdfMoveToTop.ts` | Pure visible-pane move-to-top resolver (content-origin fallback) |
| Lesson portal | `…/blocks/pdf/pdfPortalTransplant.ts` | `useStablePortalBox` — stable container + DOM transplant |
| Canvas node | `…/components/PdfNode.tsx` | ReactFlow node, permanent editor host, resize, hidden-while-expanded |
| Panel dock | `…/components/PdfPanelDock.tsx` | Presentation-only dock: header, menus, states, portal target |
| Panel store | `…/model/pdfPanelStore.ts` | Ephemeral panel state + per-lesson localStorage |
| Editor shell | `…/components/LessonEditor.tsx` | Panel slot + canvas layout, stable mounts, takeover |
| Canvas projection | `…/model/canvasAdapter.ts` | `documentBlocksToCanvasNodes`, PDF → `pdf` kind, canonical position |
| Document store | `…/model/editorStore.ts` | `updateBlockData`, `setBlockPositions`, `deleteBlock`, shell preservation |
| Payload boundary | `…/model/adapters.ts` | `blockForPayload`, `documentToPayload`, `isLocalOnlyBlock`, sanitize |
| Block model | `…/model/types.ts` | `PdfBlock`, `PdfBlockData`, `PdfBlockField` |
| Asset transport | `…/hooks/useLessonAsset.ts` + `…/api/lessonDocumentApi.ts` | Upload mutation, shared buffer cache, download |
| Shared runtime | `frontend/src/features/pdf-form/components/PdfEditorCore.tsx` | Reducer + toolbar + viewer assembly |
| Shared viewer | `…/pdf-form/components/PdfViewer.tsx` | Continuous pages, navigation state, callbacks |
| Shared page | `…/pdf-form/components/PdfPage.tsx` | react-pdf page + layer stack |
| Shared layers | `…/pdf-form/components/Pdf*Layer*.tsx`, `PdfFieldWidget.tsx`, `PdfToolbar.tsx`, `PdfFormFillLayer.tsx` | Fields, fill, annotations, strokes, eraser, text, search |
| Shared model | `…/pdf-form/model/editorReducer.ts`, `types.ts`, `annotationTypes.ts` | State machine, field/annotation types |
| Shared lifecycle | `…/pdf-form/hooks/usePdfDocument.ts`, `usePdfFormFill.ts`, `usePdfHistory.ts` | Load/teardown/generation guard, fill, undo keys |
| Shared coords | `…/pdf-form/pdf/pdfCoordinates.ts` | All DOM ↔ PDF conversions |
| Exercise composer | `…/content-studio/exercises/components/PdfQuestionComposer.tsx` | Exercise authoring dialog → `PdfFormEditor` → draft API |
| Exercise wrapper | `…/pdf-form/components/PdfFormEditor.tsx` | Thin `PdfEditorCore` wrapper with exercise actions |
| Exercise runtime | `…/lesson-editor/blocks/question-reference/InteractivePdfCard.tsx` | Question-reference answer pipeline (NOT Lesson PDF) |
| Backend schema | `backend/src/main/resources/document-schema/block-pdf.json` | Persisted-shape contract |
| Backend validator | `…/education/domain/document/PdfBlockValidator.java` | Server-side security boundary |
| Backend limits | `…/education/domain/document/DocumentLimits.java` | Budgets (fields/annotations/points/pages/…) |
| Backend registry | `…/education/domain/document/BlockType.java`, `BlockRegistry.java`, `BlockAssetKeys.java`, `MeaningfulContentPolicy.java` | Type registration, asset extraction, meaningfulness |
| Backend assets | `…/media/controller/MediaAssetController.java`, `…/media/application/service/Media*.java`, `…/media/domain/policy/FileTypePolicy.java` | Upload/download, ownership guard, type policy |
| Backend document | `…/education/controller/LessonDocumentController.java`, `…/education/application/service/LessonDocument{Service,CommandService,ValidationService,PublicationService}.java` | GET/PUT, optimistic lock, validation on save + publish |
| Backend export | `…/education/application/service/LessonExportService.java` | PDF export explicitly unsupported (`UnsupportedOperationException`) |
| Frontend export | `frontend/src/features/document-export/mappers/lessonMapper.ts` | No PDF case → block skipped (`null`) |

### 21. Data-flow diagrams

Creation flow:

```
User
 ↓ (palette / canvas Add, sync gesture)
PDF picker (requestPdfPick)
 ↓ (file | cancelled)
Client validation (.pdf, ≤50 MB)
 ↓
Upload POST /lessons/{id}/assets → MediaAsset (FILE, application/pdf)
 ↓ (assetUuid)
commitPdfBlockAsset → updateBlockData (assetId + title)
 ↓ (revision++, debounced autosave)
PUT /topics/{t}/lessons/{id}/document
 ↓
downloadAssetBufferShared GET /assets/{uuid}/download
 ↓ (ArrayBuffer copy)
PDF runtime (proxy → render → author → commit slice back)
```

Rendering flow:

```
LessonDocument
 ↓ editorStore
 ↓ documentBlocksToCanvasNodes (canonical position)
ReactFlow (kind 'pdf')
 ↓
PdfNode (mounted editor; display:none when expanded)
 ↓
PdfBlockEditor (drag strip + controls)
 ↓
LessonPdfHost (download → proxy → seed → PdfEditorCore)
 ↓ (adapter: PdfBlockField ↔ PdfExerciseField)
PdfEditorCore (reducer, zoom, fill-ephemeral)
 ↓
PdfToolbar + PdfViewer (currentPageIndex, sourcePageIndices)
 ↓
PdfPage (viewport + width×zoom raster)
 ↓
Layers (fields / fill / annotations / strokes / eraser / text / search)
```

Panel flow:

```
PdfBlock (toggle) → pdfPanelStore.open(id) + setMaximized(true)
 ↓
LessonEditor (slot: 40% | 100% takeover | header-only)
 ↓
PdfPanelDock (header + menus + portal target; no runtime)
 ↓ (stable-box transplant, pre-paint appendChild)
LessonPdfHost viewer (same instance, same reducer/proxy/state)
```

### 22. Architectural invariants

Verified against current code — do not silently break:

1. `LessonDocument` is the source of truth for lesson block data;
   ReactFlow is a projection + transient interaction layer.
2. Canonical position = `block.position`; overlay only during live drag;
   sizes live only in the overlay.
3. Lesson PDF and Exercise PDF have different domain flows and different
   persistence; they share only the runtime assembly.
4. Shared `pdf-form` runtime changes must be backward-compatible with both
   consumers (no Lesson imports in `pdf-form` production code).
5. PDF internal zoom ≠ ReactFlow zoom; zoom never touches canonical
   coordinates.
6. Exactly one runtime instance per mounted host; presentation moves
   (expand/collapse/dock/takeover) never remount it (stable portal box +
   stable dock + canvas kept mounted).
7. Runtime state never enters persisted block data (two-level pointwise
   equality guards + sanitize-on-load).
8. Fill values in Lesson are ephemeral; answers never reach the document.
9. ReadOnly forces `VIEW` and hides all authoring mutations (UI + store
   guards).
10. Async PDF lifecycle is identity-safe: generation guard + teardown +
    `key={block.id:assetId}` + private buffer copies.
11. No asset-less block ever reaches the backend (payload omission +
    `isLocalOnlyBlock` + shell preservation).
12. Panel expanded id is per-user server state (`lesson_editor_state`);
  it never enters the lesson document, never bumps `revision`, never
  triggers the document autosave and never reaches published snapshots
  (dock placement stays per-browser localStorage).

### 23. Common pitfalls (verified only)

- **Duplicate PDF runtime** — mounting a second viewer/reducer for the
  same block (e.g. rendering `PdfEditorCore` both inline and in the
  panel). Historical pitfall / fixed: single host + portal transplant.
- **Container-swap remount** — assuming one `createPortal` call preserves
  state across different containers. Fixed by `useStablePortalBox`;
  proven by `pdfPortalTransplant.test.tsx` on the installed React build.
- **Wrong persistence source** — committing from a stale render snapshot
  instead of the current store block; reading ReactFlow transient state
  as canonical position. Fixed: `getState()` commits + canonical
  `block.position` rule.
- **PDF zoom vs canvas zoom** — deriving one from the other. By
  construction independent; keep it that way.
- **Stale async document** — slow load resolving after replace/switch.
  Guarded by `loadSeqRef` + `cancelled` + key remount; do not remove any
  of the three.
- **Commit echo loop** — runtime commit → store update → seed re-adopted
  as external truth → wipe → re-commit. Guarded by `lastCommittedRef` +
  effect-only override computation (never a render-phase ref read).
- **Feedback-loop revision bump** — identical commits bumping `revision`
  → autosave → projection rebuild → remount. Guarded at store level
  (`isSameBlockData`), command level, and adapter level.
- **nodrag/nopan drift** — adding an interactive PDF control without
  `nodrag nopan` (freezes into node drags) or putting `nodrag` on the
  drag strip (node becomes undraggable). Follow the zone contract in §10.
- **Exercise coupling** — importing answer/grading APIs, exercise tables,
  or `correctAnswers` into the Lesson path; adding field keys without
  updating `block-pdf.json` (`additionalProperties: false` rejects them
  server-side). All Lesson↔Exercise traffic goes through the adapter.
- **Stale panel state** — persisting `isMaximized`/`isCollapsed` or DOM
  refs, or keeping two visibility states next to `expandedBlockId`.
  The store persists only `{expandedBlockId, dock}` by explicit selection.
- **Upload/download route mismatch** — uploading lesson-scoped but
  downloading by a different identity. Canonical download is
  `GET /assets/{assetUuid}/download` (storage key = persisted `assetId`).
- **Orphan-export assumption** — expecting PDF in lesson export. Backend
  throws `UnsupportedOperationException`; frontend mapper skips with
  `null`. Both verified; this is intended scope, not a bug.

### 24. How to safely modify Lesson PDF

- **New toolbar action (Lesson-visible):** prefer adding it in shared
  `PdfToolbar` behind an optional prop (default off) so Exercise is
  unaffected; wire the callback through `PdfEditorCore` → `LessonPdfHost`
  → `updateBlockData` only if it produces persisted state (else keep it
  runtime-local). Never add a `LessonPdfToolbar` fork.
- **New annotation type:** touch, in order: shared `annotationTypes.ts`
  (type + defaults) → interaction/render layers (`Pdf*Layer`, widget) →
  `pdfCoordinates` only if a new conversion is needed (no inline math) →
  `lessonPdfAdapter` equality/clone if the shape changes → backend
  `block-pdf.json` (additive) → `PdfBlockValidator` + `DocumentLimits`
  → Exercise composer/answer surfaces only if the type applies there.
  Add the type to `ANNOTATION_TYPES` in the validator or saves will 400.
- **New persisted PDF property:** schema (`block-pdf.json`) → frontend
  model (`types.ts`) → sanitize (`adapters.ts`) → validator
  (`PdfBlockValidator` + `DocumentLimits`) → adapter mapping + equality →
  runtime seed/commit (`LessonPdfHost`) → UI. Skipping the schema breaks
  saves (`additionalProperties: false`).
- **New panel behavior:** state in `pdfPanelStore` (keep
  maximized/collapsed exclusivity + non-persistence of flags); layout in
  `LessonEditor` slot + `PdfPanelDock`; never move the runtime, never
  touch `editorStore`, never bump `revision`.
- **Rendering changes:** they land in shared `pdf-form` components — verify
  both consumers (Lesson suites + `pdf-form`/Exercise suites) and keep
  `PdfFormEditor` behavior byte-identical for Exercise.
- **Exercise PDF changes:** re-check the Lesson boundary afterwards —
  adapter imports, `PdfEditorRuntimeSlice` shape, `fillPersistence`,
  `enableExerciseActions` defaults, and the one-way dependency
  (`pdf-form` must not import `lesson-editor`).

### 25. Fifteen questions, answered

1. Where does Lesson PDF start? A `PDF` block in `LessonDocument.blocks`.
2. Where does it end? At Exercise persistence, at the document payload
   boundary, and at canvas geometry (§1).
3. Where is the PDF stored? Bytes in a FILE-type `MediaAsset`
   (server storage); the document holds only `assetId`.
4. Where is block metadata? `PdfBlockData` in the document JSONB.
5. Where is runtime state? `LessonPdfHost` + `PdfEditorCore` reducer +
   hooks — in memory only.
6. How is a PDF loaded? Lesson-scoped upload → `assetId` → shared cached
   buffer download → `usePdfDocument` → proxy (§5, §15).
7. How is it displayed? `PdfViewer` → `PdfPage` → shared layers,
   width × zoom raster.
8. How do pages work? `sourcePageIndices` (persisted subset) +
   `initialPageIndex` (default) + runtime `currentPageIndex` (ephemeral).
9. How do annotations work? Authored via shared tools/layers, persisted
   as `annotations`, mapped 1:1 through the adapter.
10. How does form fill work? `usePdfFormFill` ephemeral values over
    authored fields; Lesson never persists them.
11. How does the panel work? One `expandedBlockId`, stable transplant box,
    CSS-only docking, takeover without unmount (§11–§12).
12. Why no Exercise persistence? Different domain, different tables,
    different lifecycle — sharing only the runtime assembly (§19).
13. How to change PDF safely? §24 per change type; smallest diff that
    follows existing patterns.
14. Which files per feature? §20 file map.
15. Which changes are shared? Anything under `pdf-form/` — verify both
    consumers.

## Historical Decisions

- Phase 3 (tool + upload), Phase 4 (first-page renderer with
  `LessonPdfFirstPage`/`CommittedPdfPage`), Phase 5 (page navigation with
  `PdfPageNavigation`) were superseded by the shared-pipeline migration
  (`LessonPdfHost` + adapter + portal transplant); the Lesson-specific
  renderers, annotation layer, field overlay, annotation toolbar, and page
  navigation components were removed after usage verification. The PDF
  tool/validation/upload contracts from Phase 3 survive unchanged.
- Portal-by-container-swap was proven (by test on the installed React
  build) to remount the subtree; the stable-box transplant replaced it.
- `pageCount` write-back was deliberately rejected (revision/autosave
  churn). `HIGHLIGHT` authoring was deliberately not added (parity with
  the Exercise pipeline).

## Known Issues

- No orphan-asset cleanup exists platform-wide (documented, same for
  IMAGE/AUDIO/FILE) — deleting a PDF block leaves the asset row; the
  add-pages merge also orphans the pre-merge asset (same as Replace).
- PDF is excluded from lesson export by design (backend throws,
  frontend skips).

## Needs Verification

- Live browser behavior (expansion animation smoothness, large-PDF
  raster performance budgets) — not measured in this audit; no claims
  made above depend on it.
- `MAX_BLOCKS = 128` and autosave debounce (500 ms) are stated per
  `lesson-editor.md` and were not re-verified instruction-by-instruction
  in this pass.

---

*Audit basis: read-only inspection of the files listed in §20 (frontend
`lesson-editor/blocks/pdf/*`, `components/PdfNode.tsx`,
`components/PdfPanelDock.tsx`, `components/LessonEditor.tsx`,
`model/pdfPanelStore.ts`, `model/types.ts`, `model/adapters.ts`,
`model/canvasAdapter.ts`, `model/editorStore.ts`, `hooks/useLessonAsset.ts`,
`pdf-form/components/PdfEditorCore.tsx`, `PdfFormEditor.tsx`,
`PdfViewer.tsx`, `PdfPage.tsx`, shared layers/hooks/model/pdf utils,
`content-studio/exercises/components/PdfQuestionComposer.tsx`,
`lesson-editor/blocks/question-reference/InteractivePdfCard.tsx`
(headers + data flow), `document-export/mappers/lessonMapper.ts`,
backend `document-schema/block-pdf.json`,
`education/domain/document/{BlockType,BlockRegistry,BlockAssetKeys,
PdfBlockValidator,DocumentLimits,MeaningfulContentPolicy}.java`,
`media/{controller/MediaAssetController,domain/policy/FileTypePolicy,
config/MediaProperties}.java`,
`education/{controller/LessonDocumentController,
application/service/LessonExportService}.java`).
No source, test, migration, or config file was modified for this document.*
