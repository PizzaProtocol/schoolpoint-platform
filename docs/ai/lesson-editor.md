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

### Block Types (15 registered)

TEXT, HEADING, QUOTE, CALLOUT, DIVIDER, MATH, YOUTUBE, IMAGE, FILE, **AUDIO**, **PDF**, **EPUB**, DRAWING, ACTIVITY_REFERENCE, QUESTION_REFERENCE

Disabled placeholders: EXCALIDRAW, CALCULATOR

### EPUB book (unified document panel)

Native lesson block for EPUB books (ADR-015). Backend contract mirrors
PDF: `BlockType.EPUB`, `document-schema/block-epub.json` (`assetId` UUID
required, `title` ≤255, `initialEpubLocation` ≤2048 optional,
`additionalProperties: false`), `EpubBlockValidator`, `BlockRegistry` entry
(`enabled/publishable/meaningful = true`), `MeaningfulContentPolicy`
(`assetId` non-blank), `BlockAssetTypes` EPUB→FILE, `BlockAssetKeys`
generic (ownership on save AND publish via
`LessonDocumentAssetValidationService`). Upload: `.epub` → FILE asset
(`application/epub+zip`), magic bytes + full OCF check
(`EpubStructureValidator`: mimetype-first, container.xml, OPF rootfile,
XXE-safe, traversal/duplicate/zip-bomb caps) in `MediaUploadService`
before storage; 50 MB shared FILE budget. Export: explicit
`UnsupportedOperationException` next to PDF (frontend mapper skips `null`).

- **Persisted**: `data.assetId` + optional `title` + optional author
  `initialEpubLocation`. Nothing else — no progress, no chapters, no bytes.
- **Personal progress**: `lesson_editor_state` V195 (`expanded_block_kind`,
  `expanded_epub_block_id`, `epub_location` ≤2048 opaque CFI/href; legacy
  pdf column untouched). Restore: saved → author → start; stale CFI falls
  through with a notice. Close clears the progress slot (one slot, no
  history). PUTs: structural immediate (PDF states keep the legacy body),
  progress debounced 1500 ms.
- **Frontend**: `EpubBlockData`/`EpubBlock` (`model/types.ts`),
  `epubBlockDefinition` (registry, after PDF — parity order),
  `EPUB` tool (MEDIA, LESSON-only, `addBlockToolToLessonType`),
  `blocks/epub/` (`epubValidation`, `epubPickRequest` one-click flow,
  `epubBlockCommands`, `EpubBlock` editor, `LessonEpubHost` on epub.js
  0.3.93 + `epubLocation` pure helpers), `EpubNode` (free resize, no
  `keepAspectRatio` — reflow content), unified `PdfPanelDock` (kind-aware
  header/replace/delete, stable testids), `pdfPanelStore` kind + progress
  mirror (PDF callers unchanged via `open(id)` default).
- **Viewer**: `allowScriptedContent: false` (no book JS), bytes from the
  authenticated download (no viewer network), generation guard +
  `key={block.id:assetId}` + stable-portal transplant (one runtime),
  ResizeObserver reflow (no rebuild), TOC/chapters/prev-next/%.
- **Chapter navigation**: TOC resolved once per book against the loaded
  spine (nav-relative → spine-relative + fragment; unresolvable entries get
  an explicit error path, never a blind display). Toolbar: page prev/next,
  chapter prev/next (sequential flat order incl. nested, bounds-disabled),
  TOC popover button (hierarchy indent, current highlight, own scroll),
  current-chapter title derived from the live position (neutral when
  unknown — never stale; block title untouched). No-TOC books: controls
  disabled, page turning intact. Progress/Reload/panel unaffected.
- **Geometry**: layout overlay only (`defaultBlockSizeForType` EPUB floor
  260×200 from `EPUB_NODE_MIN_*`; compact/expanded chain heights shared
  with PDF).
- **Tests**: backend (`EpubBlockValidatorTest`, `EpubStructureValidatorTest`,
  `FileTypePolicyEpubTest`, V195 service tests, upload/schema/asset/export
  cases) + frontend (validation/pick/commands/location/tool/adapters/panel/
  sync/mapper) + `e2e/epub-tool-smoke.*` harness with `minimal-book.epub`
  fixture — all PREPARED, NOT RUN.
- Manual scenario: `docs/ai/epub-manual-verification.md`.

### AUDIO block

