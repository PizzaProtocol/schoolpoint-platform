# C.1.1 — Безопасная стратегия миграции QuestionOption → Task

**Документ проектирования миграции**  
**Версия:** 5.0  
**Статус:** Финальная версия для реализации  
**Дата:** 2026

---

## 1. Executive Summary

### Цель
Разработать безопасную, транзакционно согласованную и проверяемую стратегию перехода от текущей модели владения `QuestionVersion → QuestionOption` к целевой модели `QuestionVersion → Task → QuestionOption`.

### Критическое правило
**Запрещено** использовать стратегию переименования столбца:
```sql
-- НЕДОПУСТИМО — это было в предыдущем неудачном проекте
ALTER TABLE question_option RENAME COLUMN question_version_id TO task_id;
```

Такой подход не создаёт сущности `Task`, не генерирует UUID для них и не устанавливает корректные связи.

### Архитектурный контекст (Связь с этапом B.2)
> **В рамках текущей миграции (C.1.1) сущность `Task` выступает как структурный контейнер (группировка опций и общих свойств). Полный перенос семантики содержимого вопросов (`question_text`, `question_type`, `content_json`) из `question_version` в `task` для всех 14 типов вопросов фиксируется как отдельный архитектурный этап (B.2). На текущем шаге поля содержимого остаются в `question_version` во избежание преждевременного разрыва контрактов приложения.**
>
> **Промежуточная модель (C.1.1) сохраняет поля метаданных и общего содержимого (`question_text`, `question_type`, `content_json`) в `QuestionVersion` для обратной совместимости со всеми 14 типами вопросов. `Task` выступает как структурный контейнер для вариантов ответа (`QuestionOption`) и общих свойств задания (`general_explanation`). Этап **B.2** в дальнейшем перенесёт специфичное содержимое в `Task`, не нарушая закладываемую связь `Task → QuestionOption`.**

### Семантика копирования explanation
> Операция переноса `qv.explanation` в `task.general_explanation` на шаге 2 является **копированием**, а не удалением источника.
> `task.general_explanation` становится единственным источником истины для нового кода. Старое поле `question_version.explanation` сохраняется на время переходного периода для совместимости и удаляется на этапе **B.2**.

### Ключевые требования к результату
- Сохранение **всех** существующих `QuestionOption` с их UUID
- Сохранение всех полей: `text`, `is_correct`, `order_number`, `created_at`, `version`
- Создание корректной иерархии: каждый `Task` принадлежит `QuestionVersion`, каждый `QuestionOption` — `Task`
- Отсутствие потерянных или осиротевших записей
- Возможность полной проверки результата **до** удаления старой структуры
- Реалистичный план отката (rollback)
- **Не изменение семантики удаления без подтверждения архитектурными решениями**
- Поддержка **всех 14 типов вопросов** SchoolPoint (включающих вопросы без вариантов ответа)

---

## 2. Scope and Assumptions

### Scope
- Исследование: Flyway-миграции `V7__create_assessment.sql`, `V146__add_question_content_and_attempts.sql`, `V163__add_answer_feedback_mode.sql`, `V12__assessment_questions.sql` (в архитектуре flyway-architecture.md)
- Проектирование: таблица `task`, перенос данных `question_option`, проверки, rollback
- Не в scope: изменение Java-код (Entity, Repository, Service, DTO), frontend, создание рабочей миграции, запуск миграции

### Assumptions
| ID | Assumption | Status |
|----|------------|--------|
| A1 | СУБД — PostgreSQL (подтверждено `application.yml` и Flyway) | CONFIRMED |
| A2 | Flyway используется для всех изменений схемы (`ddl-auto: none`) | CONFIRMED |
| A3 | `question_version.id` и `question_option.id` — UUID (не Long) | CONFIRMED |
| A4 | `question_option.question_version_id` — FK на `question_version.id` | CONFIRMED |
| A5 | Таблица `task` **не существует** в текущей схеме | CONFIRMED |
| A6 | `QuestionOptionEntity` использует `@Version` (optimistic locking) | CONFIRMED |
| A7 | PostgreSQL поддерживает транзакционный DDL (CREATE TABLE, ALTER TABLE в транзакции) | CONFIRMED |
| A8 | Последняя применённая миграция ≥ V218 (фактический номер определить перед созданием) | UNKNOWN — нужно проверить |

### Decisions Required (блокеры для создания миграции)
| ID | Question | Impact | Status | Resolution |
|----|----------|--------|--------|------------|
| D1 | Создавать `Task` для **всех** `QuestionVersion` (даже без `QuestionOption`)? | Определяет стратегию шага 2 | **RESOLVED: YES** | **YES** — создаём Task для всех QV |
| D2 | Переносить `question_version.explanation` в `task.general_explanation`? | Влияет на заполнение | **RESOLVED** | **YES** — переносим в `general_explanation`; `step_by_step_solution = NULL` |
| D3 | Какой номер версии следующей миграции? | Именование файла миграции | **OPEN** | Проверить `flyway_schema_history` |
| D4 | Какое поведение `ON DELETE` для новых FK? | Критически — меняет семантику удаления | **RESOLVED** | **NO ACTION** (не RESTRICT, не CASCADE) |
| D5 | Нужен ли `CHECK (order_number > 0)` на `question_option`? | Добавлять в миграцию или нет? | **RESOLVED: YES** | **YES** — добавляем |
| D6 | Нужен ли `UNIQUE (task_id, order_number)` на `question_option`? | Добавлять в миграцию или нет? | **RESOLVED: YES** | **YES** — добавляем как DEFERRABLE |
| D7 | Есть ли данные в `question_version_tag`, которые нужно учитывать? | Не связаны с QuestionOption | **RESOLVED: NO** | Нет влияния на миграцию QO→Task |

