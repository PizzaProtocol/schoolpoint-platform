# Assessment / Quiz

## Current Implementation

### Quiz Entities

- `QuizEntity` (UUID PK) — aggregate root, currentVersion, publishedVersion
- `QuizVersionEntity` (UUID PK) — versionNumber, title, quizType, status, timeLimitMinutes, attemptLimit, passingScorePercent
- `QuizQuestionEntity` (UUID PK) — junction: quizVersion ↔ questionVersion, orderNumber, customPoints

### Question Entities

- `QuestionEntity` (UUID PK, `question`) — aggregate root, exercise_id (FK→exercise), currentVersion, publishedVersion
- `QuestionVersionEntity` (UUID PK, `question_version`) — title, questionText, questionType (`@Enumerated(STRING)` → `QuestionType`), difficultyLevel, points, status, content_json (JSONB для INPUT/FILL_GAPS/SENTENCE_BUILDER), answerFeedbackMode
- `QuestionOptionEntity` (UUID PK) — text, isCorrect, orderNumber
- Legacy `question.entity.QuestionEntity` (Long PK, `questions`) — хранит `questionType` как `VARCHAR`, без версионирования; используется только `/api/admin/questions`, мигрирован на SSOT-enum.

### Enums

- **QuizStatus:** DRAFT → IN_REVIEW → PUBLISHED → ARCHIVED
- **QuizType:** ONBOARDING, PRACTICE, HOMEWORK, ASSESSMENT, EXAM, OLYMPIAD, DIAGNOSTIC, SURVEY
- **QuestionStatus:** DRAFT → PUBLISHED → ARCHIVED
- **QuestionType (SSOT: `assessment.domain.QuestionType`):** SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, SHORT_TEXT, NUMBER, INPUT, MATCHING, ORDERING, EXPRESSION, FILL_IN_BLANKS, FILL_GAPS, INTERACTIVE_PDF, SENTENCE_BUILDER
  - Legacy дубль `question.enums.QuestionType` помечен `@Deprecated(forRemoval=true)` — использовать только assessment-домен.
  - Рассинхронизация устранена: `INPUT`/`FILL_GAPS` теперь присутствуют только в SSOT; legacy API (`/api/admin/questions`) отклоняет structured-типы с сообщением `Use /api/v1/questions`.
- **ContentScope:** SYSTEM, SCHOOL, PRIVATE
- **AnswerFeedbackMode:** IMMEDIATE (для всех), + DEFERRED/CUSTOM для INPUT/FILL_GAPS/SENTENCE_BUILDER

### Question Publish Validation (инвариант домена `QuestionVersionEntity.validateBeforePublish()`)

Категории хранения (см. Javadoc `QuestionType`):

1. **Вариантивные (Choice-based):** SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE — `QuestionOptionEntity` (`options` с `isCorrect`); `correctAnswer` и `contentJson` = null.
   - SINGLE_CHOICE: ≥2 options, exactly 1 correct
   - MULTIPLE_CHOICE: ≥2 options, ≥1 correct
   - TRUE_FALSE: exactly 2 options, exactly 1 correct
2. **Простые значения (Simple Value):** SHORT_TEXT, NUMBER, EXPRESSION, FILL_IN_BLANKS — поле `correctAnswer`; `options` и `contentJson` = null.
3. **Структурированный контент (Structured Content):** INPUT, FILL_GAPS, SENTENCE_BUILDER — JSON-колонка `content_json` (`InputQuestionContent` / `SentenceBuilderContent`); `options` пуст, `correctAnswer` = null; эталон ответа инкапсулирован внутри контента. Валидация структуры: `InputContentValidator` / `SentenceBuilderContentValidator` / `FillGapsDocumentValidator`.
4. **Специальные:** INTERACTIVE_PDF — контент в `pdf_exercise_documents`/`pdf_exercise_fields`, не использует ни `options`, ни `correctAnswer`, ни `contentJson`.
5. **Зарезервированные:** MATCHING, ORDERING — публикация запрещена.

