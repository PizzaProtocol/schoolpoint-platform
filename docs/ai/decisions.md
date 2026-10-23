# Architecture Decisions

## ADR-001 — PBAC (Permission-Based Access Control)

**Status:** Accepted

**Context:** SchoolPoint needs fine-grained authorization beyond simple roles. A permission does not automatically grant access to every object.

**Decision:** Implement Permission-Based Access Control with 160+ granular permissions, role-based assignment, direct user assignments, time-bound grants, and object-level authorization.

**Consequences:**
- Every endpoint must specify required permission(s)
- Object-level authorization is mandatory for user-owned content
- SYSTEM_ADMIN gets all permissions dynamically (bypasses role_permissions table)

**Source:** Current implementation (PermissionCode.java, PermissionService.java, permission-catalog.yaml)

## ADR-002 — Copy-on-Write for Published Programs

**Status:** Accepted

**Context:** Editing a published program should not mutate the published version.

**Decision:** When editing a published program, create a working draft via `copied_from_program_id`. Only one active draft per program is allowed (enforced by unique partial index).

**Consequences:**
- Published content is immutable until explicitly updated
- Drafts are isolated from published versions
- education_program.copied_from_program_id FK enables traceability

**Source:** V135 migration, content-editor.service.ts

## ADR-003 — Server-Driven Navigation

**Status:** Accepted

**Context:** Navigation menu structure needs to be configurable per workspace and filtered by user permissions.

**Decision:** Navigation tree is served by backend via GET /api/navigation, filtered by user's effective permissions and workspace membership. Client augments with education/developer sections.

**Consequences:**
- Navigation changes don't require frontend deployment
- Permission-based filtering ensures users only see accessible items
- ETag support enables efficient caching

**Source:** NavigationService.java, navigationApi.ts

## ADR-004 — Versioned Lesson Documents with JSONB AST

**Status:** Accepted

**Context:** Lesson content needs structured storage with versioning and optimistic locking.

**Decision:** Store lesson content as JSONB AST in lesson_document table. Each block has UUID, type, version, position, and type-specific data. Optimistic locking via documentVersion.

**Consequences:**
- Flexible block-based editor architecture
- Supports multiple content types (text, math, drawing, image, etc.)
- Optimistic locking prevents concurrent edit conflicts

**Source:** lesson_document table (V139), editorStore.ts, adapters.ts

## ADR-005 — Hash-Chain Audit Trail

**Status:** Accepted

**Context:** Audit records must be tamper-evident.

**Decision:** Chain audit events with SHA-256 hashes. Each event includes hash of previous event + its own data. Singleton chain state row with pessimistic locking.

**Consequences:**
- Tamper detection is possible by verifying chain integrity
- Sequential write bottleneck (pessimistic lock on chain state)
- Audit failures are silent (business operations succeed even if audit fails)

**Source:** AuditHashChainService.java, audit_events table

## ADR-006 — Workspace-Based Routing

**Status:** Accepted

**Context:** Different user roles need different UI experiences.

**Decision:** 6 workspaces (system, admin, content, teacher, student, parent), each with its own route tree, lazy-loaded. Workspace derived from primary role.

**Consequences:**
- Clean separation of role-specific UIs
- Role-to-workspace mapping is 1:1 (single primary role)
- No mechanism for cross-workspace access without role change

**Source:** WorkspacePolicy.java, WorkspaceDefinition.ts

## ADR-007 — Plugin-Based Block Registry

**Status:** Accepted

**Context:** Lesson editor needs to support multiple block types with extensibility.

**Decision:** Register block types via defineBlock<TType>() with type inference. BlockDefinition includes createDefault, render, and optional editor component.

**Consequences:**
- Adding new block types requires only defining a BlockDefinition
- Type-safe dispatch without switch statements
- MAX_REGISTRY_ENTRIES = 64 (defense-in-depth)

**Source:** blockRegistry.ts, registry/index.ts

## ADR-008 — ML IMAGE Field Detector as Shadow Candidate Provider