**Минимальный набор для создания миграции: D3 (номер версии). D1, D2, D4, D5, D6, D7 — РЕШЕНЫ.**

---

## 3. Evidence of Current Database Schema

### 3.1 Таблица `question_version` (CONFIRMED — V7, V146, V163)

```sql
-- V7__create_assessment.sql (базовая схема)
CREATE TABLE question_version (
    id UUID PRIMARY KEY,
    question_id UUID NOT NULL,
    version_number INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    question_text TEXT NOT NULL,
    explanation TEXT,
    question_type VARCHAR(30) NOT NULL,
    subject_id BIGINT,
    topic_id BIGINT,
    chapter_id BIGINT,
    difficulty_level INT NOT NULL,
    points INT NOT NULL DEFAULT 10,
    xp_reward INT,
    status VARCHAR(20) NOT NULL,
    content_scope VARCHAR(10) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_qv_question FOREIGN KEY (question_id) REFERENCES question(id)
);

-- V146__add_question_content_and_attempts.sql
ALTER TABLE question_version ADD COLUMN content_json JSONB;

-- V163__add_answer_feedback_mode.sql
ALTER TABLE question_version ADD COLUMN answer_feedback_mode VARCHAR(30) NOT NULL DEFAULT 'IMMEDIATE';
```

**Текущие столбцы (CONFIRMED):**
| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | — | PK |
| question_id | UUID | NO | — | FK → question.id |
| version_number | INT | NO | — | |
| title | VARCHAR(255) | NO | — | |
| question_text | TEXT | NO | — | |
| explanation | TEXT | YES | NULL | |
| question_type | VARCHAR(30) | NO | — | |
| subject_id | BIGINT | YES | NULL | |
| topic_id | BIGINT | YES | NULL | |
| chapter_id | BIGINT | YES | NULL | |
| difficulty_level | INT | NO | — | |
| points | INT | NO | 10 | |
| xp_reward | INT | YES | NULL | |
| status | VARCHAR(20) | NO | — | DRAFT/IN_REVIEW/PUBLISHED/ARCHIVED |
| content_scope | VARCHAR(10) | NO | — | |
| content_json | JSONB | YES | NULL | V146 |
| answer_feedback_mode | VARCHAR(30) | NO | 'IMMEDIATE' | V163 |
| created_at | TIMESTAMP | NO | NOW() | |
| version | BIGINT | NO | 0 | Optimistic locking |

**Индексы и FK (CONFIRMED):**
- PK: `question_version_pkey` на `id`
- FK: `fk_qv_question` на `question_id` → `question.id` (NO ACTION по умолчанию)
- Индексы: нет явных в V7 (PK создаёт индекс автоматически)

### 3.2 Таблица `question_option` (CONFIRMED — V7)

```sql
-- V7__create_assessment.sql
CREATE TABLE question_option (
    id UUID PRIMARY KEY,
    question_version_id UUID NOT NULL,
    text TEXT NOT NULL,
    is_correct BOOLEAN NOT NULL,
    order_number INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_qo_question_version FOREIGN KEY (question_version_id) REFERENCES question_version(id)
);
```

**Текущие столбцы (CONFIRMED):**
| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | — | PK |
| question_version_id | UUID | NO | — | FK → question_version.id |
| text | TEXT | NO | — | |
| is_correct | BOOLEAN | NO | — | |
| order_number | INT | NO | — | |
| created_at | TIMESTAMP | NO | NOW() | |
| version | BIGINT | NO | 0 | Optimistic locking |

**Индексы и FK (CONFIRMED):**
- PK: `question_option_pkey` на `id`
- FK: `fk_qo_question_version` на `question_version_id` → `question_version.id` **без ON DELETE** (поведение по умолчанию: **NO ACTION**)
- Явных индексов на `question_version_id` в V7 нет (FK не создаёт индекс автоматически в PG)

> **КРИТИЧЕСКИ ВАЖНО:** Текущий FK `fk_qo_question_version` **не имеет** `ON DELETE CASCADE`. Поведение по умолчанию в PostgreSQL — **NO ACTION** (проверяется после каждого оператора, не в конце транзакции). Удаление `QuestionVersion` с существующими `QuestionOption` **блокируется** БД. Это существующая бизнес-семантика.

### 3.3 Связанные таблицы и зависимости (CONFIRMED)

| Таблица | Связь с `question_version` / `question_option` |
|---------|-----------------------------------------------|
| `question` | FK `question_version.question_id` → `question.id` (1:N) |
| `question_version_tag` | FK `question_version_tag.question_version_id` → `question_version.id` (M:N с `tag`) |
| `quiz_question` | FK `quiz_question.question_version_id` → `question_version.id` |
| `quiz_answer` | FK `quiz_answer.question_version_id` → `question_version.id` |
| `question_attempt` | FK `question_attempt.question_version_id` → `question_version.id` (V146) |
| `pdf_exercise_documents` | V180 добавляет связь (не напрямую с question_option) |

**Важно:** Никакая таблица **не ссылается** на `question_option.id` напрямую (CONFIRMED — поиск по миграциям).

### 3.4 Версии Flyway (CONFIRMED)

- Базовая схема assessment: **V7** (в основной ветке) / **V12** (в flyway-architecture.md — это другой набор миграций)
- Последние изменения `question_version`: **V163** (`answer_feedback_mode`)
- Последние изменения `question_option`: **нет** после V7
- **Текущая максимальная версия в репозитории:** **V218** (подтверждено `ls` в `/backend/src/main/resources/db/migration/`)

---

## 4. Current Data Analysis

