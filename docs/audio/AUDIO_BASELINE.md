# AUDIO Baseline — `feature/lesson-audio`

## 1. Baseline Identity

```text
Branch: feature/lesson-audio
Code baseline commit: c9a38e9a4dcc6746572bea1f43b147592bb5d0eb
```

The commit `c9a38e9a4dcc6746572bea1f43b147592bb5d0eb` is the code baseline for
Audio functionality: it is the HEAD from which `feature/lesson-audio` was
created and the reference point describing the state of Audio code below.

This document (`docs/audio/AUDIO_BASELINE.md`) is added by the next commit
(`docs(audio): add audio baseline`) and is itself **not** part of the code
baseline — it only describes it.

## 2. Purpose

This document:

- defines the initial Audio state on `feature/lesson-audio`;
- separates the already-implemented Audio work from future changes;
- serves as the reference point for subsequent Audio phases — every later
  Audio change is evaluated as a delta against this baseline.

## 3. Implemented Audio Infrastructure (backend)

Verified at the baseline commit.

- `MediaAsset` (`media/domain/model/MediaAsset.java`) — persistent media record.
  Audio has no dedicated storage entity; `AssetType.AUDIO`
  (`media/domain/model/AssetType.java`) is stored as a regular `MediaAsset`
  through the shared `MediaStorage`.
- `MediaStorage` (`media/application/service/MediaStorage.java`) with the V1
  filesystem implementation `LocalFileStorage`.
- `MediaUploadService` (`media/application/service/MediaUploadService.java`) —
  shared upload pipeline (UUID storage key → SHA-256 → `MediaAsset`).
- `MediaDownloadService` (`media/application/service/MediaDownloadService.java`)
  — read side (`requireAccessibleAsset`, `requireAccessibleAssetByStorageKey`).
- Ownership authorization — `MediaAssetOwnershipGuard`
  (`media/application/service/MediaAssetOwnershipGuard.java`) validates
  `assetId` references from document blocks (IMAGE/FILE/AUDIO/PDF) against
  lesson-scoped ownership; dedicated streaming policy
  `AudioStreamAccessPolicy` (`media/application/service/AudioStreamAccessPolicy.java`)
  allows only `AssetType.AUDIO` assets owned by a lesson readable by the user
  (reusable lesson-less assets are denied by default).
- Audio upload limit — 50 MB (`MediaProperties`: `AUDIO ≤ 50 MB`; enforced
  through `maxBytesFor(AssetType.AUDIO)`; covered by `MediaAudioUploadTest`).
- Audio streaming — `GET /api/v1/assets/{assetUuid}/stream`
  (`MediaAssetController.stream`, `@GetMapping("/assets/{assetUuid}/stream")`).
- Authorization — `LESSON_VIEW`
  (`@PreAuthorize("hasAuthority(...PermissionCode.LESSON_VIEW)")`) plus
  lesson-readability resolution inside `AudioStreamAccessPolicy`.
- Range requests — `MediaAssetController` streaming supports HTTP Range
  (covered by `MediaAssetStreamControllerTest`: Range matrix).
- Inline audio response — the stream endpoint returns the stored audio MIME
  type for in-browser playback (distinct from the download endpoint).

## 4. Frontend Audio Infrastructure

Verified at the baseline commit (`frontend/src/shared/audio/`).

- `wavesurfer.js` 8.0.1 (npm dependency, `frontend/package.json`;
  `THIRD_PARTY_LICENSES` entry) — used for waveform rendering and
  click/drag seeking only (`wavesurferAdapter.ts`).
- Authenticated streaming — `streamAuth.ts` (`buildStreamHeaders`) attaches
  auth to stream requests; `mediaStreamSource.ts` transports
  `GET /api/v1/assets/{assetUuid}/stream` (HTTP Range capable) into the
  player without exposing a plain blob URL.
- MediaSource transport — playback goes through `MediaSource`; wavesurfer is
  constructed **without** a `url` option because `Player.setSrc` would detach
  the MediaSource (`wavesurferAdapter.ts`).
- Client-side waveform generation — `clientSidePeaksProvider.ts`: one
  deferred authenticated fetch, decoded in-browser, downsampled to fixed
  buckets; waveform is a display aid only and never blocks play/pause/seek.
- `PeaksProvider` (`peaksProvider.ts`) — pluggable peaks interface; the
  baseline ships only the client-side provider.
- Decoding via `OfflineAudioContext` at 8 kHz
  (`DECODE_SAMPLE_RATE = 8000` in `clientSidePeaksProvider.ts`).
- 2000 waveform buckets (`WAVEFORM_BUCKETS = 2000` in `wavesurferAdapter.ts`,
  passed as `bucketCount` to the peaks provider).
- 24 MB budget / LRU (`MAX_SOURCE_BYTES = 24 * 1024 * 1024` aborts oversized
  peak downloads; `MAX_CACHE_ENTRIES = 8` evicts oldest-first in
  `clientSidePeaksProvider.ts`).

No server-side peaks endpoint exists in this baseline.

## 5. AUDIO LessonBlock

Verified at the baseline commit.

- `BlockType.AUDIO` (`education/domain/document/BlockType.java`) — audio block
  referencing an AUDIO asset in the media module.
- JSON Schema — `backend/src/main/resources/document-schema/block-audio.json`:
  `assetId` (required, UUID pattern) + optional `title` (`maxLength: 255`);
  `additionalProperties: false`. Bytes and waveform are not stored in the
  document; playback goes through `/assets/{assetUuid}/stream`.
