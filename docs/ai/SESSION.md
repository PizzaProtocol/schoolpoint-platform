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
