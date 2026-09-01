# ADR-012: Exercise -> Question Ownership Model

**Status:** Accepted
**Дата:** 2026-08-30
**Автор:** Architecture Board

---

## Контекст

Миграции V156 (SET NOT NULL на `exercise_id`) и V157 (DROP `activity_id`) завершают переход от гибридной модели владения вопросами (Exercise + Activity) к модели прямого владения Exercise -> Question.

Исторически вопросы могли принадлежать либо Exercise, либо Activity. Это создавало:
1. Двойственность владения (два FK на question: `exercise_id` и `activity_id`);
2. Необходимость выбора правильного path при резолвинге иерархии;
3. Сложность валидации целостности данных.

---

## Решение

### 1. Exercise — единственный Aggregate Root для Question

> **Exercise является единственным мастер-владельцем (Aggregate Root) для цепочки Question -> QuestionVersion -> QuestionOption.**

Вопросы создаются, версионируются и удаляются в контексте Exercise. Exercise определяет:
- Иерархию (subject/topic) через `Exercise.topicId`;
- Lifecycle (DRAFT/PUBLISHED/ARCHIVED) через `Exercise.status`;
- Использование (usageCount) при привязке к Activity.

### 2. Role of Activity — ссылка-размещение

> **Activity выступает ссылкой-размещением (exercise_id, sort_order) в рамках конкретного Lesson.**

Activity не является владельцем вопросов. Она:
- Хранит `exerciseId` (Long) как ссылку на Exercise;
- Определяет порядок отображения (`sortOrder`) в рамках урока;
- Не имеет прямого FK на Question.

### 3. Snapshot Boundary — изоляция контента урока

> **LessonDocument snapshot изолирует только визуальный контент (AST-блоки). Жизненный цикл версионирования вопросов (QuestionVersion) независим от публикации документа урока.**

LessonDocument хранит:
- Визуальный контент (AST-блоки: текст, изображения, медиа);
- Позиции и связи между блоками.

QuestionVersion хранит:
- Структурированные данные вопроса (текст, тип, опции, контент);
- Статус версии (DRAFT/PUBLISHED/ARCHIVED);
- Метаданные (очки, XP, сложность).

Публикация LessonDocument НЕ влияет на версии вопросов. Вопросы публикуются независимо.

---

## Схема

```
┌─────────────────────────────────────────────────────────────┐
│                        Exercise                             │
│  (Aggregate Root — master owner)                            │
│  id, code, title, status, topicId, usageCount              │
└───────────────┬─────────────────────────────────────────────┘
                │
                │ 1:N (exercise_id, NOT NULL)
                │
┌───────────────▼─────────────────────────────────────────────┐
│                     Question                                │
│  id (UUID), createdBy, currentVersion, publishedVersion    │
│  exercise_id (FK -> Exercise, NOT NULL)                     │
│  ❌ activity_id (DROPPED by V157)                           │
└───────────────┬─────────────────────────────────────────────┘
                │
                │ 1:N (question_id, CASCADE ALL)
                │
┌───────────────▼─────────────────────────────────────────────┐
│                  QuestionVersion                             │
│  id (UUID), versionNumber, title, questionText, status      │
│  questionType, difficultyLevel, points, xpReward            │
│  subjectId, topicId, chapterId (resolved from Exercise)     │
│  contentJson (JSONB — для INPUT вопросов)                   │
└──────┬────────────────────────────┬─────────────────────────┘
       │                            │
       │ 1:N (question_version_id)  │ M:N (question_version_tag)
       │                            │
┌──────▼──────────────┐    ┌───────▼─────────────────────┐
│   QuestionOption    │    │      TagEntity               │
│  id, text, isCorrect│    │  id, name, color             │
│  orderNumber        │    └─────────────────────────────┘
└─────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                        Activity                              │
│  (Placement reference — NOT an owner)                       │
│  id, lessonId, exerciseId (Long, nullable)                  │
│  quizId, mediaId, sortOrder                                 │
│  ❌ question не имеет FK на Activity                         │
└─────────────────────────────────────────────────────────────┘
```

---

## Миграции

| Миграция | Описание |
|----------|----------|
| V154 | Backfill: все вопросы с `exercise_id = NULL` получают exerciseId из Activity |
| V156 | `ALTER TABLE question ALTER COLUMN exercise_id SET NOT NULL` |
| V157 | `ALTER TABLE question DROP COLUMN activity_id` |

---

## Consequences

### Positive
- Единый путь резолвинга иерархии (Exercise -> Topic);
- Явная валидация при создании вопроса (exerciseId mandatory);
- Нет двойственности владения;
- УпрощённыйQuestionMapper (не нужно проверять activity vs exercise);
- Чистый DTO (QuestionResponse не содержит activityId).

### Negative
- Нужно мигрировать все вызовы,依赖ые от activity_id;
- Exercise должен существовать до создания вопроса (FK constraint).

### Future-proofing
- Exercise может стать переиспользуемым ассетом между уроками (планируется);
- QuestionVersion может получить own snapshot (независимо от LessonDocument).

---

## Откат

В случае проблем:
1. Восстановить колонку `activity_id` через новую миграцию;
2. Вернуть `@ManyToOne Activity activity` в QuestionEntity;
3. Восстановить `changeActivity()` метод.

Откат миграций V156/V157 возможен через `flyway undo` (если включён) или ручную DDL.

---

## Kритерии пересмотра ADR

- Если Activity станет полноправным Aggregate Root для вопросов;
- Если появится сценарий «вопрос без Exercise» (например, глобальный шаблон);
- Если появится мульти- Exercise для одного вопроса (cross-referencing).

---

## Статус

**Accepted** — 2026-08-30. Миграции V156/V157 применены. Frontend и backend обновлены.
