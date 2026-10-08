# Lesson Editor

## Current Implementation

### Architecture

Block-based editor using Zustand store with immutable document model.

**Location:** `features/lesson-editor/`

```
lesson-editor/
  model/         State machine, types, adapters, text AST, drawing, math detection
  registry/      Block type registry (plugin architecture)
  blocks/        Per-type block implementations (10 types)
  components/    Canvas, palette, formatting toolbar
  hooks/         Autosave, document loading, publishing
  api/           Backend transport (DTOs, REST calls)
  pages/         Top-level editor page
```

### Block Types (14 registered)

TEXT, HEADING, QUOTE, CALLOUT, DIVIDER, MATH, YOUTUBE, IMAGE, FILE, **AUDIO**, **PDF**, DRAWING, ACTIVITY_REFERENCE, QUESTION_REFERENCE

Disabled placeholders: EXCALIDRAW, CALCULATOR

### AUDIO block

Native lesson block for audio recordings (Phase 4). Backend contract is
additive and mirrors IMAGE/FILE: `BlockType.AUDIO`,
`document-schema/block-audio.json` (`assetId` UUID required, `title` optional,
`additionalProperties: false`), `SimpleBlockValidators.AUDIO`
(`AssetRefValidator("AUDIO", false)`), `BlockRegistry` entry
(`enabled/publishable/meaningful = true`), `MeaningfulContentPolicy`
(`assetId` non-blank), and `BlockAssetKeys.extract` — AUDIO **must** stay in
that last one, otherwise `MediaAssetOwnershipGuard` would stop checking
cross-lesson asset references on draft save and publish.

- **Persisted**: `data.assetId` (media asset UUID, same convention as
  IMAGE/FILE) + optional `data.title`. Nothing else — no URL, no peaks, no
  position, no MIME, no bytes.
- **Runtime only** (never in the document): MediaSource/SourceBuffer, the
  authenticated stream fetch, the waveform, playback position and player
  status all live inside `SchoolPointAudioPlayer`
  (`frontend/src/shared/audio/`, ADR-009). Play/pause/seek never touch
  `editorStore`, so there is no revision bump, no autosave and no dirty flag.
- Files: `blocks/audio/AudioBlock.tsx` (definition + editor + renderer),
  `audioValidation.ts` (extension/size client check mirroring
  `MediaProperties.audioMaxBytes` = 50 MB), `audioPickRequest.ts` (one-click
  picker after palette insert), `components/AudioNode.tsx` (canvas node).
- Canvas: `canvasAdapter` projects AUDIO to canvas kind `audio`, so the node
  hosts the registry editor permanently (like `ImageNode`) instead of the
  read-only `StaticBlockNode` — the upload dropzone and the Add flow's pending
  picker live in the editor. Resize uses the generic `NodeResizeControl` +
  CanvasViewport `dimensions` overlay (client-side, **not** persisted, because
  the AUDIO document contract stores only `assetId` + `title`).
- Pointer isolation: the player area carries XYFlow's `nodrag nopan`, so
  pressing play or seeking never starts a node drag or a canvas pan; empty
  areas of the node still drag it.
- Palette: `AddBlockTool` `'AUDIO'` + `BLOCK_TOOL_REGISTRY` entry
  (`MEDIA`, `contexts: ['LESSON']`) + `addBlockToolToLessonType` mapping.
- Upload goes through the existing lesson-scoped endpoint
  (`POST /lessons/{lessonId}/assets`); playback through
  `GET /assets/{assetUuid}/stream`. Asset-less AUDIO shells are omitted from
  the save payload (same rule as IMAGE) so a cancelled pick cannot 400 the
  whole document.
- `document-export` does not map AUDIO yet (returns `null` like DRAWING and
  the reference blocks) — PDF/print export of audio is out of scope.
- Exercise/assessment integration of audio is NOT part of this block.

### PDF tool + upload (Phase 3)

Tool Panel → native picker → existing lesson-asset upload → committed PDF
LessonBlock. No page rendering (Phase 4).

- **Tool**: `PDF` in `BLOCK_TOOL_REGISTRY` (MEDIA, LESSON-only, `PictureAsPdf`
  icon), `AddBlockTool` union, `addBlockToolToLessonType` mapping. Palette and
  canvas Add menu share the one-click flow (`requestPdfPick`).
- **Validation**: `blocks/pdf/pdfValidation.ts` — `.pdf` extension + 50 MB
  (mirrors `MediaProperties.fileMaxBytes`); magic bytes verified server-side.
- **Editor**: `PdfBlockEditor` (upload dropzone → picker → `useLessonAssetUpload`
  → commit `{assetId, title: filename≤255, fields: [], annotations: []}`;
  committed: metadata placeholder + replace/delete). Cancel of a fresh pick
  deletes the shell (no block created); validation/upload errors keep the
  transient shell with an inline error (shell omitted from save payload).