**Status:** Accepted (Stage 1: infrastructure + shadow/benchmark; no production switch)

**Context:** The universal OpenCV IMAGE detector misses some real checkboxes
(6 visual boxes partially detected) while geometric heuristics approach their
limit. A second independent detector is needed, with objective comparison
before any production decision.

**Decision:**
- IMAGE-only `ImageFieldDetector` protocol with pluggable providers:
  `OpenCVImageFieldDetector` (production) + `MLImageFieldDetector` (shadow).
- ML inference via ONNX Runtime (MIT, commercial-friendly) on exported
  `model.onnx`; no PyTorch/Paddle runtime in the production image.
- Training framework for Stage 2: MMDetection 3.x + RTMDet-tiny/YOLOX-nano
  (Apache-2.0). Rejected: Ultralytics (AGPL-3.0 commercial risk), Detectron2
  (no clean ONNX export, weak Python 3.12 story). Reserve: PaddleDetection.
- Shadow precedence: `ML_FIELD_DETECTOR_SHADOW=true` always wins; pool
  inclusion requires `ENABLED=true,SHADOW=false` + benchmark evidence.
- Dataset/training contracts in `docs/ai/dataset-image-fields.md`.

**Consequences:**
- OpenCV behavior byte-identical when ML is disabled/unavailable
- PDF pipeline never imports the ML provider
- Benchmark (OpenCV vs ML vs combined) gates any production activation

**Source:** `pdf-detector-service/app/detectors/image/`, `app/benchmark/image_benchmark.py`

## ADR-009 — Authenticated Audio Streaming via MediaSource + Client-Side Peaks

**Status:** Accepted

**Context:** `GET /api/v1/assets/{assetUuid}/stream` (Phase 2) supports HTTP
Range, but playback cannot use it from a plain `<audio src>`: backend
authentication is a stateless `Authorization: Bearer` header
(`JwtAuthenticationFilter`, `SessionCreationPolicy.STATELESS`), and media
elements cannot attach request headers. `useLessonAsset` documents the same
limitation for image/PDF previews and works around it with a blob URL, which
buffers the whole asset before playback.

**Decision:**
- **Transport:** Media Source Extensions. `fetch` owns the request (same
  `Authorization` + `X-School-Id` headers as `ApiClient`, same 401 logout and
  403 `forbiddenErrorBus` side effects), and response chunks are appended to a
  `SourceBuffer` while the body is still arriving. Playback starts after the
  first segment; the JS heap never holds the whole asset.
- **No `Range` header:** the transport consumes the progressive `200` response.
  Explicit per-chunk ranges would require reading `Content-Range`, which is not
  CORS-safelisted and is invisible without `Access-Control-Expose-Headers`
  (the backend exposes none). Range stays the backend contract for a future
  seek-ahead client.
- **Renderer:** wavesurfer.js 8.0.1 (BSD-3-Clause, recorded in
  `THIRD_PARTY_LICENSES`), dynamically imported and used for waveform rendering
  and click/drag seeking only. It is constructed WITHOUT a URL, with precomputed
  `peaks` + `duration` and the transport's `<audio>` as `media`, because
  `load(url)` downloads the whole file and `Player.setSrc` would otherwise
  detach the MediaSource.
- **Peaks:** pluggable `PeaksProvider`. Phase 3 ships only the client-side
  provider (one deferred fetch, `OfflineAudioContext` decode at 8 kHz,
  downsampled to 2000 buckets, 24 MB budget, small LRU cache, flat-waveform
  fallback). No server-side peaks, waveform storage or transcoding exist.
- **No fallback path** to wavesurfer's full-file fetch or to a blob URL.

**Consequences:**
- Long recordings stream and play progressively instead of downloading first
- Requires a browser/container combination that supports MSE
  (`MediaSource.isTypeSupported`); unsupported formats surface a localized
  message instead of a silent failure
- Playback state stays ephemeral UI state; the player is reusable and knows
  nothing about the lesson editor