#### SENTENCE_BUILDER: canonical answer vs presentation order

`SentenceBuilderContent` has two independent concerns:

- `tokens: [{id, text}]` — **canonical answer**. The array order is the
  correct sentence; `SentenceBuilderAnswerEvaluator` compares the ordered
  `tokenId` sequence and never reads `presentationOrder`.
- `presentationOrder?: string[]` — optional token ids in the order shown to the
  student. It must be an exact permutation of the token ids when present
  (`SentenceBuilderContentValidator`); absent/empty/invalid is treated as "not
  authored".

Authoring semantics (`SentenceBuilderEditor`):

- «Разбить на слова» sets `tokens` from the source sentence and starts the
  presentation order with a **shuffled** (non-identity for 2+ tokens) order;
  the canonical order is never derived from the displayed list.
- Drag and «Перемешать» mutate only `presentationOrder`; `tokens` (ids, texts,
  order) are untouched.
- A legacy question with no stored order is displayed in canonical order; an
  explicit order is created only when the author drags, shuffles or re-splits.
  Saving such a question without those actions omits the field, preserving the
  historical random presentation.

Delivery semantics (`SentenceBuilderQuestionService`):

- valid `presentationOrder` → student receives tokens in that fixed order;
- absent/invalid → the legacy per-request random shuffle
  (`SentenceTokenShuffler.shuffleDifferentFromCanonical`);
- one token → returned as-is (no shuffle exception).

Storage: `content_json` is JSONB, so the optional field needs **no SQL
migration**. The field is additive and backward compatible; old rows without it
deserialize to `null`.


### API

**QuizController** (`/api/v1/quizzes`): Currently only GET (list). Full CRUD not yet wired.

**QuestionBankController** (`/api/v1/questions`): Full CRUD + bulk operations (publish/archive/delete) + version management.

**QuestionAnswerController:** Student INPUT question submission.

### Services

- QuizBuilderService — quiz construction
- QuestionBankService — question CRUD
- QuestionVersionService — version lifecycle
- QuestionBulkService — bulk operations
- InputQuestionAnswerService — INPUT type answer checking

### Answer Checking Rules (source of truth)

The server validators are the ONLY source of truth for correctness:

- `TextAnswerValidator` — trim (null/true → on, false → off), collapse
  whitespace only when `normalizeWhitespace == true`, ё→е only when
  `normalizeYo == true`, `equalsIgnoreCase` unless `caseSensitive`;
  multiple reference answers are allowed;
- `NumberAnswerValidator` — `BigDecimal` grammar and `compareTo`
  (`02`, `2.0`, `+4`, `1e3`, `-0` are equivalent); `BigDecimal` accepts a
  leading or a trailing decimal point (`2.` = 2, `.2` = 0.2 — measured on
  OpenJDK 21), and rejects a comma, letters, an empty string and an exponent
  without digits;
- `DecimalAnswerValidator` — one separator `,` or `.`
  (`^-?\d+([.,]\d+)?$`), then `compareTo`;
- `SentenceBuilderAnswerEvaluator` — exact equality of the ordered
  `tokenId` sequence (ids, not texts — duplicate words stay unambiguous);
- `InputQuestionAnswerService` — `NO_EVALUATION` fields bypass the validator
  and are `NOT_EVALUATED`; only `IMMEDIATE`/`DEFERRED` participate in the score.

**Local lesson preview (mirror).** `frontend/src/features/question-player/lib/answerCheck.ts`
repeats these rules for the `QUESTION_REFERENCE` card so a teacher can check an
answer without any request, `question_attempt` or `lesson_document` write. It is
a MIRROR, not a second source of truth: any change to a server validator must be
mirrored there and in `answerCheck.test.ts` in the same change. The mirror
differs from the server in exactly one deliberate way: a field with no reference
answers is reported as "check unavailable" instead of being scored incorrect,
because the lesson preview must not produce a false negative from broken author
data (authoring validation prevents that state).

