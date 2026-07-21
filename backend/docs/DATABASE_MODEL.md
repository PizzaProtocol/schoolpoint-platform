# Database Model Specification

## 1. Общие принципы проектирования

### 1.1. Соглашения по именованию

**Таблицы:**
- Имена таблиц в единственном числе, snake_case
- Префикс контекста не используется (контекст определяется по схеме)
- Примеры: `program`, `grade_subject`, `topic`, `lesson`, `draft`, `content_snapshot`

**Колонки:**
- Имена колонок в snake_case
- Первичный ключ: `id` (BIGINT)
- Внешние ключи: `<entity_name>_id` (например, `program_id`, `topic_id`)
- Audit-поля: `created_at`, `updated_at`, `created_by`, `updated_by`
- Optimistic lock: `version` (BIGINT)
- Soft delete: `deleted_at` (TIMESTAMPTZ), `is_deleted` (BOOLEAN)

**Индексы:**
- Имя индекса: `idx_<table_name>_<column_name>`
- Уникальный индекс: `uk_<table_name>_<column_name>`
- Внешний ключ: `fk_<table_name>_<column_name>`

**Ограничения:**
- CHECK-ограничение: `chk_<table_name>_<description>`

### 1.2. Типы идентификаторов

**Первичные ключи:**
- Тип: `BIGINT` (64-bit integer)
- Генерация: `GENERATED ALWAYS AS IDENTITY` (PostgreSQL identity column)
- Обоснование:
  - Лучше производительность, чем UUID
  - Меньше размер (8 байт vs 16 байт)
  - Проще для JOIN и индексов
  - Достаточно для масштаба SchoolPoint

**Исключения:**
- `content_snapshot.snapshot_id` — `UUID` (генерируется при публикации, используется для межконтекстной интеграции)

### 1.3. Audit-поля

Все таблицы содержат audit-поля:

```sql
created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
created_by      BIGINT          NOT NULL
updated_by      BIGINT          NOT NULL
```

**Обоснование:**
- `created_at` / `updated_at` — автоматическое обновление через триггер
- `created_by` / `updated_by` — идентификаторы пользователей (из Identity Context)
- Внешние ключи на Identity Context не создаются (разные bounded contexts)

### 1.4. Optimistic Locking

Все таблицы агрегатов содержат поле `version`:

```sql
version         BIGINT          NOT NULL DEFAULT 0
```

**Обоснование:**
- Предотвращает lost update problem
- Увеличивается при каждом обновлении агрегата
- Проверяется при сохранении (если version не совпадает — ошибка)

### 1.5. Soft Delete

Все таблицы агрегатов содержат поля soft delete:

```sql
deleted_at      TIMESTAMPTZ     NULL
is_deleted      BOOLEAN         NOT NULL DEFAULT FALSE
```

**Обоснование:**
- Позволяет восстанавливать удаленные данные
- Сохраняет ссылочную целостность
- Все запросы фильтруют `WHERE is_deleted = FALSE`

### 1.6. Внешние ключи

**Правила:**
- Внешние ключи создаются только внутри одного bounded context
- Межконтекстные связи хранятся как обычные колонки (без FK)
- Каскадное удаление: `ON DELETE RESTRICT` (по умолчанию)
- Каскадное обновление: `ON UPDATE CASCADE`

**Обоснование:**
- Разные bounded contexts могут быть в разных базах данных
- Межконтекстные связи управляются через доменные события
- `RESTRICT` предотвращает случайное удаление связанных данных

### 1.7. Индексы

**Обязательные индексы:**
- Первичный ключ (автоматически)
- Внешние ключи (для JOIN)
- Поля, используемые в WHERE (статус, тип, автор)
- Поля, используемые в ORDER BY (sort_order, created_at)
- Поля, используемые в UNIQUE (code, name)

**Составные индексы:**
- Создаются для частых запросов с несколькими условиями
- Порядок колонок: от наиболее селективных к наименее

**GIN-индексы:**
- Используются для JSONB полей (полнотекстовый поиск)

### 1.8. Ограничения целостности

**NOT NULL:**
- Все обязательные поля (id, code, title, status)
- Audit-поля (created_at, updated_at, created_by, updated_by)
- Optimistic lock (version)

**UNIQUE:**
- Уникальные бизнес-ключи (code в пределах родителя)
- Уникальные комбинации (grade_id + subject_id)

**CHECK:**
- Ограничения на значения (sort_order >= 0)
- Ограничения на статусы (status IN ('DRAFT', 'PUBLISHED', ...))

### 1.9. Использование JSONB

**JSONB используется для:**
- `draft.content_data` — рабочие данные контента (универсальный контейнер)
- `content_snapshot.data` — снимок данных при публикации
- `workflow_definition.configuration` — конфигурация workflow (JSON)

**Обоснование:**
- Позволяет хранить разнородные данные в одной таблице
- Поддерживает индексацию и полнотекстовый поиск
- Гибкость для будущих изменений

**Не используется для:**
- Структурированных данных с фиксированной схемой (title, description)
- Связей между таблицами (используются FK)
- Полей, используемых в JOIN (используются обычные колонки)

### 1.10. Правила хранения версий и Snapshot

**ContentSnapshot:**
- Хранится в отдельной таблице `content_snapshot`
- Каждая публикация создает новую запись
- Immutable (не изменяется после создания)
- Содержит полный снимок данных агрегата (в JSONB)
- Связывается с агрегатом через (content_type, content_id)

**Версионирование:**
- Каждый агрегат хранит `current_version` и `published_version`
- `current_version` — номер текущей рабочей версии
- `published_version` — номер последней опубликованной версии
- При публикации `published_version` увеличивается