- Server-side peaks can replace the provider without touching the adapter or UI
- Lesson/Exercise AUDIO integration remains out of scope

**Source:** `frontend/src/shared/audio/`, `MediaAssetController`,
`AudioStreamAccessPolicy`, `frontend/src/shared/api/endpoints.ts`

## ADR-010 — AUDIO Lesson Block in the Document Contract

**Status:** Accepted

**Context:** ADR-009 built a reusable authenticated player, but a lesson
document had no way to reference an audio asset. The block type list is a
closed contract on BOTH sides: the backend `BlockType` enum, the
`lesson-document.json` `type.enum` (`additionalProperties: false`,
`DocumentSchemaValidator`), `BlockRegistry`, `MeaningfulContentPolicy` and
`BlockAssetKeys.extract`. A frontend-only AUDIO block is therefore impossible:
`BlockRegistry.validateBlock` rejects the unknown type, and
`payloadToDocument` silently drops the block on reload.

**Decision:**
- Extend the document contract additively with `AUDIO`, mirroring IMAGE/FILE:
  `BlockType.AUDIO`, `block-audio.json` (`assetId` UUID required, optional
  `title`, `additionalProperties: false`), `AssetRefValidator("AUDIO", false)`,
  a `BlockRegistry` entry with `enabled/publishable/meaningful = true`, and a
  `MeaningfulContentPolicy` case (an audio-only lesson is publishable).
- Store the reference under `data.assetId` holding the asset UUID — the existing
  IMAGE/FILE convention — not `assetUuid`, which is only the storage-key name
  used by the media endpoints. A new field name would have required a second
  validator and diverged from `AssetRefValidator`.
- Add AUDIO to `BlockAssetKeys.extract`. This is a **security** requirement,
  not bookkeeping: `LessonDocumentCommandService` and
  `LessonDocumentPublicationService` feed it to `MediaAssetOwnershipGuard`, so
  omitting AUDIO would have let a document reference an asset that belongs to
  another lesson.
- Reuse the existing media endpoints and upload flow unchanged; no new
  controller, no migration (documents are stored as JSON), no auth change, no
  waveform/transcoding work.
- `document-export` deliberately keeps AUDIO unmapped (`null`, like DRAWING
  and the reference blocks) and Exercise audio stays out of scope.

**Consequences:**
- A lesson can store, autosave, reload and publish an audio reference
- Frontend/backend parity is enforced by
  `registry/backendParity.test.ts`, which parses the Java enum directly — enum
  order, the frontend `LESSON_BLOCK_TYPES` union and the registry registration
  order must stay identical (note: Javadoc comments in `BlockType.java` must not
  contain `}`, the parser stops at the first one)
- Each canvas AUDIO node hosts the registry editor permanently, so the player
  must stay mounted and playback must never mutate editor state
- Audio is absent from PDF/document export until that mapper is extended

**Source:** `backend/.../document/BlockType.java`, `block-audio.json`,
`BlockRegistry`, `SimpleBlockValidators`, `MeaningfulContentPolicy`,
`BlockAssetKeys`, `MediaAssetOwnershipGuard`,
`frontend/src/features/lesson-editor/blocks/audio/`,
`frontend/src/features/lesson-editor/components/AudioNode.tsx`

## ADR-011 — Per-User Lesson Editor State (Expanded PDF Panel)

**Status:** Accepted

**Context:** The expanded PDF panel (`expandedBlockId`) lived in per-browser
localStorage and could not restore cross-device. Two candidate homes:
(a) a per-block flag in the shared `lesson_document` JSONB (like AUDIO
`pinned`), (b) a dedicated per-user store.

**Decision:** Per-user ownership in a dedicated `lesson_editor_state` table
(V194: at most one active row per (user, lesson), `expanded_pdf_block_id`
UUID-string NULL, FK→lesson ON DELETE CASCADE, missing row = collapsed),
served by `GET/PUT /api/v1/topics/{topicId}/lessons/{lessonId}/editor-state`
(`LESSON_VIEW` + readable lesson; userId always from authentication, never
from the request — no IDOR by construction).

