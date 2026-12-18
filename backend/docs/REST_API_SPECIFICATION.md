# REST API Specification

## 1. Общие правила API

### 1.1. Base URL и версионирование

**Base URL:** `/api/v1`

**Версионирование:** URL-based (v1, v2, ...)

**Пример:**
```
GET /api/v1/subjects
GET /api/v1/lessons/123
```

### 1.2. Формат данных

**Content-Type:** `application/json`

**Кодировка:** UTF-8

**Именование полей:** camelCase

**Пример:**
```json
{
  "gradeSubjectId": 123,
  "title": "Математика 5 класс",
  "createdAt": "2024-01-15T10:30:00Z"
}
```

### 1.3. Идентификаторы

**BIGINT (Long):**
- Все Education Context: Program, GradeSubject, Topic, Lesson, Activity
- CMF Context: Draft, ModerationTask
- Media Context: Media
- Communication Context: Publication
- Dictionary Context: Grade, Subject, SubjectType

**UUID:**
- Assessment Context: Quiz, Question (историческое решение)
- CMF Context: ContentSnapshot.snapshotId

**Пример:**
```json
{
  "lessonId": 456,
  "quizId": "550e8400-e29b-41d4-a716-446655440000",
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8"
}
```

### 1.4. Формат времени

**Формат:** ISO 8601 с часовым поясом (UTC)

**Пример:**
```json
{
  "createdAt": "2024-01-15T10:30:00Z",
  "publishedAt": "2024-01-20T14:45:30Z"
}
```

### 1.5. HTTP методы

| Метод | Назначение | Идемпотентность |
|-------|-----------|-----------------|
| GET | Получение ресурса | ✅ Да |
| POST | Создание ресурса | ❌ Нет |
| PUT | Полное обновление | ✅ Да |
| PATCH | Частичное обновление | ❌ Нет |
| DELETE | Удаление ресурса | ✅ Да |

### 1.6. Коды ответа

**Успешные:**
- `200 OK` — успешный GET, PUT, PATCH
- `201 Created` — успешный POST
- `204 No Content` — успешный DELETE

**Ошибки:**
- `400 Bad Request` — невалидный запрос
- `401 Unauthorized` — не аутентифицирован
- `403 Forbidden` — нет прав
- `404 Not Found` — ресурс не найден
- `409 Conflict` — конфликт (optimistic lock, дубликат)
- `412 Precondition Failed` — не прошла валидация
- `429 Too Many Requests` — превышен rate limit
- `500 Internal Server Error` — внутренняя ошибка

> `422 Unprocessable Entity` в текущем `GlobalExceptionHandler` не используется:
> ошибки Bean Validation и десериализации возвращаются как `400 Bad Request`.

### 1.7. Pagination

**Стандарт:** Page-based pagination

**Параметры:**
- `page` — номер страницы (0-indexed)
- `size` — размер страницы (по умолчанию 20, максимум 100)
- `sort` — поле для сортировки
- `direction` — направление (asc/desc)

**Пример запроса:**
```
GET /api/v1/lessons?page=0&size=20&sort=createdAt&direction=desc
```

**Пример ответа:**
```json
{
  "content": [
    { "lessonId": 1, "title": "Урок 1" },
    { "lessonId": 2, "title": "Урок 2" }
  ],
  "page": {
    "number": 0,
    "size": 20,
    "totalElements": 150,
    "totalPages": 8
  }
}
```

### 1.8. Filtering

**Параметры:** query parameters

**Пример:**
```
GET /api/v1/lessons?status=PUBLISHED&topicId=123
GET /api/v1/drafts?workflowStatus=DRAFT&authorId=456
```

### 1.9. Sorting

**Параметры:** `sort` и `direction`

**Пример:**
```
GET /api/v1/topics?sort=sortOrder&direction=asc
GET /api/v1/lessons?sort=createdAt&direction=desc
```

### 1.10. Search

**Параметр:** `search` (полнотекстовый поиск)

**Пример:**
```
GET /api/v1/lessons?search=алгебра
```

### 1.11. Optimistic Locking

**Поле:** `version` (BIGINT)

**Использование:**
- Передается в PUT/PATCH запросах
- Проверяется при сохранении
- При конфликте возвращается `409 Conflict`

**Пример запроса:**
```json
PUT /api/v1/lessons/123
{
  "title": "Новое название",
  "version": 5
}
```

**Пример ошибки:**
```json
{
  "message": "Resource was modified by another user. Please refresh and retry.",
  "code": "optimistic-lock",
  "resource": null,
  "childResource": null,
  "errors": null,
  "existingDraftId": null,
  "details": null
}
```

Формат ошибок описан в разделе 9 (`ErrorResponse`).

### 1.12. Аутентификация

**Метод:** JWT Bearer Token

**Заголовок:**
```
Authorization: Bearer <token>
```

### 1.13. Авторизация

**Метод:** RBAC (Role-Based Access Control)

**Аннотация:** `@PreAuthorize("hasAuthority('PERMISSION_CODE')")`

**Пример:**
```java
@PostMapping
@PreAuthorize("hasAuthority('LESSON_CREATE')")
public LessonResponse create(...)
```

### 1.14. Error Model (`ErrorResponse`)

**Формат:** единый `ErrorResponse` (`ru.ildar.schoolpoint.common.exception.ErrorResponse`).
RFC 9457 Problem Details (`type`, `title`, `status`, `detail`, `instance`, `timestamp`)
в текущей реализации не используется; см. раздел 9.

**Структура:**
```json
{
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "resource": null,
  "childResource": null,
  "errors": [
    {
      "field": "title",
      "rejectedValue": "",
      "message": "Title must not be blank"
    }
  ],
  "existingDraftId": null,
  "details": null
}
```

**Коды ошибок:**
- `VALIDATION_ERROR` — 400 (Bean Validation, ошибки десериализации тела)
- `NOT_FOUND` — 404
- `optimistic-lock` — 409
- `ACCESS_DENIED` — 403
- `UNAUTHORIZED` — 401
- `BUSINESS_CONFLICT` / `conflict` — 409
- `BUSINESS_ERROR` / `bad-request` — 400
- `INTERNAL_ERROR` — 500

Все перечисленные поля `ErrorResponse` всегда присутствуют в JSON; неприменимые
поля имеют значение `null` (структура и примеры — в разделе 9).

---

## 2. Dictionary Context API

### 2.1. Grades API

**Base URL:** `/api/v1/grades`

#### GET /api/v1/grades

**Назначение:** Получить список классов

**Query параметры:**
- `search` — поиск по названию
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "id": 1,
      "code": "1",
      "name": "1 класс",
      "sortOrder": 1
    }
  ],
  "page": {
    "number": 0,
    "size": 20,
    "totalElements": 11,
    "totalPages": 1
  }
}
```

**Permissions:** `GRADE_VIEW`

#### GET /api/v1/grades/{id}

**Назначение:** Получить класс по ID

**Response:**
```json
{
  "id": 1,
  "code": "1",
  "name": "1 класс",
  "sortOrder": 1
}
```

**Permissions:** `GRADE_VIEW`

#### POST /api/v1/grades

**Назначение:** Создать класс

**Request:**
```json
{
  "code": "1",
  "name": "1 класс",
  "sortOrder": 1
}
```

**Response:** `201 Created`

**Permissions:** `GRADE_MANAGE`

#### PUT /api/v1/grades/{id}

**Назначение:** Полностью обновить класс

**Request:**
```json
{
  "code": "1",
  "name": "1 класс",
  "sortOrder": 1,
  "version": 1
}
```

**Response:** `200 OK`

**Permissions:** `GRADE_MANAGE`

#### DELETE /api/v1/grades/{id}

**Назначение:** Удалить класс

**Response:** `204 No Content`

**Permissions:** `GRADE_MANAGE`

---

### 2.2. Subjects API

**Base URL:** `/api/v1/subjects`

#### GET /api/v1/subjects

**Назначение:** Получить список предметов

**Query параметры:**
- `search` — поиск по названию
- `subjectTypeId` — фильтр по типу
- `isActive` — фильтр по активности
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "id": 1,
      "name": "Математика",
      "subjectType": {
        "id": 1,
        "name": "Основной"
      },
      "sortOrder": 1,
      "isActive": true
    }
  ],
  "page": { ... }
}
```

**Permissions:** `SUBJECT_VIEW`

#### GET /api/v1/subjects/{id}

**Назначение:** Получить предмет по ID

**Response:**
```json
{
  "id": 1,
  "name": "Математика",
  "subjectType": {
    "id": 1,
    "name": "Основной"
  },
  "sortOrder": 1,
  "isActive": true
}
```

**Permissions:** `SUBJECT_VIEW`

#### POST /api/v1/subjects

**Назначение:** Создать предмет

**Request:**
```json
{
  "name": "Математика",
  "subjectTypeId": 1,
  "sortOrder": 1
}
```

**Response:** `201 Created`

**Permissions:** `SUBJECT_MANAGE`

#### PUT /api/v1/subjects/{id}

**Назначение:** Полностью обновить предмет

**Request:**
```json
{
  "name": "Математика",
  "subjectTypeId": 1,
  "sortOrder": 1,
  "version": 1
}
```

