# Known Issues

## ISSUE-001 — SecurityDebugController Exposed in Production

**Status:** Confirmed

**Area:** Backend Security

**Symptoms:** Any authenticated user (including STUDENT) can access `/api/debug/security` and enumerate all permission authorities.

**Root cause:** `SecurityDebugController` has no profile restriction, @DevelopmentComponent annotation, or endpoint blocking. Uses `@PreAuthorize("isAuthenticated()")` which allows any authenticated user.

**Affected files:** `bootstrap/SecurityDebugController.java`

**Fix:** Add profile restriction or remove from production code.

## ISSUE-002 — SetupController Without Authorization

**Status:** Confirmed

**Area:** Backend Security

**Symptoms:** `/api/v1/setup/status` and `/api/v1/setup/initial-admin` lack @PreAuthorize annotations.

**Root cause:** No method-level security on setup endpoints.

**Affected files:** `setup/controller/SetupController.java`

**Fix:** Add authorization checks or ensure other protection mechanisms.

## ISSUE-003 — .env File Contains Credentials

**Status:** Confirmed

**Area:** Backend Security

**Symptoms:** `SMTP_PASSWORD` and `RESEND_API_KEY` committed to version control.

**Root cause:** .env file not properly excluded from git.

**Affected files:** `backend/.env`

**Fix:** Remove from git history, add to .gitignore, rotate credentials.

## ISSUE-004 — No Brute-Force Protection on Login

**Status:** Confirmed

**Area:** Backend Security

**Symptoms:** Login endpoint has no rate limiting or account lockout.

**Root cause:** Only email change operations have rate limiting.

**Fix:** Add rate limiting to login endpoint.

## ISSUE-005 — CORS Allows All Headers

**Status:** Confirmed

**Area:** Backend Security

**Symptoms:** `configuration.setAllowedHeaders(List.of("*"))` accepts any header.

**Root cause:** Permissive CORS configuration.

**Fix:** Restrict to known headers.

## ISSUE-006 — Excessive Diagnostic Logging in Production

**Status:** Confirmed

**Area:** Backend

**Symptoms:** JwtAuthenticationFilter, RoleAuthorityConverter, MustChangeAuthorizationManager log at INFO level with full authority lists.

**Root cause:** Diagnostic logging left at INFO level.

**Fix:** Move to DEBUG level or remove.

## ISSUE-007 — Lesson Editor Has No General Undo/Redo

**Status:** Confirmed

**Area:** Frontend / Lesson Editor

**Symptoms:** No Cmd+Z for text edits or block insertions/deletions. Only drawing-specific undo exists.

**Root cause:** V1 design limitation.

**Fix:** Implement general undo/redo stack.

## ISSUE-008 — Single DRAWING Block Per Lesson

**Status:** Confirmed

**Area:** Frontend / Lesson Editor

**Symptoms:** All ink strokes accumulate in one DRAWING block. Code comments explicitly note V1 limitation.

**Root cause:** V1 design constraint.

**Fix:** Architectural change needed for multiple drawing surfaces.

## ISSUE-009 — QuizController Only Exposes List Endpoint

**Status:** Confirmed

**Area:** Assessment

**Symptoms:** QuizController only has GET (list) endpoint. Full CRUD not wired at controller level.

**Root cause:** Incomplete API exposure.

**Fix:** Wire remaining QuizBuilderService methods to controller.

## ISSUE-010 — Audit Silent Failures

**Status:** Confirmed

**Area:** Audit

**Symptoms:** AuditEventListener catches all exceptions and only logs them. Business operations succeed but audit records may be lost.

**Root cause:** Design decision to not propagate audit failures.

**Fix:** Add alerting mechanism for audit persistence failures.

## ISSUE-011 — Generic Audit Events for Navigation Changes

**Status:** Confirmed

**Area:** Audit / Navigation

**Symptoms:** All navigation mutations use SYSTEM_SETTING_UPDATED. Not distinguishable by event type.

**Root cause:** No dedicated navigation event types.

**Fix:** Create NAVIGATION_ITEM_CREATED, NAVIGATION_MODULE_DELETED etc.

## ISSUE-012 — ScreenPermissionFilter Throws IllegalStateException

**Status:** Confirmed

**Area:** Navigation

**Symptoms:** If a screen has no permission mapping, the filter throws IllegalStateException, crashing navigation tree building for ALL users.

**Root cause:** Runtime validation instead of startup-only validation.

**Fix:** Handle gracefully or ensure startup validator always runs first.

## ISSUE-013 — FILL_GAPS Inline Gap Overflow / Misalignment (Resolved)

**Status:** Fixed and browser-verified (2026-09-05)

**Area:** Frontend / Content Studio (FILL_GAPS)

**Symptoms:** `ANSWER_PLACEHOLDER` gap widget in `FillGapsInlineEditor` overflowed its box and could render far to the right of the inline text flow; long gap words visually matched ordinary bold text and the intended input boundaries were not respected.

**Root cause:** The wrapped gap `<span>` (label) was a flex item with the default `min-width: auto`, which prevents flex items from shrinking below their min-content size. Combined with `white-space: nowrap` on the label, its intrinsic width forced the `inline-flex` inner box past the intended `max-width: 280px`, breaking containment.

**Affected files:** `frontend/src/features/content-studio/exercises/components/FillGapsInlineEditor.tsx`

**Fix:** Label style set to `flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`. Inner box stays `display: inline-flex; min-width: 140px; max-width: 280px; height: 36px; overflow: hidden`.

**Verification:** Computed styles/dimensions measured in the real running app (Playwright headless Chromium): label computed `min-width: 0px`, `flex-shrink: 1`; short values stay at 140px; long values grow up to content; very long values are capped at 280px with the label clipped (scrollWidth 297px > clientWidth 254px, ellipsis applied); no page-level horizontal overflow.

## ISSUE-014 — Phantom CHECKBOX Fields Inside Glyphs on High-Resolution Uploads (Resolved)

**Status:** Fixed (2026-09-30)

**Area:** Backend / `pdf-detector-service` (IMAGE branch)

**Symptoms:** Uploading a raster page produced dozens of phantom `CHECKBOX` fields drawn as dashed blue frames over ordinary letters (`o`, `e`, `a`, `g`, `D`). Effect scaled with input resolution: 150 dpi produced none, 200 dpi a couple, 300 dpi produced 85 phantom `CHECKBOX` on a single A4 page — while the same document uploaded as a PDF produced none.

**Root cause:** Rasters carry no DPI metadata, and the px→pt scale of the detection raster was never derived from the raster itself — `_color_edge_checkbox_candidates` used `cfg.scale` (the PDF render scale, `dpi/72` = 2.083) unconditionally. `image_to_pages` likewise defines the virtual page as `det_width / cfg.scale`, i.e. it assumed every upload is 150 dpi. A 300 dpi A4 upload has an effective scale of 4.168, so a real 6.7×7.7 pt glyph loop measured 13.4×15.4 pt. Both the checkbox size floor (`checkbox_min_size_pt = 5.0`) and the small-box glyph gate (`IMAGE_SMALL_BOX_MAX_PT = 10.0`, the `has_child + quad + rectangularity >= 0.85` signature check) then passed, and the glyph was emitted as a checkbox. Not a threshold-tuning problem: raising the minimum to 9 pt would not have helped, because the inflated size was 13.4 pt.