- `assetId` — storage-key (UUID string) of the `MediaAsset`.
- Optional `title`.
- Validation — `SimpleBlockValidators.AUDIO = new AssetRefValidator("AUDIO", false)`
  (mandatory `assetId` UUID + optional title); enforced via `BlockRegistry`.
- `BlockRegistry` (`education/domain/document/BlockRegistry.java`) —
  `BlockType.AUDIO` entry (`enabled/publishable/meaningful`, validator
  binding). A frontend-only AUDIO block is impossible: unknown types are
  rejected on save.
- Meaningful-content policy — `MeaningfulContentPolicy`: AUDIO counts as
  meaningful only with a non-blank `assetId` (asset-less shells are not
  meaningful content).
- Asset ownership extraction — `BlockAssetKeys.extract` includes AUDIO
  `assetId` values, feeding `MediaAssetOwnershipGuard` on save/publish.

## 6. Lesson Editor Integration

Verified at the baseline commit (`frontend/src/features/lesson-editor/`).

- `AudioBlock` — `blocks/audio/AudioBlock.tsx`: block definition
  (`audioBlockDefinition`), `AudioBlockEditor`, `AudioBlockRenderer`;
  type `AudioBlock`/`AudioBlockData` in `model/types.ts`;
  `createAudioBlock` in `model/adapters.ts`.
- `AudioNode` — `components/AudioNode.tsx`: canvas node permanently hosting
  the registry editor (`AudioBlockEditor`); registered in `CanvasViewport.tsx`.
- Audio picker / upload — editor flow via `audioPickRequest.ts` and
  `lessonDocumentApi.uploadAsset` (palette insert → picker → upload →
  committed AUDIO block).
- Rendering — `AudioBlockRenderer` and `LessonDocumentRenderer` paths
  (publish/preview).
- Drag, resize, delete, duplicate — canvas node interactions plus
  serialize/clone/meaningful handling (`model/adapters.ts`, registry).
- Persistence / reload — save/reload round-trip of AUDIO blocks with `assetId`
  (sanitize/serialize in adapters).
- Multiple AUDIO blocks — supported; peaks cache is per-asset
  (`clientSidePeaksProvider`); playback handles are per-player.
- Canvas integration — `AudioNode` wiring in the lesson-editor canvas.
- Palette / toolbar — AUDIO available through the block palette/registry
  (`registry/index.ts`, `blockRegistry.ts`).
- Serialization — adapters (`sanitize`/`serialize`/`clone`) include AUDIO.
- Renderer — `LessonDocumentRenderer` AUDIO branch with asset-less guard.
- Publish — AUDIO participates in the publish flow; ownership enforced via
  `BlockAssetKeys` + `MediaAssetOwnershipGuard`.
- Preview — renderer preview path for AUDIO.
- Asset ownership protection — cross-lesson asset references rejected on
  save/publish via `BlockAssetKeys.extract` + `MediaAssetOwnershipGuard`.

## 7. Closed Fixes (part of baseline)

Already fixed at the baseline commit; regressions against these behaviors
must be treated as baseline violations:

1. AUDIO does not receive `focusBlock` on plain creation — fixed; plain
   insert must not steal editor focus.
2. Asset-less AUDIO works correctly in `readOnly` — fixed; empty shells are
   omitted/guarded in read-only rendering instead of mounting a player.
3. Renderer does not start a player without `assetId` — fixed; both
   `AudioBlockRenderer` and `LessonDocumentRenderer` guard against empty
   asset UUIDs before creating playback.

## 8. Known Findings / Out of Baseline (future work, NOT committed scope)

The following items are known findings only. They are **not** part of this
baseline and **not** an obligation for the next Audio phase:

- `assetType` validation at the ownership level (e.g. stricter
  audio-only enforcement where ownership is checked).
- Lazy loading of stream/peaks (defer network/decode until audible/visible).
- i18n instead of hardcoded RU strings in audio UI paths.
- Filename length normalization on audio upload/display paths.
- Separate latent focus paths (edge cases beyond the closed `focusBlock` fix).
- Export AUDIO (lesson/document export coverage for audio blocks).
- Other performance/quality improvements explicitly found during the prior
  audit (peaks tuning, transport hardening) — only as identified there.

These are recorded so future phases can prioritize them deliberately; none
of them is claimed as implemented.

## 9. Architectural Boundary

- This baseline concerns **Audio only**.
- Runtime state (playback position, peaks cache, transport handles) is **not**
  part of the persisted `LessonDocument`; only `assetId` (+ optional `title`)
  is persisted per AUDIO block.
- Audio reuses the existing media infrastructure (`MediaAsset`,
  `MediaStorage`, upload/download services, ownership guard); there is no
  separate Audio storage or asset entity.
- Further changes must stay **additive** relative to this baseline unless a
  dedicated phase explicitly requires an architectural change (with its own
  review/approval).
- PDF development is **not** part of this baseline document. PDF uses its own
  track (`BlockType.PDF`, FILE-type assets); nothing in this document constrains
  or describes PDF work, and PDF architecture must not be read into Audio.

## 10. Out of Scope

This document does **not** describe:

- PDF implementation (backend/frontend, PDF phases, PDF fixes);
- future Audio phases (no phase plan is defined here);
- roadmap or timelines;
- new requirements;
- hypothetical architectural decisions (no server-side peaks, no new asset
  model, no transport redesign is proposed or assumed).