**Case-insensitive comparison (TEXT).** The mirror reproduces Java
`String.equalsIgnoreCase`, NOT `String.prototype.toLowerCase()`: it compares
characters by the canonical form `toLowerCase(toUpperCase(c))` over the SIMPLE
(1:1) Unicode case map (`Character.toUpperCase/toLowerCase`), while
`toLowerCase()` applies the FULL Unicode mapping (SpecialCasing). The difference
is observable — Java accepts `İ`/`i`, `ı`/`I`, `ı`/`i`, `ſ`/`s`, `Σ`/`ς`; a
`toLowerCase()` comparison rejects them. Both reject `ß`/`SS` (different
lengths). Measured against OpenJDK 21 over 419 106 character pairs, the mirror
matches the server everywhere except two documented families: 16 pairs for code
points where Unicode's SpecialCasing mapping differs from the simple mapping
(U+019B, U+0264, U+1C89, U+1C8A, U+A7CB–U+A7DC) and 94 pairs for code points
added in Unicode 16.0 (Garay U+10D50…, Medefaidrin U+16EA0…) that the JDK's
Unicode version does not know. No locale and no Unicode normalization
(NFC/NFD) is involved, so the verdict never depends on the user's environment.

**Two levels of feedback (source of truth: `features/question-player/lib/answerFeedback.ts`).**
Level 1 — the correctness verdict (per-field CORRECT/INCORRECT, the aggregate and
the points) — is shown immediately after the check: the student must understand
right away whether the answer was right. Level 2 — the author's feedback (the
reference answer and the explanation) — is opened only after a CONFIRMED
completion of the whole assignment; checking one question is not a completion, and
a missing completion state counts as "not completed" (fail-closed). The author
(the question creator) always sees their own feedback — that is the meaning of
`CREATOR_ONLY` ("the creator sees the answer and the result"); the student's
level 2 is never revealed in that mode. In the **local preview** of the
`QUESTION_REFERENCE` card the author's level 2 is rendered as the *explanation
only* — the reference answer is never displayed there (audit Ф5).
`EvaluationMode` (per-field check mode)
and `AnswerFeedbackMode` (version-level reveal mode) are unchanged; the policy
works on top of them.

**Q2/Q3 decisions (Phase 5 Completion, 2026-10-21).**
- **Q2 — `CREATOR_ONLY`/`AFTER_COMPLETION` in author preview:** the author
  (audience `AUTHOR`) sees Level 2 immediately after the check, regardless of
  `answerFeedbackMode`. `resolveFeedbackVisibility({ audience: 'AUTHOR', ... })`
  returns `showReferenceAnswer: true, showExplanation: true`. In the
  `QUESTION_REFERENCE` card the **rendered** Level 2 is the *explanation* — the
  reference answer is not displayed (audit Ф5: «Эталонный ответ **никогда** не
  отображается»; `LocalCheckFeedback` renders only the verdict, the per-field
  statuses and the explanation). The student (audience `STUDENT`) only sees
  Level 2 after a confirmed completion of the whole assignment and never in
  `CREATOR_ONLY` mode.
- **Q3 — Preview version:** the author preview in `QUESTION_REFERENCE` checks
  `currentVersion` (draft) — `question.currentVersion ?? question.publishedVersion`.
  This enables checking a question before publishing. The student flow uses
  `PUBLISHED` version only (enforced by server).

**Assignment completion (Phase 6, 2026-10-22).**
The server-side source of truth for "the assigned work is completed" is
`StudentAssignmentCompletionService.isCompleted(exerciseId, studentId)`:
- **Container** — the `Exercise` that owns the question
  (`QuestionAuthorizationService.resolveExercise` rejects a question without an
  exercise, so the id is always resolvable for the student endpoints).
- **Elements** — the published, non-deleted questions of that exercise
  (`AssessmentQuestionRepository.findWorkQuestionIdsByExerciseId`); draft-only,
  archived and deleted questions are not completable elements.
- **Element completed** — the student has a `question_attempt` on it, regardless
  of correctness (`QuestionAttemptRepository.findAttemptedQuestionIdsByStudentAndExercise`).