**Why not the shared document:** the draft is versioned shared content —
every PUT bumps `documentVersion`, feeds optimistic locking (409),
deep-copies into immutable PUBLISHED snapshots and is evaluated by
`MeaningfulContentPolicy`. A personal viewer state stored there would churn
versions on every expand/collapse, trigger conflicts between co-authors,
leak into publications, and let one user's navigation clobber another's
(last-writer-wins). `user_preferences` was rejected too: one global row per
user, no lesson dimension.

**Why not localStorage:** it cannot sync between devices (the required
behavior) and is silently wiped by the hydration-gap auto-collapse.

**Consequences:**
- Expand/collapse never touches `lesson_document`: no `revision` bump, no
  document autosave, no 409, no publish pollution
- Cross-device restore for every user with `LESSON_VIEW`; co-authors never
  fight (each owns their row; same-user concurrent PUTs are serialized by an
  atomic native upsert, last-wins)
- Frontend keeps an optimistic mirror (`pdfPanelStore`); server value
  applies once per lesson unless locally touched; responses never overwrite
  local state; chained PUTs preserve toggle order; failures surface as
  `syncError` and retry on the next toggle
- `audio.pinned`/order stay in the shared document (authored placement,
  intentionally shared — the `pinned` precedent is unchanged)

**Source:** `V194__create_lesson_editor_state.sql`, `LessonEditorState`,
`EducationLessonEditorStateRepository` (native upsert),
`LessonEditorStateService`, `LessonEditorStateController`,
`frontend/.../lesson-editor/api/lessonEditorState*.ts`,
`hooks/useLessonEditorStateSync.ts`, `model/pdfPanelStore.ts`

## ADR-012 — PDF Panel Visual Mode Stays Local (Next to Dock)

**Status:** Accepted

**Context:** Reloading a lesson always reopened the PDF panel in the normal
40% split even when the user left it maximized (takeover) or collapsed
(header strip): only `expandedPdfBlockId` (server) and `dock` (localStorage)
were persisted, while `isMaximized`/`isCollapsed` were reset on every
`bindLesson` by design. The server snapshot carries no mode field, so no
late response could restore it either.

**Decision:** Persist the visual mode (`normal`/`maximized`/`collapsed`,
derived solely from the mutually exclusive flags) in the existing per-lesson
localStorage entry next to `dock` (`{ dock, panelMode }`); `bindLesson`
applies it immediately. `open()` never touches the flags, `close()` forgets
the mode back to `normal`. No backend/migration/API change.

**Why not the server (`lesson_editor_state`):** the mode is
viewport-dependent presentation chrome — the same layer as the `dock`
precedent, which is local by design. All required scenarios (reload,
reopen, new tab, re-login — localStorage survives logout) are same-browser;
a server mode would need its own last-wins machinery duplicated from the id
sync, and would couple restore to the editor-state endpoint's availability.
Cross-device mode sync is a documented non-goal: a fresh browser restores
the expanded id (server) in the normal split.

**Consequences:**
- Wide→wide, compact→compact across reload/reopen/new tab, deterministically
  (synchronous store + storage writes; the server id arrival cannot clobber
  the mode because `open()` keeps the flags and the server carries no mode)
- Legacy/modeless/garbage entries default to `normal` (previous behavior —
  no visual jump on upgrade)
- No `lesson_document` churn, no new table/column/endpoint, `useLessonEditorStateSync` untouched

**Source:** `frontend/.../lesson-editor/model/pdfPanelStore.ts`,
`model/pdfPanelStore.test.ts` (prepared, not run per verification scope)

## ADR-013 — Exercise Audio Sidecar for Interactive PDF

**Status:** Accepted

**Context:** Interactive PDF exercises need audio (listening tasks), but an
Exercise has no Canvas by product decision, so the Lesson AUDIO block
(ADR-010, document JSONB) does not apply. Requirements: authoring without a
second CRUD, student-safe reads, one-track playback, and uninterrupted
playback across the card/fullscreen-dialog boundary (`PdfFullscreenPortal` +
`usePdfFullscreenStore`, where card and `InteractivePdfFullscreenEditor` are
different mount locations).