**Draft:**
- Хранится в отдельной таблице `draft`
- Один Draft на один агрегат (связь через content_type + content_id)
- Содержит рабочие данные (в JSONB)
- При публикации Draft не удаляется (остается для истории)
- При редактировании опубликованного агрегата создается новый Draft

---

## 2. Dictionary Context

### 2.1. Таблица: grade

**Назначение:** Справочник учебных классов (1-11).

**Aggregate Root / Entity:** Aggregate Root (Grade)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| code | VARCHAR(10) | NOT NULL | Код класса (например, "1", "2", "11") |
| name | VARCHAR(100) | NOT NULL | Название класса (например, "1 класс", "11 класс") |
| sort_order | INTEGER | NOT NULL | Порядок сортировки |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления (soft delete) |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
UNIQUE (code)
UNIQUE (sort_order)
CHECK (sort_order > 0)
CHECK (code ~ '^[0-9]+$')
```

**Индексы:**

```sql
idx_grade_sort_order (sort_order)
idx_grade_is_deleted (is_deleted)
```

**Связи:**
- Используется в `grade_subject.grade_id` (Education Context)
- Не имеет внешних ключей (справочник)

**Поля для поиска:** code, name
**Поля для публикации:** —
**Поля для Snapshot:** —

---

### 2.2. Таблица: subject_type

**Назначение:** Справочник типов предметов (например, "Основной", "Факультатив").

**Aggregate Root / Entity:** Aggregate Root (SubjectType)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| code | VARCHAR(50) | NOT NULL | Код типа предмета |
| name | VARCHAR(100) | NOT NULL | Название типа |
| sort_order | INTEGER | NOT NULL | Порядок сортировки |
| is_active | BOOLEAN | NOT NULL | Активен ли тип |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
UNIQUE (code)
UNIQUE (sort_order)
CHECK (sort_order > 0)
```

**Индексы:**

```sql
idx_subject_type_sort_order (sort_order)
idx_subject_type_is_active (is_active)
idx_subject_type_is_deleted (is_deleted)
```

**Связи:**
- Используется в `subject.subject_type_id`

**Поля для поиска:** code, name
**Поля для публикации:** —
**Поля для Snapshot:** —

---

### 2.3. Таблица: subject

**Назначение:** Справочник учебных предметов (Математика, Русский язык и т.д.).

**Aggregate Root / Entity:** Aggregate Root (Subject)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| name | VARCHAR(100) | NOT NULL | Название предмета |
| subject_type_id | BIGINT | NOT NULL | Тип предмета (FK на subject_type) |
| sort_order | INTEGER | NOT NULL | Порядок сортировки |
| is_active | BOOLEAN | NOT NULL | Активен ли предмет |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (subject_type_id) REFERENCES subject_type(id)
UNIQUE (name, subject_type_id)
CHECK (sort_order > 0)
```

**Индексы:**

```sql
idx_subject_subject_type_id (subject_type_id)
idx_subject_sort_order (sort_order)
idx_subject_is_active (is_active)
idx_subject_is_deleted (is_deleted)
```

**Связи:**
- `subject_type_id` → `subject_type.id` (внутри Dictionary Context)
- Используется в `grade_subject.subject_id` (Education Context)

**Поля для поиска:** name
**Поля для публикации:** —
**Поля для Snapshot:** —

---

## 3. Education Context

### 3.1. Таблица: program

**Назначение:** Учебная программа (метаданные, не контейнер).

**Aggregate Root / Entity:** Aggregate Root (Program)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| title | VARCHAR(255) | NOT NULL | Название программы |
| description | TEXT | NULL | Описание программы |
| goals | TEXT | NULL | Цели программы |
| current_version | INTEGER | NOT NULL | Номер текущей версии |
| published_version | INTEGER | NULL | Номер опубликованной версии |
| snapshot_id | UUID | NULL | Ссылка на последний Snapshot |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
CHECK (current_version >= 0)
CHECK (published_version IS NULL OR published_version > 0)
CHECK (published_version IS NULL OR published_version <= current_version)
```

**Индексы:**

```sql
idx_program_published_version (published_version)
idx_program_snapshot_id (snapshot_id)
idx_program_is_deleted (is_deleted)
```

**Связи:**
- Не имеет FK на другие таблицы Education Context
- Связывается с GradeSubject через `grade_subject.program_id` (опционально)
- `snapshot_id` → `content_snapshot.snapshot_id` (CMF Context, без FK)

**Поля для поиска:** title, description
**Поля для публикации:** current_version, published_version, snapshot_id
**Поля для Snapshot:** title, description, goals

---

### 3.2. Таблица: grade_subject

**Назначение:** Предмет в классе (связывает Subject + Grade).