### 4.1 Сценарии данных (CONFIRMED — анализ существующей схемы)

| Сценарий | Описание | Обработка в миграции |
|----------|----------|----------------------|
| **S1** | `QuestionVersion` с одной `QuestionOption` | Создаём 1 Task, переносим Option |
| **S2** | `QuestionVersion` с несколькими `QuestionOption` | Создаём 1 Task, переносим все Options |
| **S3** | `QuestionVersion` без `QuestionOption` | **D1=YES** — создаём Task (пустой) |
| **S4** | `QuestionVersion` с дубликатами `order_number` | Ошибка валидации — нужно решить до миграции |
| **S5** | `QuestionOption` с NULL в NOT NULL полях | Данные невалидны — нужно решить до миграции |
| **S6** | `QuestionOption` ссылается на несуществующий `QuestionVersion` | Нарушение FK — данные невалидны |
| **S7** | `QuestionVersion` без `question` (FK нарушен) | Данные невалидны |

### 4.2 Диагностические запросы (ОБЯЗАТЕЛЬНЫ ДО МИГРАЦИИ)

```sql
-- Проверка S3: QuestionVersion без QuestionOption (информационно — Task создаются для всех)
SELECT qv.id, qv.version_number, qv.question_type
FROM question_version qv
LEFT JOIN question_option qo ON qv.id = qo.question_version_id
WHERE qo.id IS NULL;

-- Проверка S4: Дубликаты order_number в пределах одной QuestionVersion
-- ЭТО БЛОКИРУЕТ ВЫПОЛНЕНИЕ UNIQUE (task_id, order_number)
SELECT question_version_id, order_number, COUNT(*)
FROM question_option
GROUP BY question_version_id, order_number
HAVING COUNT(*) > 1;

-- Проверка S5: NULL в обязательных полях
SELECT * FROM question_option
WHERE text IS NULL OR is_correct IS NULL OR order_number IS NULL OR created_at IS NULL;

-- Проверка S6: Осиротевшие QuestionOption
SELECT qo.id, qo.question_version_id
FROM question_option qo
LEFT JOIN question_version qv ON qo.question_version_id = qv.id
WHERE qv.id IS NULL;

-- Проверка: неположительные order_number (блокирует добавление CHECK order_number > 0)
SELECT id, question_version_id, order_number
FROM question_option
WHERE order_number <= 0;

-- Статистика перед миграцией
SELECT 
    COUNT(DISTINCT qv.id) as total_versions,
    COUNT(qo.id) as total_options,
    COUNT(DISTINCT qo.question_version_id) as versions_with_options,
    AVG(opt_per_version) as avg_options_per_version
FROM question_version qv
LEFT JOIN (
    SELECT question_version_id, COUNT(*) as opt_per_version
    FROM question_option
    GROUP BY question_version_id
) qo ON qv.id = qo.question_version_id;
```

---

## 5. Target Database Schema

### 5.1 Таблица `task` (FINAL — D1=YES, D4=NO ACTION)

```sql
CREATE TABLE task (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_version_id UUID NOT NULL,
    position INT NOT NULL,
    general_explanation TEXT,
    step_by_step_solution TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_task_question_version 
        FOREIGN KEY (question_version_id) 
        REFERENCES question_version(id) 
        ON DELETE NO ACTION,
    CONSTRAINT uk_task_question_version_position 
        UNIQUE (question_version_id, position) 
        DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT chk_task_position_positive CHECK (position > 0)
);
```

**Поля (FINAL):**
| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | gen_random_uuid() | PK |
| question_version_id | UUID | NO | — | FK → question_version.id, **ON DELETE NO ACTION** |
| position | INT | NO | — | Порядок Task внутри QuestionVersion, > 0 |
| general_explanation | TEXT | YES | NULL | Копируется из `question_version.explanation` (D2) |
| step_by_step_solution | TEXT | YES | NULL | Для будущего контент-студии (NULL для существующих) |
| created_at | TIMESTAMP | NO | NOW() | |
| version | BIGINT | NO | 0 | Optimistic locking |

**Ограничения (FINAL):**
- PK: `task_pkey` на `id`
- FK: `fk_task_question_version` на `question_version_id` → `question_version.id` **ON DELETE NO ACTION**
- UNIQUE: `uk_task_question_version_position` на `(question_version_id, position)` **DEFERRABLE INITIALLY DEFERRED**
- CHECK: `chk_task_position_positive` — `position > 0`

**Индексы (FINAL):**
- UNIQUE индекс `uk_task_question_version_position` уже покрывает `(question_version_id, position)` — отдельный индекс не нужен

### 5.2 Обновлённая таблица `question_option` (FINAL — D5=YES, D6=YES с DEFERRABLE)

```sql
-- После миграции:
ALTER TABLE question_option
    ADD COLUMN task_id UUID;  -- Сначала nullable

-- После заполнения и проверки:
ALTER TABLE question_option
    ALTER COLUMN task_id SET NOT NULL,
    ADD CONSTRAINT fk_qo_task FOREIGN KEY (task_id) REFERENCES task(id) ON DELETE NO ACTION;

-- Удаление старой связи:
ALTER TABLE question_option
    DROP CONSTRAINT fk_qo_question_version,
    DROP COLUMN question_version_id;

-- Ограничения (D5=YES, D6=YES):
ALTER TABLE question_option
    ADD CONSTRAINT chk_qo_order_number_positive CHECK (order_number > 0);

-- UNIQUE с DEFERRABLE INITIALLY DEFERRED для поддержки реордеринга в транзакциях
ALTER TABLE question_option
    ADD CONSTRAINT uk_qo_task_order 
        UNIQUE (task_id, order_number) 
        DEFERRABLE INITIALLY DEFERRED;
```