**Response:** `200 OK`

**Permissions:** `SUBJECT_MANAGE`

#### PATCH /api/v1/subjects/{id}

**Назначение:** Частично обновить предмет

**Request:**
```json
{
  "name": "Алгебра"
}
```

**Response:** `200 OK`

**Permissions:** `SUBJECT_MANAGE`

#### DELETE /api/v1/subjects/{id}

**Назначение:** Удалить предмет

**Response:** `204 No Content`

**Permissions:** `SUBJECT_MANAGE`

---

### 2.3. Subject Types API

**Base URL:** `/api/v1/subject-types`

#### GET /api/v1/subject-types

**Назначение:** Получить список типов предметов

**Query параметры:**
- `search` — поиск по названию
- `isActive` — фильтр по активности
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "id": 1,
      "code": "MAIN",
      "name": "Основной",
      "sortOrder": 1,
      "isActive": true
    }
  ],
  "page": { ... }
}
```

**Permissions:** `SUBJECT_TYPE_VIEW`

#### POST /api/v1/subject-types

**Назначение:** Создать тип предмета

**Request:**
```json
{
  "code": "MAIN",
  "name": "Основной",
  "sortOrder": 1
}
```

**Response:** `201 Created`

**Permissions:** `SUBJECT_TYPE_MANAGE`

#### PUT /api/v1/subject-types/{id}

**Назначение:** Обновить тип предмета

**Request:**
```json
{
  "code": "MAIN",
  "name": "Основной",
  "sortOrder": 1,
  "version": 1
}
```

**Response:** `200 OK`

**Permissions:** `SUBJECT_TYPE_MANAGE`

#### DELETE /api/v1/subject-types/{id}

**Назначение:** Удалить тип предмета

**Response:** `204 No Content`

**Permissions:** `SUBJECT_TYPE_MANAGE`

---

## 3. Education Context API

### 3.1. Programs API

**Base URL:** `/api/v1/programs`

#### GET /api/v1/programs

**Назначение:** Получить список программ

**Query параметры:**
- `search` — поиск по названию
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "programId": 1,
      "title": "Математика 5-9 классы",
      "description": "Программа по математике",
      "goals": "Изучение основ математики",
      "currentVersion": 2,
      "publishedVersion": 1,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-20T14:45:30Z"
    }
  ],
  "page": { ... }
}
```

**Permissions:** `PROGRAM_VIEW`

#### GET /api/v1/programs/{id}

**Назначение:** Получить программу по ID

**Response:**
```json
{
  "programId": 1,
  "title": "Математика 5-9 классы",
  "description": "Программа по математике",
  "goals": "Изучение основ математики",
  "currentVersion": 2,
  "publishedVersion": 1,
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-20T14:45:30Z",
  "createdBy": 100,
  "updatedBy": 100,
  "version": 3
}
```

**Permissions:** `PROGRAM_VIEW`

#### POST /api/v1/programs

**Назначение:** Создать программу

**Request:**
```json
{
  "title": "Математика 5-9 классы",
  "description": "Программа по математике",
  "goals": "Изучение основ математики"
}
```

**Response:** `201 Created`

**Permissions:** `PROGRAM_CREATE`

**Domain Events:** `ProgramCreatedEvent`

**Application Service:** `ProgramCommandService.create()`

**Aggregate Root:** Program

**Transaction Boundary:** Program creation + CMF Draft creation

#### PUT /api/v1/programs/{id}

**Назначение:** Обновить программу

**Request:**
```json
{
  "title": "Математика 5-9 классы (обновлено)",
  "description": "Обновленная программа",
  "goals": "Обновленные цели",
  "version": 3
}
```

**Response:** `200 OK`

**Permissions:** `PROGRAM_EDIT`

**Domain Events:** `ProgramUpdatedEvent`

**Application Service:** `ProgramCommandService.update()`

**Aggregate Root:** Program

**Transaction Boundary:** Program update + CMF Draft update

#### DELETE /api/v1/programs/{id}

**Назначение:** Удалить программу (soft delete)

**Response:** `204 No Content`

**Permissions:** `PROGRAM_DELETE`

**Domain Events:** `ProgramDeletedEvent`

**Application Service:** `ProgramCommandService.delete()`

**Aggregate Root:** Program

**Transaction Boundary:** Program soft delete

#### POST /api/v1/programs/{id}/publish

**Назначение:** Опубликовать программу

**Request:**
```json
{
  "visibilityScope": "SCHOOL"
}
```

**Response:** `200 OK`
```json
{
  "programId": 1,
  "publishedVersion": 2,
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "publishedAt": "2024-01-20T14:45:30Z"
}
```

**Permissions:** `PROGRAM_PUBLISH`

**Domain Events:** `ProgramPublishedEvent`, `DraftPublishedEvent`

**Application Service:** `ProgramCommandService.publish()`

**Aggregate Root:** Program

**Transaction Boundary:** CMF Draft publish + Program update

#### GET /api/v1/programs/{id}/history

**Назначение:** Получить историю версий программы

**Response:**
```json
{
  "content": [
    {
      "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      "versionNumber": 2,
      "publishedAt": "2024-01-20T14:45:30Z",
      "publishedById": 100
    },
    {
      "snapshotId": "550e8400-e29b-41d4-a716-446655440000",
      "versionNumber": 1,
      "publishedAt": "2024-01-15T10:30:00Z",
      "publishedById": 100
    }
  ]
}
```

**Permissions:** `PROGRAM_VIEW`

**Application Service:** `ProgramQueryService.getHistory()`

#### GET /api/v1/programs/{id}/snapshots/{snapshotId}

**Назначение:** Получить снимок программы

**Response:**
```json
{
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "versionNumber": 2,
  "data": {
    "title": "Математика 5-9 классы",
    "description": "Программа по математике",
    "goals": "Изучение основ математики"
  },
  "publishedAt": "2024-01-20T14:45:30Z",
  "publishedById": 100
}
```

**Permissions:** `PROGRAM_VIEW`

**Application Service:** `ProgramQueryService.getSnapshot()`

---

### 3.2. GradeSubjects API

**Base URL:** `/api/v1/grade-subjects`

#### GET /api/v1/grade-subjects

**Назначение:** Получить список предметов в классах

**Query параметры:**
- `programId` — фильтр по программе
- `subjectId` — фильтр по предмету
- `gradeId` — фильтр по классу
- `search` — поиск по названию
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "gradeSubjectId": 1,
      "programId": 1,
      "subject": {
        "id": 1,
        "name": "Математика"
      },
      "grade": {
        "id": 5,
        "name": "5 класс"
      },
      "code": "MATH-5",
      "title": "Математика 5 класс",
      "description": "Курс математики для 5 класса",
      "sortOrder": 1,
      "currentVersion": 1,
      "publishedVersion": 1,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  ],
  "page": { ... }
}
```

**Permissions:** `GRADE_SUBJECT_VIEW`

#### GET /api/v1/grade-subjects/{id}

**Назначение:** Получить предмет в классе по ID

**Response:**
```json
{
  "gradeSubjectId": 1,
  "programId": 1,
  "subject": {
    "id": 1,
    "name": "Математика"
  },
  "grade": {
    "id": 5,
    "name": "5 класс"
  },
  "code": "MATH-5",
  "title": "Математика 5 класс",
  "description": "Курс математики для 5 класса",
  "sortOrder": 1,
  "currentVersion": 1,
  "publishedVersion": 1,
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "curricula": [
    {
      "curriculumId": 1,
      "gradeLevel": "5 класс",
      "title": "Учебный план 5 класс",
      "hours": 170,
      "sortOrder": 1
    }
  ],
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z",
  "createdBy": 100,
  "updatedBy": 100,
  "version": 2
}
```

**Permissions:** `GRADE_SUBJECT_VIEW`

#### POST /api/v1/grade-subjects

**Назначение:** Создать предмет в классе

**Request:**
```json
{
  "programId": 1,
  "subjectId": 1,
  "gradeId": 5,
  "code": "MATH-5",
  "title": "Математика 5 класс",
  "description": "Курс математики для 5 класса",
  "sortOrder": 1
}
```

**Response:** `201 Created`

**Permissions:** `GRADE_SUBJECT_CREATE`

**Domain Events:** `GradeSubjectCreatedEvent`

**Application Service:** `GradeSubjectCommandService.create()`

**Aggregate Root:** GradeSubject

**Transaction Boundary:** GradeSubject creation + CMF Draft creation

#### PUT /api/v1/grade-subjects/{id}

**Назначение:** Обновить предмет в классе

**Request:**
```json
{
  "programId": 1,
  "subjectId": 1,
  "gradeId": 5,
  "code": "MATH-5",
  "title": "Математика 5 класс (обновлено)",
  "description": "Обновленное описание",
  "sortOrder": 1,
  "version": 2
}
```

**Response:** `200 OK`

**Permissions:** `GRADE_SUBJECT_EDIT`

**Domain Events:** `GradeSubjectUpdatedEvent`

**Application Service:** `GradeSubjectCommandService.update()`

**Aggregate Root:** GradeSubject

**Transaction Boundary:** GradeSubject update + CMF Draft update

#### DELETE /api/v1/grade-subjects/{id}

**Назначение:** Удалить предмет в классе

**Response:** `204 No Content`

**Permissions:** `GRADE_SUBJECT_DELETE`

**Domain Events:** `GradeSubjectDeletedEvent`

**Application Service:** `GradeSubjectCommandService.delete()`

**Aggregate Root:** GradeSubject

**Transaction Boundary:** GradeSubject soft delete

#### POST /api/v1/grade-subjects/{id}/publish

**Назначение:** Опубликовать предмет в классе

**Request:**
```json
{
  "visibilityScope": "SCHOOL"
}
```

**Response:** `200 OK`

**Permissions:** `GRADE_SUBJECT_PUBLISH`

**Domain Events:** `GradeSubjectPublishedEvent`, `DraftPublishedEvent`

**Application Service:** `GradeSubjectCommandService.publish()`

**Aggregate Root:** GradeSubject

**Transaction Boundary:** CMF Draft publish + GradeSubject update

#### GET /api/v1/grade-subjects/{id}/history

**Назначение:** Получить историю версий

**Response:** (аналогично Programs)

**Permissions:** `GRADE_SUBJECT_VIEW`

#### GET /api/v1/grade-subjects/{id}/snapshots/{snapshotId}

**Назначение:** Получить снимок

**Response:** (аналогично Programs)

**Permissions:** `GRADE_SUBJECT_VIEW`

---

### 3.3. Topics API

**Base URL:** `/api/v1/topics`

#### GET /api/v1/topics

**Назначение:** Получить список тем

**Query параметры:**
- `gradeSubjectId` — фильтр по предмету в классе
- `search` — поиск по названию
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "topicId": 1,
      "gradeSubjectId": 1,
      "code": "T1",
      "title": "Натуральные числа",
      "description": "Раздел математики",
      "sortOrder": 1,
      "targetLessonsCount": 10,
      "currentVersion": 1,
      "publishedVersion": 1,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  ],
  "page": { ... }
}
```