**Decision:**
- **Model:** `Exercise 1:N ExerciseAudioDocument` sidecar (V193), mirroring
  the `PdfExerciseDocument` pattern without pages/fields and with NO
  `question_id`. Binary stays in `MediaAsset` (lesson-less `AUDIO`, enforced
  via `BlockAssetTypes`); the row holds only the reference + `title` +
  `sort_order`. Soft-delete only; active rows protect the asset in
  `MediaAssetReferenceService`/GC (scan ignores parent exercise state, so
  delete/restore of the exercise preserves audio). Reorder is
  `last-write-wins` with server-side full-set validation, no list versioning.
- **Authoring:** single `ExerciseAudioSection` + `useExerciseAudioDocuments`
  reused in `ExerciseEditorPage` and in the `PdfQuestionComposer` «Аудио» tab
  (PDF editor stays mounted, CSS-hidden). Attach picker
  (`GET …/available-audio-assets?search=`, same edit-gate as attach, same
  availability rule, `alreadyAttached` UX flag; manual UUID kept as a secondary
  path for cross-exercise copy) + `POST …/attach`; the server re-validates
  existence, `AUDIO` type, lesson-less context and per-user availability —
  UUID knowledge alone grants nothing. Duplicate references to one asset
  are allowed.
- **Student:** dedicated `GET …/audio-documents/student-list`
  (`EXERCISE_VIEW or QUESTION_ANSWER`, same visibility predicate as PDF
  student-documents — no second endpoint per component); read-only
  `ExerciseAudioPlaybackPanel` outside the PDF page subtree using the existing
  player and streaming transport; audio never enters answer structures.
  `AudioStreamAccessPolicy` gains the exercise branch (active reference +
  visible exercise, deny-by-default).
- **Playback:** `exerciseAudioPlaybackCoordinator` (module singleton) pauses
  other tracks position-preservingly; lesson audio blocks never register.
- **Fullscreen:** `ExerciseAudioSessionHost` owns the single panel instance
  per card and transplants its stable container between the card anchor and
  the fullscreen target (`appendChild`, the `LessonPdfHost.useStablePortalBox`
  precedent) — one player instance, no remount, no re-download, no duplicate
  active instance. Pinned lesson audio (`pinned-audio-pdf-panel.md`) is
  untouched: a different subsystem with a different boundary.

**Consequences:**
- No duplicate entities, tables, services, APIs, players or transports;
  `pdf_exercise_documents`/`pdf_exercise_fields` unchanged; answer checking
  and PDF field logic unchanged.
- Authoring and solve share one query key per exercise (no duplicate fetches);
  page switches and fullscreen transitions never recreate players.
- Student reads and streaming stay object-authorized end-to-end; frontend
  checks remain UX-only.

**Source:** `ExerciseAudioDocumentEntity` (V193), `ExerciseAudioService`,
`ExerciseAudioController`, `AudioStreamAccessPolicy`,
`MediaAssetReferenceService`, `MediaUploadService.uploadExerciseAudio`,
`exerciseAudioDocument.api.ts`, `useExerciseAudioDocuments.ts`,
`ExerciseAudioSection.tsx`, `PdfQuestionComposer.tsx`,
`ExerciseAudioPlaybackPanel.tsx`, `ExerciseAudioSessionHost.tsx`,
`exerciseAudioPlaybackCoordinator.ts`, `InteractivePdfCard.tsx`,
`InteractivePdfFullscreenEditor.tsx`, `SchoolPointAudioPlayer.tsx`
(`onPlaybackHandleChange` bridge)

## ADR-015 — EPUB Books in the Lesson Editor ( Unified Document Panel )

**Status:** Accepted (implemented, NOT run: no tests/builds/lint executed per task scope)