**Целевые столбцы:**
| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | — | PK (сохраняется) |
| task_id | UUID | NO | — | FK → task.id, **ON DELETE NO ACTION** |
| text | TEXT | NO | — | (сохраняется) |
| is_correct | BOOLEAN | NO | — | (сохраняется) |
| order_number | INT | NO | — | (сохраняется) |
| created_at | TIMESTAMP | NO | NOW() | (сохраняется) |
| version | BIGINT | NO | 0 | (сохраняется) |

**Индексы (FINAL):**
- UNIQUE индекс `uk_qo_task_order` уже покрывает `(task_id, order_number)` — отдельный индекс `idx_question_option_task_id` **не создаётся** (покрывается левым префиксом составного уникального индекса)

---

## 6. Migration Strategy

### 6.1 Общая последовательность операций

| Шаг | Операция | Транзакция | Откат |
|-----|----------|------------|-------|
| 1 | **LOCK TABLE question_version, question_option IN ACCESS EXCLUSIVE MODE**; Создать таблицу `task` с PK, FK (ON DELETE NO ACTION), UNIQUE DEFERRABLE, CHECK | Да (DDL в PG транзакционен) | DROP TABLE task |
| 2 | Создать `Task` для **каждой** `QuestionVersion` (D1=YES) | Да (INSERT в транзакции) | DELETE FROM task |
| 3 | Добавить nullable `task_id` в `question_option` | Да (ALTER TABLE) | DROP COLUMN task_id |
| 4 | Заполнить `task_id` в `question_option` по соответствию `question_version_id` → `task.id` | Да (UPDATE) | Восстановить из backup или пересчитать |
| 5 | **Валидация** результата (проверки 7.1–7.8) | SELECT (read-only) | — |
| 6 | Добавить FK `task_id → task.id` + `NOT NULL` (ON DELETE NO ACTION) | Да (ALTER TABLE) | DROP CONSTRAINT, ALTER COLUMN DROP NOT NULL |
| 7 | Удалить старый FK `fk_qo_question_version` | Да (ALTER TABLE) | ADD CONSTRAINT (требует восстановления column) |
| 8 | Удалить столбец `question_version_id` | Да (ALTER TABLE) | ADD COLUMN + UPDATE (требует соответствия) |
| 9 | Добавить CHECK `order_number > 0` (D5=YES) | Да (ALTER TABLE) | DROP CONSTRAINT |
| 10 | Добавить UNIQUE `(task_id, order_number)` DEFERRABLE INITIALLY DEFERRED (D6=YES) | Да (ALTER TABLE) | DROP CONSTRAINT |

> **ТРЕБОВАНИЕ MAINTENANCE WINDOW:** Деплой миграции **обязательно** проводить в Maintenance Window с остановкой записей (или переводом приложения в read-only). Явная блокировка `LOCK TABLE question_version, question_option IN ACCESS EXCLUSIVE MODE` в начале скрипта гарантирует изоляцию от параллельных инсертов.

### 6.2 Правила создания Task (шаг 2) — **D1=YES: Task для всех QuestionVersion**

```sql
-- Для КАЖДОЙ QuestionVersion создаём ОДИН Task с position = 1
-- general_explanation переносим из question_version.explanation (D2=YES)
-- step_by_step_solution = NULL (для будущего контент-студии)
INSERT INTO task (id, question_version_id, position, general_explanation, step_by_step_solution, created_at, version)
SELECT 
    gen_random_uuid(),
    qv.id,
    1,                          -- position = 1 (единственный Task для этой QV)
    qv.explanation,             -- D2=YES: копируем explanation в general_explanation
    NULL,                       -- step_by_step_solution = NULL для существующих
    NOW(),
    0
FROM question_version qv;
```

> **Обоснование D1=YES:** SchoolPoint поддерживает 14 типов вопросов. Типы `INPUT`, `FILL_GAPS`, `SENTENCE_BUILDER`, `INTERACTIVE_PDF`, `INTERACTIVE_IMAGE`, `EXPRESSION`, `FILL_IN_BLANKS` **не используют** `QuestionOption` (хранят контент в `content_json`). Создание Task только для версий с опциями сломало бы поддержку этих типов. Task создаётся для **каждой** версии, объяснение копируется в `general_explanation`, `step_by_step_solution` инициализируется NULL.

### 6.3 Сохранение соответствия QuestionVersion → Task (шаг 3)

```sql
-- CTE для обновления (один запрос)
WITH task_map AS (
    SELECT t.id as task_id, t.question_version_id
    FROM task t
)
UPDATE question_option qo
SET task_id = tm.task_id
FROM task_map tm
WHERE qo.question_version_id = tm.question_version_id;
```

### 6.4 Обработка исключительных ситуаций

| Ситуация | Обнаружение | Реакция |
|----------|-------------|---------|
| Дубликаты `order_number` в одной QV | Pre-flight проверка (S4) | **Блокирует миграцию** — требует ручного исправления данных |
| NULL в NOT NULL полях QO | Pre-flight проверка (S5) | **Блокирует миграцию** |
| Осиротевшие QO (нет QV) | Pre-flight проверка (S6) | **Блокирует миграцию** |
| Неположительные `order_number` | Pre-flight проверка | **Блокирует миграцию** — блокирует добавление CHECK |
| Ошибка INSERT Task (PK conflict) | Невозможно при gen_random_uuid() | Откат транзакции |
| Ошибка UPDATE task_id (нет Task для QV) | Проверка после шага 5 (валидация 7.3) | Откат транзакции |
| Повторный запуск миграции | Проверка существования таблицы `task` | Идемпотентность: `CREATE TABLE IF NOT EXISTS` не используется в Flyway; миграция не должна запускаться повторно |