**Permissions:** `TOPIC_VIEW`

#### GET /api/v1/topics/{id}

**Назначение:** Получить тему по ID

**Response:**
```json
{
  "topicId": 1,
  "gradeSubjectId": 1,
  "code": "T1",
  "title": "Натуральные числа",
  "description": "Раздел математики",
  "sortOrder": 1,
  "targetLessonsCount": 10,
  "currentVersion": 1,
  "publishedVersion": 1,
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z",
  "createdBy": 100,
  "updatedBy": 100,
  "version": 2
}
```

**Permissions:** `TOPIC_VIEW`

#### POST /api/v1/topics

**Назначение:** Создать тему

**Request:**
```json
{
  "gradeSubjectId": 1,
  "title": "Натуральные числа",
  "description": "Раздел математики",
  "sortOrder": 1,
  "targetLessonsCount": 10
}
```

Код темы (`code`) генерируется автоматически на backend (`TOP-000001`, `TOP-000002`, ...) и не принимается в запросе.

`visibilityScope` не принимается в запросе: сервер автоматически создаёт Topic с `VisibilityScope.PRIVATE`. Клиент не может выбрать значение видимости при создании; изменение видимости выполняется отдельным запросом.

Отсутствие поля `targetLessonsCount` в теле запроса трактуется как `null` (поле не задано).
Это поведение покрыто `TopicControllerTargetLessonsCountValidationTest`.

**Response:** `201 Created`

```json
{
  "topicId": 1,
  "gradeSubjectId": 1,
  "code": "TOP-000001",
  "title": "Натуральные числа",
  "description": "Раздел математики",
  "sortOrder": 1,
  "targetLessonsCount": 10,
  "currentVersion": 1,
  "publishedVersion": null,
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z"
}
```

**Permissions:** `TOPIC_CREATE`

**Domain Events:** `TopicCreatedEvent`

**Application Service:** `TopicCommandService.create()`

**Aggregate Root:** Topic

**Transaction Boundary:** Topic creation + CMF Draft creation

#### PUT /api/v1/topics/{id}

**Назначение:** Полное обновление темы (full replacement, не partial update)

Все обязательные поля (`title`, `sortOrder`) должны присутствовать в теле запроса.
Отсутствующее поле трактуется как `null` — **omitted ≡ null** (full replacement, не partial update);
это сбрасывает значение. `PUT` остаётся полной заменой; для частичного обновления
используется `PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}` (см. ADR-002 и раздел ниже).

Семантика `targetLessonsCount` (override в колонке `topic.target_lessons_count`, nullable):

| Значение в теле PUT | Поведение |
|---|---|
| целое число `1..50` | сохраняется в `topic.target_lessons_count`; в ответе `targetLessonsCount` = число |
| явный `null` | сбрасывает override: в БД пишется `NULL`; в ответе `targetLessonsCount` = `null` |
| поле отсутствует (omitted) | трактуется как `null` (**omitted ≡ null**, full replacement): в БД пишется `NULL`; в ответе `targetLessonsCount` = `null` (ключ присутствует, значение `null`) |

После сброса (`null`) значение можно снова установить числом, и наоборот.
DTO использует `Integer`, потому что отсутствие поля и явный `null` намеренно
неразличимы для full update; отдельная обёртка `PatchField`/`JsonNullable`
потребовалась бы только для partial update (PATCH).

**Request:**
```json
{
  "gradeSubjectId": 1,
  "code": "T1",
  "title": "Натуральные числа (обновлено)",
  "description": "Обновленное описание",
  "sortOrder": 1,
  "targetLessonsCount": 10,
  "version": 2
}
```

**Response:** `200 OK`

**Permissions:** `TOPIC_EDIT`

**Domain Events:** `TopicUpdatedEvent`

**Application Service:** `TopicCommandService.update()`

**Aggregate Root:** Topic

**Transaction Boundary:** Topic update + CMF Draft update

#### PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}

**Назначение:** Частичное обновление темы (presence-семантика, ADR-002).

Поля `title`, `description`, `sortOrder`, `estimatedHours`, `targetLessonsCount`
применяются только если присутствуют в теле запроса:

| Поле в теле PATCH | Поведение |
|---|---|
| поле отсутствует | существующее значение не меняется |
| поле присутствует со значением | значение валидируется и сохраняется |
| поле присутствует со значением `null` | поле очищается (для nullable-полей: `description`, `estimatedHours`, `targetLessonsCount`) |

Все целочисленные поля PATCH (`sortOrder`, `estimatedHours`, `targetLessonsCount`)
десериализуются строго через `StrictIntegerDeserializer`: JSON-строки (`"5"`),
дробные (`5.0`), булевы (`true`), массивы и объекты отклоняются с `400 Bad Request`
без коэрции. Для `targetLessonsCount` дополнительно действует диапазон: JSON-целое
`1..50` либо `null` (сброс override); отсутствие поля не меняет текущее значение.
Неизвестное поле в теле отклоняется с `400 Bad Request`.

Пустое тело `{}` допускается: это no-op по данным (все поля сохраняют текущие значения),
но успешный PATCH инкрементирует `currentVersion` и фиксирует событие аудита `TOPIC_UPDATED`.

**Порядок проверок (зафиксирован и покрыт тестами):**

1. **Права доступа** (`TOPIC_EDIT`) — `403 Forbidden`. Проверяется security-фильтром
   до чтения/валидации тела запроса (дублируется `@PreAuthorize` на контроллере),
   поэтому ни валидный, ни невалидный `targetLessonsCount` не может обойти проверку прав.
2. **Существование темы** — `404 Not Found` (в т.ч. при невалидном теле).
3. **Валидация присутствующих полей тела** — `400 Bad Request`.

**Request:**
```json
{
  "targetLessonsCount": 25
}
```

**Response:** `200 OK` (полный `TopicResponse` с обновлёнными полями)

**Permissions:** `TOPIC_EDIT`

**Domain Events:** `TopicUpdatedEvent`

**Application Service:** `TopicService.patch()` → `TopicCommandService.patch()`

**Aggregate Root:** Topic

**Transaction Boundary:** Topic patch update + CMF Draft update

#### Валидация `targetLessonsCount` (POST /topics, PUT /topics/{id}, PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id})

Допустимые значения: JSON-целое число от `1` до `50` включительно либо `null`.
Отсутствие поля трактуется как `null` (не задано / сброс значения).
Коэрция типов не выполняется.

**Разделение слоёв:**

| Слой | Что проверяет | Отклоняет |
|------|---------------|-----------|
| `StrictIntegerDeserializer` | JSON-тип и отсутствие коэрции | строки (`"10"`, `"abc"`, `""`), булевы (`true`, `false`), дробные (`1.5`, `3.14`, **`10.0`**), массивы (`[]`), объекты (`{}`), `NaN`/`Infinity` (как строки), `1e400` |
| Bean Validation (`@Min(1)`, `@Max(50)`) | диапазон уже распарсенного `Integer` | целые вне диапазона: `0`, `-1`, `51`, `100` |
| `GlobalExceptionHandler` | HTTP-контракт ошибки | преобразует обе категории в `400 Bad Request` с `errors[0].field = targetLessonsCount` |