Native lesson block for audio recordings (Phase 4). Backend contract is
additive and mirrors IMAGE/FILE: `BlockType.AUDIO`,
`document-schema/block-audio.json` (`assetId` UUID required, `title` optional,
`additionalProperties: false`), `SimpleBlockValidators.AUDIO`
(`AssetRefValidator("AUDIO", false)`), `BlockRegistry` entry
(`enabled/publishable/meaningful = true`), `MeaningfulContentPolicy`
(`assetId` non-blank), and `BlockAssetKeys.extractTyped` — AUDIO **must** stay in
that last one, otherwise the asset validation would stop checking
cross-lesson asset references on draft save and publish.
- **Reference integrity (Phase 5.2):** every media reference is validated
before persistence, identically for draft save and publish, in a single
batch query: the asset must exist, be non-deleted, belong to the lesson,
and match the block's expected `AssetType` (`BlockAssetTypes`:
IMAGE→IMAGE, FILE→FILE, PDF→FILE, AUDIO→AUDIO). Mismatches are rejected
with `BusinessException`; runtime streaming (`AudioStreamAccessPolicy`)
stays an additional, not replacing, protection layer.

- **Persisted**: `data.assetId` (media asset UUID, same convention as
IMAGE/FILE) + optional `data.title` + optional `data.pinned` presentation
flag (`true` = editor-level pinned area, missing = canvas; backend
`block-audio.json` allows the boolean explicitly). Nothing else — no URL, no
peaks, no position, no MIME, no bytes.
- **Canvas default, explicit pin:** `createAudioBlock()` carries NO `pinned`
key, so a fresh AUDIO is born as an ordinary canvas block strictly below
the selected block (`placeBelowRect`: `newY = prev.y + prev.currentHeight
+ GAP`, same column — shared by the palette and canvas Add flows).
Pinning stays an explicit user action (the card menu "Закрепить"), which
moves the block into the compact editor-level `PinnedAudioArea` above the
canvas (slim band, no title row). While the Lesson PDF panel holds the
full-area takeover (maximized: the canvas wrapper leaves layout and canvas
nodes become unreachable), the bands temporarily host EVERY audio block,
split by document position relative to the expanded PDF — audios above it
on top, audios below it in a bottom band under the panel — so no player
ever jumps across the PDF. Pinned blocks always stay on top; a
stale/unknown expanded id falls back to a single top band. Unpinned players
mount fresh on takeover enter and
return to the canvas on collapse with no document mutation (no implicit
pin is ever written); pinned players keep stable keys/DOM identity across
the toggle, so pinned playback is not interrupted. The takeover predicate
is shared (`isPdfTakeover` in `pdfPanelStore`, used by both `LessonEditor`
and `PinnedAudioArea`). The upload commit (`commitAudioData`)
preserves the CURRENT flag (never forced), so an explicit mid-upload unpin
is not clobbered and fresh blocks stay on canvas. `sanitizeBlock` /
`blockForPayload` round-trip an explicit `true` only — legacy documents
without the key keep hydrating as canvas blocks (never implicitly
re-pinned).
- **Runtime only** (never persisted): MediaSource/SourceBuffer, the
authenticated stream fetch, playback position and player
status all live inside `SchoolPointAudioPlayer`
(`frontend/src/shared/audio/`, ADR-009). Progress is the real wavesurfer.js
waveform in the normal regular panel (`WaveformBar`, snapshot-driven
times/keyboard; click/drag seek owned by the renderer) and a component-owned
thin linear bar (`LinearSeekBar`, same `seekToSeconds` transport API) in the
normal compact density and in the detached card;
the adapter runs with `renderWaveform: true` in normal mode and `false` in
detached mode (no peaks/import there) through the same transport either way.
Play/pause/seek never touch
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
- Canvas compact card: a detached AUDIO node keeps its natural
  content-driven size — the compact two-row waveform card (capped at 400px
  `DETACHED_CARD_MAX_WIDTH` + 16px frame padding = 416px
  `AUDIO_NODE_COMPACT_WIDTH`), never the full working-area width. No
  pane-derived width is applied to the node (`deriveStableNodes` ignores the
  `audioFlowWidth` value for sizing; the frame follows the TextNode
  `fixedWidth` precedent: `width: 100%` only when the layout overlay carries
  an explicit manual-resize width, otherwise capped content size).
   `audioFlowWidth` survives placement-only (collision rects in
   `documentBlocksToRects`), so new blocks still reserve a full-pane
   footprint when cascading and never overlap. A manually resized AUDIO
   keeps its overlay width (same field, never clobbered). Nothing is
   persisted to the document either way. The node frame itself is
   transparent (`bgcolor: transparent`) — the player card is the only paper
   surface, so there is no second rounded rectangle behind it; the
   selection/hover outline and resize markers are untouched.
   New AUDIO blocks
   cascade straight down (x fixed, `findFreeAudioPlacement`) so every
   recording stays left-flush. Fresh-load framing (`fitView`) ignores AUDIO
   nodes (a lone recording keeps the identity viewport). Pinned area, preview
   and Exercise keep their own container widths and the full-width normal
   waveform panel (the detached canvas card keeps the thin linear bar).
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
- **Panel expanded id** (per-user server state, ADR-011): `expandedBlockId`
  is owned by `lesson_editor_state` (one row per (user, lesson),
  `GET/PUT …/editor-state`, `LESSON_VIEW` + readable). The panel store is
  the optimistic mirror (`open()`/`close()` apply instantly);
  `useLessonEditorStateSync` applies the server value once per lesson
  unless locally touched and persists toggles through a chained PUT
  (last-wins, responses never overwrite local state, failures surface as
  `syncError`). Never enters `lesson_document`: no `revision` bump, no
  document autosave, no 409, no publish pollution. Dock placement stays a
  per-browser localStorage preference.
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