**Affected files:**
- `pdf-detector-service/app/detector/config.py` — new `image_ref_page_long_pt` (841.9, A4 long side) + validation
- `pdf-detector-service/app/detectors/image/rules.py` — new `image_effective_scale()`; `_color_edge_checkbox_candidates(gate_scale=...)`; `_is_image_small_box_fp(cand, cfg, gate_scale)`
- `pdf-detector-service/app/detectors/image/opencv_provider.py` — derive per-raster `gate_scale` and pass it to both checkbox paths

**Fix:** Derive the physical px→pt scale of each uploaded raster from its own long side against the A4 reference (`image_effective_scale`), and run the checkbox size and small-box glyph gates in that physical space. Candidate rects are still emitted in the nominal `cfg.scale` space, which is the contract `map_fields_to_original` depends on, so the API coordinate output is unchanged. The PDF branch is untouched: `render_pdf_pages_to_grayscale` always renders at `cfg.dpi`, so its effective scale already equalled `cfg.scale`.

**Verification:** `test_pdf.pdf` page 0 uploaded as PNG at 150/200/300 dpi → 85 phantom `CHECKBOX` before, 0 after, at every resolution. Real 14 pt hollow checkboxes remain 6/6 detected at 150/200/300/400 dpi, with no extra candidates. 13 new regression tests (`tests/unit/test_image_checkbox_scale.py`) cover scale derivation, orientation, the physical glyph gate, and the end-to-end no-glyph-as-checkbox invariant across 150–400 dpi. Full service suite: 740 passed; the 42 failures are byte-identical to the pre-change baseline (36 integration + 6 in `test_detector.py`/`tests/unit`), confirmed by re-running with the change reverted.

## ISSUE-015 — Console Noise from Third-Party Browser Extensions (Partially Mitigated)

**Status:** Mitigated for our own code (2026-09-30); the extension's own console line is NOT interceptable.

**Area:** Frontend / app root + editors

**Symptoms:** Users see `Uncaught (in promise) TypeError: Cannot read properties of undefined (reading 'useCache') at content.js:18`. Reported as a crash of the app.

**Root cause:** The error is raised inside a browser extension's injected content script, not in this application:
- `useCache` does not exist in `frontend/src` (0 matches) and the installed React 19.2.6 exposes only `unstable_useCacheRefresh` (`node_modules/react/cjs/react.development.js:1190`) — the name belongs to React canary builds, i.e. the extension expects a different React.
- Extension content scripts run in an **isolated world**: their exceptions are reported to the browser console / extension context and never reach the page's `error` / `unhandledrejection` listeners, let alone the React render tree. A React Error Boundary cannot catch them, and no application code can suppress that console line.

**What was done:** the realistic damage channel — extensions that patch shared globals (`fetch`, `Promise`, `setTimeout`, `addEventListener`, the React DevTools hook) or ship a second React copy — is handled:
- `AppErrorBoundary` at the app root (plus the workspace slot) remounts the subtree up to 2 times on a strict extension signature and logs `console.warn` instead of `console.error`; genuine bugs still log `console.error` and show `AppCrashScreen` («Перезагрузить»).
- Page-level `error` / `unhandledrejection` filters (`shared/lib/browser/globalErrorHandlers.ts`) suppress default reporting for extension-signed failures only.
- Editor floating promises (`TaskEditorPage` save-and-exit / Ctrl+S, autosave debounce and stale in-flight save, canvas zoom) now consume rejections through `reportAsyncFailure`, so an extension-induced failure can no longer leave the editor in a busy/dead state.

**Remaining risk:** the `content.js:18` line itself remains in the user's console by design. Also untested: no regression test covers the boundary or the classifier (explicitly skipped by user instruction for this change).

## ISSUE-016 — EXPRESSION / FILL_IN_BLANKS Send a `content` Document the Backend Rejects (Open)

**Status:** Open — intentionally NOT fixed together with ISSUE-017 (see "Why not fixed here").

**Area:** Frontend / content studio → assessment

**Symptoms:** Saving a question of type `EXPRESSION` or `FILL_IN_BLANKS` from the question composer fails with a backend 400 of the form `EXPRESSION question cannot have content` / `FILL_IN_BLANKS question must have content` (`QuestionContentValidator`).

**Finding (FACT):** `QuestionContentValidator` accepts a structured `content` document **only** for `INPUT` and `FILL_GAPS`. Every other type — including `EXPRESSION` and `FILL_IN_BLANKS` — is rejected when `content != null`. The frontend builder `buildQuestionPayloadFields` (`frontend/src/features/content-studio/exercises/components/questionPayload.ts`) still lists `EXPRESSION` and `FILL_IN_BLANKS` in `CONTENT_PAYLOAD_TYPES`, so those two types keep sending a `content` document that the backend refuses.

**Why not fixed here:** the fix is a product decision, not a mechanical one. `EXPRESSION` genuinely needs a place for the expression and its rendering, and `FILL_IN_BLANKS` genuinely needs per-gap state. Both are currently carried in the `content` document that the backend forbids. Resolving it requires choosing a contract:
1. add explicit `expression` / blank fields to the assessment DTOs (backend API change + migration of stored documents), or
2. restrict the composer so those two types are not editable / are folded into supported types (product change).

Neither was authorized in the ISSUE-017 scope, which was limited to making the payload follow the contract the backend already enforces.

**Where to look when fixing:** `questionPayload.ts` (`CONTENT_PAYLOAD_TYPES`), `QuestionComposer.tsx` (`buildQuestionText` projection for `$…$`), and the type-specific branches of `QuestionContentValidator.validate`.

## ISSUE-017 — NUMBER Question Sent `content` Alongside `correctAnswer` (Resolved)

**Status:** Resolved (2026-10-01).

**Area:** Frontend / content studio → assessment

**Symptoms:** Creating a `NUMBER` question with the math editor failed with `400 NUMBER question must not have content. Use correctAnswer instead.`

**Root cause:** `QuestionComposer.handleSave` decided whether to attach a `content` document using a **UI** predicate — "does this format render the block canvas" (`showContentBlocks`) — as if it were a **payload** predicate. `NUMBER` renders that canvas too, so every math-editor `NUMBER` question shipped `content` next to `correctAnswer`, which `QuestionContentValidator` rejects. The same branch also ran before the `SENTENCE_BUILDER` / choice branches, so those types could receive a `content` document they never meant to send.

**Fix:** the composer no longer derives the payload shape from what it renders. `buildQuestionPayloadFields` (`questionPayload.ts`) is now the single source of truth for both create and update, keyed on question type:

| type | answer channel | structured `content` |
|---|---|---|
| `NUMBER` | `correctAnswer` (required) | never |
| `SHORT_TEXT` | `correctAnswer` (required) | never |
| `INPUT`, `FILL_GAPS` | `correctAnswer` + per-input answers | yes |
| `SENTENCE_BUILDER` | `sentenceBuilderContent` | never |
| choice types | `options[]` | never |

The math expression is carried by `questionText` as `$…$` (`buildQuestionText`), and the step solution stays in the top-level `explanation` string (`explanationSections`) — three separate entities, matching the backend DTO.

