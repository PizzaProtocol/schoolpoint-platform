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

### Frontend

AssessmentRouter is redirect-only (old paths → new content paths). Quiz listing integrated into homework dialog. Question management at `features/content-studio/questions/`.

### Permissions

QUIZ_VIEW, QUIZ_CREATE, QUIZ_EDIT, QUIZ_DELETE, QUIZ_PUBLISH, QUIZ_ARCHIVE, QUIZ_REVIEW, QUIZ_ASSIGN, QUIZ_ATTEMPT, QUIZ_RESTORE

QUESTION_VIEW, QUESTION_CREATE, QUESTION_EDIT, QUESTION_DELETE, QUESTION_PUBLISH, QUESTION_ARCHIVE, QUESTION_REVIEW, QUESTION_ANSWER, QUESTION_RESTORE

## Known Issues

- QuizController only exposes list endpoint; full CRUD not wired at controller level.
- Quiz entity versioning is implemented but quiz CRUD endpoints are incomplete.