`10.0` **отклоняется**: это JSON-дробное, а не целое, поэтому строгий десериализатор
не приводит его к `10`. Внутренний код Jackson (`VALUE_NUMBER_FLOAT`) в публичный
ответ не попадает — клиент получает человекочитаемое сообщение
`"targetLessonsCount must be an integer"`.

Невалидные значения возвращают `400 Bad Request` в общем формате ошибок проекта
(`ErrorResponse`, `code = VALIDATION_ERROR`). Пример ответа 400 для значения вне диапазона:
```json
{
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "resource": null,
  "childResource": null,
  "errors": [
    {
      "field": "targetLessonsCount",
      "rejectedValue": 51,
      "message": "Target lessons count must be at most 50"
    }
  ],
  "existingDraftId": null,
  "details": null
}
```

Для ошибки типа (`"10"`, `1.5`, `10.0`, `true`, `[]`, `{}`, `1e400`) `errors[0].field`
равен `targetLessonsCount`, `rejectedValue` равен `null`, а `errors[0].message` —
человекочитаемое сообщение `"targetLessonsCount must be an integer"`. Внутренние коды
Jackson (`VALUE_NUMBER_FLOAT`, `VALUE_STRING` и т.п.) в публичный ответ не попадают.
Для `1e400` поле заполняется так же, как для остальных ошибок типа.

Пример ответа 400 для ошибки типа (`10.0`, `"10"` или `1e400`):
```json
{
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "resource": null,
  "childResource": null,
  "errors": [
    {
      "field": "targetLessonsCount",
      "rejectedValue": null,
      "message": "targetLessonsCount must be an integer"
    }
  ],
  "existingDraftId": null,
  "details": null
}
```

#### DELETE /api/v1/topics/{id}

**Назначение:** Удалить тему

**Response:** `204 No Content`

**Permissions:** `TOPIC_DELETE`

**Domain Events:** `TopicDeletedEvent`

**Application Service:** `TopicCommandService.delete()`

**Aggregate Root:** Topic

**Transaction Boundary:** Topic soft delete

#### POST /api/v1/topics/{id}/publish

**Назначение:** Опубликовать тему

**Request:**
```json
{
  "visibilityScope": "SCHOOL"
}
```

**Response:** `200 OK`

**Permissions:** `TOPIC_PUBLISH`

**Domain Events:** `TopicPublishedEvent`, `DraftPublishedEvent`

**Application Service:** `TopicCommandService.publish()`

**Aggregate Root:** Topic

**Transaction Boundary:** CMF Draft publish + Topic update

#### GET /api/v1/topics/{id}/history

**Назначение:** Получить историю версий

**Response:** (аналогично Programs)

**Permissions:** `TOPIC_VIEW`

#### GET /api/v1/topics/{id}/snapshots/{snapshotId}

**Назначение:** Получить снимок

**Response:** (аналогично Programs)

**Permissions:** `TOPIC_VIEW`

---

### 3.4. Lessons API

**Base URL:** `/api/v1/lessons`

#### GET /api/v1/lessons

**Назначение:** Получить список уроков