**Context:** Lessons need book reading (EPUB) with the same lifecycle as
PDF: upload → canvas block → panel reading → personal progress → restore
after reload. Constraints: no new AssetType, no second panel, no personal
state in the shared document, no PDF-entity reuse for chapters, backward
compatibility of existing PDF lessons and `expanded_pdf_block_id`.

**Decision:**
- **Engine:** `epubjs@0.3.93` (BSD-2-Clause, last stable; ships its own
  TS types; scripted book content sandboxed via `allowScriptedContent:
  false`, XSS fixed since 0.3.89) + `jszip@3.10.2` (MIT, for the agreed
  ZIP-layer; epub.js also depends on jszip ^3.1.5 — the direct 3.10.2
  satisfies it). No `react-pdf`/`pdf-form` reuse: a book has chapters, not
  fixed pages. Compatibility: pure-JS ESM/CJS, React 19 / Vite 8 / TS ~6
  need no adapters (static `import ePub from 'epubjs'` + `import type` under
  `verbatimModuleSyntax`).
- **Storage:** `AssetType.FILE` (PDF precedent, no `AssetType.EPUB`);
  `FileTypePolicy`: `.epub` → FILE, ZIP magic → `application/epub+zip`;
  full OCF validation in `EpubStructureValidator` (mimetype-first, exact
  `application/epub+zip` content, `META-INF/container.xml` + OPF rootfile
  presence, XXE-safe XML parse, no `..`/absolute paths, duplicate rejection,
  caps: 2000 entries / 200 MB total / 50 MB per entry) before storage write;
  shared 50 MB FILE budget unchanged (`media.yml` untouched).
- **Document model:** `BlockType.EPUB` + `block-epub.json`
  (`additionalProperties: false`; required UUID `assetId`; optional `title`
  ≤255, `initialEpubLocation` ≤2048) + `EpubBlockValidator` +
  `BlockRegistry` entry (enabled/publishable/meaningful) +
  `BlockAssetTypes` EPUB→FILE (ownership guard + save/publish validation
  reuse, no parallel auth) + `MeaningfulContentPolicy` (assetId non-blank).
  Export: explicit `UnsupportedOperationException` branch next to PDF/AUDIO
  (book export out of scope, frontend mapper skips with `null`).
- **Panel:** ONE active document (`expandedBlockId` + `expandedBlockKind`
  PDF|EPUB; open replaces). `pdfPanelStore` extended, not forked
  (`open(id, kind='PDF')` keeps every PDF caller working; historic names,
  testids and storage key kept). `LessonEpubHost` mirrors the
  `LessonPdfHost` lifecycle (key `{blockId, assetId}`, download via
  `downloadAssetBufferShared`, generation guard, stable-portal transplant
  into the same `PdfPanelDock`, destroy on unmount) with a book runtime
  (Book/Rendition, TOC, prev/next, ResizeObserver reflow — never rebuild).
- **State levels:** document (`assetId/title/initialEpubLocation`) vs
  `lesson_editor_state` V195 (`expanded_block_kind`, `expanded_epub_block_id`,
  `epub_location` ≤2048, legacy pdf column untouched, lazy default, forward-
  only rollback documented in V195) vs local chrome (dock/mode/sizes).
  Restore: saved progress → author position → book start; stale CFI falls
  through with a notice. Progress PUTs debounce 1500 ms; structural
  open/close PUTs stay immediate and keep the legacy body for PDF states.
  Close clears the progress slot (one slot, no history — reopening uses the
  author position).
- **Canvas:** `EpubNode` (PDF `PdfNode` precedent, free resize without
  `keepAspectRatio` — reflow content), kind `epub`, compact-strip geometry
  shared with PDF (`COLLAPSED_PDF_HEIGHT`/`EXPANDED_PDF_HEIGHT`), explicit
  `defaultBlockSizeForType` floor 260×200.

**Why not alternatives:** a second panel/store (rejected — spec forbids);
`AssetType.EPUB` (rejected — spec + PDF precedent); PDF entities for
chapters (rejected — different domain); progress in `lesson_document`
(rejected — ADR-011: versions/409/publish pollution); client re-validation
on open (rejected — single server check at upload, epub.js parses once).

