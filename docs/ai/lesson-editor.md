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

### Block Types (10 registered)

TEXT, HEADING, QUOTE, CALLOUT, DIVIDER, MATH, YOUTUBE, IMAGE, FILE, DRAWING

Disabled placeholders: EXCALIDRAW, CALCULATOR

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

### State Management (editorStore.ts, 912 lines)

Key state: document, selectedBlockId, selectedBlockIds, focusedBlockId, isDirty, revision, readOnly, drawingPast/drawingFuture

**Key invariants:**
- MAX_BLOCKS = 128
- DRAWING_HISTORY_LIMIT = 100
- `revision` drives autosave; `isDirty` is UI-only
- Unknown block ids silently ignored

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