**Query параметры:**
- `topicId` — фильтр по теме
- `search` — поиск по названию
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "lessonId": 1,
      "topicId": 1,
      "code": "L1",
      "title": "Сложение натуральных чисел",
      "description": "Урок по сложению",
      "estimatedMinutes": 45,
      "sortOrder": 1,
      "currentVersion": 1,
      "publishedVersion": 1,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  ],
  "page": { ... }
}
```

**Permissions:** `LESSON_VIEW`

#### GET /api/v1/lessons/{id}

**Назначение:** Получить урок по ID

**Response:**
```json
{
  "lessonId": 1,
  "topicId": 1,
  "code": "L1",
  "title": "Сложение натуральных чисел",
  "description": "Урок по сложению",
  "estimatedMinutes": 45,
  "sortOrder": 1,
  "currentVersion": 1,
  "publishedVersion": 1,
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "activities": [
    {
      "activityId": 1,
      "code": "A1",
      "title": "Практика",
      "description": "Практическое задание",
      "activityType": "PRACTICE",
      "sortOrder": 1
    }
  ],
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z",
  "createdBy": 100,
  "updatedBy": 100,
  "version": 2
}
```

**Permissions:** `LESSON_VIEW`

#### POST /api/v1/lessons

**Назначение:** Создать урок

**Request:**
```json
{
  "topicId": 1,
  "code": "L1",
  "title": "Сложение натуральных чисел",
  "description": "Урок по сложению",
  "estimatedMinutes": 45,
  "sortOrder": 1
}
```

**Response:** `201 Created`

**Permissions:** `LESSON_CREATE`

**Domain Events:** `LessonCreatedEvent`

**Application Service:** `LessonCommandService.create()`

**Aggregate Root:** Lesson

**Transaction Boundary:** Lesson creation + CMF Draft creation

#### PUT /api/v1/lessons/{id}

**Назначение:** Обновить урок

**Request:**
```json
{
  "topicId": 1,
  "code": "L1",
  "title": "Сложение натуральных чисел (обновлено)",
  "description": "Обновленное описание",
  "estimatedMinutes": 50,
  "sortOrder": 1,
  "version": 2
}
```

**Response:** `200 OK`

**Permissions:** `LESSON_EDIT`

**Domain Events:** `LessonUpdatedEvent`

**Application Service:** `LessonCommandService.update()`

**Aggregate Root:** Lesson

**Transaction Boundary:** Lesson update + CMF Draft update

#### DELETE /api/v1/lessons/{id}

**Назначение:** Удалить урок

**Response:** `204 No Content`

**Permissions:** `LESSON_DELETE`

**Domain Events:** `LessonDeletedEvent`

**Application Service:** `LessonCommandService.delete()`

**Aggregate Root:** Lesson

**Transaction Boundary:** Lesson soft delete

#### POST /api/v1/lessons/{id}/publish

**Назначение:** Опубликовать урок (structural + meaningful validation)

**Request:** (пустое тело)

**Response:** `200 OK`

**Description:** Копирует DRAFT → immutable PUBLISHED-строку, устанавливает `lesson.published_version`. Требует ≥1 meaningful блок; повторный publish без изменений → 400.

**Permissions:** `LESSON_PUBLISH`

**Application Service:** `LessonService.publish()`

**Aggregate Root:** Lesson

**Transaction Boundary:** SELECT FOR UPDATE на lesson, копия draft → новая PUBLISHED-строка, обновление published_version/snapshot_id

#### POST /api/v1/lessons/{id}/unpublish

**Назначение:** Снять урок с публикации

**Request:** (пустое тело)

**Response:** `200 OK`

**Description:** Очищает `lesson.published_version` (устанавливает NULL). PUBLISHED-строка lesson_document сохраняется (immutable historical snapshot).

**Permissions:** `LESSON_PUBLISH`

**Application Service:** `LessonService.unpublish()`

**Aggregate Root:** Lesson

**Transaction Boundary:** UPDATE lesson SET published_version = NULL

#### POST /api/v1/lessons/{id}/archive

**Назначение:** Архивировать урок

**Request:** (пустое тело)

**Response:** `200 OK`

**Description:** Устанавливает `lesson.status = ARCHIVED`. published_version сохраняется (archive invariant). ARCHIVED блокирует student-facing rendering и edit/publish операции.

**Permissions:** `LESSON_ARCHIVE`

**Application Service:** `LessonService.archive()`

**Aggregate Root:** Lesson

**Transaction Boundary:** UPDATE lesson SET status = 'ARCHIVED'

#### POST /api/v1/lessons/{id}/restore

**Назначение:** Восстановить архивированный урок

**Request:** (пустое тело)

**Response:** `200 OK`

**Description:** Восстанавливает ARCHIVED урок: если published snapshot существует → `PUBLISHED`, иначе → `DRAFT`.

**Permissions:** `LESSON_RESTORE`

**Application Service:** `LessonService.restore()`

**Aggregate Root:** Lesson

**Transaction Boundary:** UPDATE lesson SET status = (PUBLISHED или DRAFT)

#### GET /api/v1/lessons/{lessonId}/document

**Назначение:** Получить документ урока

**Response:**
```json
{
  "lessonId": 1,
  "publishedVersion": 2,
  "draft": {
    "documentVersion": 3,
    "lockVersion": 5,
    "schemaVersion": 1,
    "content": {
      "schemaVersion": 1,
      "blocks": [
        {
          "id": "uuid",
          "type": "heading",
          "version": 1,
          "data": { "level": 2, "children": [{"type": "text", "text": "Заголовок"}] }
        }
      ]
    }
  }
}
```

**Description:** Возвращает активный draft (nullable) и версию опубликованного снапшота. Draft отсутствует, если документ ещё не сохранялся.

**Permissions:** `LESSON_VIEW`

**Application Service:** `LessonDocumentService.getDocument()`

#### PUT /api/v1/lessons/{lessonId}/document

**Назначение:** Сохранить черновик документа урока

**Request:**
```json
{
  "expectedDocumentVersion": 2,
  "content": {
    "schemaVersion": 1,
    "blocks": [
      {
        "id": "uuid",
        "type": "text",
        "version": 1,
        "data": { "children": [{"type": "text", "text": "Текст урока"}] }
      }
    ]
  }
}
```

**Response:** `200 OK` (LessonDocumentResponse)

**Description:** Создаёт draft v1 (expectedDocumentVersion = null) или обновляет текущий draft (expectedDocumentVersion = текущая версия). Расхождение версий → `409 CONFLICT`.

**Permissions:** `LESSON_EDIT`

**Application Service:** `LessonDocumentService.saveDraft()`

#### POST /api/v1/lessons/{lessonId}/assets

**Назначение:** Загрузить файл-актив урока

**Request:** `multipart/form-data` с параметром `file`

**Response:** `200 OK` (MediaAssetResponse)
```json
{
  "id": 1,
  "lessonId": 1,
  "assetType": "IMAGE",
  "originalName": "diagram.png",
  "mimeType": "image/png",
  "sizeBytes": 1024000,
  "sha256": "abc123...",
  "createdAt": "2026-08-09T10:00:00Z",
  "assetUuid": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Description:** Multipart upload: image/file/video. Сервер валидирует размер, расширение и magic bytes; возвращает метаданные медиа-актива (READY).

**Permissions:** `LESSON_EDIT`

**Application Service:** `MediaUploadService.upload()`

#### GET /api/v1/assets/{assetId}/download

**Назначение:** Скачать файл-актив урока (приватный)

**Response:** Binary stream с Content-Type и Content-Disposition

**Description:** Стримит 저장ённый файл с определённым MIME-типом. Авторизация по LESSON_VIEW на owning lesson.

**Permissions:** `LESSON_VIEW`

**Application Service:** `MediaDownloadService.open()`

#### POST /api/v1/lessons/{id}/move

**Назначение:** Переместить урок в другую тему

**Request:**
```json
{
  "targetTopicId": 2
}
```

**Response:** `200 OK`

**Permissions:** `LESSON_EDIT`

**Domain Events:** `LessonMovedEvent`

**Application Service:** `LessonCommandService.move()`

**Aggregate Root:** Lesson

**Transaction Boundary:** Lesson update (change topicId)

#### GET /api/v1/lessons/{id}/history

**Назначение:** Получить историю версий

**Response:** (аналогично Programs)

**Permissions:** `LESSON_VIEW`

#### GET /api/v1/lessons/{id}/snapshots/{snapshotId}

**Назначение:** Получить снимок

**Response:** (аналогично Programs)

**Permissions:** `LESSON_VIEW`

---

## 4. CMF Context API

### 4.1. Draft Workflow API

**Base URL:** `/api/v1/drafts`

**Примечание:** Draft API используется внутренне. Пользователь работает с Education Context endpoints, которые автоматически создают/обновляют Draft через CMF.

#### GET /api/v1/drafts

**Назначение:** Получить список Draft (административный endpoint)

**Query параметры:**
- `contentType` — фильтр по типу контента
- `workflowStatus` — фильтр по статусу workflow
- `authorId` — фильтр по автору
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "draftId": 1,
      "contentType": "LESSON",
      "contentId": 123,
      "workflowStatus": "DRAFT",
      "authorId": 100,
      "visibilityScope": "PRIVATE",
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  ],
  "page": { ... }
}
```

**Permissions:** `DRAFT_VIEW` (системный permission)

#### GET /api/v1/drafts/{id}

**Назначение:** Получить Draft по ID

**Response:**
```json
{
  "draftId": 1,
  "contentType": "LESSON",
  "contentId": 123,
  "workflowStatus": "DRAFT",
  "authorId": 100,
  "visibilityScope": "PRIVATE",
  "contentData": {
    "title": "Сложение натуральных чисел",
    "description": "Урок по сложению",
    "estimatedMinutes": 45
  },
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z",
  "createdBy": 100,
  "updatedBy": 100,
  "version": 1
}
```

**Permissions:** `DRAFT_VIEW`

#### PUT /api/v1/drafts/{id}

**Назначение:** Обновить Draft

**Request:**
```json
{
  "contentData": {
    "title": "Обновленное название",
    "description": "Обновленное описание"
  },
  "version": 1
}
```

**Response:** `200 OK`

**Permissions:** `DRAFT_EDIT`

**Domain Events:** `DraftUpdatedEvent`

**Application Service:** `DraftCommandService.update()`

**Aggregate Root:** Draft

**Transaction Boundary:** Draft update

#### POST /api/v1/drafts/{id}/submit

**Назначение:** Отправить Draft на проверку

**Response:** `200 OK`

**Permissions:** `DRAFT_SUBMIT`

**Domain Events:** `DraftSubmittedEvent`

**Application Service:** `WorkflowService.submit()`

**Aggregate Root:** Draft

**Transaction Boundary:** Draft workflow transition

#### POST /api/v1/drafts/{id}/approve

**Назначение:** Одобрить Draft

**Response:** `200 OK`

**Permissions:** `DRAFT_APPROVE`

**Domain Events:** `DraftApprovedEvent`

**Application Service:** `WorkflowService.approve()`

**Aggregate Root:** Draft

**Transaction Boundary:** Draft workflow transition

#### POST /api/v1/drafts/{id}/reject

**Назначение:** Отклонить Draft

**Request:**
```json
{
  "comment": "Необходимо доработать содержание"
}
```

**Response:** `200 OK`

**Permissions:** `DRAFT_REJECT`

**Domain Events:** `DraftRejectedEvent`

**Application Service:** `WorkflowService.reject()`

**Aggregate Root:** Draft

**Transaction Boundary:** Draft workflow transition

#### POST /api/v1/drafts/{id}/publish

**Назначение:** Опубликовать Draft

**Request:**
```json
{
  "visibilityScope": "SCHOOL"
}
```

**Response:** `200 OK`

**Permissions:** `DRAFT_PUBLISH`

**Domain Events:** `DraftPublishedEvent`

**Application Service:** `PublishingService.publish()`

**Aggregate Root:** Draft

**Transaction Boundary:** Draft publish + ContentSnapshot creation

---

### 4.2. Moderation API

**Base URL:** `/api/v1/moderation-tasks`

#### GET /api/v1/moderation-tasks

**Назначение:** Получить список задач модерации

**Query параметры:**
- `status` — фильтр по статусу
- `reviewerId` — фильтр по рецензенту
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "moderationTaskId": 1,
      "draftId": 1,
      "contentType": "LESSON",
      "status": "ASSIGNED",
      "reviewerId": 200,
      "assignedAt": "2024-01-15T10:30:00Z",
      "createdAt": "2024-01-15T10:30:00Z"
    }
  ],
  "page": { ... }
}
```

**Permissions:** `MODERATION_VIEW`

#### GET /api/v1/moderation-tasks/{id}

**Назначение:** Получить задачу модерации по ID

**Response:**
```json
{
  "moderationTaskId": 1,
  "draftId": 1,
  "contentType": "LESSON",
  "status": "ASSIGNED",
  "reviewerId": 200,
  "assignedAt": "2024-01-15T10:30:00Z",
  "assignedById": 100,
  "decisions": [
    {
      "decisionId": 1,
      "reviewerId": 200,
      "decision": "APPROVED",
      "comment": "Отличная работа",
      "timestamp": "2024-01-15T14:45:30Z"
    }
  ],
  "comments": [
    {
      "commentId": 1,
      "authorId": 200,
      "text": "Нужно добавить больше примеров",
      "createdAt": "2024-01-15T12:00:00Z"
    }
  ],
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T14:45:30Z",
  "version": 2
}
```

**Permissions:** `MODERATION_VIEW`

#### POST /api/v1/moderation-tasks/{id}/decisions

**Назначение:** Добавить решение по задаче модерации

**Request:**
```json
{
  "decision": "APPROVED",
  "comment": "Отличная работа"
}
```

**Response:** `201 Created`

**Permissions:** `MODERATION_DECIDE`

**Domain Events:** `ModerationTaskCompletedEvent`

**Application Service:** `ModerationService.submitDecision()`

**Aggregate Root:** ModerationTask

**Transaction Boundary:** ModerationTask update + Draft workflow transition

#### POST /api/v1/moderation-tasks/{id}/comments

**Назначение:** Добавить комментарий к задаче модерации

**Request:**
```json
{
  "text": "Нужно добавить больше примеров"
}
```

**Response:** `201 Created`

**Permissions:** `MODERATION_COMMENT`

**Application Service:** `ModerationService.addComment()`

**Aggregate Root:** ModerationTask

**Transaction Boundary:** ModerationTask update

---

### 4.3. Content Snapshots API

**Base URL:** `/api/v1/content-snapshots`

#### GET /api/v1/content-snapshots

**Назначение:** Получить список снимков

