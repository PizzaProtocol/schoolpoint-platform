# Assessment / Quiz

## Current Implementation

### Quiz Entities

- `QuizEntity` (UUID PK) — aggregate root, currentVersion, publishedVersion
- `QuizVersionEntity` (UUID PK) — versionNumber, title, quizType, status, timeLimitMinutes, attemptLimit, passingScorePercent
- `QuizQuestionEntity` (UUID PK) — junction: quizVersion ↔ questionVersion, orderNumber, customPoints

### Question Entities

- `QuestionEntity` (UUID PK) — aggregate root, activity_id (FK), currentVersion, publishedVersion
- `QuestionVersionEntity` (UUID PK) — title, questionText, questionType, difficultyLevel, points, status, content_json (JSONB for INPUT)
- `QuestionOptionEntity` (UUID PK) — text, isCorrect, orderNumber

### Enums

- **QuizStatus:** DRAFT → IN_REVIEW → PUBLISHED → ARCHIVED
- **QuizType:** ONBOARDING, PRACTICE, HOMEWORK, ASSESSMENT, EXAM, OLYMPIAD, DIAGNOSTIC, SURVEY
- **QuestionStatus:** DRAFT → PUBLISHED → ARCHIVED
- **QuestionType:** SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, SHORT_TEXT, NUMBER, INPUT, MATCHING, ORDERING
- **ContentScope:** SYSTEM, SCHOOL, PRIVATE

### Question Publish Validation

- SINGLE_CHOICE: ≥2 options, exactly 1 correct
- MULTIPLE_CHOICE: ≥2 options, ≥1 correct
- TRUE_FALSE: exactly 2 options, exactly 1 correct
- SHORT_TEXT, NUMBER: no validation on options
- INPUT: contentJson required, no options
- MATCHING, ORDERING: not supported yet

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
