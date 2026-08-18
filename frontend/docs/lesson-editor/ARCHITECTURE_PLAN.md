# Lesson Editor v1 — Frontend Architecture Plan

Date: 2026-08-09
Scope: authoring workspace for SchoolPoint lesson documents (backend contract: LESSON_DOCUMENT_RFC v3).

## 1. Audit summary

| Layer | Existing abstraction | Reuse |
|---|---|---|
| HTTP | `apiClient` (axios singleton; typed errors; auth + X-School-Id interceptors; upload/download) | yes |
| API registry | `API_ENDPOINTS` (central) + per-feature `*.api.ts` | extend |
| Queries | TanStack Query v5, feature keys, `enabled` gating, subtree invalidation | yes |
| State | zustand (`createWithEqualityFn`), selectors, no immer | yes (editor store) |
| Permissions | `usePermissions()` + `PermissionCode.LESSON_*` + `PermissionGuard`; 403 → ForbiddenError | yes |
| Notifications | `useNotifier()` (snackbar) | yes |
| Design system | `themes.ts` light/dark, `tokens.ts`, `ConfirmDialog` | yes |
| DnD | @dnd-kit sortable pattern (Program Structure) | yes |
| Upload/download | `apiClient.upload`/`download` — zero consumers today | first consumer |
| Rich text | none (no tiptap/prosemirror) | build own AST↔DOM editor |

## 2. Differences found vs task brief (backend wins — no backend changes)

1. Lifecycle endpoints are **not** `/api/v1/lessons/{id}/publish` but **`/api/v1/topics/{topicId}/lessons/{id}/publish|unpublish|archive|restore`** (LessonController).
2. Block `type` enum is UPPERCASE (`TEXT`, `HEADING`, ...) — the RFC example uses lowercase; the JSON Schema enum (actual validation) requires uppercase.
3. `LessonResponse` has NO `status` field → frontend cannot detect ARCHIVED on page load. Editor derives archived-readonly from mutations within the session and relies on backend rejection (403/400) as source of truth. Reported as contract gap.
4. `YOUTUBE` schema requires `url` (not just videoId); server normalizes `videoId`.

## 3. Document model (frontend)

Flat block list, discriminated union, no `any`:

```ts
LessonEditorDocument = { schemaVersion: 1; blocks: LessonBlock[] }
LessonBlock = TextBlock | HeadingBlock | QuoteBlock | CalloutBlock | DividerBlock | MathBlock | YoutubeBlock | ImageBlock | FileBlock
```

Block data mirrors backend `document-schema/*.json` (see `model/types.ts`). Inline AST:
`paragraph | text | link`, marks `bold|italic|underline|strikethrough|inlineCode`.

## 4. Registry

```ts
BlockDefinition<TData> = {
  type: LessonBlockType; label; icon; description;
  createDefault(): LessonBlock;
  render(block, view): ReactNode;      // editor-independent renderer
  editor?: { component };              // editing component
}
```
Central Map; future EXCALIDRAW/CALCULATOR registered via same API, absent in V1.

## 5. Editor state (zustand)

- `blocks: LessonBlock[]`, `selectedId`, `revision` (dirty counter)
- actions: insert/update/delete/move/duplicate/select
- per-block selectors (`useEditorBlock(id)`), immutably replaced arrays → only changed blocks re-render

## 6. Autosave

- 1200 ms debounce after `revision` change, trailing flush on unmount
- `expectedDocumentVersion` from last successful save response; initial = `draft.documentVersion` or `null`
- on success: `saved`, on conflict: `conflict` → ConflictDialog (Load server version | Keep my changes with explicit new expected version) — no silent overwrite

## 7. Files

See feature tree: `src/features/lesson-editor/` (api, model, registry, blocks, components, hooks). Design tokens from `shared/design-system/tokens.ts`; light/dark via MUI theme.