**Query параметры:**
- `contentType` — фильтр по типу контента
- `contentId` — фильтр по ID контента
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      "contentType": "LESSON",
      "contentId": 123,
      "versionNumber": 2,
      "publishedAt": "2024-01-20T14:45:30Z",
      "publishedById": 100
    }
  ],
  "page": { ... }
}
```

**Permissions:** `SNAPSHOT_VIEW`

#### GET /api/v1/content-snapshots/{snapshotId}

**Назначение:** Получить снимок по ID

**Response:**
```json
{
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "contentType": "LESSON",
  "contentId": 123,
  "versionNumber": 2,
  "data": {
    "title": "Сложение натуральных чисел",
    "description": "Урок по сложению",
    "estimatedMinutes": 45
  },
  "publishedAt": "2024-01-20T14:45:30Z",
  "publishedById": 100,
  "snapshotHash": "abc123def456"
}
```

**Permissions:** `SNAPSHOT_VIEW`

---

## 5. Assessment Context API

### 5.1. Quiz API

**Base URL:** `/api/v1/quizzes`

**Примечание:** Assessment Context использует UUID для первичных ключей.

#### GET /api/v1/quizzes

**Назначение:** Получить список тестов

**Query параметры:**
- `search` — поиск по названию
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "quizId": "550e8400-e29b-41d4-a716-446655440000",
      "currentVersion": 2,
      "publishedVersion": 1,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-20T14:45:30Z"
    }
  ],
  "page": { ... }
}
```

**Permissions:** `QUIZ_VIEW`

#### GET /api/v1/quizzes/{id}

**Назначение:** Получить тест по ID

**Response:**
```json
{
  "quizId": "550e8400-e29b-41d4-a716-446655440000",
  "currentVersion": 2,
  "publishedVersion": 1,
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "versions": [
    {
      "versionId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      "versionNumber": 2,
      "title": "Тест по алгебре",
      "description": "Проверка знаний",
      "quizType": "EXAM",
      "status": "DRAFT",
      "timeLimitMinutes": 60,
      "attemptLimit": 2,
      "randomOrder": true,
      "shuffleAnswers": true,
      "passingScorePercent": 70
    }
  ],
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-20T14:45:30Z",
  "createdBy": 100,
  "version": 3
}
```

**Permissions:** `QUIZ_VIEW`

#### POST /api/v1/quizzes

**Назначение:** Создать тест

**Request:**
```json
{
  "title": "Тест по алгебре",
  "description": "Проверка знаний",
  "quizType": "EXAM",
  "timeLimitMinutes": 60,
  "attemptLimit": 2,
  "randomOrder": true,
  "shuffleAnswers": true,
  "passingScorePercent": 70
}
```

**Response:** `201 Created`

**Permissions:** `QUIZ_CREATE`

**Application Service:** `QuizCommandService.create()`

**Aggregate Root:** Quiz

**Transaction Boundary:** Quiz creation + CMF Draft creation

#### PUT /api/v1/quizzes/{id}

**Назначение:** Обновить тест

**Request:**
```json
{
  "title": "Тест по алгебре (обновлено)",
  "description": "Обновленное описание",
  "quizType": "EXAM",
  "timeLimitMinutes": 90,
  "attemptLimit": 3,
  "randomOrder": true,
  "shuffleAnswers": true,
  "passingScorePercent": 75,
  "version": 3
}
```

**Response:** `200 OK`

**Permissions:** `QUIZ_EDIT`

**Application Service:** `QuizCommandService.update()`

**Aggregate Root:** Quiz

**Transaction Boundary:** Quiz update + CMF Draft update

#### DELETE /api/v1/quizzes/{id}

**Назначение:** Удалить тест

**Response:** `204 No Content`

**Permissions:** `QUIZ_DELETE`

**Application Service:** `QuizCommandService.delete()`

**Aggregate Root:** Quiz

**Transaction Boundary:** Quiz soft delete

#### POST /api/v1/quizzes/{id}/publish

**Назначение:** Опубликовать тест

**Request:**
```json
{
  "visibilityScope": "CLASS"
}
```

**Response:** `200 OK`

**Permissions:** `QUIZ_PUBLISH`

**Application Service:** `QuizCommandService.publish()`

**Aggregate Root:** Quiz

**Transaction Boundary:** CMF Draft publish + Quiz update

#### GET /api/v1/quizzes/{id}/history

**Назначение:** Получить историю версий

**Response:** (аналогично Programs)

**Permissions:** `QUIZ_VIEW`

#### GET /api/v1/quizzes/{id}/snapshots/{snapshotId}

**Назначение:** Получить снимок

**Response:** (аналогично Programs)

**Permissions:** `QUIZ_VIEW`

---

### 5.2. Question API

**Base URL:** `/api/v1/questions`

**Примечание:** Assessment Context использует UUID для первичных ключей.

#### GET /api/v1/questions

**Назначение:** Получить список вопросов

**Query параметры:**
- `search` — поиск по тексту
- `questionType` — фильтр по типу вопроса
- `subjectId` — фильтр по предмету
- `topicId` — фильтр по теме
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "questionId": "550e8400-e29b-41d4-a716-446655440000",
      "currentVersion": 1,
      "publishedVersion": 1,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  ],
  "page": { ... }
}
```

**Permissions:** `QUESTION_VIEW`

#### GET /api/v1/questions/{id}

**Назначение:** Получить вопрос по ID

**Response:**
```json
{
  "questionId": "550e8400-e29b-41d4-a716-446655440000",
  "activityId": 1,
  "currentVersion": 1,
  "publishedVersion": 1,
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "versions": [
    {
      "versionId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      "versionNumber": 1,
      "title": "Вопрос 1",
      "questionText": "Сколько будет 2+2?",
      "explanation": "Простое сложение",
      "questionType": "SINGLE_CHOICE",
      "difficultyLevel": 1,
      "points": 10,
      "xpReward": 5,
      "status": "PUBLISHED",
      "contentScope": "PUBLIC",
      "subjectId": 1,
      "topicId": 1
    }
  ],
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z",
  "createdBy": 100,
  "version": 2
}
```

**Permissions:** `QUESTION_VIEW`

#### POST /api/v1/questions

**Назначение:** Создать вопрос

**Request:**
```json
{
  "activityId": 1,
  "title": "Вопрос 1",
  "questionText": "Сколько будет 2+2?",
  "explanation": "Простое сложение",
  "questionType": "SINGLE_CHOICE",
  "difficultyLevel": 1,
  "points": 10,
  "xpReward": 5,
  "contentScope": "PUBLIC",
  "subjectId": 1,
  "topicId": 1
}
```

**Response:** `201 Created`

**Permissions:** `QUESTION_CREATE`

**Application Service:** `QuestionCommandService.create()`

**Aggregate Root:** Question

**Transaction Boundary:** Question creation + CMF Draft creation

#### PUT /api/v1/questions/{id}

**Назначение:** Обновить вопрос

**Request:**
```json
{
  "activityId": 1,
  "title": "Вопрос 1 (обновлено)",
  "questionText": "Сколько будет 2+2?",
  "explanation": "Обновленное объяснение",
  "questionType": "SINGLE_CHOICE",
  "difficultyLevel": 2,
  "points": 15,
  "xpReward": 10,
  "contentScope": "PUBLIC",
  "subjectId": 1,
  "topicId": 1,
  "version": 2
}
```

**Response:** `200 OK`

**Permissions:** `QUESTION_EDIT`

**Application Service:** `QuestionCommandService.update()`

**Aggregate Root:** Question

**Transaction Boundary:** Question update + CMF Draft update

#### DELETE /api/v1/questions/{id}

**Назначение:** Удалить вопрос

**Response:** `204 No Content`

**Permissions:** `QUESTION_DELETE`

**Application Service:** `QuestionCommandService.delete()`

**Aggregate Root:** Question

**Transaction Boundary:** Question soft delete

#### POST /api/v1/questions/{id}/publish

**Назначение:** Опубликовать вопрос

**Request:**
```json
{
  "visibilityScope": "PUBLIC"
}
```

**Response:** `200 OK`

**Permissions:** `QUESTION_PUBLISH`

**Application Service:** `QuestionCommandService.publish()`

**Aggregate Root:** Question

**Transaction Boundary:** CMF Draft publish + Question update

#### GET /api/v1/questions/{id}/history

**Назначение:** Получить историю версий

**Response:** (аналогично Programs)

**Permissions:** `QUESTION_VIEW`

#### GET /api/v1/questions/{id}/snapshots/{snapshotId}

**Назначение:** Получить снимок

**Response:** (аналогично Programs)

**Permissions:** `QUESTION_VIEW`

---

## 6. Media Context API

### 6.1. Media API

**Base URL:** `/api/v1/media`

#### GET /api/v1/media

**Назначение:** Получить список медиа-файлов

**Query параметры:**
- `fileType` — фильтр по типу (image, video, audio)
- `virusScanStatus` — фильтр по статусу проверки
- `search` — поиск по имени файла
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "mediaId": 1,
      "fileName": "image1.jpg",
      "fileType": "image",
      "fileSize": 102400,
      "mimeType": "image/jpeg",
      "virusScanStatus": "CLEAN",
      "currentVersion": 1,
      "publishedVersion": 1,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  ],
  "page": { ... }
}
```

**Permissions:** `MEDIA_VIEW`

#### GET /api/v1/media/{id}

**Назначение:** Получить медиа-файл по ID

**Response:**
```json
{
  "mediaId": 1,
  "fileName": "image1.jpg",
  "fileType": "image",
  "fileSize": 102400,
  "mimeType": "image/jpeg",
  "storagePath": "/uploads/2024/01/image1.jpg",
  "virusScanStatus": "CLEAN",
  "currentVersion": 1,
  "publishedVersion": 1,
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z",
  "createdBy": 100,
  "updatedBy": 100,
  "version": 2
}
```