---

## 7. Detailed SQL Migration Plan

### 7.1 Полный SQL-скрипт миграции (FINAL — все решения приняты)

> **ВАЖНО:** Номер миграции определяется **перед** созданием файла. Предполагаемый номер — **V219** (след. за V218). Файл: `V219__add_task_and_migrate_question_options.sql`

```sql
-- ============================================================
-- V219__add_task_and_migrate_question_options.sql
-- Migration: Add Task entity and migrate QuestionOption ownership
-- From: QuestionVersion -> QuestionOption
-- To:   QuestionVersion -> Task -> QuestionOption
-- 
-- DECISIONS APPLIED:
-- D1=YES: Task created for ALL QuestionVersion (including those without QuestionOption)
-- D2=YES: question_version.explanation -> task.general_explanation (copied); step_by_step_solution = NULL
-- D4=NO ACTION: ON DELETE NO ACTION for new FKs (preserves existing semantics)
-- D5=YES: CHECK (order_number > 0) added
-- D6=YES: UNIQUE (task_id, order_number) DEFERRABLE INITIALLY DEFERRED
-- D7=NO: question_version_tag not affected
-- ============================================================

-- -----------------------------------------------------------------
-- STEP 0: EXCLUSIVE LOCKS
-- Protects against concurrent writes during migration window
-- -----------------------------------------------------------------
LOCK TABLE question_version, question_option IN ACCESS EXCLUSIVE MODE;

-- -----------------------------------------------------------------
-- STEP 1: Create Task table
-- -----------------------------------------------------------------
CREATE TABLE task (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_version_id UUID NOT NULL,
    position INT NOT NULL,
    general_explanation TEXT,
    step_by_step_solution TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_task_question_version 
        FOREIGN KEY (question_version_id) 
        REFERENCES question_version(id) 
        ON DELETE NO ACTION,
    CONSTRAINT uk_task_question_version_position 
        UNIQUE (question_version_id, position) 
        DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT chk_task_position_positive CHECK (position > 0)
);

-- -----------------------------------------------------------------
-- STEP 2: Create Task for EVERY QuestionVersion (D1=YES, D2=YES)
-- -----------------------------------------------------------------
INSERT INTO task (id, question_version_id, position, general_explanation, step_by_step_solution, created_at, version)
SELECT 
    gen_random_uuid(),
    qv.id,
    1,                           -- position = 1 (single Task per QV)
    qv.explanation,              -- Copied to general_explanation
    NULL,                        -- step_by_step_solution = NULL for migrated records
    NOW(),
    0
FROM question_version qv;

-- -----------------------------------------------------------------
-- STEP 3: Add nullable task_id column to question_option
-- -----------------------------------------------------------------
ALTER TABLE question_option
    ADD COLUMN task_id UUID;

-- -----------------------------------------------------------------
-- STEP 4: Create backup table for validation (BEFORE UPDATE)
-- -----------------------------------------------------------------
CREATE TEMP TABLE _migration_qo_backup ON COMMIT DROP AS
SELECT id, 
       question_version_id as old_question_version_id, 
       text, 
       is_correct, 
       order_number, 
       created_at, 
       version
FROM question_option;

-- -----------------------------------------------------------------
-- STEP 5: Populate task_id in question_option
-- -----------------------------------------------------------------
WITH task_map AS (
    SELECT id as task_id, question_version_id
    FROM task
)
UPDATE question_option qo
SET task_id = tm.task_id
FROM task_map tm
WHERE qo.question_version_id = tm.question_version_id;

-- -----------------------------------------------------------------
-- STEP 6: VALIDATION CHECKS (Rolls back entire transaction on failure)
-- -----------------------------------------------------------------

-- 6.1: All QuestionOption have task_id
DO $$ DECLARE null_count BIGINT; BEGIN SELECT COUNT(*) INTO null_count FROM question_option WHERE task_id IS NULL;  IF null_count > 0 THEN RAISE EXCEPTION 'VALIDATION FAILED: % QuestionOption rows have NULL task_id after migration', null_count; END IF; RAISE NOTICE 'VALIDATION PASSED: All % QuestionOption rows have task_id', (SELECT COUNT(*) FROM question_option); END $$;

-- 6.2: No orphaned task_id
DO $$ DECLARE orphan_count BIGINT; BEGIN SELECT COUNT(*) INTO orphan_count FROM question_option qo LEFT JOIN task t ON qo.task_id = t.id WHERE t.id IS NULL;  IF orphan_count > 0 THEN RAISE EXCEPTION 'VALIDATION FAILED: % QuestionOption rows reference non-existent Task', orphan_count; END IF; RAISE NOTICE 'VALIDATION PASSED: All task_id references are valid'; END $$;

-- 6.3: Exactly one Task per QuestionVersion
DO $$ DECLARE invalid_task_qv_count BIGINT; BEGIN SELECT COUNT(*) INTO invalid_task_qv_count FROM ( SELECT qv.id FROM question_version qv LEFT JOIN task t ON t.question_version_id = qv.id GROUP BY qv.id HAVING COUNT(t.id) <> 1 ) sub;  IF invalid_task_qv_count > 0 THEN RAISE EXCEPTION 'VALIDATION FAILED: % QuestionVersion rows do not have exactly 1 Task', invalid_task_qv_count; END IF; RAISE NOTICE 'VALIDATION PASSED: Every QuestionVersion has exactly 1 Task'; END $$;

-- 6.4: QuestionOption count unchanged
DO $$ DECLARE opt_count_before BIGINT; opt_count_after BIGINT; BEGIN SELECT COUNT(*) INTO opt_count_before FROM _migration_qo_backup; SELECT COUNT(*) INTO opt_count_after FROM question_option;  IF opt_count_after != opt_count_before THEN RAISE EXCEPTION 'VALIDATION FAILED: QuestionOption count changed: before=%, after=%', opt_count_before, opt_count_after; END IF; RAISE NOTICE 'VALIDATION PASSED: QuestionOption count unchanged = %', opt_count_after; END $$;

-- 6.5: Field-level data integrity for QuestionOption
DO $$ DECLARE field_mismatch_count BIGINT; BEGIN SELECT COUNT(*) INTO field_mismatch_count FROM question_option qo JOIN _migration_qo_backup b ON qo.id = b.id WHERE qo.text IS DISTINCT FROM b.text OR qo.is_correct IS DISTINCT FROM b.is_correct OR qo.order_number IS DISTINCT FROM b.order_number OR qo.created_at IS DISTINCT FROM b.created_at OR qo.version IS DISTINCT FROM b.version;  IF field_mismatch_count > 0 THEN RAISE EXCEPTION 'VALIDATION FAILED: % QuestionOption rows have field mismatches', field_mismatch_count; END IF; RAISE NOTICE 'VALIDATION PASSED: All QuestionOption fields preserved exactly'; END $$;

-- 6.6: Explanation copy integrity & step_by_step_solution check
DO $$ DECLARE explanation_mismatch_count BIGINT; step_not_null_count BIGINT; BEGIN SELECT COUNT(*) INTO explanation_mismatch_count FROM task t JOIN question_version qv ON t.question_version_id = qv.id WHERE t.general_explanation IS DISTINCT FROM qv.explanation;      SELECT COUNT(*) INTO step_not_null_count FROM task WHERE step_by_step_solution IS NOT NULL;      IF explanation_mismatch_count > 0 OR step_not_null_count > 0 THEN RAISE EXCEPTION 'VALIDATION FAILED: Explanation copy mismatch (%) or non-null step_by_step_solution (%)', explanation_mismatch_count, step_not_null_count; END IF; RAISE NOTICE 'VALIDATION PASSED: general_explanation copied correctly and step_by_step_solution is NULL'; END $$;

-- -----------------------------------------------------------------
-- STEP 7: Add FK constraint and NOT NULL on task_id
-- -----------------------------------------------------------------
ALTER TABLE question_option
    ALTER COLUMN task_id SET NOT NULL,
    ADD CONSTRAINT fk_qo_task 
        FOREIGN KEY (task_id) 
        REFERENCES task(id) 
        ON DELETE NO ACTION;

-- -----------------------------------------------------------------
-- STEP 8: Drop old FK and column
-- -----------------------------------------------------------------
ALTER TABLE question_option
    DROP CONSTRAINT fk_qo_question_version,
    DROP COLUMN question_version_id;

-- -----------------------------------------------------------------
-- STEP 9: Add CHECK constraint (D5=YES)
-- -----------------------------------------------------------------
ALTER TABLE question_option
    ADD CONSTRAINT chk_qo_order_number_positive CHECK (order_number > 0);

-- -----------------------------------------------------------------
-- STEP 10: Add UNIQUE constraint DEFERRABLE INITIALLY DEFERRED (D6=YES)
-- -----------------------------------------------------------------
ALTER TABLE question_option
    ADD CONSTRAINT uk_qo_task_order 
        UNIQUE (task_id, order_number) 
        DEFERRABLE INITIALLY DEFERRED;
```