**Verification:** 25 unit tests in `questionPayload.test.ts`; 5 end-to-end composer tests driving the real math editor (`2/5 × 3/7 =` → `6/35`, `10/2 + 10/2 =` → `10`, empty-answer blocking, step solution → `explanation`, block removal); backend contract asserted against `QuestionContentValidator`. No math-engine, parser, Rational, step-engine or equals-gate change.

**Remaining risk:** manual verification in a running app was not performed for this change; ISSUE-016 is still open for `EXPRESSION` / `FILL_IN_BLANKS`.

## ISSUE-018 — FILL_GAPS Explanation Is Typed in the UI but Dropped on Save (Open)

**Status:** Open — found while fixing ISSUE-017, deliberately NOT fixed there.

**Area:** Frontend / content studio → assessment

**Symptoms:** An author writes an explanation for a `FILL_GAPS` question in the composer; after saving and reopening, the explanation field is empty.

**Root cause (FACT):** the composer suppresses the top-level `explanation` for this one type —
`explanation: state.questionType === 'FILL_GAPS' ? undefined : …` (present at `HEAD` line 1513, now
`serializeExplanation` in `questionPayload.ts`). The value is **not** stored elsewhere: 
`InputQuestionContent` has only `content` + `inputs` (no `explanation` field), and
`QuestionCommandService` persists `request.explanation()` verbatim for every type, so the backend
has no objection to it. The suppression is frontend-only and loses data.

**Why not fixed here:** it changes `FILL_GAPS` payload behavior, which is outside the authorized
scope of ISSUE-017 (`NUMBER` must not send `content`). The fix itself is a one-line removal of the
special case, but it must be a deliberate decision, not a drive-by change in a payload refactor.

**Where to look:** `serializeExplanation` in `questionPayload.ts`; guard the change with the
`FILL_GAPS` composer tests.

## ISSUE-019 — Lesson Export / Preview Fails With HTTP 500 on `QUESTION_REFERENCE` (Resolved)

**Status:** Resolved (2026-10-20, phase 2B).

**Area:** Backend / education → lesson export; frontend / lesson editor → preview

**Symptoms:** A lesson that contains a `QUESTION_REFERENCE` block cannot be previewed or exported: the «Предпросмотр» button of the Lesson Editor and `GET /api/v1/lessons/{lessonId}/export-document` fail with HTTP 500 («Internal server error»).

**Finding (FACT):** `LessonExportService.mapBlock` maps only `TEXT`, `HEADING`, `QUOTE`, `CALLOUT`, `DIVIDER`, `MATH`, `YOUTUBE`, `IMAGE`, `FILE`; `ACTIVITY_REFERENCE`, `QUESTION_REFERENCE`, `DRAWING`, `AUDIO`, `PDF`, `EPUB` throw `UnsupportedOperationException("Block type not yet supported for PDF export: …")`. The exception is not mapped by `GlobalExceptionHandler` and falls into the generic `@ExceptionHandler(Exception.class)` → HTTP 500. The Lesson Editor preview uses exactly this endpoint (`LessonEditorHeader` → `useDocumentExport.fetchLessonFromApi` → `DocumentExportController.exportLesson`).

**Impact:** the published/PDF view of such a lesson contains no question card at all — the question is silently absent from the export as well.