**Consequences:**
- Old PDF lessons restore byte-identically (legacy rows read as PDF; PDF
  PUT bodies unchanged; panel chrome untouched)
- Book JS never executes; book bytes never enter the document; one network
  fetch per asset UUID; no revision/autosave churn from reading
- `LESSON_BLOCK_TYPES` order mirrors the backend enum (parity test);
  registry order matches (EPUB after PDF)

**Source:** `BlockType.java`, `block-epub.json`, `EpubBlockValidator`,
`EpubStructureValidator`, `FileTypePolicy`, `MediaUploadService`,
`V195__lesson_editor_state_epub.sql`, `LessonEditorState(Service)`,
`frontend/.../lesson-editor/blocks/epub/*`, `components/EpubNode.tsx`,
`model/pdfPanelStore.ts`, `hooks/useLessonEditorStateSync.ts`,
`components/PdfPanelDock.tsx`, `package.json` (`epubjs@0.3.93`,
`jszip@3.10.2`)

## ADR-016 — Readiness Counts Bindings; UI Labels Disambiguate Entities

**Status:** Accepted (implemented, NOT run: no tests/builds/lint executed per task scope)

**Context:** The lesson screen showed «Практика и задания (1)»,
«Активности (1)», five questions inside the Activity, and readiness
«1 из 3». Users read these as contradictory because three different
entities share one screen: Activity rows, Questions inside an Exercise,
and the readiness `actual`. Backend semantics were already fixed
(bindings, no DISTINCT, questions never fan out into `actual`).

**Decision:**
- Backend unchanged: `actual` = non-deleted Activity rows with
  `exerciseId OR exerciseReferenceId` (re-attach counts again,
  snapshot-only rows count, `authorReady` independent).
- Frontend disambiguates by labels only: «Активности (N)» stays the
  Activity count; «N вопросов» stays the per-Activity question chip;
  readiness progress is explicitly labelled «Упражнения для готовности:
  N из M» with the note «Учитываются привязанные упражнения.
  Количество вопросов внутри упражнения не увеличивает этот счётчик».
  Dashboard badge keeps rendering backend `readinessSummary` verbatim.
- No entity renamed in code or model; no counter meaning changed for
  visual coincidence.

**Consequences:**
- «1 из 3» with one 5-question Activity stays «1 из 3», but the UI now
  explains why (bindings, not questions).
- Detail panel and dashboard keep one shared backend formula; frontend
  never derives readiness.
- The panel additionally lists bound exercises from the cached activities
  query (title + `Вопросов: N` as secondary info, visual dedup by
  exercise, snapshot-only rows kept without a guessed deep-link);
  the deficit action links to the existing practice tab
  (`?tab=practice`), reusing the add scenario instead of duplicating it.

**Source:** `EducationActivityRepository.countExercisesByLessonId`,
`LessonReadinessService`, `LessonReadinessSummaryService`,
`LessonReadinessEvaluator`, `LessonReadinessPanel.tsx`,
`LessonReadinessBadge.tsx`, `LessonReadinessPanel.test.tsx`,
`LessonReadinessBadge.test.tsx`

## ADR-017 — Readiness Counts QUESTION_REFERENCE Blocks in the Active Draft

**Status:** Accepted (implemented)

**Context:** System readiness (`MIN_EXERCISES`) counted non-deleted Activity
rows bound to exercises (`EducationActivityRepository.countExercisesByLessonId`).
That measured the practice-attachments list, not what the author actually
placed in the lesson. Authors saw «1 из 3» while the editor already contained
the required questions, and the reverse when exercises were attached but the
editor was empty. ADR-016 documented and locked the bindings semantics and
added UI labels to explain the mismatch.

**Decision (supersedes the `actual` semantics of ADR-016):**
- `actual` = number of top-level `QUESTION_REFERENCE` blocks in the active
  DRAFT `lesson_document.content`. One block = 1 unit; the same question
  placed twice gives 2. Blocks count even if the source question/activity was
  deleted from the library. Nested mentions of the type in arbitrary block
  data are ignored.