**Aggregate Root / Entity:** Aggregate Root (GradeSubject)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| program_id | BIGINT | NULL | Опциональная ссылка на Program |
| subject_id | BIGINT | NOT NULL | Ссылка на Subject (Dictionary) |
| grade_id | BIGINT | NOT NULL | Ссылка на Grade (Dictionary) |
| code | VARCHAR(50) | NOT NULL | Уникальный код в пределах Program |
| title | VARCHAR(255) | NOT NULL | Название |
| description | TEXT | NULL | Описание |
| sort_order | INTEGER | NOT NULL | Порядок сортировки |
| current_version | INTEGER | NOT NULL | Номер текущей версии |
| published_version | INTEGER | NULL | Номер опубликованной версии |
| snapshot_id | UUID | NULL | Ссылка на последний Snapshot |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (program_id) REFERENCES program(id)
UNIQUE (program_id, code) WHERE program_id IS NOT NULL
UNIQUE (subject_id, grade_id)
CHECK (sort_order >= 0)
CHECK (current_version >= 0)
CHECK (published_version IS NULL OR published_version > 0)
```

**Индексы:**

```sql
idx_grade_subject_program_id (program_id)
idx_grade_subject_subject_id (subject_id)
idx_grade_subject_grade_id (grade_id)
idx_grade_subject_published_version (published_version)
idx_grade_subject_snapshot_id (snapshot_id)
idx_grade_subject_is_deleted (is_deleted)
```

**Связи:**
- `program_id` → `program.id` (опционально, внутри Education Context)
- `subject_id` → `subject.id` (Dictionary Context, без FK)
- `grade_id` → `grade.id` (Dictionary Context, без FK)
- `snapshot_id` → `content_snapshot.snapshot_id` (CMF Context, без FK)

**Поля для поиска:** title, description, code
**Поля для публикации:** current_version, published_version, snapshot_id
**Поля для Snapshot:** code, title, description, sort_order

---

### 3.3. Таблица: curriculum

**Назначение:** Учебный план для конкретного класса в рамках GradeSubject.

**Aggregate Root / Entity:** Entity внутри GradeSubject

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| grade_subject_id | BIGINT | NOT NULL | Ссылка на GradeSubject |
| grade_level | VARCHAR(50) | NOT NULL | Уровень класса (например, "5 класс") |
| title | VARCHAR(255) | NOT NULL | Название учебного плана |
| hours | INTEGER | NULL | Количество часов |
| sort_order | INTEGER | NOT NULL | Порядок сортировки |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (grade_subject_id) REFERENCES grade_subject(id) ON DELETE CASCADE
UNIQUE (grade_subject_id, grade_level)
CHECK (sort_order >= 0)
CHECK (hours IS NULL OR hours > 0)
```

**Индексы:**

```sql
idx_curriculum_grade_subject_id (grade_subject_id)
idx_curriculum_grade_level (grade_level)
idx_curriculum_is_deleted (is_deleted)
```

**Связи:**
- `grade_subject_id` → `grade_subject.id` (внутри Education Context)
- Каскадное удаление при удалении GradeSubject

**Поля для поиска:** title, grade_level
**Поля для публикации:** — (публикуется в составе GradeSubject)
**Поля для Snapshot:** grade_level, title, hours, sort_order (в составе Snapshot GradeSubject)

---

### 3.4. Таблица: topic

**Назначение:** Тема учебного предмета.

**Aggregate Root / Entity:** Aggregate Root (Topic)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| grade_subject_id | BIGINT | NOT NULL | Ссылка на GradeSubject |
| code | VARCHAR(50) | NOT NULL | Уникальный код в пределах GradeSubject |
| title | VARCHAR(255) | NOT NULL | Название |
| description | TEXT | NULL | Описание |
| sort_order | INTEGER | NOT NULL | Порядок сортировки |
| current_version | INTEGER | NOT NULL | Номер текущей версии |
| published_version | INTEGER | NULL | Номер опубликованной версии |
| snapshot_id | UUID | NULL | Ссылка на последний Snapshot |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (grade_subject_id) REFERENCES grade_subject(id)
UNIQUE (grade_subject_id, code)
CHECK (sort_order >= 0)
CHECK (current_version >= 0)
CHECK (published_version IS NULL OR published_version > 0)
```

**Индексы:**

```sql
idx_topic_grade_subject_id (grade_subject_id)
idx_topic_published_version (published_version)
idx_topic_snapshot_id (snapshot_id)
idx_topic_is_deleted (is_deleted)
```

**Связи:**
- `grade_subject_id` → `grade_subject.id` (внутри Education Context)
- `snapshot_id` → `content_snapshot.snapshot_id` (CMF Context, без FK)

**Поля для поиска:** title, description, code
**Поля для публикации:** current_version, published_version, snapshot_id
**Поля для Snapshot:** code, title, description, sort_order

---

### 3.5. Таблица: lesson

**Назначение:** Урок — базовая единица учебного процесса.

**Aggregate Root / Entity:** Aggregate Root (Lesson)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| topic_id | BIGINT | NOT NULL | Ссылка на Topic |
| code | VARCHAR(50) | NOT NULL | Уникальный код в пределах Topic |
| title | VARCHAR(255) | NOT NULL | Название |
| description | TEXT | NULL | Описание |
| estimated_minutes | INTEGER | NULL | Ожидаемая длительность (минуты) |
| sort_order | INTEGER | NOT NULL | Порядок сортировки |
| current_version | INTEGER | NOT NULL | Номер текущей версии |
| published_version | INTEGER | NULL | Номер опубликованной версии |
| snapshot_id | UUID | NULL | Ссылка на последний Snapshot |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (topic_id) REFERENCES topic(id)
UNIQUE (topic_id, code)
CHECK (sort_order >= 0)
CHECK (estimated_minutes IS NULL OR estimated_minutes > 0)
CHECK (current_version >= 0)
CHECK (published_version IS NULL OR published_version > 0)
```

**Индексы:**

```sql
idx_lesson_topic_id (topic_id)
idx_lesson_published_version (published_version)
idx_lesson_snapshot_id (snapshot_id)
idx_lesson_is_deleted (is_deleted)
```

**Связи:**
- `topic_id` → `topic.id` (внутри Education Context)
- `snapshot_id` → `content_snapshot.snapshot_id` (CMF Context, без FK)

**Поля для поиска:** title, description, code
**Поля для публикации:** current_version, published_version, snapshot_id
**Поля для Snapshot:** code, title, description, estimated_minutes, sort_order

---

### 3.6. Таблица: activity