**Permissions:** `MEDIA_VIEW`

#### POST /api/v1/media

**Назначение:** Загрузить медиа-файл

**Content-Type:** `multipart/form-data`

**Request:**
- `file` — файл
- `fileName` — имя файла (опционально)

**Response:** `201 Created`

**Permissions:** `MEDIA_CREATE`

**Application Service:** `MediaCommandService.upload()`

**Aggregate Root:** Media

**Transaction Boundary:** Media creation + file storage + CMF Draft creation

#### PUT /api/v1/media/{id}

**Назначение:** Обновить медиа-файл

**Request:**
```json
{
  "fileName": "image1_updated.jpg",
  "version": 2
}
```

**Response:** `200 OK`

**Permissions:** `MEDIA_EDIT`

**Application Service:** `MediaCommandService.update()`

**Aggregate Root:** Media

**Transaction Boundary:** Media update + CMF Draft update

#### DELETE /api/v1/media/{id}

**Назначение:** Удалить медиа-файл

**Response:** `204 No Content`

**Permissions:** `MEDIA_DELETE`

**Application Service:** `MediaCommandService.delete()`

**Aggregate Root:** Media

**Transaction Boundary:** Media soft delete

#### POST /api/v1/media/{id}/publish

**Назначение:** Опубликовать медиа-файл

**Request:**
```json
{
  "visibilityScope": "PUBLIC"
}
```

**Response:** `200 OK`

**Permissions:** `MEDIA_PUBLISH`

**Application Service:** `MediaCommandService.publish()`

**Aggregate Root:** Media

**Transaction Boundary:** CMF Draft publish + Media update

#### GET /api/v1/media/{id}/history

**Назначение:** Получить историю версий

**Response:** (аналогично Programs)

**Permissions:** `MEDIA_VIEW`

#### GET /api/v1/media/{id}/snapshots/{snapshotId}

**Назначение:** Получить снимок

**Response:** (аналогично Programs)

**Permissions:** `MEDIA_VIEW`

---

## 7. Communication Context API

### 7.1. Publication API

**Base URL:** `/api/v1/publications`

#### GET /api/v1/publications

**Назначение:** Получить список публикаций

**Query параметры:**
- `publicationType` — фильтр по типу (NEWS, ANNOUNCEMENT, EVENT)
- `search` — поиск по названию
- `page`, `size`, `sort`, `direction` — pagination

**Response:**
```json
{
  "content": [
    {
      "publicationId": 1,
      "title": "Новый учебный год",
      "publicationType": "NEWS",
      "currentVersion": 1,
      "publishedVersion": 1,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  ],
  "page": { ... }
}
```

**Permissions:** `PUBLICATION_VIEW`

#### GET /api/v1/publications/{id}

**Назначение:** Получить публикацию по ID

**Response:**
```json
{
  "publicationId": 1,
  "title": "Новый учебный год",
  "content": "Мы начинаем новый учебный год!",
  "publicationType": "NEWS",
  "currentVersion": 1,
  "publishedVersion": 1,
  "snapshotId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z",
  "createdBy": 100,
  "updatedBy": 100,
  "version": 2
}
```

**Permissions:** `PUBLICATION_VIEW`

#### POST /api/v1/publications

**Назначение:** Создать публикацию

**Request:**
```json
{
  "title": "Новый учебный год",
  "content": "Мы начинаем новый учебный год!",
  "publicationType": "NEWS"
}
```

**Response:** `201 Created`

**Permissions:** `PUBLICATION_CREATE`

**Application Service:** `PublicationCommandService.create()`

**Aggregate Root:** Publication

**Transaction Boundary:** Publication creation + CMF Draft creation

#### PUT /api/v1/publications/{id}

**Назначение:** Обновить публикацию

**Request:**
```json
{
  "title": "Новый учебный год (обновлено)",
  "content": "Обновленный текст",
  "publicationType": "NEWS",
  "version": 2
}
```

**Response:** `200 OK`

**Permissions:** `PUBLICATION_EDIT`

**Application Service:** `PublicationCommandService.update()`

**Aggregate Root:** Publication

**Transaction Boundary:** Publication update + CMF Draft update

#### DELETE /api/v1/publications/{id}

**Назначение:** Удалить публикацию

**Response:** `204 No Content`

**Permissions:** `PUBLICATION_DELETE`

**Application Service:** `PublicationCommandService.delete()`

**Aggregate Root:** Publication

**Transaction Boundary:** Publication soft delete

#### POST /api/v1/publications/{id}/publish

**Назначение:** Опубликовать публикацию

**Request:**
```json
{
  "visibilityScope": "PUBLIC"
}
```

**Response:** `200 OK`

**Permissions:** `PUBLICATION_PUBLISH`

**Application Service:** `PublicationCommandService.publish()`

**Aggregate Root:** Publication

**Transaction Boundary:** CMF Draft publish + Publication update

#### GET /api/v1/publications/{id}/history

**Назначение:** Получить историю версий

**Response:** (аналогично Programs)

**Permissions:** `PUBLICATION_VIEW`

#### GET /api/v1/publications/{id}/snapshots/{snapshotId}

**Назначение:** Получить снимок

**Response:** (аналогично Programs)

**Permissions:** `PUBLICATION_VIEW`

---

## 8. Bulk Operations API

### 8.1. Bulk Archive

**URL:** `POST /api/v1/{resource}/bulk/archive`

**Request:**
```json
{
  "ids": [1, 2, 3]
}
```

**Response:** `200 OK`
```json
{
  "processed": 3,
  "succeeded": 3,
  "failed": 0
}
```

**Permissions:** `{RESOURCE}_ARCHIVE`

### 8.2. Bulk Restore

**URL:** `POST /api/v1/{resource}/bulk/restore`

**Request:**
```json
{
  "ids": [1, 2, 3]
}
```

**Response:** `200 OK`

**Permissions:** `{RESOURCE}_RESTORE`

### 8.3. Bulk Publish

**URL:** `POST /api/v1/{resource}/bulk/publish`

**Request:**
```json
{
  "ids": [1, 2, 3],
  "visibilityScope": "SCHOOL"
}
```

**Response:** `200 OK`

**Permissions:** `{RESOURCE}_PUBLISH`

### 8.4. Bulk Delete

**URL:** `POST /api/v1/{resource}/bulk/delete`

**Request:**
```json
{
  "ids": [1, 2, 3]
}
```

**Response:** `200 OK`

**Permissions:** `{RESOURCE}_DELETE`

### 8.5. Bulk Move (для Lessons)

**URL:** `POST /api/v1/lessons/bulk/move`

**Request:**
```json
{
  "ids": [1, 2, 3],
  "targetTopicId": 2
}
```

**Response:** `200 OK`

**Permissions:** `LESSON_EDIT`

### 8.6. Bulk Approve (для Moderation Tasks)

**URL:** `POST /api/v1/moderation-tasks/bulk/approve`

**Request:**
```json
{
  "ids": [1, 2, 3],
  "comment": "Одобрено"
}
```

**Response:** `200 OK`

**Permissions:** `MODERATION_DECIDE`

### 8.7. Bulk Reject (для Moderation Tasks)

**URL:** `POST /api/v1/moderation-tasks/bulk/reject`

**Request:**
```json
{
  "ids": [1, 2, 3],
  "comment": "Отклонено"
}
```

**Response:** `200 OK`

**Permissions:** `MODERATION_DECIDE`

---

## 9. Error Model (`ErrorResponse`)

**Фактический контракт:** единый `ErrorResponse`
(`ru.ildar.schoolpoint.common.exception.ErrorResponse`).
RFC 9457 Problem Details (`type`, `title`, `status`, `detail`, `instance`, `timestamp`)
в текущей реализации **не используется**. Исторические RFC-примеры заменены фактическим форматом.

### 9.1. Структура ответа

```json
{
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "resource": null,
  "childResource": null,
  "errors": [
    {
      "field": "targetLessonsCount",
      "rejectedValue": 51,
      "message": "Target lessons count must be at most 50"
    }
  ],
  "existingDraftId": null,
  "details": null
}
```

`ErrorResponse` — Java record из семи полей; все семь **всегда присутствуют** в JSON
(глобальная настройка Jackson не исключает `null`). Поля `message` и `code` заполнены
всегда. Остальные поля заполняются только в соответствующих сценариях, иначе `null`:

- `resource`, `childResource` — для `RESOURCE_HAS_ACTIVE_CHILDREN` (HTTP 409);
- `errors` — для ошибок Bean Validation и десериализации тела (список может быть пустым);
- `existingDraftId` — для `DraftAlreadyExistsException`;
- `details` — для `StorageConflictException`.

### 9.2. 400 Bad Request (Bean Validation / десериализация)

```json
{
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "resource": null,
  "childResource": null,
  "errors": [
    {
      "field": "title",
      "rejectedValue": "",
      "message": "Title must not be blank"
    }
  ],
  "existingDraftId": null,
  "details": null
}
```