- No active draft → `actual = 0`. Never substitute Activity counts or the
  published document.
- API contract field names are preserved (`minExercises`,
  `progress.exercises.{required, actual, satisfied}`); only the meaning of
  `actual` changes.
- Batch summary keeps the ≤3 SQL queries guarantee: one batch load of draft
  documents for `lessonIds` (`LessonDocumentRepository.findActiveDraftsByLessonIds`)
  + requirements + author confirmations. Counting happens in
  `QuestionReferenceCounter` (portable, H2/PostgreSQL).
- `EducationActivityRepository.countExercisesByLessonId` /
  `countExercisesByLessonIdsGrouped` are removed as unused.
- Frontend readiness panel labels the counter «Вопросы в содержимом урока»,
  deficit text «Добавьте ещё N вопросов в редактор урока», and no longer
  lists bound exercises inside the readiness section (the practice tab list
  is unchanged).
- ADR-016 is **not rewritten**; its UI-label part remains valid where
  applicable, its `actual` counting semantics are cancelled by this ADR.

**Consequences:**
- Empty editor + attached exercises with questions → `actual = 0`,
  `systemReady = false` when `required > 0` (locked by
  `emptyEditor_ignoresBoundExerciseActivities`).
- Repeated placements and broken links increment `actual`
  (`repeatedQuestionReferences_countPerBlock`).
- Publication status and `authorReady` stay independent.

**Source:** `QuestionReferenceCounter`, `LessonDocumentRepository`,
`LessonReadinessService`, `LessonReadinessSummaryService`,
`LessonReadinessEvaluator`, `LessonReadinessPanel.tsx`,
`QuestionReferenceCounterTest`, `LessonReadinessIntegrationTest`

## ADR-018 — SENTENCE_BUILDER Canonical Answer and Presentation Order Are Separate

**Status:** Accepted (2026-10-20)

**Context:** The authoring list was both the word bank and the canonical answer.
Dragging a word changed the checked answer; there was no way to persist a
deliberate student-facing word order. The student endpoint shuffled on every
request, so an authored order had nowhere to live.

**Decision:**
- `SentenceBuilderContent.tokens` stays the canonical answer; its order is what
  `SentenceBuilderAnswerEvaluator` checks.
- Add optional `SentenceBuilderContent.presentationOrder: string[]` (token ids)
  as a display-only permutation. It never participates in correctness.
- The authoring editor splits the two: drag, «Перемешать» and re-split write
  only `presentationOrder`; the canonical tokens/ids/texts stay unchanged.
  A fresh split starts with a shuffled non-identity order for 2+ tokens.
- Student delivery uses a valid `presentationOrder` as a fixed order. Legacy
  questions (field absent) and invalid stored values keep the historical random
  `SentenceTokenShuffler`; one token is returned as-is.
- Saving a legacy question without touching its order omits the field, so a
  mere edit does not silently switch it from random to fixed presentation.
- Backend validation requires an exact permutation when the field is present;
  the read path re-validates defensively before applying it.

**Consequences:**
- No SQL migration: `content_json` is JSONB and old rows deserialize with
  `presentationOrder = null`.
- Additive API/DTO change; old clients that omit the field keep working.
- The canonical answer cannot be changed by a UI gesture; changing the source
  sentence («Разбить на слова») is the only authoring path that replaces it.
- PDF export is out of scope and still orders tokens by id / ignores the
  presentation order.

**Source:** `SentenceBuilderEditor.tsx`, `sentenceBuilderUtils.ts`,
`QuestionComposer.tsx`, `questionPayload.ts`, `SentenceBuilderPlayer.tsx`,
`QuestionReferenceBlock.tsx`, `SentenceBuilderContent.java`,
`SentencePresentationOrder.java`, `SentenceBuilderContentValidator.java`,
`SentenceBuilderQuestionService.java`, `docs/ai/assessment.md`.
