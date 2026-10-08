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
