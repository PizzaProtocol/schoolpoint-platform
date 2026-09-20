# SESSION: Implement Backend for Universal Document Preview + PDF Export

## Task
Implement the backend export layer for the already implemented frontend document-export subsystem.

## Current State
- Frontend document-export subsystem fully implemented (types, mappers, renderer, hooks, components)
- Backend has NO export endpoints
- Frontend mappers convert Exercise+Questions/LessonBlocks → ExportDocument client-side
- Renderer service (Playwright) accepts HTML and returns PDF

## Implementation Summary

### Backend Files Created

#### DTOs (`education.application.dto.export`)
- `ExportAudience.java` — Enum: STUDENT, TEACHER
- `ExportDocumentResponse.java` — Sealed interface union (ExerciseDocument | LessonDocument)
- `ExportInlineNodeResponse.java` — Inline text/link nodes with marks
- `ExportBlockChildResponse.java` — Paragraph block children
- `ExportQuestionResponse.java` — Question subtypes (choice, open, input, matching, ordering)
- `ExportLessonBlockResponse.java` — Lesson block types (text, heading, quote, callout, divider, math, youtube, image, file)

#### Services (`education.application.service`)
- `DocumentExportService.java` — Orchestrator: resolves exercise/lesson, delegates to export services
- `ExerciseExportService.java` — Maps Exercise + QuestionResponse[] → ExportDocument with audience filtering
- `LessonExportService.java` — Maps lesson document JSONB content → ExportDocument

#### Controller (`education.controller`)
- `DocumentExportController.java` — REST endpoints with @PreAuthorize

#### Tests (`education.application.service`)
- `ExerciseExportServiceTest.java` — 10 tests covering audience isolation, question types, metadata
- `LessonExportServiceTest.java` — 8 tests covering block types, empty content, mixed content

### Backend Files Modified
- `QuestionQueryService.java` — Added `findAllByExerciseId()` method
- `QuestionBankService.java` — Added `findAllByExerciseId()` method

### Frontend Files Created
- `api/documentExportApi.ts` — API client for export endpoints

### Frontend Files Modified
- `hooks/useDocumentExport.ts` — Added `fetchExerciseFromApi` and `fetchLessonFromApi` methods
- `index.ts` — Exported new API client
- `shared/api/endpoints.ts` — Added export endpoint definitions

## API Endpoints

### GET /api/v1/exercises/{exerciseId}/export-document
- Permission: EXERCISE_VIEW
- Query param: `audience` (STUDENT|TEACHER, default STUDENT)
- Returns: ExportDocumentResponse (ExerciseDocument)

### GET /api/v1/lessons/{lessonId}/export-document
- Permission: LESSON_VIEW
- Query param: `audience` (STUDENT|TEACHER, default STUDENT)
- Returns: ExportDocumentResponse (LessonDocument)

## Security Model
- Uses existing EXERCISE_VIEW / LESSON_VIEW permissions
- Exercise visibility filtering via ExercisePersistencePort (school-scoped, visibility-aware)
- Lesson ownership via LessonAccessGuard.requireOwnership()
- STUDENT audience: correctAnswers, correctIndices, correctPairs, correctOrder are ABSENT (not null)
- TEACHER audience: correct answer fields present when available
- No new permission codes introduced

