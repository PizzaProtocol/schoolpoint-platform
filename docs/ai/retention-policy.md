# Architectural Decision — MediaAsset Lifecycle & FK Dependency (Retention / Controlled Purge)

Status: ARCHITECTURE DECISION READY — BLOCKED at physical-deletion level (not resolved here)
No code, DB, migration, build, test, runtime, or file deletion performed.

## 1. Problem Statement (Evidence)

From `AdminMediaAssetHardDeleteService` audit trace (actual DB error for ID 523):

- Postgres error: `violates foreign key constraint "fk_pdf_exercise_documents_media_asset"`
- `media_asset_id = 523` referenced by `pdf_exercise_documents` row `f3112e19-1335-4d17-908b-0b0d4f4b0518`
- That PDF row has `is_deleted = true`, `exercise_id = 106`
- `media_asset_id BIGINT NOT NULL` in V178; `media_asset_id BIGINT NOT NULL` in V193
- Entity `PdfExerciseDocumentEntity`: `@JoinColumn(name = "media_asset_id", nullable = false)`
- Same for `ExerciseAudioDocumentEntity`
- Soft delete (`deleted_at`, `is_deleted`) does NOT alter `media_asset_id`
- SQL `DELETE FROM media_asset WHERE id = 523` fails because FK row remains with non-null value

Conclusion (FACT): physical deletion blocked by `NOT NULL` FK, not by missing cleanup logic.

## 2. Root Cause (Evidence)

Root cause: `media_asset_id` is mandatory in both PDF and Audio tables. Soft delete preserves the FK. The cleaner deliberately does NOT remove or nullify the FK (ADR B policy). Therefore any MediaAsset with an existing PDF/Audio row — active or soft-deleted — cannot be physically deleted without either:
- Changing schema to allow NULL / archive (migration required — out of scope)
- Deleting the PDF/Audio document row (violates domain rules — out of scope)
- Changing FK to `ON DELETE CASCADE` / `SET NULL` (forbidden — out of scope)

No hidden workaround exists in current code.

## 3. Lifecycle Map (Current, Evidence-Based)

### Active / Creation
- User uploads file → `MediaAsset` created (media subsystem)
- PDF/Audio document created referencing `media_asset_id` (education subsystem, V178/V193)
- Document linked to `Exercise`; exercise linked to `Lesson`/`Activity`
- `LessonDocument` (DRAFT or PUBLISHED) may contain JSONB `data.assetId = storageKey`

### Soft Delete (Current Supported Path)
- Admin deletes MediaAsset → `cleanDependencies()` (REQUIRED) cleans DRAFT JSONB only
- PDF/Audio `markDeleted()` NOT called (cleaner removed this)
- `is_deleted = true`; `deleted_at = NOW()`; FK preserved
- `delete()` / `bulkDelete()` compute `ReferenceCounts` (PDF + Audio physical FK + JSONB active links)
- If any reference remains → `StorageConflictException` (2-arg: message + `Map` details); `MediaAssetConflictAuditService` records via `REQUIRES_NEW`; main tx rolls back
- Only when `totalReferences() == 0` → file deleted (`mediaStorage.delete`), DB row deleted

### Hard Delete Blocked (Current Reality)
- Any remaining PDF/Audio row (even `is_deleted = true`) counts in `countPhysicalPdfReferences()` / `countPhysicalAudioReferences()` (no `is_deleted` filter)
- PUBLISHED JSONB links count via `countActiveReferences()` (native SQL with JSONB containment)
- DRAFT JSONB links cleaned; if fully cleaned, count drops; if some remain (e.g., multiple links), block remains
- Physical deletion never performed when dependencies exist

### GC (Garbage Collector — Education layer)
- `MediaAssetGarbageCollector` scans by `is_deleted = false` and `orphaned_at` threshold
- Does NOT handle retention/purge of dependent PDF/Audio records
- If a MediaAsset is soft-deleted but blocked by PDF/Audio FK, GC may attempt file deletion — separate risk documented below

### Student History / Attempts
- `PdfExerciseAttempt` and related tables reference `pdf_exercise_document_id`, not `media_asset_id` directly
- Removing PDF/Audio document (not permitted) would break attempt references
- Keeping PDF/Audio row preserves history
- PUBLISHED lesson snapshots contain JSONB references; must not be edited (immutable)

## 4. Option Comparison

### Variant A — Schema Evolution (Nullable FK + Archive)
- Change `media_asset_id` to `NULL` allowed; possibly add archive table / storage; create retention mechanism
- Pros: allows full hard delete after archive/retention; preserves binary independently; can support purge
- Cons: requires new Flyway migration (V199+); changes domain model (`optional = true` in entity); requires validation that all consumers handle NULL; requires archive mechanism design; product approval needed; risk to existing data if not backward compatible
- Verdict: REJECTED for current scope; only viable if product approves schema change and archive mechanism