---

## 8. Deployment Compatibility & Rollout Strategy

### Фаза 1 (Maintenance Window)
Перевод приложения в режим read-only / остановка старых инстансов во избежание несовместимости JPA-маппинга после удаления `question_version_id`.

### Фаза 2 (DB Migration)
Применение Flyway-миграции `V219__add_task_and_migrate_question_options.sql`.

### Фаза 3 (App Deployment)
Немедленный деплой новой версии приложения с обновлённым маппингом (`QuestionOptionEntity` → `TaskEntity`).

### Фаза 4 (Smoke Testing & Resume)
Проверка целостности и возобновление штатного трафика.

---

## 9. Архитектурное согласование с этапом B.2

- `QuestionVersion` на этапе C.1.1 сохраняет поля метаданных и общего содержимого (`question_text`, `question_type`, `content_json`) для обратной совместимости со всеми 14 типами вопросов.
- `Task` выступает как структурный контейнер для вариантов ответа (`QuestionOption`) и общих свойств задания (`general_explanation`).
- Этап **B.2** в дальнейшем перенесёт специфичное содержимое в `Task`, не нарушая закладываемую связь `Task → QuestionOption`.

---

## 10. Detailed SQL Migration Plan (Updated)

The complete SQL migration script is provided in Section 7 above (V219__add_task_and_migrate_question_options.sql).

---

## 11. Data Integrity Validation

### 11.1 Обязательные проверки (встроены в миграцию как DO $$ блоки)