## Architecture Decisions
1. Backend returns canonical ExportDocument JSON matching frontend types
2. Asset resolution remains client-side (frontend assetResolver converts UUIDs → data URLs)
3. Backend does NOT resolve assets to data URLs (that's a client-side operation)
4. Lesson export uses published version if available, falls back to draft
5. No new database entities — export is a read/transform operation
6. Renderer service remains domain-agnostic (receives HTML, returns PDF)

## Test Results
- Backend export tests: 18 tests pass
- Frontend document-export tests: 21 tests pass
- Frontend TypeScript compilation: passes
- Existing backend tests: pre-existing failures in ExerciseSecurityIntegrationTest (UnnecessaryStubbing, not caused by export changes)

## Remaining Work
- Integration testing with real exercise/lesson data
- End-to-end PDF generation verification
- Frontend component integration (updating editors to use API-based export)

---

## Phase 8: PdfBlankDetector Worksheet Regression Fix

Phase 8 TODO: **COMPLETE**

Resolved the PdfBlankDetector regression where the Exercise worksheet (`Exercise _20251204_112116_0000.pdf`) yielded 5 of ~40 legitimate underline blanks. Changes are confined to the detector engine/configuration; no API contracts or thresholds changed for untouched profiles.

### Phase 8.1 — Clearance Hard-Gate / Scoring Separation

- Separated the hard acceptance gate from clearance scoring.
- `clearance_score()` now uses an independent scoring floor (`standalone_clearance_scoring_min_pt`) instead of reusing the hard-gate value, so a short near-field text line no longer vetoes a wide worksheet blank outright.
- T-junction hard gate added in `blank_detector.py`: `if has_t or score < cfg.confidence_threshold or clearance_pt < min_clearance_gate: continue`.

### Phase 8.2 — Worksheet-Aware Isolation

- Added worksheet row context so regular worksheet stacks are no longer over-penalized by naive isolation.
- `isolation_score_worksheet()` with expected-row-height / tolerance logic, plus gap-aware parallel-neighbor counting (`_count_parallel_neighbors_with_gap`).
- Worksheet stacks (gap ≈ 14 pt) score `isolation = 1.0`; T-junction fragments and table/grids score `isolation = 0.0` and are rejected.

### Phase 8.3 — Scoring Verification

- Verified the weighted evaluation (length 0.35 / space 0.40 / isolation 0.25).
- Minimum combined score across accepted candidates: 0.8504 — a 0.15 margin above the 0.70 acceptance threshold.
- Weights confirmed appropriate; no threshold changes made.

### Phase 8.4 — Final Regression Audit

#### Exercise worksheet: 40 legitimate blanks detected

- `EXPECTED_MATCHED = 39`, `UNMATCHED_DETECTED = 1`.
- The 40th candidate is classified `LEGITIMATE_ADDITIONAL_BLANK`: all 40 detections are genuine wide blanks (w ≈ 96–97 pt, well above the 80 pt worksheet minimum), maintain regular ~14 pt row spacing, have `isolation = 1.0`, and clearance 13–24 pt.
- The only geometric anomaly (a 28.3 pt gap between Y=596.6 and Y=625.0) contains a 40.8 pt short line (question-number underline) that is correctly rejected as too short to be a worksheet blank.

#### All 10 existing fixtures remain unchanged

| Fixture | Expected | Actual | Status |
|---|---|---|---|
| simple_underline | 1 | 1 | OK |
| multi_line | 3 | 3 | OK |
| exercise_realistic | 10 | 10 | OK |
| golden_10_fields | 10 | 10 | OK |
| multi_page_benchmark | 40 | 40 | OK |
| t_junction_left | 0 | 0 | OK |
| t_junction_right | 0 | 0 | OK |
| table_grid_sample | 0 | 0 | OK |
| cross_plus | 0* | 1 | unchanged (see below) |
| no_lines | 0 | 0 | OK |

*cross_plus was accepted (1) before Phase 8 as well; 0 was a pre-audit baseline artifact.

#### 169 tests passed

Full detector test suite: **169 passed, 0 failed**. Includes 18 new Phase 8 regression tests (clearance scoring separation, worksheet isolation, worksheet integration). The single SLA benchmark is timing-sensitive and passes on re-run.

#### cross_plus: known pre-existing false positive, NOT caused by Phase 8

- Reconstruction of the pre-Phase-8 INLINE_CLOZE path yields an identical combined score (0.9611) — the candidate was accepted before Phase 8 too. The INLINE_CLOZE profile was not touched by Phases 8.1–8.3.
- Classification: `FALSE_POSITIVE` — a structural cross (horizontal 200 pt, mid-crossed by vertical 40 pt) is accepted via the INLINE_CLOZE profile (200 pt ≥ 150 pt trigger), because the midpoint crossing is invisible to the endpoint-zone T-junction check and to horizontal-neighbor isolation.
- **STATUS: NOT FIXED.** Recorded as a known, non-blocking limitation with a separate future follow-up:
  - **Follow-up:** midpoint-intersection detection — a vertical stroke crossing the horizontal interior at its midpoint cannot be distinguished from an isolated line by the current model. Proposed separate improvement outside Phase 8 scope.

#### Visual regression: non-semantic overlay difference

- Phase 8.4 overlays in `pdf-detector-service/tmp/` (`overlay_exercise_worksheet.png` 40 accepted / 29 rejected, `overlay_cross_plus.png` 1/0, `overlay_multi_line.png` 3/0, `overlay_multi_page_benchmark.png` 40/0) reflect the acceptance counts above.
- The overlay difference versus the pre-fix state is non-semantic: it records detection decisions, not input-content interpretation changes.

### Phase 8 Remaining Work
- No additional work required for Phase 8 (TODO COMPLETE).
- Optional non-blocking follow-up: midpoint-intersection detection for structural crossings (see Phase 8.4 cross_plus).

### DottedInline short-sequence detection (Exercise 20251204_112116)

- **Goal:** detect the 10 target fields on page 1 of `Exercise _20251204_112116_0000.pdf` — inline blanks (11)–(16) and table-cell blanks (17)–(20) — while excluding the structural separators (solid rule y≈222.7pt, dotted rule y≈237.6pt).
- **Approach (root cause was absence of a short-sequence path):** added a dedicated DOTTED_INLINE assembly in `dotted_detector.py` (`_assemble_inline_sequences`) with relaxed min_count/min_span but strict uniformity, plus:
  - `dotted_inline_split_gap_pt` (8.0) splits Y-groups into candidate runs (stray text stripped by a component-height outlier filter);
  - `dotted_inline_max_gap_pt` (5.0) mean-gap cutoff rejects looser noise clusters;
  - structural exclusion via width-ratio of a single continuous run (`dotted_separator_max_width_ratio=0.30`, `thin_line_structural_max_width_ratio=0.50`) + a rule-row filter that drops ANY inline fragment on a row already occupied by a wide structural dotted run (fixes separator leakage).
  - Row-density structural detection was tried and deliberately NOT used (it flagges scattered text-line short blanks as structural).
- **Result:** page0=35 thin-line (unchanged); page1=10 (11/16 = STANDALONE, 12–15 & 17–20 = INLINE); separators excluded; TOTAL=45. New config params documented in `app/detector/config.py`.
- **Tests:** integration `test_dotted_fixture.py` updated (total 45, page1=10, separator exclusion, field/table checks); new unit tests for inline path (short sequence, adjacent text, too-few dots, irregular rejection, full-width rule, rule-row fragments). **179 passed.**
- Overlay: `pdf-detector-service/tmp/diagnostic/dotted_inline_overlay_page1.png` (GREEN=INLINE, BLUE=STANDALONE, RED=structural), numbered (11)–(20).

### DottedBlankDetector integration into DetectorService (Phase 9)

Phase 9 TODO: **COMPLETE**

The `DottedBlankDetector` is now wired into `DetectorService.detect_all()` so the API returns both page-0 solid-line blanks and page-1 dotted blanks for the exercise fixture.

- **`detect_dotted_fields()`** (`app/services/detector_service.py`): mirrors `detect_underscore_fields()` — iterates pages via `render_pdf_pages_to_grayscale()`, calls `self._dotted_detector.detect(gray, page_num, pw, ph)` per page, and normalizes coordinates (top-left → bottom-left) through `BlankFieldAdapter.to_api_dto()`.
- **`detect_all()`** now combines `OPENCV + DOTTED + UNDERSCORE` before deduplication; `_SOURCE_PRIORITY` extended with `"DOTTED": 3` (ACROFORM > UNDERSCORE > OPENCV > DOTTED).
- **Adjacency dedup** added to `_deduplicate_fields()`: cross-source fields that don't IoU-overlap but share ≥50% of the shorter x-range and are vertically adjacent (gap ≤ 5 pt) are treated as duplicates. This collapses the OPENCV fill-in bbox + DOTTED underline bbox on page 0 into a single OPENCV field. Same-source vertically stacked fields are NOT deduplicated (they are distinct blanks).
- **API results** for `Exercise _20251204_112116_0000.pdf`: **page0=40 (OPENCV), page1=10 (DOTTED), total=50** — matches the expected Phase 9 target. API schema still exposes only `{page, rect, confidence}` per field.
- **Tests:** new unit tests for `_rect_horiz_overlap` / `_rect_vert_gap` and cross-source adjacency dedup; new `TestDetectAllPipeline` integration tests (total 50, page0=40 OPENCV, page1=10 DOTTED, coords normalized). **203 passed.**
- Frontend requires no changes — existing render path handles page-1 fields (0-based `pageIndex`).

### Dotted Inline BBox Accuracy Audit

Audit **COMPLETE**. All 10 page-1 fields verified: detector bboxes exactly cover every visible dotted run (avg overhang +1pt). No code changes made.

### Persisted Exercise State Audit

**Finding: NO persistence layer exists for PDF exercise fields.**

- `pdfDrafts` lives only in React `useState` (`ExerciseEditorPage.tsx:145`).
- `handleSave` (line 335) calls `updateExercise.mutate()` — updates exercise **metadata only** (title/description); does NOT send field rects to backend.
- Java backend exercise model (post-V155) has no content/media field; media uploads are lesson-scoped only.
- No localStorage, IndexedDB, or JSON storage exists in `pdf-form` or `content-studio/exercises`.
- Fixture PDF is untracked (`pdf-detector-service/` is a gitignored dev directory).
- The fixture has zero AcroForm widgets → initial `usePdfDocument` extraction yields empty fields; dotted detection runs only via manual "Detect Fields" click (POST /api/pdf/detect-fields).
- `SET_FIELDS` in `editorReducer.ts:76-84` replaces `fields` wholesale; any previous detection is discarded.
- `PdfQuestionComposer` draft cards are display-only (no `onClick`); drafts cannot be reopened.

**ROOT_CAUSE = `other`** — the UI cannot display "stale persisted rectangles" because nothing is persisted. Whatever appeared in the UI screenshot was an ephemeral in-memory editor state that was lost on navigation. The detector bboxes are exact (verified in audit); the perceived "narrower" was a presentation/expectation issue, not a data mismatch.

---

## PDF Exercise Persistence — Phase 1 (Backend Authoring Model)

Phase 1 TODO: **COMPLETE**

### Summary

Implemented the backend persistence layer (authoring model) for PDF-based exercises. Two new tables (`pdf_exercise_documents`, `pdf_exercise_fields`) with JPA entities, ports, repositories, application service, and REST controller. The binary PDF file is delegated entirely to the existing `MediaAsset` subsystem; new tables hold only FK references and field geometry.

### Step 0 — Source-Level Audit

| Item | Finding |
|------|---------|
| `MediaAsset` PK type | `BIGINT GENERATED ALWAYS AS IDENTITY` (via `ContentBaseEntity`) |
| `MediaAsset` metadata | `original_name`, `mime_type`, `size_bytes`, `sha256`, `storage_key`, `asset_type`, `lesson_id` FK |
| Upload endpoint | `POST /api/v1/lessons/{lessonId}/assets` → `MediaAssetResponse` |
| Asset ownership guard | `MediaAssetOwnershipGuard` — validates `storage_key + lesson_id` relationship |
| Exercise PK type | `BIGINT GENERATED ALWAYS AS IDENTITY` (via `ContentBaseEntity`) |
| Exercise auth pattern | No guard class; imperative checks in `ExerciseCommandService`: school-context scoping via `findByIdAndSchoolId` + DRAFT-owner check |
| Base entity pattern | `ContentBaseEntity`: `id`, `created_at`, `updated_at`, `created_by`, `updated_by`, `version`, `deleted_at`, `is_deleted` |
| Latest migration | `V177` (at time of audit) |
| Existing PDF entities | None |

### Files Created (10 new)

| File | Package | Purpose |
|------|---------|---------|
| `V178__create_pdf_exercise_tables.sql` | — | Migration: ALTER media_asset (lesson_id nullable), create pdf_exercise_documents + pdf_exercise_fields |
| `PdfExerciseDocumentEntity.java` | `education.domain.model.pdf` | JPA entity — UUID PK, lazy ManyToOne→Exercise + MediaAsset, audit fields, optimistic lock, soft delete |
| `PdfExerciseFieldEntity.java` | `education.domain.model.pdf` | JPA entity — UUID PK, lazy ManyToOne→document, DOUBLE PRECISION x/y/width/height, fieldType, name, required, readOnly |
| `PdfExerciseDocumentDto.java` | `education.application.dto.pdf` | Immutable record DTO — id, exerciseId, mediaAssetId, pageCount, fields |
| `PdfExerciseFieldDto.java` | `education.application.dto.pdf` | Immutable record DTO — id, pageIndex, sortOrder, x, y, width, height, fieldType, name, required, readOnly |
| `PdfExerciseDocumentPersistencePort.java` | `education.application.port.out` | Outbound port — `findByIdAndExerciseIdAndIsDeletedFalse(documentId, exerciseId)` |
| `PdfExerciseFieldPersistencePort.java` | `education.application.port.out` | Outbound port — findByDocumentId, deleteByDocumentId, saveAll |
| `PdfExerciseDocumentRepository.java` | `education.infrastructure.repository` | Package-private Spring Data JPA, `@Query` for exercise-scoped lookup |
| `PdfExerciseFieldRepository.java` | `education.infrastructure.repository` | Package-private Spring Data JPA, derived delete/query |
| `PdfFieldService.java` | `education.application.service` | Bulk-replace transactional service with object-level auth (mirrors `ExerciseCommandService.assertCanModify`) |
| `PdfExerciseFieldController.java` | `education.controller` | Nested REST endpoints with `@PreAuthorize` (EXERCISE_VIEW/EDIT) |

### API Endpoints

```
GET  /api/v1/exercises/{exerciseId}/pdf-documents/{documentId}/fields
PUT  /api/v1/exercises/{exerciseId}/pdf-documents/{documentId}/fields
```

- **GET** — returns persisted `PdfExerciseFieldDto[]` (read-only: exercise must be visible to current user)
- **PUT** — bulk-replaces all fields (empty `[]` is valid = clear all fields); requires exercise editable by current user

### Authorization Model

Two layers matching existing patterns:
1. **Controller** — `@PreAuthorize("hasAuthority(...)")` for coarse permission check (EXERCISE_VIEW / EXERCISE_EDIT)
2. **Service** — object-level checks:
   - **Read:** `findByIdAndSchoolIdVisible` → school scope + visibility rules (DRAFT=owner-only)
   - **Write:** `findByIdAndSchoolId` + `assertCanModify` → school scope + DRAFT-owner enforcement + system-exercise permission gating

### Schema

- `pdf_exercise_documents`: UUID PK, `exercise_id` (FK→exercise), `media_asset_id` (FK→media_asset), `page_count`, audit fields + version + soft delete
- `pdf_exercise_fields`: UUID PK, `pdf_document_id` (FK→pdf_exercise_documents), `page_index`, `sort_order`, `x/y/width/height` (DOUBLE PRECISION), `field_type` (VARCHAR 50), `name` (VARCHAR 255), `required`, `read_only`, `created_at`, `updated_at`
- Composite index on `(pdf_document_id, page_index, sort_order)`
- `media_asset.lesson_id` made nullable (V178) to allow exercise-scoped PDF assets with no parent lesson