- **Work completed** — every element has an attempt. No new status, model or
  migration: the state is derived from existing execution records.
- **Fail-closed** — an exercise without answerable elements, an unknown exercise
  or an unknown student yields `false` (a missing state is "not completed").
`GET /api/v1/questions/{id}/student` and `POST /api/v1/questions/{id}/answer`
both compute the state and pass it to
`AnswerFeedbackModePolicy.applyPolicy(realResult, mode, assignmentCompleted)`:
`AFTER_COMPLETION` reveals the verdict only after the confirmed completion;
`CREATOR_ONLY` never reveals it. The student-facing DTOs
(`StudentInputQuestionResponse`, `InputAnswerResult`) carry `assignmentCompleted`
(boolean) and `explanation` (non-null only when level 2 is disclosed). Level 2
for the student is the author's `explanation` only — the reference answer
(`correctAnswers`) is never sent to students at all (`QUESTION_VIEW` is not
granted to STUDENT, V196). The frontend
(`StudentQuestionPage` → `resolveFeedbackVisibility` in
`features/question-player/lib/answerFeedback.ts`) treats a missing
`assignmentCompleted` as not completed and cannot reveal level 2 without the
server-confirmed value.

**Assignment domain model (Phase 7 decision, 2026-10-22 — APPROVED: Option C).**
SchoolPoint has NO assignment domain model. «Assignment»-looking elements are a
never-implemented skeleton and must not be treated as a working model:
`AssignmentStatus` and `AssignmentTarget` enums have zero usages;
`quiz_attempt.quiz_assignment_id` (V7) is nullable, has no FK/table/entity and is
always written as `null` (only writer: onboarding `QuizService.submitAnswers`);
`QuizCompletedEvent` is never published or listened to. The completion of an
assigned work stays **computed** from execution records by
`StudentAssignmentCompletionService` (container = `Exercise`; see the Phase 6
section above) as the single source of truth. Confirmed limitations of this
model: **L1** no recipient (student/class) — completion is identical for every
student of the school; **L2** only INPUT/FILL_GAPS and SENTENCE_BUILDER endpoints
write `question_attempt`, so an exercise containing other question types can
never be completed (fail-closed forever); **L3** the element set is live —
adding a question revokes completion, unpublishing/deleting one can grant it;
**L4** one Exercise → one global completion regardless of the scenario
(homework / lesson card / direct link); **L5** no assignment lifecycle (no due
date, close, cancel); **L6** the student answer path does not check
`ExerciseStatus` (an ARCHIVED exercise stays answerable); **L7** every attempt
exists without any assignment linkage. Introducing a real `Assignment` aggregate
is deferred until a concrete trigger: **T1** a teacher/system assigns work to a
specific student or class; **T2** a deadline or closed/cancelled state must
affect feedback disclosure; **T3** an assigned work must span content types
without `question_attempt` (L2). When triggered, `StudentAssignmentCompletionService`
must remain the single completion facade (internals switch, contract unchanged).
Dead elements are intentionally left in place (user decision 2026-10-22) — do
not build on them without a separate approved design.

**L6 audit (Phase 8, 2026-10-22 — APPROVED: minimal fix, pending implementation).**
The L6 limitation was audited and the gap is confirmed (FACT): the question
submit paths do not check `ExerciseStatus` —
`QuestionAuthorizationService.assertCanSubmit` (used only by
`InputQuestionAnswerService.submitAnswer:165` and
`SentenceBuilderQuestionService.submitAnswer:101`) validates only exercise
existence/school scope via `resolveExercise`, so a student can save a
`question_attempt` on an ARCHIVED (or DRAFT) exercise. The PDF path already
enforces the intended semantics: `PdfExerciseAnswerService.submitAnswers:90`
rejects non-PUBLISHED exercises with 409 `EXERCISE_NOT_PUBLISHED`. Reading stays
allowed (mirrors the PDF path's visible-only `requireExerciseVisible`, and
archiving is documented as not breaking already-attached content).
**User decisions (2026-10-22):** (1) minimal fix — reject ARCHIVED on submit in
`assertCanSubmit` only, keep the read path unchanged, no new permissions, no
schema/DTO changes (exact 409 error code to be chosen at implementation);
(2) fail-closed for an unfinished work when the exercise gets archived — level 2
stays closed, no compensation in `StudentAssignmentCompletionService` (Option C
preserved). Not implemented yet — a separate implementation phase with the
targeted test plan from the Phase 8 report is required.