- **Canvas**: `PdfNode` hosts the editor permanently (AUDIO precedent), no
  resize controls; `canvasAdapter` projects PDF → `pdf` kind; no `focusBlock`
  (no caret surface).
- **Asset**: PDF bytes stored as a FILE-type `MediaAsset` (`pdf → FILE`,
  `application/pdf`) via existing `POST /lessons/{id}/assets`; no new
  endpoint, no `PdfAsset` type. Ownership via `BlockAssetKeys` + guard on
  save AND publish; `PdfBlockValidator` runs in `validateContent` for both.
- **Export**: PDF (like AUDIO/DRAWING) is NOT SUPPORTED in backend lesson
  export — explicit `UnsupportedOperationException` (frontend mapper skips
  with `null`). No orphan-asset cleanup exists platform-wide (same for
  IMAGE/AUDIO/FILE) — documented, no new mechanism invented.
- **Tests**: `pdfValidation` (7), `pdfToolFlow` (5), `pdfUploadFlow` (11),
  `BlockAssetKeysTest` (3), export/command PDF cases; live Chromium spec
  `e2e/pdf-tool-smoke.spec.ts` (tool/upload/persist/reload/invalid-file).

### PDF first-page rendering (Phase 4)

Committed PDF blocks render physical page 0 inside the normal `PdfNode`.
No navigation, fields, annotations, resize, or zoom controls.

- **Renderer**: thin `LessonPdfFirstPage` over the existing `react-pdf`
  `<Page>` (the same component `PdfPage` renders) — `PdfPage`/`PdfViewer`
  NOT reused: their props require the exercise domain (`PdfExerciseField`,
  fill/annotation/search machinery). Fixed `PDF_NODE_PAGE_WIDTH` (480 CSS
  px, never × ReactFlow zoom); text + annotation layers OFF (clean node
  drag; selection/forms are later phases). Page =
  `sourcePageIndices?.[0] ?? 0`, clamped; `initialPageIndex` untouched.
- **Lifecycle**: `CommittedPdfPage` downloads bytes via the existing
  `GET /assets/{uuid}/download`, feeds the existing `usePdfDocument`
  (owns proxy/task cleanup); unmount/replace destroys before reload — no
  stale renders, no A-in-B. `pageCount` deliberately NOT synced back
  (avoids revision/autosave churn). Published `render` stays a placeholder.
- **Drag contract (Phase 4 fix)**: the committed editor splits zones —
  `pdf-content` (title + page, NO nodrag/nopan, presses drag the node) vs
  `pdf-controls` (replace/delete, nodrag nopan). The node-level floating
  delete (`.block-delete-button`) also carries `nodrag nopan` (plus its
  pointerdown stopPropagation). The asset-less shell stays
  fully nodrag (the dropzone IS the upload control — AUDIO precedent).
- **Tests**: selector/wrapper (7), editor render states incl. replace +
  unmount (8), Phase 3 suites intact; live Chromium (real PDF.js raster):
  first-page canvas, multi-page single canvas, two independent blocks,
  zoom-independent raster, replace swap, reload restore.

### PDF runtime navigation (Phase 5)

`currentPageIndex` is runtime-only component state (never `updateBlock`,
payload, or backend). Initial page from persisted `initialPageIndex`
(logical, clamped); count = `sourcePageIndices?.length ?? numPages`
(`PdfToolbar` convention); physical = mapped logical, clamped.
`PdfPageNavigation` (chevrons + `Страница N из M`, hidden when ≤1 page,
`nodrag nopan`); content zone stays draggable. No `pageCount` write-back,
no fields/annotations/resize/zoom/cache/prefetch.

### PDF via the shared Exercise pipeline (LessonPdfHost)

> Canonical deep reference: `lesson-pdf.md` (architecture, data model,
> runtime lifecycle, panel/portal, Lesson-vs-Exercise boundary, invariants,
> pitfalls). The summary below is an index, not a second source of truth.

Lesson PDF renders through the existing Exercise PDF pipeline — no
Lesson-specific page renderer, annotation layer, field overlay, or second
reducer. Supersedes the Phase 4/5 Lesson renderers
(`CommittedPdfPage`, `LessonPdfFirstPage`, `LessonPdfAnnotationLayer`,
`LessonPdfFieldOverlay`, `PdfAnnotationToolbar`, `PdfPageNavigation` —
removed after usage verification).

```
PdfNode → PdfBlockEditor → LessonPdfHost → LessonPdfAdapter
  → PdfViewer → PdfPage → shared layers
```