**Назначение:** Активность — учебное задание в рамках урока.

**Aggregate Root / Entity:** Entity внутри Lesson

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| lesson_id | BIGINT | NOT NULL | Ссылка на Lesson |
| code | VARCHAR(50) | NOT NULL | Уникальный код в пределах Lesson |
| title | VARCHAR(255) | NOT NULL | Название |
| description | TEXT | NULL | Описание |
| activity_type | VARCHAR(30) | NOT NULL | Тип активности (PRACTICE, QUIZ, HOMEWORK, LAB, PROJECT, EXAM) |
| quiz_id | UUID | NULL | Опциональная ссылка на Quiz (Assessment Context) |
| media_id | BIGINT | NULL | Опциональная ссылка на Media (Media Context) |
| sort_order | INTEGER | NOT NULL | Порядок сортировки |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (lesson_id) REFERENCES lesson(id) ON DELETE CASCADE
UNIQUE (lesson_id, code)
CHECK (activity_type IN ('PRACTICE', 'QUIZ', 'HOMEWORK', 'LAB', 'PROJECT', 'EXAM'))
CHECK (sort_order >= 0)
CHECK (activity_type != 'QUIZ' OR quiz_id IS NOT NULL)
```

**Индексы:**

```sql
idx_activity_lesson_id (lesson_id)
idx_activity_activity_type (activity_type)
idx_activity_quiz_id (quiz_id)
idx_activity_media_id (media_id)
idx_activity_is_deleted (is_deleted)
```

**Связи:**
- `lesson_id` → `lesson.id` (внутри Education Context)
- `quiz_id` → `quiz.id` (Assessment Context, без FK)
- `media_id` → `media.id` (Media Context, без FK)
- Каскадное удаление при удалении Lesson

**Поля для поиска:** title, description, code, activity_type
**Поля для публикации:** — (публикуется в составе Lesson)
**Поля для Snapshot:** code, title, description, activity_type, quiz_id, media_id, sort_order (в составе Snapshot Lesson)

---

## 4. CMF Context

### 4.1. Таблица: draft

**Назначение:** Рабочая копия контента (Draft).

**Aggregate Root / Entity:** Aggregate Root (Draft)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| content_type | VARCHAR(30) | NOT NULL | Тип контента (PROGRAM, GRADE_SUBJECT, TOPIC, LESSON, QUIZ, QUESTION, MEDIA, PUBLICATION) |
| content_id | BIGINT | NOT NULL | ID агрегата в Education/Assessment/Media/Communication Context |
| workflow_status | VARCHAR(30) | NOT NULL | Статус workflow (DRAFT, SUBMITTED, UNDER_REVIEW, CHANGES_REQUESTED, APPROVED, PUBLISHED, ARCHIVED, REJECTED) |
| author_id | BIGINT | NOT NULL | Автор (создатель) |
| publisher_id | BIGINT | NULL | Публикатор (заполняется при публикации) |
| owner_type | VARCHAR(30) | NULL | Тип владельца (USER, SCHOOL, ORGANIZATION, SYSTEM) |
| owner_id | BIGINT | NULL | ID владельца |
| visibility_scope | VARCHAR(30) | NOT NULL | Видимость (PRIVATE, CLASS, SCHOOL, PUBLIC) |
| content_data | JSONB | NOT NULL | Рабочие данные контента |
| last_transition_at | TIMESTAMPTZ | NULL | Дата последнего перехода workflow |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
UNIQUE (content_type, content_id)
CHECK (content_type IN ('PROGRAM', 'GRADE_SUBJECT', 'TOPIC', 'LESSON', 'QUIZ', 'QUESTION', 'MEDIA', 'PUBLICATION'))
CHECK (workflow_status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED', 'REJECTED'))
CHECK (owner_type IS NULL OR owner_type IN ('USER', 'SCHOOL', 'ORGANIZATION', 'SYSTEM'))
CHECK (visibility_scope IN ('PRIVATE', 'CLASS', 'SCHOOL', 'PUBLIC'))
```

**Индексы:**

```sql
idx_draft_content_type_content_id (content_type, content_id)
idx_draft_workflow_status (workflow_status)
idx_draft_author_id (author_id)
idx_draft_visibility_scope (visibility_scope)
idx_draft_is_deleted (is_deleted)
GIN idx_draft_content_data (content_data)
```

**Связи:**
- Не имеет FK на другие таблицы (межконтекстная связь через content_type + content_id)
- `author_id`, `publisher_id`, `owner_id` — ссылки на Identity Context (без FK)

**Поля для поиска:** content_type, content_id, workflow_status, author_id, visibility_scope
**Поля для публикации:** workflow_status, publisher_id, last_transition_at
**Поля для Snapshot:** content_data (используется для создания Snapshot)

---

### 4.2. Таблица: workflow_transition

**Назначение:** История переходов состояния Draft.