**Fix:** the block now has a print representation. `ExportLessonBlockResponse.QuestionReferenceBlock` (JSON type `questionReference`) carries the task text as canonical export children; the `INPUT` elements of the question version become `input` inline nodes, which the renderer prints as answer lines (`.answer-blank`, the same mechanism as the exercise questions). The text is resolved by the orchestrator: `DocumentExportService` collects the referenced question ids and loads them (`QuestionBankService`), then `LessonExportService` maps them — the mapper stays free of the question bank, exactly like the exercise export. The structured-content mapping is shared with the exercise export (`ExportContentMapper`) instead of being duplicated. The block is now part of the STUDENT allow-list (it was silently dropped before), an unavailable question is exported as «Вопрос недоступен» instead of breaking the export, and the local answers typed in the editor never reach the export (they live in the card's component state).

**Follow-up (2026-10-20, phase «2B — задания урока»): the sentence-builder task was exported as its bare answer.** A `SENTENCE_BUILDER` question has no `content` (its data lives in `sentenceBuilderContent`), so the export fell back to `mapPlainText(version.questionText())` — and for this type `questionText` IS the canonical sentence («I get up at seven o'clock.»). Result in the student PDF: the task «Соберите предложение» was missing (no title, no instruction, no words) and its answer appeared as a stray line at the end of the previous task. Fixed: the sentence-builder body is the word bank (tokens ordered by id — the source order is the answer, and the order must stay reproducible between exports), the canonical sentence is returned only as the teacher-only `answer` field (a task published without words gets an empty body — the answer never lands in the body), and every task now prints its name (by type). The points of a task are not printed. Verified end-to-end on the real lesson «Первый урок по PS»: the student PDF shows «Заполнить пропуски» and «Соберите предложение» with the words and no stray answer line; the teacher PDF additionally shows the correct answers.

**Verification:** `LessonExportServiceTest` (20 tests, incl. the sentence-builder regressions that fail before the fix) and `ExerciseExportServiceTest` (12) green; frontend `htmlRenderer` and `usePdfExport` tests green; a live run against the running renderer-service produced a PDF with both tasks, the answer lines and the word bank (visually confirmed).

**Where to look:** `LessonExportService.mapQuestionReferenceBlock`, `ExportContentMapper.mapQuestionBody` / `meaningfulTitle`, `DocumentExportService.resolveReferencedQuestions`, `ExportLessonBlockResponse.QuestionReferenceBlock`, `document-export/renderer/htmlRenderer.ts` (the `questionReference` case), `document-export/styles/documentExport.css.ts`.

## ISSUE-023 — PDF Export Fails With `ERR_CONNECTION_REFUSED` When the Renderer Service Is Not Running (Open — environment)

**Status:** Open — environment/operations, not a code defect; the user-facing feedback is implemented.

**Area:** Frontend / document export → renderer-service; operations

**Symptoms:** «Экспорт PDF → Все вопросы → Для учеников» produces no file; the browser console shows `POST http://localhost:3001/render/pdf — net::ERR_CONNECTION_REFUSED` and `TypeError: Failed to fetch` in `usePdfExport.ts`. The user previously saw no message at all — only the console output.

**Finding (FACT):** the renderer service exists (`renderer-service/`, Express + Playwright, `PORT=3001` per `renderer-service/.env`) but is **not part of the local run configuration**: `backend/docker-compose.yml` contains only Postgres, and the frontend `frontend/.env` has no `VITE_RENDERER_SERVICE_URL`, so the frontend uses its documented default `http://localhost:3001` (the correct address — the defect is the missing process, not the URL). Verified in the environment: nothing was listening on :3001; after `cd renderer-service && npm start` the health check `GET /health` returned `{"status":"ok","service":"renderer-service"}` and a real PDF was produced.

**Impact:** PDF export is unavailable until the service is started; the browser path is direct (`fetch` from the browser), so the backend cannot proxy it.

**Fix (code):** `usePdfExport` now reports the failure through the shared notifier with a short, actionable message («Не удалось создать PDF. Попробуйте ещё раз позже»), never exposes the transport error, the status or the service address, does not claim success, and no longer leaves an unhandled rejection from the `void` export callbacks.

**Root cause of the CORS error (confirmed by measurement):** the running service executed a **stale build** — `renderer-service/dist/index.js` (11 Sept) reads the singular `CORS_ORIGIN` and answers with a single hardcoded origin, while the current source (12 Sept) implements the list-based `CORS_ORIGINS` echo. `dist/` is gitignored, so the source change never reached the running process and the configured allow-list was ignored: every response carried a fixed `Access-Control-Allow-Origin` that did not match the requesting origin. Measured on the stale build: preflight from `:5173` → `Access-Control-Allow-Origin: http://localhost:5173`; preflight from the equally configured `:3000` → **the same `:5173`** → the browser rejects it with "the value of 'Access-Control-Allow-Origin' has a value … that is not equal to the supplied origin".

**Fix:** the CORS configuration was extracted into a testable module (`renderer-service/src/corsConfig.ts`): the origin of an allowed request is echoed, a foreign origin gets no permissive header, `CORS_ORIGIN` (legacy singular) is honoured as a fallback, and the effective allow-list is logged at startup. The Express app was extracted into `createApp()` (`renderer-service/src/app.ts`) so the preflight contract is covered by tests. `npm start` now runs `scripts/ensure-build.mjs` first: a source newer than `dist/` triggers a rebuild, and a failed build aborts the start — a stale artifact can no longer be used silently. The stale artifact was rebuilt and the service restarted.

**Where to look:** `docs/PDF_EXPORT_AND_PREVIEW.md` → «CORS: разрешённые origin» и «Ловушка устаревшей сборки» — the allow-list, the echo rule, the legacy variable, the freshness guard and the startup log.

## ISSUE-020 — `QUESTION_REFERENCE` Card Requires `QUESTION_VIEW`, Which Is Not Seeded for Teacher/Student Roles (Resolved)

**Status:** Resolved (2026-10-21) — Flyway migration `V196__grant_question_permissions_to_teacher_student.sql`. The migration was originally created as `V182`, which was already taken by `V182__add_font_size_and_text_color_to_pdf_exercise_fields.sql`; the duplicate version made Flyway fail to resolve the migration set («Found more than one migration with version 182»), so the Spring context could not start. It was renamed to `V196` on 2026-10-21 — the SQL body was not changed.

**Area:** Frontend / lesson editor → question card; backend / assessment → question read

**Endpoint and permission (FACT):** the card reads the question through the **author** endpoint `GET /api/v1/questions/{id}`, guarded by `@PreAuthorize(QUESTION_VIEW)` (`QuestionBankController.getQuestion`). Without that authority the card renders «Вопрос недоступен» and no fields at all.

**Why it is worth recording:** no Flyway migration grants `QUESTION_VIEW` (or `QUESTION_ANSWER`) to the `TEACHER` or `STUDENT` role — `V12` grants everything to role id 1 and `V14` deletes those rows; `V149`/`V48` grant `EXERCISE_*`/`STUDENT_GRADE_*` to `TEACHER`, never `QUESTION_*`; `V95` grants `QUESTION_VIEW` to `CONTENT_MANAGER` only (as part of the whole `QUESTION_*` CRUD set, so the `CONTENT_MANAGER` grant below is an idempotent reinforcement, not a new capability). Role grants are therefore administrator-configured data, and a freshly migrated database has no `QUESTION_VIEW` for a teacher: the card would not load the question at all.

**Scope note:** the card itself no longer needs `QUESTION_ANSWER` — the local answer draft takes the field structure from the author response, so only `QUESTION_VIEW` is involved. The student answer flow (`GET /api/v1/questions/{questionId}/student`, `POST /api/v1/questions/{questionVersionId}/answer`) is used by the student question page only and is granted per user in the integration tests (`userPermissionService.assignPermission(student.getId(), PermissionCode.QUESTION_ANSWER, …)`). The route `/student/questions/:questionId` is guarded by `QUESTION_ANSWER` — the same authority the API requires (21.10.2026: the guard used `QUIZ_VIEW`, which belongs to the quiz list and blocked access for a student who had only `QUESTION_ANSWER`).

**Fix:** Added Flyway migration `V196__grant_question_permissions_to_teacher_student.sql` (idempotent, `ON CONFLICT (role_id, permission_id) DO NOTHING`):
- `QUESTION_VIEW` → `TEACHER`, `CONTENT_MANAGER` (for `QUESTION_REFERENCE` card in lesson editor).
- `QUESTION_ANSWER` → `STUDENT` (for student question page `/student/questions/:questionId`).
- `QUESTION_ANSWER` **not** granted to `TEACHER` (no proven use case; teacher uses author endpoint with `QUESTION_VIEW`).

**Verification (confirmed 2026-10-21):**
- The migration applies cleanly and the grants land exactly as listed — one row each: `TEACHER→QUESTION_VIEW`, `CONTENT_MANAGER→QUESTION_VIEW`, `STUDENT→QUESTION_ANSWER`; `TEACHER` has no `QUESTION_ANSWER`, `STUDENT` has no `QUESTION_VIEW`, no other role is touched. Re-running the SQL inserts 0 rows (`ON CONFLICT DO NOTHING` works against the `role_permissions` primary key `(role_id, permission_id)`).
- The Flyway duplicate-version error is gone: `flywayInitializer` is created, the context proceeds past migration, and the backend integration test `InputQuestionIntegrationTest` starts the Spring context successfully. 10 of its 13 tests pass; the remaining 3 fail on a stale JSON-path assertion (`$.inputResults.input_1`) — the DTO has returned `inputStatuses` with enum values since `47e65eaf` (12.09.2026), i.e. a pre-existing test/DTO mismatch unrelated to this issue.
- **NOT verified — a clean database:** the whole migration chain still fails on an empty database at `V125` (`duplicate key value violates unique constraint "permissions_pkey"`, key `id=1499`). Root cause is pre-existing and unrelated to this issue: `V122` inserts a permission with an explicit `id = 1499` without advancing `permissions_id_seq`, so `V125`'s insert without an id collides. The same failure reproduces on the pristine `HEAD` migration set. Fixing it is a separate task; until then, no «verified on a clean database» claim can be made for **any** migration in this repository.
- **NOT verified — the integration tests do not yet exercise the role grant.** They still grant the permission per user (`userPermissionService.assignPermission(student.getId(), PermissionCode.QUESTION_ANSWER, …)` in `InputQuestionIntegrationTest`, `EvaluationModeIntegrationTest`, `FillGapsStudentIntegrationTest`), which writes `user_permission_assignments` and bypasses `role_permissions` entirely. Rewiring them onto the seeded role grants is a separate task.

**Where to look:** `V196__grant_question_permissions_to_teacher_student.sql`, `QuestionBankController.getQuestion`, `QuestionAnswerController`, `StudentRoutes.tsx` (guard `QUESTION_ANSWER`).

## ISSUE-021 — Archived Lesson Showed «Черновик» and an Enabled «Опубликовать» in the Lesson Editor (Resolved)

**Status:** Resolved (2026-10-20) — frontend only.

**Area:** Frontend / lesson editor → lifecycle status

**Symptoms:** an archived lesson (`LES-000141`, «Present Simple(Test)») showed «Архив» in the lesson list and in the lesson card, but «Черновик» in the Lesson Editor, with an enabled «Опубликовать» button, an editable title and autosave running. The same defect also showed a **published** lesson as «Черновик».

**Root cause (FACT):** `useLessonPublishing` never read the server's `lesson.status`. `published`/`archived` were initialised to `false` and updated only by the hook's own mutation callbacks (`onSuccess`/`onError`). On a fresh load of an already-archived lesson (direct URL, reload, navigation from the list) no mutation had run, so `archived` stayed `false` → `LessonEditorPage.editorReadOnly` was `false` → the header rendered the draft badge, the publish button and an editable title. The lesson list and the lesson card read `lesson.status` correctly (`content-studio/lessons/lifecycle.ts` → `LIFECYCLE_DEFINITIONS`), which is why only the editor diverged. The hook's doc-comment claimed that lifecycle response bodies never carry `lesson.status` — true for `GET /…/document` (`LessonDocumentResponse`), but false for the lesson endpoints (`LessonResponse.status`).

**Impact:** no forbidden operation was executed — the backend rejects publish/save/upload for an archived lesson (`Lesson.ensureEditable()` → HTTP 400) — but the UI offered a forbidden action, let the user edit content that could not be saved, and hid the «Восстановить» action behind a read-only overflow menu.

**Fix:** `useLessonPublishing(topicId, lessonId, serverStatus)` now takes the authoritative `lesson.status` from the already existing `useLesson` query (no new request). The effective status is `override ?? serverStatus ?? null`; `null` means «unknown» and is not treated as DRAFT. A lifecycle mutation applies the server-confirmed status from its response, and a `StatusOverride` (with the pre-mutation baseline) prevents a stale cache response from overwriting a confirmed mutation result. `LessonEditorHeader` now takes `status: LessonStatus | null` instead of two booleans: «В архиве», no «Опубликовать», «Восстановить» in the menu, and the title is not editable. The overflow menu stays reachable in read-only mode, otherwise «Восстановить» would be unreachable.

**Verification:** 9 + 8 + 5 new frontend tests; full `src/features/lesson-editor` suite (104 files / 1713 tests) and `src/features/content-studio/lessons` (4 files / 47 tests) green; backend contract unchanged and confirmed by `LessonLifecycleTest` (8), `LessonDocumentPublicationServiceTest` (9), `LessonDocumentCommandServiceTest` (11) — 28/28 green. Manual browser verification was not performed.

## ISSUE-022 — `LessonContentLifecycleIntegrationTest` Fails With HTTP 500 on Every Document Call (Open)

**Status:** Open — pre-existing, not introduced by the lifecycle-status fix; not fixed here (separate task).

**Area:** Backend / education → integration tests

**Symptom (FACT):** 20 of 41 tests in `backend/src/test/java/ru/ildar/schoolpoint/education/integration/LessonContentLifecycleIntegrationTest.java` fail. Every call to the document endpoint answers **HTTP 500** instead of the expected 200/400/403/404. The server log shows `NoResourceFoundException`.

**Root cause:** the test helpers build stale URLs:

```java
private static String docUrl(Long lessonId) { return "/api/v1/lessons/" + lessonId + "/document"; }
```

but the controller is mapped under the topic context — `LessonDocumentController` → `@RequestMapping("/api/v1/topics/{topicId}/lessons/{lessonId}/document")`. The old URL matches no handler, so Spring raises `NoResourceFoundException`, which the global handler maps to 500 (not 404). The frontend uses the current URL (`API_ENDPOINTS.content.lessonDocument(topicId, lessonId)`), so this is a test-only defect. `uploadUrl` (`/api/v1/lessons/{id}/assets`) and the asset-download URL need the same review.

**Impact:** the HTTP-level contract of the lesson document API (draft save, optimistic locking, archived-lesson rejection, media upload) is currently unverified — only unit-level coverage exists (`LessonDocumentCommandServiceTest`, `LessonDocumentPublicationServiceTest`).

**Where to look:** the `docUrl` / `uploadUrl` / `downloadUrl` helpers of the test class — they need the `topicId` that the controller mapping requires.

## ISSUE-024 — PDF Export Produced No File: Backend HTTP 500, Silenced Document Fetch, Crash on a Titleless Lesson (Resolved)

**Status:** Resolved (2026-10-20).

**Area:** Backend / education → lesson export; frontend / document export → `useDocumentExport`, `usePdfExport`, `htmlRenderer`

**Symptoms:** «Экспорт PDF» in the Lesson Editor produced **no file at all**. Depending on the lesson and the export variant, the user saw either nothing whatsoever (no file, no message) or a generic «Не удалось создать PDF…» with no file. A direct `POST /render/pdf` returned 200 and a valid PDF, so the renderer looked healthy.

**Finding 1 (FACT) — the export-document endpoint returned HTTP 500 for the «С ответами» variant.** `LessonExportService.mapBlock` threw `UnsupportedOperationException("Block type not yet supported for PDF export: …")` for `ACTIVITY_REFERENCE`, `DRAWING`, `AUDIO`, `PDF`, `EPUB`. The audience filter (`isBlockAllowedForAudience`) dropped those types only for `STUDENT`; for `TEACHER` every block reached `mapBlock`, so one non-printable section made the whole export fail. Backend log: `UnsupportedOperationException … at LessonExportService.mapBlock(LessonExportService.java:140)` → `GlobalExceptionHandler` → HTTP 500.

**Finding 2 (FACT) — the frontend swallowed the failure of the document step completely.** `useDocumentExport.fetchLessonForExport` / `fetchExerciseForExport` caught the error, stored it in a state field that no consumer renders, and returned `null`; every consumer then did `if (doc) { … }`. A failed document fetch therefore produced neither a file nor a message — the export simply ended. Reproduced in a real browser: `GET /export-document → 500` → **no download, no snackbar** (the only visible trace was the console).

**Finding 3 (FACT) — `renderToHtml` crashed before the request to the renderer when the document had no title.** The backend's `ExportDocumentResponse.LessonDocument` is serialized with `@JsonInclude(NON_NULL)`, so a lesson without a title is returned **without** the `title` key, while the frontend model declared `title: string`. `escapeHtml(doc.title)` then called `undefined.replace(…)`. Browser console: `TypeError: Cannot read properties of undefined (reading 'replace') at escapeHtml → renderLessonDocument → renderToHtml`. The export aborted before `POST /render/pdf` was even sent.

**Finding 4 (FACT) — the renderer response was accepted blindly.** A 200 response with an empty body (or a foreign format) was turned into a Blob and downloaded as `<name>.pdf` — the user received a broken file and the export was treated as successful.

**Fix:**
- `LessonExportService.mapBlock` no longer throws for the known non-printable block types — the block is skipped (`null`), and `toExportDocument` omits it. The export of such a lesson now works for both audiences; the non-printable blocks are not in the document. An **unknown** block type still fails loudly (`IllegalStateException`) — that is a programming error, not a content limitation.
- `useDocumentExport` reports a failed document fetch through the shared notifier: «Не удалось создать PDF: не удалось получить данные документа. Попробуйте ещё раз позже». The technical reason stays in the console (`reportAsyncFailure`).
- `renderToHtml` survives a document without a title (`documentTitle(doc)` → «Без названия»); the model now declares `title?: string | null`, matching the API contract. The same crash also broke «Предпросмотр».
- `usePdfExport` validates the answer before the download (non-empty body + `%PDF-` signature + PDF content type) and treats anything else as a failure. The object URL is released **after** the download was started (a synchronous `revokeObjectURL` could cancel it), and the success confirmation («PDF сформирован, файл скачивается») is shown only after the download was actually triggered. The request now carries the real bearer token (`authStorageService.getAccessToken()`; the old code read a non-existent `access_token` key and sent `Bearer `).

**Verification:** backend `LessonExportServiceTest` (21 tests) green, including a new regression test for a lesson with an `AUDIO` block. Frontend `document-export` suite 260 tests green (16 new: response validation, download-trigger failure, deferred object-URL release, success confirmation, silenced document fetch, titleless document). Real-browser verification in Chromium against the running stack: lesson «Первый урок по PS» (2 tasks) — both variants download a valid PDF (463 KB student / 471 KB teacher) with the logo, both tasks, no points and the `SENTENCE_BUILDER` answer line; lesson with `AUDIO`/`PDF` blocks — both variants now download (before the fix: «С ответами» → HTTP 500 → no file, no message); injected failures (document fetch 500/404, renderer 500, renderer unreachable, 200 with an empty or a JSON body) — every one of them now produces a clear Russian message and **no** file.

**Where to look:** `LessonExportService.mapBlock` / `isBlockAllowedForAudience`, `useDocumentExport.fetchLessonForExport` / `fetchExerciseForExport`, `htmlRenderer.documentTitle` / `escapeHtml`, `usePdfExport.isPdfPayload` / the download block, `ExportDocument.ts` (`title?`).

## ISSUE-025 — Exercise Export Fails With HTTP 500 on a `SENTENCE_BUILDER` Question (Open — pre-existing, content decision)

**Status:** Open — pre-existing (present at `HEAD`, not introduced by the export-path fix of ISSUE-024); **not fixed here** because the answer is a content decision.

**Area:** Backend / education → exercise export; frontend / content studio → exercise editor

**Symptoms:** «Экспорт PDF» in the Exercise Editor produces no file for an exercise that contains a «Соберите предложение» (`SENTENCE_BUILDER`) question. The backend log shows `IllegalStateException: Unsupported question type for export: SENTENCE_BUILDER` at `ExerciseExportService.mapQuestion` → HTTP 500.

**Finding (FACT):** `ExerciseExportService.mapQuestion` supports `SINGLE_CHOICE`, `MULTIPLE_CHOICE`, `TRUE_FALSE`, `SHORT_TEXT`, `NUMBER`, `EXPRESSION`, `INPUT`, `FILL_IN_BLANKS`, `FILL_GAPS`, `MATCHING`, `ORDERING`; every other type hits `default -> throw new IllegalStateException(...)`. `SENTENCE_BUILDER` was never in that list (`HEAD` has 0 occurrences of the type) — it is a long-standing limitation, not a regression.

**Why not fixed here:** printing a sentence-builder question inside an *exercise* needs its own representation (word bank + answer line — the mechanism the lesson path already uses via `ExportContentMapper.mapQuestionBody`) and a decision about what the student sees. That is export **content** work, which the current phase explicitly excludes («не переделывать оформление PDF и содержимое заданий без необходимости», «не начинать следующую фазу QUESTION_REFERENCE»).

**User-visible impact after ISSUE-024:** the failure is no longer silent — the user gets «Не удалось создать PDF: не удалось получить данные документа. Попробуйте ещё раз позже» instead of nothing at all.

**Where to look:** `ExerciseExportService.mapQuestion` (the `default` branch) and `ExportContentMapper.mapQuestionBody` (the sentence-builder representation already used by the lesson export).

## ISSUE-026 — PDF Export Claimed «Файл скачивается» Without Any Way to Confirm the Download (Resolved — honest notification)

**Status:** Resolved (2026-10-20) — frontend only. The reported symptom could **not** be reproduced; the fix removes the unverifiable claim and a timer-based object-URL revoke, which were the only real defects found on the download path.

**Area:** Frontend / document export → `usePdfExport` (lesson, task and exercise export share the hook)

**Reported symptom:** after «Экспорт PDF» the user saw the success snackbar «PDF сформирован, файл скачивается», but no file appeared in the browser's downloads.

**Investigation (FACT):** the whole chain was traced in the running stack — document fetch → `POST :3001/render/pdf` → PDF validation → `URL.createObjectURL` → `<a download>` → `link.click()` → object-URL release → snackbar. In native Google Chrome 155 (CDP, fresh profile, real download directory), Playwright Chromium and WebKit, and headless Chromium the same lesson («Первый урок по PS») downloaded valid PDFs: student 463005 B, «С ответами» 470960 B, `%PDF-` header, three exports in a row. Chrome's own `Page.downloadWillBegin` / `downloadProgress` events reached `completed`. Delays of 7 s (expired user activation), a backgrounded tab, and immediate/1 s/never `revokeObjectURL` all still downloaded. The renderer answer was HTTP 200 `application/pdf`. No managed Chrome policy, CSP or service worker interfered; the user's Chrome profile is TCC-protected, so its download settings/extensions could not be inspected, and no SchoolPoint `.pdf`/`.crdownload` from the reported attempt exists on disk.

**Finding 1 (FACT) — the confirmation was not verifiable.** A web page gets no event when a download is accepted or saved; `link.click()` proves only that the command was dispatched. The snackbar asserted that the file was already downloading, which is exactly the claim that was false for the user.

**Finding 2 (FACT) — the object URL was revoked 1 s after the click.** A timer cannot know when the browser finished reading the blob (save dialog, extension check, deferred start); the same timer would also have released the URL too late in other cases. It was removed and the URL now lives until the next export or `pagehide`.

**Fix:**
- After a valid click the notifier shows the **informational** message «Скачивание PDF начато. Если файл не появился, разрешите скачивание в браузере и повторите экспорт» (`notify(..., 'info')`) — no claim that the file was saved.
- The download command is validated before the click: the URL must be a `blob:` address and `download` must be non-empty; otherwise the export fails with the normal error message and no click.
- The object URL is no longer revoked on a timer: the previous URL is revoked at the start of the next export, the current one on `pagehide`, and immediately if `link.click()` throws (no download was started).
- The link element is removed in `finally`; a click failure still produces the error message and no success notification.

**Verification:** `src/features/document-export` — 10 files / 263 tests green (new: info-only message, no revoke within 60 s, revoke on next export, revoke on `pagehide`, invalid link, revoke on click failure); `LessonEditorHeader.test.tsx` 8/8. Native Chrome re-run after the change: student/teacher/second export all saved valid PDFs with the new snackbar text; artificial renderer failure in the same browser → error snackbar, zero files, zero download events. `tsc`/ESLint on the touched files: ESLint clean; `tsc` reports only the pre-existing `MathCalculatedVsCorrectAnswer.test.tsx` syntax errors (tracked, unmodified file).

**Limitation:** «download started» is the strongest statement a web page can make. If a browser policy, extension or profile setting blocks the download, only the browser's own indicator will show it — hence the hint in the message.

**Where to look:** `frontend/src/features/document-export/hooks/usePdfExport.ts` (`EXPORT_STARTED_MESSAGE`, `objectUrlRef`, `releaseObjectUrl`, link validation), `usePdfExport.test.ts` (delivery describe), `docs/PDF_EXPORT_AND_PREVIEW.md` → «Обработка ошибок экспорта».

## ISSUE-027 — SENTENCE_BUILDER Drag Changed the Correct Answer (Resolved)

**Status:** Resolved (2026-10-20) — additive JSON contract, no SQL migration.

**Area:** Frontend / Content Studio question composer + `SentenceBuilderEditor`; backend / assessment student delivery.

**Symptoms:** In the «Соберите предложение» editor, dragging a word in the list also changed «Правильный ответ». The canonical answer was the editor list order, so the displayed word order and the checked answer were the same array.

**Finding (FACT):** `SentenceBuilderEditor` rendered `Reorder.Group values={tokens} onReorder={onChange}` and the composer wrote the drag result into `state.sentenceTokens`. The right-hand «Правильный ответ» panel read the same `sentenceTokens`, and `questionPayload.ts` serialized that array as `sentenceBuilderContent.tokens`. `SentenceBuilderAnswerEvaluator` compares the ordered `tokenId` sequence, so any drag silently redefined correctness. The backend had only `tokens`; the student endpoint always shuffled per request.

**Fix:** `SentenceBuilderContent` gained the optional `presentationOrder: string[]` (token ids). `tokens` remains the canonical answer and is never touched by drag/shuffle. The editor splits the two arrays, «Перемешать» and drag mutate only `presentationOrder`, and «Разбить на слова» starts with a shuffled non-identity order for 2+ tokens. A valid stored order is delivered as-is; absent/invalid keeps the legacy random shuffle, so old questions open and behave as before. Legacy questions save without the field unless the author explicitly drags/shuffles/re-splits. No SQL migration: `content_json` is JSONB and the field is additive.

**Verification:** backend `SentencePresentationOrderTest`, `SentenceBuilderContentValidatorTest`, `SentenceBuilderContentJsonTest`, `SentenceBuilderQuestionServiceTest` (19 tests) green; frontend editor/utils/player/payload/composer/lesson-card tests green (166 tests across 7 files), including canonical-vs-presentation and legacy omission. Browser-verified in real Chromium against the live stack (vite :3000 + backend :8080 + Postgres): legacy question opens in canonical order with the «порядок показа ещё не зафиксирован» hint; «Перемешать» ×4 and a manual mouse drag change only the presentation order and never the canonical; the save payload carries `tokens` (source order) plus `presentationOrder` (a permutation of the token ids) and both land in `content_json` independently; reopen restores them separately; re-splitting with `I get up at seven o'clock.` replaces the canonical (apostrophe kept inside one token) while shuffle leaves it alone; saving a legacy question without touching the order sends no `presentationOrder` at all; the lesson card check reports «Пока неверно» for a wrong order and «Верно!» for the canonical.

**Where to look:** `SentenceBuilderEditor.tsx`, `sentenceBuilderUtils.ts`, `QuestionComposer.tsx`, `questionPayload.ts`, `SentenceBuilderPlayer.tsx`, `QuestionReferenceBlock.tsx`, `SentenceBuilderContent.java`, `SentencePresentationOrder.java`, `SentenceBuilderContentValidator.java`, `SentenceBuilderQuestionService.java`.


## ISSUE-028 — FILE Block: Replacing an Uploaded File Never Opened the Picker; an Asset-less Shell Broke the Whole Document Save (Resolved)

**Status:** Resolved (2026-10-21) — frontend only, no API/DB contract change, no SQL migration.

**Area:** Frontend / Lesson Editor — `blocks/file/FileBlock.tsx`, `model/adapters.ts`, `model/editorStore.ts`.

**Symptoms:** (1) After a file was uploaded, the «Заменить» button did nothing — no file dialog appeared. (2) In a read-only lesson the editor hid «Скачать», while the published renderer (student mode) offered it — the same attachment was downloadable in one view and not in the other. (3) A FILE block whose upload never completed (failed / cancelled / still pending) made the **entire lesson document unsavable**: autosave sent `assetId: ''` and the backend answered 400.

**Finding (FACT):** the file input was rendered only inside the `hasAsset === false` branch, so `fileInputRef.current` was `null` in the committed branch and `pickFile()` was a no-op. The «Скачать» button was wrapped in `!readOnly`, although the backend authorizes `GET /assets/{uuid}/download` with `LESSON_VIEW` only (`MediaAssetController.downloadByUuid`) — the same permission the lesson read endpoint requires; `readOnly` forbids modification, not reading. `blockForPayload` had no `isUuid` guard for FILE (IMAGE/AUDIO/PDF/EPUB all had one), while the load path (`sanitizeBlock`) already dropped asset-less FILE blocks — so the save path sent a payload the backend must reject (`SimpleBlockValidators.FILE` → `AssetRefValidator`: «FILE block requires an assetId»). `isLocalOnlyBlock` did not cover FILE either, so a passive server-snapshot apply (background refetch / own-save echo) deleted a block whose upload was still in flight, and the upload commit landed on an unknown id.

**Fix:** one `<input type="file">` for both branches with a shared change handler; «Скачать» is a read action and stays available in read-only (editor and renderer now share one `FileCard`, so the contract cannot drift); a failed download is reported instead of being swallowed; `upload.reset()` starts every attempt clean, so a stale server error never sits next to a new client-side error or a successful upload; the FILE block joined the asset-less-shell rule (`blockForPayload` omits it, `sanitizeBlock` drops it, `isLocalOnlyBlock` preserves it across a passive apply, an explicit `force` apply still drops it). Deleting a block still does NOT delete the asset — the platform has no asset-delete endpoint, and the file may be referenced elsewhere.

**Verification:** frontend `src/features/lesson-editor/blocks/file/*` + `model/fileBlock.test.ts` — 27 tests green (replace flow, readOnly contract, upload-error lifecycle on the real `useMutation`, download parity, shell/payload symmetry). `tsc` and `eslint` on the touched files are clean — the 24 remaining `tsc` errors and 5 `eslint` errors in `adapters.ts`/`editorStore.ts` are pre-existing in the working tree (an unrelated pin/collapse refactor), and the error set is byte-identical with and without these changes. Not verified in a browser.

**Where to look:** `frontend/src/features/lesson-editor/blocks/file/FileBlock.tsx` (`FileCard`, `onFileChange`, `upload.reset()`), `frontend/src/features/lesson-editor/model/adapters.ts` (`blockForPayload` FILE case, `isLocalOnlyBlock`), `frontend/src/features/lesson-editor/model/editorStore.ts` (shell-preservation comment), `docs/ai/lesson-editor.md` → «FILE block».


## ISSUE-029 — `GET /api/v1/programs/{id}/structure`: `ProgramGradeSubjectResponse` Contains Hardcoded Zero Lesson Aggregates (Open — follow-up)

**Status:** Open — follow-up, not fixed in the OpenAPI schema task (`openapi-program-grade-subjects.yaml`); Java business logic and DTOs intentionally unchanged.

**Area:** Backend / education → program structure (`ProgramStructureService`, `ProgramStructureController`, `ProgramGradeSubjectsController`); API contract of `ProgramGradeSubjectResponse`.

**Issue:** `ProgramStructureService.toSubjectResponse()` builds `ProgramGradeSubjectResponse` with hardcoded `lessonsActualTotal = 0` and `lessonsPlannedTotal = 0`, bypassing `ProgramGradeSubjectAggregateService.enrich(...)`. This contradicts the documented `ProgramGradeSubjectResponse` OpenAPI schema semantics (`required` fields, `minimum: 0`, descriptions «actual non-deleted lessons…» / «sum of effectiveTarget…», and `404` semantics when the current user does not exist). Clients reading the program structure receive unreliable aggregates and cannot distinguish “no lessons” from “aggregation not implemented”.

**Established facts from the code:**
- `ProgramStructureController#getStructure` (`GET /api/v1/programs/{id}/structure`, `@PreAuthorize` `PROGRAM_VIEW`) already accepts `CurrentUser` and passes `currentUser.userId()` to `ProgramStructureService.getStructure(id, userId)`.
- `getStructure` resolves the effective program and calls `buildStructure(effective)` **without** `userId`.
- `buildStructure` performs 2 queries (grades + ordered subjects), groups `ProgramGradeSubject` by `ProgramGrade`, and maps every subject through `toSubjectResponse(...)` with hardcoded `0` / `0`.
- The same `buildStructure` result is returned by `addGrade`, `deleteGrade`, `addSubjectToGrade`, `removeSubjectFromGrade`, `reorderGrades`, and by `ProgramGradeSubjectsController#addSubjectToGrade`.
- `ProgramGradeStructureResponse.subjects` is `List<ProgramGradeSubjectResponse>` (line 14).
- `/programs/{id}/structure` is not described in the current `backend/docs/api/*.yaml` specifications.

**Options:**
- **A — enrich with batch aggregates.** Pass `userId` into `buildStructure(...)` and connect one batch call to `ProgramGradeSubjectAggregateService.enrich(flatListOfSubjects, userId)` for all structure `toResponse` paths. Cover all `buildStructure` callers, including the mutational methods. Ensure there is no N+1 (one topics query and one grouped lesson-count query for the whole response).
- **B — separate nested DTO/schema.** Introduce a separate nested DTO/OpenAPI schema for subjects inside the program structure without `lessonsActualTotal` / `lessonsPlannedTotal`. **This is a breaking change** for `ProgramGradeStructureResponse.subjects` (the field type changes) and for any consumers of `GET /api/v1/programs/{id}/structure`; it requires checking existing clients and a decision on contract versioning.

**Acceptance criteria:**
- [ ] `GET /api/v1/programs/{id}/structure` returns either real current-user batch aggregates (option A) or a separate DTO without aggregate fields (option B), and the result matches the documented OpenAPI contract.
- [ ] Option A: behavior on a missing user is explicitly defined for **mutational methods** (`addGrade`, `deleteGrade`, `addSubjectToGrade`, `removeSubjectFromGrade`, `reorderGrades`) as well as for `GET /structure`: either guarantee `CurrentUser` validation before the operation starts (as in the controller), or document that `404` is returned **before** any mutation, not after it.
- [ ] Option A: with an existing user, `lessonsActualTotal` / `lessonsPlannedTotal` match real topic/lesson data; with a missing user, `404` matches the `ProgramGradeSubjectResponse` aggregate semantics.
- [ ] Option B: document the breaking-change decision for `ProgramGradeStructureResponse.subjects` / `GET /programs/{id}/structure` and, if needed, contract versioning.
- [ ] No N+1 regression: SQL-count on a structure with several grades/subjects does not grow linearly with the number of subjects (cover with an integration test using Hibernate statistics, following existing SQL-count tests).
- [ ] Test with multiple principals/users and a structure with an empty subject list.
- [ ] Java code is changed in a separate task with the relevant `education` module tests run.

**Where to look:** `backend/src/main/java/.../education/application/service/ProgramStructureService.java` (`getStructure`, `buildStructure`, `toSubjectResponse`), `controller/ProgramStructureController.java`, `controller/ProgramGradeSubjectsController.java`, `application/service/ProgramGradeSubjectAggregateService.java`, `application/dto/ProgramGradeStructureResponse.java`.

## ISSUE-030 — PDF field/annotation validation uses A4 default instead of real PDF page dimensions (Open — follow-up)

**Status:** Open — follow-up, not fixed in E1.2 (documented limitation). E1.2 validation itself is strict and tested; the A4 default is only the page-bounds approximation for PDF documents.

**Area:** Backend / education → PDF exercise validation (`PdfFieldGeometryValidator`, `PdfFieldService.pageWidthOf/pageHeightOf`, `PdfExerciseDocumentEntity`); frontend PDF editor geometry checks.

**Issue:** `PdfExerciseDocumentEntity` does not persist real page dimensions (`imageWidth`/`imageHeight` exist only for IMAGE documents). For PDF documents `PdfFieldGeometryValidator` therefore uses `DEFAULT_PAGE_WIDTH_PT = 595` and `DEFAULT_PAGE_HEIGHT_PT = 842` (A4, PDF points). The frontend validates field rects and annotations against actual `pdf.js` page dimensions (`pdfPageDimensions(viewport)` / `page.getViewport({ scale: 1 })`). For non-A4 PDFs (Letter 612×792, A3 842×1191, custom sizes) this can cause:

- **false positive 400** — a rect valid on the real larger page but extending past A4 is rejected by the backend;
- **false negative** — a rect extending past a smaller real page but inside A4 is accepted by the backend.

This was explicitly documented in Javadoc/OpenAPI (`PdfFieldGeometryValidator.DEFAULT_PAGE_WIDTH_PT`, `PdfFieldService.pageWidthOf/pageHeightOf`, `PdfExerciseFieldDto` / `PdfExerciseAnnotationDto` `@Schema`) and is tracked here as follow-up F1.

**Follow-up F1 (medium priority):**
- [ ] Persist real page dimensions in `PdfExerciseDocumentEntity` (document-level `pageWidth`/`pageHeight`, or per-page dimensions if pages differ), fill them when uploading/importing PDF (PDFBox or client metadata) and add a migration.
- [ ] Use persisted dimensions in `PdfFieldService.pageWidthOf/pageHeightOf` / `PdfFieldGeometryValidator` (keep A4 only as fallback when dimensions are unknown for legacy rows).
- [ ] Add integration tests for non-A4 pages (Letter/A3/custom) covering both false-positive and false-negative cases, and update OpenAPI/DTO descriptions.

**Follow-up F2 (low priority, related):** frontend `isValidPdfAnnotation` / `assertValidPdfField` and backend `PdfFieldGeometryValidator` duplicate validation rules (including PENCIL/BRUSH min 2 points, HIGHLIGHT rects, TEXT_BOX requirements). Consider one shared schema/config or generated contract tests to prevent future drift.

**Where to look:** `backend/src/main/java/ru/ildar/schoolpoint/education/domain/document/PdfFieldGeometryValidator.java`, `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/PdfFieldService.java`, `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/pdf/PdfExerciseDocumentEntity.java`, `frontend/src/features/pdf-form/pdf/pdfCoordinates.ts`, `frontend/src/features/pdf-form/model/annotationTypes.ts`.

---

## Historical Issues (from agent.md)

- Draft lessons data leak (agent.md 9.1) — Needs verification if fully resolved
- Lesson document access vulnerability (agent.md 9.2) — Needs verification
- Media asset access vulnerability (agent.md 9.3) — Needs verification
- Drawing color applied one stroke late — Partially addressed by pointerdown capture
- Intersecting lines cannot be deleted — splitStrokesByEraser handles per-stroke independently
- React Query 401 before login — Fixed via auth-aware enabled guards
- sortOrder=0 validation — Fixed (@PositiveOrZero)
- Permission enum mismatch — Needs verification