### Variant B — Controlled Purge (separate lifecycle service)
- Separate service checks retention conditions; physically deletes PDF/Audio rows when safe (no student attempts, no published snapshot reference, no active exercise, binary preserved independently if needed)
- Pros: maintains FK integrity during active life; allows eventual cleanup; can be audited separately
- Cons: complex conditions; requires defining "safe" precisely; possible data loss if conditions wrong; requires new service + audit + potential new DB structures (retention deadline, status fields)
- Verdict: REQUIRES PRODUCT ARCHITECTURE APPROVAL; not implementable without separate design phase

### Variant C — Historical Snapshot / Archive (independent storage)
- Preserve binary in separate storage; decouple from FK-linked document; allow FK removal after archive
- Pros: preserves historical access; allows FK release; supports PUBLISHED immutability
- Cons: requires new storage subsystem; new entity/table; new API for historical retrieval; significant implementation cost; needs product approval for archive policy
- Verdict: REJECTED for current scope; needs separate architecture decision

### Variant D — Retention without physical purge (keep as-is)
- Soft-deleted PDF/Audio remain indefinitely; MediaAsset blocked indefinitely
- Pros: zero risk of data loss; zero schema change; simple to explain; audit clear
- Cons: accumulation of blocked MediaAssets and files; GC may repeatedly try and fail; administrative confusion ("why can't I delete?"); storage cost grows; no resolution pathway
- Verdict: CURRENT STATE — acceptable only with clear retention policy documentation, not sustainable as final state

### Recommended Strategy (this report)
Keep Variant B as future approved direction, with a documented interim retention policy, but do NOT implement without explicit product/architecture approval.

Interim policy (to document, not implement code for):
- Soft-deleted PDF/Audio records remain in `pdf_exercise_documents` / `exercise_audio_documents` with `media_asset_id` preserved.
- Their FK remains and correctly blocks `AdminMediaAssetHardDeleteService`.
- No automatic purge mechanism exists; admin must understand that hard delete is blocked until either:
  a) All PDF/Audio dependencies are removed (not permitted by domain rules without separate purge approval), OR
  b) A separate approved purge/retention mechanism is implemented.
- GC should treat blocked assets as non-deletable (current behavior correct; no change needed).
- Audit must clearly distinguish `soft_deleted` (0 for PDF/Audio since cleaner no longer performs soft delete) from `references_before/after` (actual FK counts).

## 5. Conditions for Safe FK Release (future — not current implementation)

To allow safe physical deletion of a MediaAsset with PDF/Audio dependencies, ALL of the following must be true (future policy, requiring product approval):

For PDF:
- `pdf_exercise_documents.is_deleted = true` (already true for problem case)
- No active `PdfExerciseAttempt` references to this PDF document (check `PdfExerciseAttempt` table)
- No `PdfExerciseField` or `PdfExerciseAnnotation` references needed for historical viewing (if historical viewing requires them)
- No `PUBLISHED` `LessonDocument` JSONB reference to this `media_asset_id`
- No `Exercise` still active (parent not deleted) using this PDF — OR confirmed that historical viewing does not require original file access
- Binary file either preserved in archive storage (if archive mechanism approved) OR explicitly approved for deletion
- Document recovery is either impossible (confirmed no value) or handled by archive mechanism

For Audio:
- `exercise_audio_documents.is_deleted = true`
- No historical playback references (if any exist; need verification from audio lifecycle services)
- No PUBLISHED JSONB reference
- Binary preserved or approved for deletion

Note: These conditions are NOT checked by current code; no purge mechanism exists. Implementing them requires new service, new audit events, possibly new DB fields (`retention_deadline`, `purge_eligible`, `archive_path`), and product/legal approval.

## 6. Separate Risk — Physical File Deletion

As documented previously: `mediaStorage.delete()` is outside PostgreSQL transaction. If `bulkDelete()` deletes file for asset 1, then fails on asset 2 (conflict), DB rolls back (asset 1 DB row restored), but file for asset 1 is gone. This is an architectural limitation, not addressed by ADR B. Must be mentioned in operational docs.

## 7. Implementation Plan (Future — NOT EXECUTED)

If product/architecture approves Variant A or B, phases could be:

Phase 1 (Architecture): Define retention policy; approve archive or purge mechanism; design new entities/status fields if needed.
Phase 2 (Migration): Add nullable FK or new archive table; migrate existing data; update entities.
Phase 3 (Service): Implement Controlled Purge or retention check in `AdminMediaAssetHardDeleteService` / new service.
Phase 4 (Audit): Add audit events for purge/retention transitions.
Phase 5 (GC): Update GC to consider retention status.
Phase 6 (API): Update admin UI to show retention/purge status.

No implementation executed here.

## 8. Status Summary

- ADR B: preserved; not changed.
- All required fixes (cleaner, audit, reference counts, bulk result preservation, exception contract, JSON safety, propagation) completed and verified statically.
- Problem case (ID 523 with soft-deleted PDF FK) correctly blocked by current architecture; this is expected behavior, not a bug.
- Architectural recommendation: preserve current blocking policy; document limitation; require separate approval for any purge/archive/change.