Для ошибки типа значения (например, `targetLessonsCount: "10"`, `1.5`, `10.0` или `1e400`)
`errors[0].field` содержит имя поля, `rejectedValue` равен `null`, а `errors[0].message` —
человекочитаемое сообщение `"targetLessonsCount must be an integer"` (внутренние коды
Jackson в ответ не попадают). Для синтаксически некорректного JSON без привязки к полю
`errors` возвращается пустым массивом `[]`.

Пример ответа 400 для ошибки типа `targetLessonsCount`:
```json
{
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "resource": null,
  "childResource": null,
  "errors": [
    {
      "field": "targetLessonsCount",
      "rejectedValue": null,
      "message": "targetLessonsCount must be an integer"
    }
  ],
  "existingDraftId": null,
  "details": null
}
```

### 9.3. 401 Unauthorized

```json
{
  "message": "Authentication required",
  "code": "UNAUTHORIZED",
  "resource": null,
  "childResource": null,
  "errors": null,
  "existingDraftId": null,
  "details": null
}
```

> При 401 на уровне Spring Security `CustomAuthenticationEntryPoint` сериализует
> `ErrorResponse.of(...)`: `message = "Unauthorized: Authentication required"`,
> `code = "401"`, остальные поля `null`.

### 9.4. 403 Forbidden

```json
{
  "message": "Access denied",
  "code": "ACCESS_DENIED",
  "resource": null,
  "childResource": null,
  "errors": null,
  "existingDraftId": null,
  "details": null
}
```

### 9.5. 404 Not Found

```json
{
  "message": "Resource not found",
  "code": "NOT_FOUND",
  "resource": null,
  "childResource": null,
  "errors": null,
  "existingDraftId": null,
  "details": null
}
```

### 9.6. 409 Conflict (Optimistic Lock)

```json
{
  "message": "Resource was modified by another user. Please refresh and retry.",
  "code": "optimistic-lock",
  "resource": null,
  "childResource": null,
  "errors": null,
  "existingDraftId": null,
  "details": null
}
```

### 9.7. 429 Too Many Requests

```json
{
  "message": "Too many requests. Please try again later.",
  "code": "rate-limit",
  "resource": null,
  "childResource": null,
  "errors": null,
  "existingDraftId": null,
  "details": null
}
```

### 9.8. 500 Internal Server Error

```json
{
  "message": "Internal server error",
  "code": "INTERNAL_ERROR",
  "resource": null,
  "childResource": null,
  "errors": null,
  "existingDraftId": null,
  "details": null
}
```

### 9.9. 422 Unprocessable Entity

Не используется текущим `GlobalExceptionHandler`: ошибки Bean Validation
и десериализации тела возвращаются как `400 Bad Request` (см. 9.2).

---

## 10. Permissions Matrix

| Resource | Permission | Description |
|----------|-----------|-------------|
| **Program** | `PROGRAM_VIEW` | View programs |
| | `PROGRAM_CREATE` | Create programs |
| | `PROGRAM_EDIT` | Edit programs |
| | `PROGRAM_DELETE` | Delete programs |
| | `PROGRAM_PUBLISH` | Publish programs |
| **GradeSubject** | `GRADE_SUBJECT_VIEW` | View grade subjects |
| | `GRADE_SUBJECT_CREATE` | Create grade subjects |
| | `GRADE_SUBJECT_EDIT` | Edit grade subjects |
| | `GRADE_SUBJECT_DELETE` | Delete grade subjects |
| | `GRADE_SUBJECT_PUBLISH` | Publish grade subjects |
| **Topic** | `TOPIC_VIEW` | View topics |
| | `TOPIC_CREATE` | Create topics |
| | `TOPIC_EDIT` | Edit topics |
| | `TOPIC_DELETE` | Delete topics |
| | `TOPIC_PUBLISH` | Publish topics |
| **Lesson** | `LESSON_VIEW` | View lessons |
| | `LESSON_CREATE` | Create lessons |
| | `LESSON_EDIT` | Edit lessons |
| | `LESSON_DELETE` | Delete lessons |
| | `LESSON_PUBLISH` | Publish lessons |
| **Quiz** | `QUIZ_VIEW` | View quizzes |
| | `QUIZ_CREATE` | Create quizzes |
| | `QUIZ_EDIT` | Edit quizzes |
| | `QUIZ_DELETE` | Delete quizzes |
| | `QUIZ_PUBLISH` | Publish quizzes |
| **Question** | `QUESTION_VIEW` | View questions |
| | `QUESTION_CREATE` | Create questions |
| | `QUESTION_EDIT` | Edit questions |
| | `QUESTION_DELETE` | Delete questions |
| | `QUESTION_PUBLISH` | Publish questions |
| **Media** | `MEDIA_VIEW` | View media |
| | `MEDIA_CREATE` | Upload media |
| | `MEDIA_EDIT` | Edit media |
| | `MEDIA_DELETE` | Delete media |
| | `MEDIA_PUBLISH` | Publish media |
| **Publication** | `PUBLICATION_VIEW` | View publications |
| | `PUBLICATION_CREATE` | Create publications |
| | `PUBLICATION_EDIT` | Edit publications |
| | `PUBLICATION_DELETE` | Delete publications |
| | `PUBLICATION_PUBLISH` | Publish publications |
| **Draft** | `DRAFT_VIEW` | View drafts (system) |
| | `DRAFT_EDIT` | Edit drafts (system) |
| | `DRAFT_SUBMIT` | Submit drafts (system) |
| | `DRAFT_APPROVE` | Approve drafts (system) |
| | `DRAFT_REJECT` | Reject drafts (system) |
| | `DRAFT_PUBLISH` | Publish drafts (system) |
| **Moderation** | `MODERATION_VIEW` | View moderation tasks |
| | `MODERATION_DECIDE` | Make decisions |
| | `MODERATION_COMMENT` | Add comments |
| **Snapshot** | `SNAPSHOT_VIEW` | View snapshots |
| **Dictionary** | `GRADE_VIEW` | View grades |
| | `GRADE_MANAGE` | Manage grades |
| | `SUBJECT_VIEW` | View subjects |
| | `SUBJECT_MANAGE` | Manage subjects |
| | `SUBJECT_TYPE_VIEW` | View subject types |
| | `SUBJECT_TYPE_MANAGE` | Manage subject types |

---

## 11. Архитектурная проверка

### 11.1. Соответствие Database Model

✅ **Все Aggregate Roots имеют соответствующие endpoints:**
- Program, GradeSubject, Topic, Lesson (Education Context)
- Quiz, Question (Assessment Context)
- Media (Media Context)
- Publication (Communication Context)

✅ **Entities управляются через родительские Aggregate Roots:**
- Curriculum — через GradeSubject
- Activity — через Lesson

✅ **CMF Context endpoints:**
- Draft (внутренний API)
- ModerationTask
- ContentSnapshot

### 11.2. Соответствие архитектурным документам

✅ **Education Domain не хранит draftId:**
- Endpoints работают с агрегатами напрямую
- Draft создается/обновляется через CMF внутренне

✅ **ContentSnapshot — Entity:**
- snapshotId (UUID) используется в ответах
- Endpoints для получения истории и снимков

✅ **Межконтекстные связи через ID:**
- Все ссылки на другие контексты через ID (без FK в API)

### 11.3. Соответствие DDD

✅ **Endpoints отражают бизнес-действия:**
- `POST /publish` — публикация
- `POST /move` — перемещение
- `POST /submit` — отправка на проверку
- `POST /approve` — одобрение
- `POST /reject` — отклонение

✅ **Нет CRUD-анемии:**
- Использованы семантические endpoints для бизнес-действий

### 11.4. Отсутствие дублирующих endpoints

✅ **Каждый endpoint имеет уникальное назначение**
✅ **Нет дублирования функциональности**

### 11.5. Соответствие REST Level 2+

✅ **Используются HTTP методы по назначению:**
- GET — чтение
- POST — создание/команды
- PUT — полное обновление
- PATCH — частичное обновление
- DELETE — удаление

✅ **Используются коды ответа:**
- 200, 201, 204 — успех
- 400, 401, 403, 404, 409, 429, 500 — ошибки
- 422 — не используется: ошибки валидации возвращаются как 400 (см. раздел 9)

✅ **Используется HATEOAS (опционально):**
- Может быть добавлено в будущем

### 11.6. Готовность к OpenAPI

✅ **Все endpoints описаны с:**
- HTTP методом
- URL
- Path/Query параметрами
- Request/Response body
- Коды ответа
- Permissions

✅ **Готово к генерации OpenAPI спецификации**

---

## 12. Финальный вердикт

✅ **REST API Specification полностью соответствует:**
- Database Model
- Архитектурным документам (CMF, Education, Integration)
- DDD принципам
- REST Level 2+
- Требованиям к безопасности (RBAC)
- Требованиям к версионированию
- Требованиям к Draft Workflow

**Спецификация готова к реализации.**

### Следующий шаг:

**Реализация Backend:**
1. Flyway Migrations (создание таблиц)
2. Entity classes
3. Repository interfaces
4. Application Services
5. Controllers
6. Tests

**Архитектурная стадия проекта полностью завершена.**