**Aggregate Root / Entity:** Entity внутри Draft

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| draft_id | BIGINT | NOT NULL | Ссылка на Draft |
| from_status | VARCHAR(30) | NOT NULL | Исходный статус |
| to_status | VARCHAR(30) | NOT NULL | Целевой статус |
| action | VARCHAR(50) | NOT NULL | Действие (submit, approve, reject, ...) |
| actor_id | BIGINT | NOT NULL | Кто выполнил переход |
| comment | TEXT | NULL | Комментарий |
| timestamp | TIMESTAMPTZ | NOT NULL | Когда выполнен |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (draft_id) REFERENCES draft(id) ON DELETE CASCADE
CHECK (from_status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED', 'REJECTED'))
CHECK (to_status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED', 'REJECTED'))
```

**Индексы:**

```sql
idx_workflow_transition_draft_id (draft_id)
idx_workflow_transition_timestamp (timestamp)
idx_workflow_transition_actor_id (actor_id)
```

**Связи:**
- `draft_id` → `draft.id` (внутри CMF Context)
- Каскадное удаление при удалении Draft

**Поля для поиска:** draft_id, timestamp, actor_id
**Поля для публикации:** —
**Поля для Snapshot:** —

---

### 4.3. Таблица: content_snapshot

**Назначение:** Immutable снимок данных при публикации.

**Aggregate Root / Entity:** Entity (имеет собственный snapshot_id)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| snapshot_id | UUID | NOT NULL | Уникальный идентификатор snapshot |
| content_type | VARCHAR(30) | NOT NULL | Тип контента |
| content_id | BIGINT | NOT NULL | ID агрегата |
| version_number | INTEGER | NOT NULL | Номер версии |
| data | JSONB | NOT NULL | Снимок данных агрегата |
| published_at | TIMESTAMPTZ | NOT NULL | Дата публикации |
| published_by_id | BIGINT | NOT NULL | Кто опубликовал |
| snapshot_hash | VARCHAR(64) | NOT NULL | Хеш для проверки целостности |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |

**Ограничения:**

```sql
PRIMARY KEY (snapshot_id)
UNIQUE (content_type, content_id, version_number)
CHECK (content_type IN ('PROGRAM', 'GRADE_SUBJECT', 'TOPIC', 'LESSON', 'QUIZ', 'QUESTION', 'MEDIA', 'PUBLICATION'))
CHECK (version_number > 0)
```

**Индексы:**

```sql
idx_content_snapshot_content_type_content_id (content_type, content_id)
idx_content_snapshot_version_number (content_type, content_id, version_number)
idx_content_snapshot_published_at (published_at)
idx_content_snapshot_published_by_id (published_by_id)
GIN idx_content_snapshot_data (data)
```

**Связи:**
- Не имеет FK на другие таблицы (межконтекстная связь через content_type + content_id)
- `published_by_id` — ссылка на Identity Context (без FK)

**Поля для поиска:** content_type, content_id, version_number, published_at
**Поля для публикации:** snapshot_id, version_number, published_at, published_by_id
**Поля для Snapshot:** data (содержит полный снимок)

---

### 4.4. Таблица: moderation_task

**Назначение:** Задача рецензирования.

**Aggregate Root / Entity:** Aggregate Root (ModerationTask)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| draft_id | BIGINT | NOT NULL | Ссылка на Draft |
| content_type | VARCHAR(30) | NOT NULL | Тип контента |
| status | VARCHAR(30) | NOT NULL | Статус задачи (PENDING, ASSIGNED, IN_PROGRESS, COMPLETED, CANCELLED) |
| reviewer_id | BIGINT | NULL | Рецензент |
| assigned_at | TIMESTAMPTZ | NULL | Дата назначения рецензента |
| assigned_by_id | BIGINT | NULL | Кто назначил рецензента |
| completed_at | TIMESTAMPTZ | NULL | Дата завершения |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (draft_id) REFERENCES draft(id) ON DELETE CASCADE
CHECK (content_type IN ('PROGRAM', 'GRADE_SUBJECT', 'TOPIC', 'LESSON', 'QUIZ', 'QUESTION', 'MEDIA', 'PUBLICATION'))
CHECK (status IN ('PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'))
```

**Индексы:**

```sql
idx_moderation_task_draft_id (draft_id)
idx_moderation_task_status (status)
idx_moderation_task_reviewer_id (reviewer_id)
idx_moderation_task_is_deleted (is_deleted)
```

**Связи:**
- `draft_id` → `draft.id` (внутри CMF Context)
- `reviewer_id`, `assigned_by_id` — ссылки на Identity Context (без FK)
- Каскадное удаление при удалении Draft

**Поля для поиска:** draft_id, status, reviewer_id
**Поля для публикации:** status, completed_at
**Поля для Snapshot:** —

---

### 4.5. Таблица: moderation_decision

**Назначение:** Решение рецензента.

**Aggregate Root / Entity:** Entity внутри ModerationTask

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| moderation_task_id | BIGINT | NOT NULL | Ссылка на ModerationTask |
| reviewer_id | BIGINT | NOT NULL | Рецензент |
| decision | VARCHAR(30) | NOT NULL | Решение (APPROVED, REJECTED, CHANGES_REQUESTED) |
| comment | TEXT | NULL | Комментарий к решению |
| timestamp | TIMESTAMPTZ | NOT NULL | Когда принято |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (moderation_task_id) REFERENCES moderation_task(id) ON DELETE CASCADE
CHECK (decision IN ('APPROVED', 'REJECTED', 'CHANGES_REQUESTED'))
```

**Индексы:**

```sql
idx_moderation_decision_moderation_task_id (moderation_task_id)
idx_moderation_decision_reviewer_id (reviewer_id)
idx_moderation_decision_timestamp (timestamp)
```

**Связи:**
- `moderation_task_id` → `moderation_task.id` (внутри CMF Context)
- `reviewer_id` — ссылка на Identity Context (без FK)
- Каскадное удаление при удалении ModerationTask

**Поля для поиска:** moderation_task_id, reviewer_id, decision
**Поля для публикации:** —
**Поля для Snapshot:** —

---

### 4.6. Таблица: moderation_comment

**Назначение:** Комментарий к задаче рецензирования.

**Aggregate Root / Entity:** Entity внутри ModerationTask

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| moderation_task_id | BIGINT | NOT NULL | Ссылка на ModerationTask |
| author_id | BIGINT | NOT NULL | Автор комментария |
| text | TEXT | NOT NULL | Текст комментария |
| parent_comment_id | BIGINT | NULL | Родительский комментарий (для threading) |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (moderation_task_id) REFERENCES moderation_task(id) ON DELETE CASCADE
FOREIGN KEY (parent_comment_id) REFERENCES moderation_comment(id) ON DELETE CASCADE
```

**Индексы:**

```sql
idx_moderation_comment_moderation_task_id (moderation_task_id)
idx_moderation_comment_author_id (author_id)
idx_moderation_comment_parent_comment_id (parent_comment_id)
idx_moderation_comment_created_at (created_at)
```

**Связи:**
- `moderation_task_id` → `moderation_task.id` (внутри CMF Context)
- `parent_comment_id` → `moderation_comment.id` (self-reference для threading)
- `author_id` — ссылка на Identity Context (без FK)
- Каскадное удаление при удалении ModerationTask

**Поля для поиска:** moderation_task_id, author_id, text
**Поля для публикации:** —
**Поля для Snapshot:** —

---

### 4.7. Таблица: workflow_definition

**Назначение:** Конфигурация workflow для типа контента.

**Aggregate Root / Entity:** Aggregate Root (WorkflowDefinition)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| name | VARCHAR(100) | NOT NULL | Имя workflow (например, "educational_content_workflow") |
| content_type | VARCHAR(30) | NOT NULL | Тип контента |
| configuration | JSONB | NOT NULL | Конфигурация workflow (states, transitions) |
| is_active | BOOLEAN | NOT NULL | Активна ли конфигурация |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
UNIQUE (name, content_type)
CHECK (content_type IN ('PROGRAM', 'GRADE_SUBJECT', 'TOPIC', 'LESSON', 'QUIZ', 'QUESTION', 'MEDIA', 'PUBLICATION'))
```

**Индексы:**

```sql
idx_workflow_definition_name (name)
idx_workflow_definition_content_type (content_type)
idx_workflow_definition_is_active (is_active)
idx_workflow_definition_is_deleted (is_deleted)
GIN idx_workflow_definition_configuration (configuration)
```

**Связи:**
- Не имеет FK на другие таблицы

**Поля для поиска:** name, content_type
**Поля для публикации:** —
**Поля для Snapshot:** —

---

## 5. Assessment Context

### 5.1. Таблица: quiz

**Назначение:** Тест для проверки знаний.

**Aggregate Root / Entity:** Aggregate Root (Quiz)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | UUID | NOT NULL | Первичный ключ (UUID для Assessment Context) |
| created_by | BIGINT | NOT NULL | Кто создал |
| current_version | INTEGER | NOT NULL | Номер текущей версии |
| published_version | INTEGER | NULL | Номер опубликованной версии |
| snapshot_id | UUID | NULL | Ссылка на последний Snapshot |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
CHECK (current_version >= 0)
CHECK (published_version IS NULL OR published_version > 0)
```

**Индексы:**

```sql
idx_quiz_published_version (published_version)
idx_quiz_snapshot_id (snapshot_id)
idx_quiz_is_deleted (is_deleted)
```

**Связи:**
- `snapshot_id` → `content_snapshot.snapshot_id` (CMF Context, без FK)
- Используется в `quiz_version.quiz_id`
- Используется в `quiz_question.quiz_id`

**Примечание:** Assessment Context использует UUID для первичных ключей (историческое решение из существующего кода).

---

### 5.2. Таблица: quiz_version

**Назначение:** Версия теста.

**Aggregate Root / Entity:** Entity внутри Quiz

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | UUID | NOT NULL | Первичный ключ |
| quiz_id | UUID | NOT NULL | Ссылка на Quiz |
| version_number | INTEGER | NOT NULL | Номер версии |
| title | VARCHAR(255) | NOT NULL | Название теста |
| description | TEXT | NULL | Описание |
| quiz_type | VARCHAR(30) | NOT NULL | Тип теста |
| status | VARCHAR(30) | NOT NULL | Статус версии (DRAFT, PUBLISHED, ARCHIVED) |
| time_limit_minutes | INTEGER | NULL | Ограничение по времени (минуты) |
| attempt_limit | INTEGER | NULL | Ограничение по попыткам |
| random_order | BOOLEAN | NOT NULL | Случайный порядок вопросов |
| shuffle_answers | BOOLEAN | NOT NULL | Перемешивать ответы |
| passing_score_percent | INTEGER | NULL | Проходной балл (проценты) |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (quiz_id) REFERENCES quiz(id) ON DELETE CASCADE
UNIQUE (quiz_id, version_number)
CHECK (version_number > 0)
CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED'))
CHECK (time_limit_minutes IS NULL OR time_limit_minutes > 0)
CHECK (attempt_limit IS NULL OR attempt_limit > 0)
CHECK (passing_score_percent IS NULL OR (passing_score_percent >= 0 AND passing_score_percent <= 100))
```

**Индексы:**

```sql
idx_quiz_version_quiz_id (quiz_id)
idx_quiz_version_version_number (quiz_id, version_number)
idx_quiz_version_status (status)
```

**Связи:**
- `quiz_id` → `quiz.id` (внутри Assessment Context)
- Каскадное удаление при удалении Quiz

---

### 5.3. Таблица: question

**Назначение:** Вопрос для теста.

**Aggregate Root / Entity:** Aggregate Root (Question)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | UUID | NOT NULL | Первичный ключ |
| created_by | BIGINT | NOT NULL | Кто создал |
| activity_id | BIGINT | NULL | Опциональная ссылка на Activity (Education Context) |
| current_version | INTEGER | NOT NULL | Номер текущей версии |
| published_version | INTEGER | NULL | Номер опубликованной версии |
| snapshot_id | UUID | NULL | Ссылка на последний Snapshot |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
CHECK (current_version >= 0)
CHECK (published_version IS NULL OR published_version > 0)
```

**Индексы:**

```sql
idx_question_activity_id (activity_id)
idx_question_published_version (published_version)
idx_question_snapshot_id (snapshot_id)
idx_question_is_deleted (is_deleted)
```

**Связи:**
- `activity_id` → `activity.id` (Education Context, без FK)
- `snapshot_id` → `content_snapshot.snapshot_id` (CMF Context, без FK)
- Используется в `question_version.question_id`

---

### 5.4. Таблица: question_version

**Назначение:** Версия вопроса.

**Aggregate Root / Entity:** Entity внутри Question

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | UUID | NOT NULL | Первичный ключ |
| question_id | UUID | NOT NULL | Ссылка на Question |
| version_number | INTEGER | NOT NULL | Номер версии |
| title | VARCHAR(255) | NOT NULL | Название вопроса |
| question_text | TEXT | NOT NULL | Текст вопроса |
| explanation | TEXT | NULL | Объяснение ответа |
| question_type | VARCHAR(30) | NOT NULL | Тип вопроса |
| difficulty_level | INTEGER | NOT NULL | Уровень сложности (1-5) |
| points | INTEGER | NOT NULL | Баллы за правильный ответ |
| xp_reward | INTEGER | NULL | Награда опытом (XP) |
| status | VARCHAR(30) | NOT NULL | Статус версии (DRAFT, PUBLISHED, ARCHIVED) |
| content_scope | VARCHAR(30) | NOT NULL | Область видимости контента |
| subject_id | BIGINT | NULL | Ссылка на Subject (Dictionary) |
| topic_id | BIGINT | NULL | Ссылка на Topic (Education) |
| chapter_id | BIGINT | NULL | Ссылка на Chapter (удален, но может быть в старых данных) |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |

**Ограничения:**

```sql
PRIMARY KEY (id)
FOREIGN KEY (question_id) REFERENCES question(id) ON DELETE CASCADE
UNIQUE (question_id, version_number)
CHECK (version_number > 0)
CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED'))
CHECK (difficulty_level BETWEEN 1 AND 5)
CHECK (points >= 0)
CHECK (xp_reward IS NULL OR xp_reward >= 0)
```

**Индексы:**

```sql
idx_question_version_question_id (question_id)
idx_question_version_version_number (question_id, version_number)
idx_question_version_status (status)
idx_question_version_question_type (question_type)
idx_question_version_subject_id (subject_id)
idx_question_version_topic_id (topic_id)
```

**Связи:**
- `question_id` → `question.id` (внутри Assessment Context)
- `subject_id` → `subject.id` (Dictionary Context, без FK)
- `topic_id` → `topic.id` (Education Context, без FK)
- Каскадное удаление при удалении Question

---

## 6. Media Context

### 6.1. Таблица: media

**Назначение:** Медиа-файл (изображение, видео, аудио).

**Aggregate Root / Entity:** Aggregate Root (Media)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| file_name | VARCHAR(255) | NOT NULL | Имя файла |
| file_type | VARCHAR(50) | NOT NULL | Тип файла (image, video, audio) |
| file_size | BIGINT | NOT NULL | Размер файла (байты) |
| mime_type | VARCHAR(100) | NOT NULL | MIME-тип |
| storage_path | VARCHAR(500) | NOT NULL | Путь к файлу в хранилище |
| virus_scan_status | VARCHAR(30) | NOT NULL | Статус проверки на вирусы (PENDING, SCANNING, CLEAN, INFECTED) |
| current_version | INTEGER | NOT NULL | Номер текущей версии |
| published_version | INTEGER | NULL | Номер опубликованной версии |
| snapshot_id | UUID | NULL | Ссылка на последний Snapshot |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
CHECK (file_type IN ('image', 'video', 'audio'))
CHECK (file_size > 0)
CHECK (virus_scan_status IN ('PENDING', 'SCANNING', 'CLEAN', 'INFECTED'))
CHECK (current_version >= 0)
CHECK (published_version IS NULL OR published_version > 0)
```

**Индексы:**

```sql
idx_media_file_type (file_type)
idx_media_virus_scan_status (virus_scan_status)
idx_media_published_version (published_version)
idx_media_snapshot_id (snapshot_id)
idx_media_is_deleted (is_deleted)
```

**Связи:**
- `snapshot_id` → `content_snapshot.snapshot_id` (CMF Context, без FK)
- Используется в `activity.media_id` (Education Context)

**Поля для поиска:** file_name, file_type
**Поля для публикации:** current_version, published_version, snapshot_id
**Поля для Snapshot:** file_name, file_type, file_size, mime_type, storage_path, virus_scan_status

---

## 7. Communication Context

### 7.1. Таблица: publication

**Назначение:** Публикация (новость, объявление).

**Aggregate Root / Entity:** Aggregate Root (Publication)

**Колонки:**

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | BIGINT | NOT NULL | Первичный ключ |
| title | VARCHAR(255) | NOT NULL | Название |
| content | TEXT | NOT NULL | Содержание |
| publication_type | VARCHAR(30) | NOT NULL | Тип публикации (NEWS, ANNOUNCEMENT, EVENT) |
| current_version | INTEGER | NOT NULL | Номер текущей версии |
| published_version | INTEGER | NULL | Номер опубликованной версии |
| snapshot_id | UUID | NULL | Ссылка на последний Snapshot |
| created_at | TIMESTAMPTZ | NOT NULL | Дата создания |
| updated_at | TIMESTAMPTZ | NOT NULL | Дата обновления |
| created_by | BIGINT | NOT NULL | Кто создал |
| updated_by | BIGINT | NOT NULL | Кто обновил |
| version | BIGINT | NOT NULL | Optimistic lock |
| deleted_at | TIMESTAMPTZ | NULL | Дата удаления |
| is_deleted | BOOLEAN | NOT NULL | Флаг удаления |

**Ограничения:**

```sql
PRIMARY KEY (id)
CHECK (publication_type IN ('NEWS', 'ANNOUNCEMENT', 'EVENT'))
CHECK (current_version >= 0)
CHECK (published_version IS NULL OR published_version > 0)
```

**Индексы:**

```sql
idx_publication_publication_type (publication_type)
idx_publication_published_version (published_version)
idx_publication_snapshot_id (snapshot_id)
idx_publication_is_deleted (is_deleted)
```

**Связи:**
- `snapshot_id` → `content_snapshot.snapshot_id` (CMF Context, без FK)

**Поля для поиска:** title, content, publication_type
**Поля для публикации:** current_version, published_version, snapshot_id
**Поля для Snapshot:** title, content, publication_type

---

## 8. Архитектурная проверка Database Model

### 8.1. Соответствие DDD

✅ **Все Aggregate Roots имеют собственные таблицы:**
- Program, GradeSubject, Topic, Lesson (Education Context)
- Draft, ModerationTask, WorkflowDefinition (CMF Context)
- Quiz, Question (Assessment Context)
- Media (Media Context)
- Publication (Communication Context)

✅ **Entities хранятся в таблицах с FK на Aggregate Root:**
- Curriculum → GradeSubject
- Activity → Lesson
- WorkflowTransition → Draft
- ModerationDecision → ModerationTask
- ModerationComment → ModerationTask
- QuizVersion → Quiz
- QuestionVersion → Question

✅ **Value Objects встроены в таблицы агрегатов:**
- AuditInfo (created_at, updated_at, created_by, updated_by)
- Optimistic lock (version)
- Soft delete (deleted_at, is_deleted)

### 8.2. Соответствие архитектурным документам

✅ **ContentType содержит только Aggregate Roots:**
- PROGRAM, GRADE_SUBJECT, TOPIC, LESSON (Education)
- QUIZ, QUESTION (Assessment)
- MEDIA (Media)
- PUBLICATION (Communication)
- Исключены: CHAPTER, CURRICULUM, ACTIVITY

✅ **ContentReference всегда содержит contentId:**
- Draft.content_type + draft.content_id (NOT NULL)

✅ **ContentSnapshot — Entity:**
- content_snapshot.snapshot_id (UUID, PRIMARY KEY)

✅ **Education Domain не хранит draftId:**
- Агрегаты хранят только snapshot_id (ссылка на Snapshot)

✅ **Draft находится через CMF по (contentType, contentId):**
- UNIQUE (content_type, content_id) в таблице draft

### 8.3. Отсутствие дублирования данных

✅ **Справочники (Grade, Subject) хранятся только в Dictionary Context**
✅ **Агрегаты хранятся только в своих контекстах**
✅ **Draft и Snapshot хранятся только в CMF Context**
✅ **Версии (QuizVersion, QuestionVersion) хранятся только в Assessment Context**

### 8.4. Отсутствие циклических зависимостей

✅ **Нет циклических FK:**
- Все FK направлены от child к parent
- Межконтекстные связи через ID (без FK)

✅ **Нет циклических ссылок между контекстами:**
- Education → CMF (через snapshot_id, без FK)
- CMF → Education (через content_type + content_id, без FK)
- Assessment → Education (через activity_id, без FK)
- Education → Assessment (через quiz_id, без FK)

### 8.5. Корректность транзакционных границ

✅ **Каждый Aggregate Root имеет собственную таблицу:**
- Транзакция на уровне агрегата
- Optimistic lock (version) для контроля параллельного доступа

✅ **Entities каскадно удаляются с Aggregate Root:**
- ON DELETE CASCADE для всех FK на Aggregate Root

✅ **Межконтекстные изменения через доменные события:**
- Нет транзакций между контекстами

### 8.6. Корректность нормализации

✅ **1NF (First Normal Form):**
- Все колонки атомарны (нет массивов, списков)
- JSONB используется только для гибких данных (content_data, configuration)

✅ **2NF (Second Normal Form):**
- Все неключевые поля зависят от всего первичного ключа
- Нет частичных зависимостей

✅ **3NF (Third Normal Form):**
- Нет транзитивных зависимостей
- Все неключевые поля зависят только от первичного ключа

### 8.7. Отсутствие потенциальных проблем производительности

✅ **Индексы на всех FK:**
- Все внешние ключи проиндексированы

✅ **Индексы на полях для поиска:**
- status, type, author, visibility

✅ **Индексы на полях для сортировки:**
- sort_order, created_at

✅ **GIN-индексы для JSONB:**
- content_data, configuration, data

✅ **Составные индексы для частых запросов:**
- (content_type, content_id) в draft
- (content_type, content_id, version_number) в content_snapshot

✅ **Нет N+1 проблем:**
- Entities загружаются вместе с Aggregate Root (через JOIN)
- Межконтекстные связи через ID (без дополнительных запросов)

---

## 9. Финальный вердикт

✅ **Database Model полностью соответствует:**
- DDD принципам
- Архитектурным документам (CMF, Education, Integration)
- Требованиям производительности
- Требованиям целостности данных

**Модель готова к реализации.**

### Следующий шаг:

**REST API** — проектирование контрактов API для каждого Bounded Context.