- **Host** (`blocks/pdf/LessonPdfHost.tsx`, thin): `assetId` →
  `downloadAssetBufferShared` → `usePdfDocument` → `PdfDocumentProxy`;
  `useReducer(editorReducer)` seeded from `PdfBlockData`; runtime zoom;
  runtime TEXT_BOX placement/selection; `usePdfFormFill` for FILL values;
  `PdfToolbar` + `PdfViewer` wiring; `updateBlockData` commits; `readOnly`
  forces `VIEW` (toolbar kept for navigation/zoom). No PDF engine, no
  coordinate math, no drawing logic in the host. Replace isolation via
  `key={block.id:assetId}` (fresh runtime per asset, stable across
  navigation/zoom/tool/resize).
- **Expanded presentation** (no-remount transplant): the viewer is portal'd
  into a container `div` that is referentially STABLE for the host lifetime
  (`blocks/pdf/pdfPortalTransplant.ts`, `useStablePortalBox` — the div is
  created once, never rendered by React, so React never reparents it).
  Expand/collapse/dock/restore only `appendChild` that div between the inline
  anchor and the `PdfPanelDock` target (`useLayoutEffect`, pre-paint).
  Rationale (verified, not assumed): `ReactChildFiber.updatePortal` reuses
  the portal fiber ONLY on identical `containerInfo` — swapping portal
  containers takes the Insert branch and remounts the whole subtree
  (`pdfPortalTransplant.test.tsx` proves this on the installed React build:
  container swap → 2 mounts + state reset; transplant → 1 mount + state
  kept). Hence "one createPortal call = one runtime" is NOT a valid
  guarantee; the guarantee is fiber identity via a stable container.
  `LessonEditor` keeps ONE stable `PdfPanelDock` (CSS `order`/`flexDirection`
  for LEFT/RIGHT/TOP) so dock switches don't even move the transplant.
- **Panel takeover** (`isMaximized` in `pdfPanelStore`, ephemeral, never
  persisted): the slot takes the whole editor area (`flex: 1 1 auto`) while
  the canvas wrapper stays mounted with `display: none` — ReactFlow instance,
  nodes and viewport survive, no viewport operation fires. Toggle button in
  the dock header («Развернуть»/«Свернуть обратно»); dock-agnostic, portal
  and runtime untouched.
- **Adapter** (`blocks/pdf/lessonPdfAdapter.ts`, pure): `PdfBlockField` ↔
  `PdfExerciseField` (geometry + prefill + additive `fontSize`/`textColor`
  round-trip; grading/correctAnswers/detector metadata never cross);
  `sourcePageIndices` logical ↔ physical mapping (single normalization
  point); pointwise persisted-slice equality (no `JSON.stringify`).
  Imports nothing from ReactFlow/editorStore/Canvas/Lesson UI/API.
- **Runtime**: the existing `editorReducer` (annotations, fields,
  selection, undo/redo). No Lesson-specific reducer.
- **Persistence**: only `fields`/`annotations`/`sourcePageIndices` via
  `updateBlockData`; pointwise equality skips identical commits (no
  revision bump). FILL values live exclusively in `usePdfFormFill` and
  never dispatch `UPDATE_FIELD_VALUE` — answers never reach the document.
- **Toolbar**: existing `PdfToolbar` reused directly; export actions stay
  optional (`onSaveFillable`/`onSaveFlatten` omitted → section hidden),
  so Exercise callers are byte-identical. No `LessonPdfToolbar`.
- **Tools**: no HIGHLIGHT authoring (same as Exercise pipeline); shared
  layers still display/select/delete existing HIGHLIGHTs. TEXT_BOX uses
  `PdfTextAnnotationLayer` + `textBoxLogic` + `tabNavigation`. Fields use
  `PdfFieldOverlay`/`PdfFieldWidget`/`PdfFormFillLayer`; grading/answers/
  submit/Exercise persistence are not carried over.
- **Canvas/PDF split**: Canvas owns position/size/drag/resize/selection;
  the PDF pipeline owns document/page/zoom/tools/state. Viewer container
  is `nodrag nopan`; outer `pdf-content` stays draggable (per
  `PdfNode.test.tsx`). PDF zoom and Canvas zoom are independent; resize
  changes the container (width-driven re-raster in `PdfPage`), never
  canonical coordinates.
- **Domain boundary**: `pdf-form` production code imports nothing from
  `lesson-editor` (only pre-existing dev-sandbox/test references).

### TEXT node on the canvas