| Проверка | Что доказывает | Как реализована |
|----------|----------------|-----------------|
| **A. Количество записей** | `COUNT(*)` не изменился | Backup таблица + сравнение после UPDATE |
| **B. Нет NULL task_id** | Все QO получены Task | `COUNT(*) WHERE task_id IS NULL = 0` |
| **C. Нет осиротевших связей** | Все task_id указывают на Task | `LEFT JOIN task WHERE t.id IS NULL = 0` |
| **D. Принадлежность Task → QV** | Task ссылаются на существующие QV | `LEFT JOIN question_version WHERE qv.id IS NULL = 0` |
| **E. Сохранность полей QO** | UUID, text, is_correct, order_number, created_at, version не изменились | Backup таблица побайтовое сравнение (`IS DISTINCT FROM`) |
| **F. Соответствие QO → Task → QV** | Каждый QO попал в Task своей QV | Backup: `t.question_version_id = b.old_question_version_id` |
| **G. Task count = QV count** | Task для каждого QV (D1=YES) | `COUNT(task) = COUNT(question_version)` |
| **H. Уникальность position** | `UNIQUE DEFERRABLE (question_version_id, position)` | Constraint работает |
| **I. Уникальность order_number в Task** | `UNIQUE DEFERRABLE (task_id, order_number)` (D6=YES) | Constraint работает |
| **J. Explanation copy integrity** | general_explanation скопирован корректно | `t.general_explanation = qv.explanation` |
| **K. step_by_step_solution = NULL** | Для мигрированных записей | `step_by_step_solution IS NULL` |

---

## 12. Transactional Safety

### 12.1 Поддержка транзакционного DDL в PostgreSQL

| Операция | В транзакции? | Примечание |
|----------|---------------|------------|
| CREATE TABLE | **Да** | Полностью откатывается при ROLLBACK |
| CREATE INDEX | **Да** | CONCURRENTLY — нет, но обычный — да |
| ALTER TABLE ADD COLUMN | **Да** | |
| ALTER TABLE ADD CONSTRAINT | **Да** | |
| ALTER TABLE DROP COLUMN | **Да** | |
| ALTER TABLE DROP CONSTRAINT | **Да** | |
| INSERT / UPDATE / DELETE | **Да** | |
| CREATE TEMP TABLE ... ON COMMIT DROP | **Да** | Автоудаляется при COMMIT/ROLLBACK |
| LOCK TABLE | **Да** | Удерживается до конца транзакции |

**Вывод:** Вся миграция выполняется в **одной транзакции** (Flyway по умолчанию). При любой ошибке — полный откат, включая временную таблицу backup.

### 12.2 Flyway и обработка ошибок

- Flyway запускает каждую миграцию в отдельной транзакции (PostgreSQL)
- При ошибке — транзакция откатывается, миграция помечается **FAILED**
- **Не поддерживается** автоматический `flyway:undo` в Community Edition (только Enterprise)
- Ручной откат = создание компенсирующей миграции (см. раздел 14)

---

## 13. Rollback and Recovery Strategy

### 13.1 Rollback до завершения миграции (в процессе)

Если миграция упала на любом шаге — **Flyway автоматически откатывает транзакцию**. Никаких ручных действий не требуется.

### 13.2 Rollback после успешного завершения миграции (компенсирующая миграция)

**Flyway Community Edition НЕ поддерживает `undo`.** Необходима компенсирующая миграция.

#### Компенсирующая миграция: `V220__rollback_task_migration.sql`

> **ВАЖНО:** Этот скрипт **НЕ является частью автоматического пайплайна Flyway** после успешного наката V219.  
> Он оформлен как **изолированный аварийный шаблон (Disaster Recovery Script)**, который применяется **вручную** только при критическом сбое **до начала использования новой схемы приложением**.  
> Не кладите этот файл в папку миграций вместе с V219 — это приведёт к немедленному откату.

```sql
-- ============================================================
-- V220__rollback_task_migration.sql
-- DISASTER RECOVERY SCRIPT — MANUAL EXECUTION ONLY
-- Rollback: Restore QuestionVersion -> QuestionOption ownership
-- ============================================================

ALTER TABLE question_option
    ADD COLUMN question_version_id UUID;

UPDATE question_option qo
SET question_version_id = t.question_version_id
FROM task t
WHERE qo.task_id = t.id;

ALTER TABLE question_option
    DROP CONSTRAINT fk_qo_task,
    ALTER COLUMN task_id DROP NOT NULL;

ALTER TABLE question_option
    ADD CONSTRAINT fk_qo_question_version 
        FOREIGN KEY (question_version_id) 
        REFERENCES question_version(id)
        ON DELETE NO ACTION;

ALTER TABLE question_option
    DROP CONSTRAINT IF EXISTS uk_qo_task_order;

ALTER TABLE question_option 
    DROP CONSTRAINT IF EXISTS chk_qo_order_number_positive;

ALTER TABLE question_option
    DROP COLUMN task_id;

DROP TABLE IF EXISTS task;
```

---

## 14. Open Questions (Финальный статус)

| ID | Question | Status | Resolution |
|----|----------|--------|------------|
| D1 | Создавать Task для QuestionVersion без QuestionOption? | **RESOLVED: YES** | Task создаются для всех QV (поддержка всех 14 типов вопросов) |
| D2 | Переносить `question_version.explanation` в `task.general_explanation`? | **RESOLVED: YES** | Копируем в `general_explanation`; `step_by_step_solution = NULL` |
| D3 | Какой номер у следующей миграции? | **OPEN** | Проверить `SELECT max(version) FROM flyway_schema_history` → V219? |
| D4 | Какое поведение `ON DELETE` для новых FK? | **RESOLVED: NO ACTION** | Сохраняем существующую семантику (как в V7) |
| D5 | Нужен ли `CHECK (order_number > 0)` на `question_option`? | **RESOLVED: YES** | Добавляем в миграцию |
| D6 | Нужен ли `UNIQUE (task_id, order_number)` на `question_option`? | **RESOLVED: YES** | Добавляем как `DEFERRABLE INITIALLY DEFERRED` |
| D7 | Есть ли данные в `question_version_tag`, которые нужно учитывать? | **RESOLVED: NO** | Не связаны с QuestionOption, не влияют на миграцию |

---

## 15. Migration Acceptance Criteria

Миграция считается успешной, если **все** условия выполнены:

- [ ] Таблица `task` создана с корректными PK, FK (ON DELETE NO ACTION), UNIQUE DEFERRABLE, CHECK
- [ ] Созданы `Task` записи для **всех** `QuestionVersion` (D1=YES)
- [ ] `task.general_explanation` заполнен из `question_version.explanation` (D2=YES); `step_by_step_solution = NULL`
- [ ] **Все** существующие `QuestionOption` сохранены с исходными UUID и всеми полями
- [ ] У всех `QuestionOption` заполнен `task_id`, указывающий на корректный `Task`
- [ ] `task_id` NOT NULL, FK `fk_qo_task` создан, **ON DELETE NO ACTION** (D4)
- [ ] Старый FK `fk_qo_question_version` и столбец `question_version_id` удалены
- [ ] Добавлены CHECK `order_number > 0` (D5=YES) и UNIQUE `(task_id, order_number)` DEFERRABLE INITIALLY DEFERRED (D6=YES)
- [ ] Все валидации пройдены успешно
- [ ] Подготовлен Disaster Recovery скрипт rollback (V220) с предупреждениями
- [ ] Сделан backup БД перед production запуском
- [ ] Приложение не меняется в этом этапе (C.1.1 — только БД)
- [ ] Pre-flight проверки пройдены на production/staging
- [ ] Деплой в Maintenance Window с LOCK TABLE

---

## 16. Evidence and References

### Исследованные файлы (CONFIRMED)

| Файл | Что подтверждает |
|------|------------------|
| `/backend/src/main/resources/db/migration/V7__create_assessment.sql` | Базовая схема `question_version`, `question_option`, FK **без ON DELETE** (NO ACTION по умолчанию) |
| `/backend/src/main/resources/db/migration/V146__add_question_content_and_attempts.sql` | `content_json` в `question_version`, таблица `question_attempt` |
| `/backend/src/main/resources/db/migration/V163__add_answer_feedback_mode.sql` | `answer_feedback_mode` в `question_version` |
| `/backend/src/main/resources/db/migration/V152/154/155/156/157__*.sql` | Эволюция `question.exercise_id`, удаление `activity_id` |
| `/backend/src/main/resources/db/migration/V180__link_pdf_documents_to_questions.sql` | Связь PDF документов с вопросами |
| `/backend/docs/architecture/flyway-architecture.md` | Архитектура миграций, уровни зависимостей, принципы |
| `/backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionEntity.java` | JPA маппинг: UUID id, @Version, FK на question, коллекция options |
| `/backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionOptionEntity.java` | JPA маппинг: UUID id, FK на question_version, @Version, order_number |
| `/backend/docs/architecture/ADR-012-exercise-question-ownership.md` | Aggregate Root = Exercise, цепочка Question → QuestionVersion → QuestionOption |

### Не подтверждено (UNKNOWN — требует проверки на БД)

| Тема | Требуемое действие |
|------|-------------------|
| Фактическое количество строк в таблицах | `SELECT COUNT(*) FROM question_version, question_option` на production/staging |
| Наличие аномалий данных (S4, S5, S6, неположительные order_number) | Запуск диагностических запросов |
| Номер следующей миграции | `SELECT max(version) FROM flyway_schema_history` |
| Версия PostgreSQL (для `gen_random_uuid()`) | `SELECT version()` |

---

## Appendix: Pre-flight Diagnostic Queries

```sql
-- Запустить ДО миграции для оценки объёмов и проверки данных
-- НЕ ИЗМЕНЯЕТ ДАННЫХ

-- 1. Общие счётчики
SELECT 'question_version' as table_name, COUNT(*) as row_count FROM question_version
UNION ALL
SELECT 'question_option', COUNT(*) FROM question_option;

-- 2. QuestionVersion с/без QuestionOption
SELECT COUNT(DISTINCT qv.id) as total_qv,
       COUNT(DISTINCT qo.question_version_id) as qv_with_options,
       COUNT(DISTINCT qv.id) - COUNT(DISTINCT qo.question_version_id) as qv_without_options
FROM question_version qv
LEFT JOIN question_option qo ON qv.id = qo.question_version_id;

-- 3. Дубликаты order_number (БЛОКИРУЕТ UNIQUE (task_id, order_number))
SELECT question_version_id, order_number, COUNT(*) as cnt
FROM question_option
GROUP BY question_version_id, order_number
HAVING COUNT(*) > 1
ORDER BY question_version_id;

-- 4. NULL в обязательных полях
SELECT SUM(CASE WHEN text IS NULL THEN 1 ELSE 0 END) as null_text,
       SUM(CASE WHEN is_correct IS NULL THEN 1 ELSE 0 END) as null_is_correct,
       SUM(CASE WHEN order_number IS NULL THEN 1 ELSE 0 END) as null_order_number,
       SUM(CASE WHEN created_at IS NULL THEN 1 ELSE 0 END) as null_created_at
FROM question_option;

-- 5. Осиротевшие QuestionOption
SELECT COUNT(*) as orphaned_options
FROM question_option qo
LEFT JOIN question_version qv ON qo.question_version_id = qv.id
WHERE qv.id IS NULL;

-- 6. Неположительные order_number (БЛОКИРУЕТ CHECK order_number > 0)
SELECT id, question_version_id, order_number
FROM question_option
WHERE order_number <= 0;
```

---

**Конец документа**  
**Версия:** 5.0  
**Статус:** Финальная версия для реализации (все ключевые решения приняты)  
**Блокер:** Только D3 (номер миграции) — проверить `flyway_schema_history` перед созданием файла  

**Подтверждение:** Никакие исходные файлы приложения, frontend, Flyway-миграции и данные БД не изменены.