### Dynamic Flow — Push-Down / Pull-Up + expanded drag lock

Universal, type-agnostic vertical flow for ANY block type (Audio, PDF, Text,
Image, …):

- **Pure shift** (`shiftBlocksBelow` in `model/blockLayout.ts`): given the
  changed block id and `deltaHeight`, every block with
  `position.y > anchor.y` moves to `newY = currentY + deltaHeight`, `x`
  unchanged. Immutable, no-op (same reference) for unknown ids, zero /
  non-finite deltas, or nothing below.
- **Store** (`applyBlockHeightDelta` in `model/editorStore.ts`): applies the
  pure shift to the canonical document in ONE revision bump (regular
  autosave) with debounced history (live resize frames collapse into one
  undo step, the typing precedent). Full no-op under readOnly.
- **Live wiring** (`CanvasViewport`): a resize gesture whose height axis
  moves shifts the blocks below per-frame by the exact delta (per-gesture
  baseline ref, so rapid frames never double-shift); width-only frames never
  shift. Panel open/close deliberately does NOT move positions (the expanded
  PDF node is hidden and the panel is a flex sibling — no canvas overlap).
- **Settle poll:** placements bake pre-measure floors while the live DOM
  renders taller (player chrome, placeholder + controls) — a single
  toggle-time pass often reads stale heights (hidden nodes measure
  nothing), so a bounded `createSettlePoll` keeps re-checking with settled
  measurements until the diff is empty AND every chain block is measured
  (manual overlay sizes count as settled) or the frame cap hits — never
  infinite. Empty diffs commit nothing; cleanup cancels on lesson
  switch/unmount/StrictMode replay. Non-expanded PDFs let live
  measurements win (`live ?? 48`), same render-truth rule as every other
  type.
- **Expanded drag lock** (`deriveStableNodes(..., expandedBlockId)`): the
  expanded block's node gets `draggable: false` + the `nodrag` wrapper class
  (part of the node stability key — expand/collapse rebuilds exactly that
  node once).
- **Strict below-anchor placement** (`placeBelowRect` + `VERTICAL_FLOW_GAP`,
  used by the palette `insertAfterSelection` and the canvas Add flow):
  the anchor is the explicit selection, else the LAST canvas block
  (`findAnchorBlock` — pinned AUDIO skipped, `null` on empty documents).
  The new block is placed EXACTLY at `newX = prev.x`,
  `newY = prev.y + prev.currentHeight + GAP` with NO collision-escape
  search on the anchor path (any escape on a mis-estimated height throws
  the block hundreds of pixels away; the anchor is the last block, so the
  spot is free by construction). AUDIO docks tighter (`AUDIO_ANCHOR_GAP` =
  16: a player below a collapsed PDF strip lands at `anchor.y + 48 + 16`);
  every other type uses `VERTICAL_FLOW_GAP` (24). `currentHeight` = live
  measurement → overlay size → compact `COLLAPSED_PDF_HEIGHT` (48) for a
  compact PDF anchor (non-expanded placeholder or panel-collapsed dock) →
  per-type floor. The cascade survives only on the anchor-less path (empty
  document).
- **AUDIO drag zones (split, the PDF precedent):** the node frame and empty
  areas drag the canvas node (`draggable: true`, no `nodrag` on the editor
  root); only the player subtree carries `nodrag nopan`, so transport
  gestures never start a drag. The asset-less dropzone is draggable with a
  press-travel guard (`DROPZONE_DRAG_SLOP` = 8, the TextNode precedent), so
  a drag never pops the file picker on release.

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

Key state: document, selectedBlockId, selectedBlockIds, focusedBlockId, isDirty, revision, readOnly, history (document-level undo/redo)

**Key invariants:**
- MAX_BLOCKS = 128
- HistoryManager cap = 200 entries (debounced typing collapses into one step)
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
- Drawing commits are part of the document-level undo/redo history (in-memory only, reload drops history)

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

- Undo/redo is document-level (shared HistoryManager); no per-feature stacks.
- Single DRAWING block per lesson (V1 design).
- EXCALIDRAW and CALCULATOR are registered but disabled.
- CanvasViewport has TODO: "clean up diagnostic audit blocks".