- **Size is canonical, not CSS**: a new TEXT block is created with the initial size `TEXT_NODE_INITIAL_WIDTH × TEXT_NODE_INITIAL_HEIGHT` (320×120), written into the block layout overlay (`saveBlockLayout`) exactly like a user resize, so `canvasAdapter` projects exact `width`/`height` onto the node from the first frame. A block **without** a stored size (older documents, duplicated/converted blocks) keeps a content-driven size bounded below by `TEXT_NODE_MIN_WIDTH × TEXT_NODE_MIN_HEIGHT` (240×96). Both constants live in `TextNode.tsx`; resize bounds (`TEXT_NODE_RESIZE_*`) are unchanged.
- Editing is explicit in the sense that Add never focuses a TEXT block: Add → Текст leaves it **selected and idle** so it stays draggable.
- **ONE click** inside the text area (idle preview, placeholder included) enters editing and focuses the editor, so the caret is there immediately — double click is never required. `Enter` on the selected node still works.
- Click and drag are separated by the press itself: `TextNode` records the press origin on `pointerdown` and only opens the editor on the resulting `click` if the press travelled less than `CLICK_DRAG_SLOP` (8 px). A gesture that moves stays a node drag and never opens the editor. Shift+click (selection gesture) and clicks on the block's own controls (delete button, resize handles) do not open editing either.
- Editing and moving the block are independent gestures. `TextNode` swallows only the presses that belong to the editing surface (`[data-editor-shell]`, controls) on **both** `pointerdown` and `mousedown` — the latter is what React Flow's node drag (d3-drag on the node wrapper) listens to. The node frame and the move grip always reach the drag.
- A focused `MATH` node stays `draggable: false`; a focused `TEXT` node does not (CanvasViewport `deriveStableNodes`).
- The empty placeholder is UI-only in both modes (idle preview `Box`, editing `::before`) and never becomes block content.
- Because a click opens an editing session, the canvas keyboard guards (Delete/Backspace remove a node) only apply when no block is being edited: click → `Escape` → `Delete`.

### Document Format (JSONB)

```json
{
  "schemaVersion": 1,
  "blocks": [
    {
      "id": "uuid",
      "type": "TEXT",
      "version": 1,
      "position": { "x": 0, "y": 0 },
      "data": { "children": [...] }
    }
  ]
}
```

### State Management (editorStore.ts)

Key state: document, selectedBlockId, selectedBlockIds, focusedBlockId, isDirty, revision, readOnly, drawingPast/drawingFuture

**Key invariants:**
- MAX_BLOCKS = 128
- DRAWING_HISTORY_LIMIT = 100
- `revision` drives autosave; `isDirty` is UI-only
- Unknown block ids silently ignored
- **Local-only shell preservation:** asset-less IMAGE/AUDIO/PDF blocks
  (`isLocalOnlyBlock` in `model/adapters.ts` — the same predicate the save
  path uses to omit them from the wire) are editor-transient: the backend
  can neither store nor return them. `setDocument` without `force`
  re-attaches shells missing from an incoming server snapshot (own-save
  echo, background refetch, late hydration) and keeps the document dirty
  while they exist — otherwise an autosave racing an upload would delete
  the shell and the upload commit would land on an unknown id. Only an
  explicit `force` apply (user chose the server version) replaces them;
  `reset` always replaces (lesson context is gone).

### Persistence Flow

```
Edit block → editorStore.updateBlock() [revision++]
  → useLessonAutosave detects revision change
    → debounced (500ms)
      → documentToPayload(document)
        → PUT /api/v1/lessons/{id}/document (with optimistic lock)
          → 409 Conflict → ConflictDialog
```

### Optimistic Locking

`expectedDocumentVersion` in save request: null = create v1, number = must match current version.

### Block Registry

Plugin-based: `defineBlock<TType>()` registers a block with type inference. `createBlock(type)` factory, `renderBlock(block)` dispatch.

### Drawing

- PencilSurface / EraserSurface — pointer-event-based
- One DRAWING block per lesson (V1 limitation)
- Split strokes by eraser path algorithm
- Drawing undo/redo is isolated (in-memory only, reload drops history)

### Backend API

- GET /api/v1/lessons/{id}/document
- PUT /api/v1/lessons/{id}/document (15s timeout)
- POST /api/v1/lessons/{id}/assets (multipart, 120s timeout)
- GET /api/v1/assets/{assetUuid}/download

### Constraints

Max 128 blocks, max 10000 chars per text node, max 256 paragraphs, max 4000 chars LaTeX, max 2000 points per drawing stroke.

## Critical Rule

**Lesson Editor != Task Editor.** They are separate implementations with separate stores. Do not move Task Editor logic into Lesson Editor unless explicitly requested.

## Known Issues

- No general undo/redo (only drawing-specific undo).
- Single DRAWING block per lesson (V1 design).
- EXCALIDRAW and CALCULATOR are registered but disabled.
- CanvasViewport has TODO: "clean up diagnostic audit blocks".