**Mirror parity rule (enforced).** `features/question-player/lib/answerCheck.ts`
is the exact mirror of server validators (`TextAnswerValidator`,
`NumberAnswerValidator`, `DecimalAnswerValidator`,
`SentenceBuilderAnswerEvaluator`). Any change to a server validator MUST update
the mirror and its tests in the same change. This is verified by paired tests:
`NumberAnswerValidatorTest` ↔ `answerCheck.test.ts` (BigDecimal grammar).

**Version selection: student vs author.** The student works with the PUBLISHED
version of a question, the author edits and previews the DRAFT one.
`GET /api/v1/questions/{id}/student` already serves the published version only.
The lesson/exercise export (`DocumentExportService` → `LessonExportService` /
`ExerciseExportService`) resolves the question per audience: STUDENT → the
published version, TEACHER → the current (draft) version. The draft is NOT
substituted for the student — if a question has no published version, it is
unavailable to the student ("Вопрос недоступен" in the lesson export, omitted
from the exercise export) instead of silently showing an unpublished draft.

**Answer payload (student page).** `POST /api/v1/questions/{questionVersionId}/answer`
requires the `answers` map to contain EXACTLY the ids of the fields of the
answered version: `InputQuestionAnswerService.evaluateAnswers` compares the
submitted key set with the field id set and rejects a missing or an extra id
with HTTP 400. The client therefore initializes one empty answer per field of
the published version (`features/student/pages/StudentQuestionPage.tsx`) — an
untouched field is an empty string, never a missing key — and builds the
payload from the field ids of that version. The answers belong to one version:
a change of the question or of its version starts a new empty draft, a plain
re-render never overwrites what the student typed.

**Answer failure (student page).** A rejected attempt produces NO result: the
verdict stays empty, the entered answers are preserved and the student can
send the attempt again. The reason is reported through the shared notifier
(`NotifierProvider`) with a fixed user-facing message — the API error text may
contain internal details (expected/submitted field ids) and is never shown. A
repeated click while the request is in flight does not send a second request.

**Access to the student question page.** The route `/student/questions/:questionId`
is guarded by `QUESTION_ANSWER` — the same authority the API requires
(`QuestionAnswerController`). `QUIZ_VIEW` covers the quiz list and must not be
used for the answer flow. `PermissionGuard` distinguishes three states:
the session is not resolved yet (`isLoading` — no redirect, the check is
deferred), the right is missing (redirect to `/access-denied`), and the right
is present. A redirect to the current route is suppressed, so a guard can never
navigate in a loop.

### Frontend

AssessmentRouter is redirect-only (old paths → new content paths). Quiz listing integrated into homework dialog. Question management at `features/content-studio/questions/`.

### Permissions

QUIZ_VIEW, QUIZ_CREATE, QUIZ_EDIT, QUIZ_DELETE, QUIZ_PUBLISH, QUIZ_ARCHIVE, QUIZ_REVIEW, QUIZ_ASSIGN, QUIZ_ATTEMPT, QUIZ_RESTORE

QUESTION_VIEW, QUESTION_CREATE, QUESTION_EDIT, QUESTION_DELETE, QUESTION_PUBLISH, QUESTION_ARCHIVE, QUESTION_REVIEW, QUESTION_ANSWER, QUESTION_RESTORE

## Known Issues

- QuizController only exposes list endpoint; full CRUD not wired at controller level.
- Quiz entity versioning is implemented but quiz CRUD endpoints are incomplete.
