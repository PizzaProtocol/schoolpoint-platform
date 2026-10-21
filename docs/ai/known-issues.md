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

## ISSUE-025 — Exercise Export Fails With HTTP 500 on a `SENTENCE_BUILDER` Question (Open — pre-existing, content decision)

**Status:** Open — pre-existing (present at `HEAD`, not introduced by the export-path fix of ISSUE-024); **not fixed here** because the answer is a content decision.

**Area:** Backend / education → exercise export; frontend / content studio → exercise editor

**Symptoms:** «Экспорт PDF» in the Exercise Editor produces no file for an exercise that contains a «Соберите предложение» (`SENTENCE_BUILDER`) question. The backend log shows `IllegalStateException: Unsupported question type for export: SENTENCE_BUILDER` at `ExerciseExportService.mapQuestion` → HTTP 500.

**Finding (FACT):** `ExerciseExportService.mapQuestion` supports `SINGLE_CHOICE`, `MULTIPLE_CHOICE`, `TRUE_FALSE`, `SHORT_TEXT`, `NUMBER`, `EXPRESSION`, `INPUT`, `FILL_IN_BLANKS`, `FILL_GAPS`, `MATCHING`, `ORDERING`; every other type hits `default -> throw new IllegalStateException(...)`. `SENTENCE_BUILDER` was never in that list (`HEAD` has 0 occurrences of the type) — it is a long-standing limitation, not a regression.

**Why not fixed here:** printing a sentence-builder question inside an *exercise* needs its own representation (word bank + answer line — the mechanism the lesson path already uses via `ExportContentMapper.mapQuestionBody`) and a decision about what the student sees. That is export **content** work, which the current phase explicitly excludes («не переделывать оформление PDF и содержимое заданий без необходимости», «не начинать следующую фазу QUESTION_REFERENCE»).

**User-visible impact after ISSUE-024:** the failure is no longer silent — the user gets «Не удалось создать PDF: не удалось получить данные документа. Попробуйте ещё раз позже» instead of nothing at all.

**Where to look:** `ExerciseExportService.mapQuestion` (the `default` branch) and `ExportContentMapper.mapQuestionBody` (the sentence-builder representation already used by the lesson export).

## ISSUE-027 — SENTENCE_BUILDER Drag Changed the Correct Answer (Resolved)

**Status:** Resolved (2026-10-20) — additive JSON contract, no SQL migration.

**Area:** Frontend / Content Studio question composer + `SentenceBuilderEditor`; backend / assessment student delivery.

**Symptoms:** In the «Соберите предложение» editor, dragging a word in the list also changed «Правильный ответ». The canonical answer was the editor list order, so the displayed word order and the checked answer were the same array.

**Finding (FACT):** `SentenceBuilderEditor` rendered `Reorder.Group values={tokens} onReorder={onChange}` and the composer wrote the drag result into `state.sentenceTokens`. The right-hand «Правильный ответ» panel read the same `sentenceTokens`, and `questionPayload.ts` serialized that array as `sentenceBuilderContent.tokens`. `SentenceBuilderAnswerEvaluator` compares the ordered `tokenId` sequence, so any drag silently redefined correctness. The backend had only `tokens`; the student endpoint always shuffled per request.

**Fix:** `SentenceBuilderContent` gained the optional `presentationOrder: string[]` (token ids). `tokens` remains the canonical answer and is never touched by drag/shuffle. The editor splits the two arrays, «Перемешать» and drag mutate only `presentationOrder`, and «Разбить на слова» starts with a shuffled non-identity order for 2+ tokens. A valid stored order is delivered as-is; absent/invalid keeps the legacy random shuffle, so old questions open and behave as before. Legacy questions save without the field unless the author explicitly drags/shuffles/re-splits. No SQL migration: `content_json` is JSONB and the field is additive.

**Verification:** backend `SentencePresentationOrderTest`, `SentenceBuilderContentValidatorTest`, `SentenceBuilderContentJsonTest`, `SentenceBuilderQuestionServiceTest` (19 tests) green; frontend editor/utils/player/payload/composer/lesson-card tests green (166 tests across 7 files), including canonical-vs-presentation and legacy omission. Browser-verified in real Chromium against the live stack (vite :3000 + backend :8080 + Postgres): legacy question opens in canonical order with the «порядок показа ещё не зафиксирован» hint; «Перемешать» ×4 and a manual mouse drag change only the presentation order and never the canonical; the save payload carries `tokens` (source order) plus `presentationOrder` (a permutation of the token ids) and both land in `content_json` independently; reopen restores them separately; re-splitting with `I get up at seven o'clock.` replaces the canonical (apostrophe kept inside one token) while shuffle leaves it alone; saving a legacy question without touching the order sends no `presentationOrder` at all; the lesson card check reports «Пока неверно» for a wrong order and «Верно!» for the canonical.

**Where to look:** `SentenceBuilderEditor.tsx`, `sentenceBuilderUtils.ts`, `QuestionComposer.tsx`, `questionPayload.ts`, `SentenceBuilderPlayer.tsx`, `QuestionReferenceBlock.tsx`, `SentenceBuilderContent.java`, `SentencePresentationOrder.java`, `SentenceBuilderContentValidator.java`, `SentenceBuilderQuestionService.java`.


## Historical Issues (from agent.md)

- Draft lessons data leak (agent.md 9.1) — Needs verification if fully resolved
- Lesson document access vulnerability (agent.md 9.2) — Needs verification
- Media asset access vulnerability (agent.md 9.3) — Needs verification
- Drawing color applied one stroke late — Partially addressed by pointerdown capture
- Intersecting lines cannot be deleted — splitStrokesByEraser handles per-stroke independently
- React Query 401 before login — Fixed via auth-aware enabled guards
- sortOrder=0 validation — Fixed (@PositiveOrZero)
- Permission enum mismatch — Needs verification
