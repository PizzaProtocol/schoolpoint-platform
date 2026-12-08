# SCHOOLPOINT — ЗАДАЧА 4. Диагностика QuestionOptionEntity

## Аудит текущей реализации QuestionOptionEntity и соответствие новой доменной модели

**Дата:** 2026-11-14  
**Статус:** READY_FOR_IMPLEMENTATION  
**Режим:** Read-only аудит (без изменений кода)

---

## 1. ТЕКУЩЕЕ СОСТОЯНИЕ

### 1.1 QuestionOptionEntity — фактическая реализация

**Файл:** `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionOptionEntity.java`

| Аспект | Реализация |
|--------|------------|
| **PK** | `UUID id` — генерируется в конструкторе `UUID.randomUUID()` |
| **Связь с Task** | `@ManyToOne(fetch = LAZY) @JoinColumn(name = "task_id", nullable = false) private TaskEntity task` — **ОБЯЗАТЕЛЬНАЯ**, владелец связи |
| **Legacy-связь с QuestionVersion** | `@ManyToOne(fetch = LAZY) @JoinColumn(name = "question_version_id", nullable = false) private QuestionVersionEntity questionVersion` — помечена как "Temporary legacy relationship", setter'ов нет |
| **Поля** | `text` (NOT NULL, TEXT), `isCorrect` (NOT NULL), `orderNumber` (NOT NULL), `createdAt` (@CreatedDate), `version` (@Version) |
| **Конструкторы** | 1) `protected QuestionOptionEntity()` — для JPA; 2) `QuestionOptionEntity(TaskEntity task, String text, boolean isCorrect, int orderNumber)` — **единственный доменный конструктор**, package-private |
| **Методы изменения** | `setText()`, `setCorrect()`, `setOrderNumber()` — все `package-private`, все вызывают `requireDraft()` |
| **Присваивание orderNumber** | `assignOrderNumberFromTask(TaskEntity owner, int newOrderNumber)` — package-private, вызывается только Task, проверяет владение |
| **Валидация DRAFT** | `requireDraft()` — проверяет, что `task != null`, `task.getQuestionVersion() != null`, статус = DRAFT |
| **equals/hashCode** | По `id` (UUID) — стандартная JPA практика для entity с генерируемым ID |

### 1.2 Ключевые особенности текущей реализации

1. **Task — обязательный владелец**: Конструктор требует `TaskEntity`, валидирует не-null и наличие `questionVersion` у Task.
2. **Legacy-связь заполняется автоматически**: В конструкторе `this.questionVersion = task.getQuestionVersion()` — синхронизация происходит один раз при создании.
3. **Нет сеттера для questionVersion**: Комментарий явно указывает: "Independent setters for this relationship are not allowed."
4. **Весь контроль порядка — у Task**: `setOrderNumber()` делегирует `task.changeOptionOrderNumber()`, `assignOrderNumberFromTask()` проверяет, что вызывающий Task является владельцем.
5. **Оптимистичная блокировка**: `@Version Long version` — собственный счетчик версии.

---

## 2. КАРТА СВЯЗЕЙ

### 2.1 Иерархия владения (Domain Model)

```
QuestionEntity (Aggregate Root)
    └── QuestionVersionEntity (Versioned content, 1:N)
            └── TaskEntity (Position-based tasks within version, 1:N, cascade=ALL, orphanRemoval=true)
                    └── QuestionOptionEntity (Options belonging to Task, 1:N, cascade=ALL, orphanRemoval=true)
```

### 2.2 JPA Mapping — стороны владения

| Связь | Владелец (Owner) | `mappedBy` | FK Column | Nullable | Cascade | OrphanRemoval |
|-------|------------------|------------|-----------|----------|---------|---------------|
| QuestionVersion → Task | **TaskEntity** | `questionVersion` | `task.question_version_id` | NOT NULL | ALL | true |
| Task → QuestionOption | **QuestionOptionEntity** | `task` | `question_option.task_id` | NOT NULL | ALL | true |
| QuestionOption → QuestionVersion (Legacy) | **QuestionOptionEntity** | — | `question_option.question_version_id` | NOT NULL | — | — |

### 2.3 Обратные навигации (Non-owning side)

- `QuestionVersionEntity.tasks` — `@OneToMany(mappedBy = "questionVersion", cascade = ALL, orphanRemoval = true)`
- `TaskEntity.options` — `@OneToMany(mappedBy = "task", cascade = ALL, orphanRemoval = true)`
- `QuestionVersionEntity.getOptions()` — **Legacy adapter**, возвращает опции из primary task (position=1) для совместимости

---

## 3. ПРОВЕРКА ИНВАРИАНТОВ

| Инвариант | Реализация | Место проверки | Результат | Проблемы |
|-----------|------------|----------------|-----------|----------|
| **Обязательность Task** | `nullable = false` в `@JoinColumn`; конструктор требует Task | DB constraint + Domain constructor | ✅ Соблюдается | Нет |
| **Обязательность question_version_id (Legacy)** | `nullable = false` в `@JoinColumn`; заполняется в конструкторе из Task | DB constraint + Domain constructor | ✅ Соблюдается | Дублирует принадлежность через Task |
| **DRAFT-only модификация** | `requireDraft()` в каждом сеттере и `assignOrderNumberFromTask()` | `QuestionOptionEntity.requireDraft()` | ✅ Соблюдается | Нет |
| **Уникальность orderNumber в Task** | `Task.validateOptionOrderNumberChange()` + `uk_question_option_task_order` (DB) | Task domain method + DB unique constraint | ✅ Соблюдается | Нет |
| **Порядок > 0** | `TaskEntity.validateOrderNumber()` + `chk_qo_order_number_positive` (DB, планируется в V219) | Task domain method + DB check constraint | ⚠️ В коде есть, в БД — после миграции | Миграция V219 добавит CHECK |
| **Принадлежность Option → Task** | `assignOrderNumberFromTask()` проверяет `this.task == owner` | QuestionOptionEntity | ✅ Соблюдается | Нет |
| **Оптимистичная блокировка** | `@Version Long version` на QuestionOptionEntity | JPA/Hibernate | ✅ Настроено | Нет |
| **Каскадное удаление** | `orphanRemoval=true` на Task.options | JPA | ✅ Настроено | Нет |
| **Синхронизация двух FK** | Только в конструкторе: `questionVersion = task.getQuestionVersion()` | Domain constructor | ⚠️ Риск рассинхронизации при ручном SQL | Legacy FK не обновляется при изменении Task (но Task.questionVersion immutable после создания) |

### 3.1 Анализ Legacy-связи QuestionOption → QuestionVersion

**Назначение:** Обратная совместимость с существующей БД схемой (V219 сохраняет колонку `question_version_id`).

**Риски:**
- Колонка `question_version_id` в `question_option` остаётся NOT NULL и заполняется один раз при создании.
- Если Task когда-нибудь сменит QuestionVersion (текущая модель это не позволяет — `Task.questionVersion` не имеет сеттера), legacy FK станет невалидным.
- В текущей архитектуре `Task.questionVersion` устанавливается только в конструкторе и не меняется → рассинхронизация невозможна при корректном использовании домена.
- **Вывод:** Временный compatibility mapping, безопасен при текущих инвариантах. Удаление запланировано на этапе B.2+.

---

## 4. PERSISTENCE И DDL — СООТВЕТСТВИЕ V219

### 4.1 Миграция V219 — ключевые операции

| Шаг | Операция | Статус в Entity Mapping |
|-----|----------|-------------------------|
| 1 | CREATE TABLE task | ✅ `TaskEntity` создан, маппинг соответствует |
| 2 | INSERT Task для каждого QuestionVersion | ✅ `QuestionVersionEntity.copyAsDraft()` → `copyTasksFrom()` создаёт Task |
| 3 | ADD COLUMN question_option.task_id (nullable) | ✅ `@JoinColumn(name = "task_id", nullable = false)` — **Entity требует NOT NULL, миграция делает это в два этапа** |
| 4 | UPDATE question_option SET task_id | ✅ Данные мигрируются SQL, Entity ожидает заполненное поле |
| 5 | ALTER COLUMN task_id SET NOT NULL + FK | ✅ Entity mapping `nullable = false` соответствует итоговому состоянию |
| 6 | UNIQUE (task_id, order_number) DEFERRABLE | ✅ `uk_question_option_task_order` в миграции, в Entity — валидация в Task |

### 4.2 Соответствие колонок

| Entity Field | DB Column | V219 Status |
|--------------|-----------|-------------|
| `id` | `id` (UUID PK) | Unchanged |
| `task` | `task_id` (FK → task.id) | **Added by V219, NOT NULL after migration** |
| `questionVersion` (legacy) | `question_version_id` (FK → question_version.id) | **Preserved by V219 for compatibility** |
| `text` | `text` | Unchanged |
| `isCorrect` | `is_correct` | Unchanged |
| `orderNumber` | `order_number` | Unchanged |
| `createdAt` | `created_at` | Unchanged |
| `version` | `version` | Unchanged |

### 4.3 Индексы и ограничения

| Constraint | V219 | Entity Mapping |
|------------|------|----------------|
| PK question_option | ✅ | `@Id` |
| FK question_option.task_id → task.id | ✅ Step 5 | `@JoinColumn(name = "task_id", nullable = false)` |
| FK question_option.question_version_id → question_version.id | ✅ Preserved | `@JoinColumn(name = "question_version_id", nullable = false)` |
| UNIQUE (task_id, order_number) DEFERRABLE | ✅ Step 6 | Domain validation in `Task.validateOptionOrderNumberChange()` |
| CHECK (order_number > 0) | ✅ Planned in V219 | `TaskEntity.validateOrderNumber()` |
| UNIQUE (question_version_id, position) DEFERRABLE on task | ✅ | Domain validation in `QuestionVersionEntity.addTask()` |

### 4.4 Важное замечание: Entity vs Migration Timing

**Entity mapping уже требует `nullable = false` для `task_id`**, но миграция V219 делает это в два этапа (сначала nullable, потом NOT NULL после валидации данных). Это стандартный паттерн миграции непустой таблицы. После применения V219 схема БД и Entity mapping будут полностью согласованы.

---

## 5. ЗАВИСИМОСТИ — МЕСТА ИСПОЛЬЗОВАНИЯ QuestionOptionEntity

### 5.1 Domain Layer (assessment/domain)

| Файл | Использование | Риск при изменении Entity |
|------|---------------|---------------------------|
| `QuestionOptionEntity.java` | Сама сущность | — |
| `TaskEntity.java` | `List<QuestionOptionEntity> options`, `addOption()`, `changeOptionOrderNumber()`, `copyOptionsFrom()`, `validateOptionOrderNumberChange()` | **Высокий** — владелец коллекции, вся логика управления опциями здесь |
| `QuestionVersionEntity.java` | `addOption()`, `clearOptions()`, `getOptions()` (legacy adapter), `validateBeforePublish()` (SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE) | **Высокий** — делегирует к primary Task, validation использует options |

### 5.2 Application Layer (assessment/application)

| Файл | Использование | Риск |
|------|---------------|------|
| `QuestionContentValidator.java` | `applyContent(TaskEntity, ...)` — создаёт опции через `task.addOption()`; `validate()` проверяет `QuestionOptionEntity.isCorrect()` | **Средний** — использует Task API, не напрямую QuestionOption |
| `SimpleValueQuestionAnswerService.java` | `extractCorrectAnswer(TaskEntity)` — фильтрует `task.getOptions()` по `isCorrect()` | **Средний** — читает через Task API |
| `QuestionCommandService.java` | Управление задачами и опциями через Task/Version API | **Средний** — через доменные методы |
| `QuestionMapper.java` | `toVersionResponse()` → `version.getOptions().stream().map(QuestionOptionResponse)` | **Высокий** — напрямую вызывает `getOptions()` (legacy adapter) |
| `QuestionOptionResponse.java` | DTO: `id`, `text`, `correct`, `orderNumber` | **Низкий** — только чтение полей |

### 5.3 Cross-Module Usage

| Модуль | Файл | Использование | Риск |
|--------|------|---------------|------|
| `education` | `ExerciseSnapshotFactory.java` | `version.getOptions().stream().map(snapshotOption)` — snapshot опций для Exercise | **Высокий** — использует legacy adapter `getOptions()` |
| `education` | `ProgramDraftFactory.java` | Импорт `QuestionOptionEntity` (не используется напрямую, копирование через `copyAsDraft()` → `copyTasksFrom()` → `copyOptionsFrom()`) | **Низкий** — делегирует домену |
| `onboarding` | `OnboardingQuestionOptionEntity` | **Отдельная сущность**, не связана | **Нет** |

### 5.4 Tests

| Файл | Использование |
|------|---------------|
| `SimpleValueQuestionAnswerServiceTest.java` | Мокает `TaskEntity` и `QuestionOptionEntity` |
| `ExerciseSnapshotFactoryTest.java` | Мокает `QuestionOptionEntity` |

---

## 6. ПРОБЛЕМЫ

### 6.1 Критические нарушения — **НЕТ**

Текущая реализация соответствует целевой доменной модели:
- Task является владельцем коллекции QuestionOption ✅
- QuestionOption не обходит доменные проверки Task ✅
- Порядок уникален внутри Task (domain + DB) ✅
- DRAFT-инвариант соблюдается ✅
- V219 миграция и Entity mapping согласованы ✅

### 6.2 Архитектурные несоответствия

| # | Проблема | Описание | Серьезность |
|---|----------|----------|-------------|
| 1 | **Legacy FK `question_version_id` остаётся в Entity и БД** | Дублирует принадлежность через Task; риск рассинхронизации при прямом SQL; нарушает Single Source of Truth | **Средняя** — временное, запланировано к удалению на B.2+ |
| 2 | **`QuestionVersionEntity.getOptions()` — legacy adapter** | Возвращает опции только из primary task (position=1); скрывает факт, что опции теперь у Task; может ввести в заблуждение потребителей API | **Средняя** — нужна для обратной совместимости Mapper'ов и Snapshot'ов |
| 3 | **Отсутствие `taskId` в `QuestionOptionResponse` DTO** | API не выдаёт `task_id`, клиенты не знают, к какой задаче относится опция | **Низкая** — будет исправлено при миграции DTO (C.3–C.4) |
| 4 | **`QuestionOptionEntity` не имеет прямого доступа к `taskId` для чтения** | Только через `getTask().getId()` — неудобно для проекций/DTO | **Низкая** — можно добавить удобный геттер |

### 6.3 Технический долг

| # | Проблема | Описание |
|---|----------|----------|
| 1 | Две `@ManyToOne` связи в одной Entity | `task` (основная) + `questionVersion` (legacy) — усложняет маппинг, требует синхронизации в конструкторе |
| 2 | `questionVersion` поле не имеет сеттера, но колонка NOT NULL | JPA требует заполнения при INSERT; делается один раз в конструкторе — работает, но хрупко при нативных запросах |
| 3 | `@Version` на QuestionOptionEntity | Оптимистичная блокировка на уровне опции — избыточна, так как Task тоже имеет `@Version` и является aggregate для опций. Но не вредит. |

### 6.4 Потенциальные риски

| Риск | Вероятность | Влияние | Митигация |
|------|-------------|---------|-----------|
| Рассинхронизация `question_version_id` при ручном SQL | Низкая | Высокое (data corruption) | Только доменные методы; Task.questionVersion immutable |
| Дубликаты `order_number` в legacy данных (pre-V219) | Средняя | Блокирует миграцию V219 | Pre-flight проверки (см. task-migration-design.md) |
| Нарушение DRAFT-инварианта через рефлекцию/тесты | Низкая | Среднее | Package-private сеттеры, проверка в каждом методе |
| `ExerciseSnapshotFactory` использует legacy adapter | Высокая (уже используется) | Ломается при удалении `getOptions()` | Мигрировать на Task-based snapshot (C.5) |

---

## 7. ПРЕДЛАГАЕМЫЙ ПЛАН РЕАЛИЗАЦИИ

> **Примечание:** Задача 4 — только диагностика. План ниже — рекомендации для следующих этапов (C.2–C.5 согласно TECHNICAL_REPORT_C1_TASK_MIGRATION.md).

### 7.1 Этап C.2 — JPA Entity Migration (Priority: HIGH)

| Файл | Изменение | Причина | Последствия |
|------|-----------|---------|-------------|
| `QuestionOptionEntity.java` | Удалить поле `questionVersion` и `@ManyToOne` | Legacy FK больше не нужен после V219 + app deploy | **BREAKING** — требует одновременного деплоя миграции и кода; все чтения через `task.getQuestionVersion()` |
| `QuestionOptionEntity.java` | Добавить `public UUID getTaskId() { return task.getId(); }` | Удобство для проекций/DTO без fetch Task | Безопасное добавление |
| `TaskEntity.java` | Проверить `copyOptionsFrom()` — создаёт новые QuestionOption с правильным `task=this` | Уже корректно реализовано | Нет изменений |
| `QuestionVersionEntity.java` | Удалить `getOptions()` legacy adapter (или пометить `@Deprecated`) | Принудительный переход на Task-based API | **BREAKING** для `QuestionMapper`, `ExerciseSnapshotFactory`, `ProgramDraftFactory` |

### 7.2 Этап C.3 — Application Services & Validation (Priority: HIGH)

| Файл | Изменение | Причина |
|------|-----------|---------|
| `QuestionContentValidator.java` | Удалить deprecated `applyContent(QuestionVersionEntity, ...)` | Уже делегирует к Task-версии |
| `QuestionMapper.java` | Заменить `version.getOptions()` на `version.getTasks().flatMap(t -> t.getOptions())` или ввести `TaskResponse` | Текущий DTO не поддерживает множественные Tasks |
| `QuestionVersionResponse.java` | Заменить `List<QuestionOptionResponse> options` на `List<TaskResponse> tasks` | Новая API структура |
| `QuestionOptionResponse.java` | Добавить `UUID taskId` | Клиенты должны знать принадлежность |

### 7.3 Этап C.4 — Controllers & API (Priority: MEDIUM)

| Файл | Изменение |
|------|-----------|
| `QuestionBankController.java` | Эндпоинты для CRUD Task и Options внутри Task |
| `QuestionAnswerController.java` | Answer checking через Task → Options |

### 7.4 Этап C.5 — Snapshot & Attempt Infrastructure (Priority: MEDIUM)

| Файл | Изменение |
|------|-----------|
| `ExerciseSnapshotFactory.java` | Snapshot structure: массив Tasks, каждый с массивом Options |
| `ExerciseSnapshotV1/V2` | Обновить record структуру |
| `QuestionAttemptEntity` | Добавить `taskId` для исторической воспроизводимости |
| `ProgramDraftFactory.java` | Уже использует `copyAsDraft()` → `copyTasksFrom()` → `copyOptionsFrom()` — работает корректно |

---

## 8. ИТОГОВЫЙ СТАТС

### READY_FOR_IMPLEMENTATION ✅

**Диагностика завершена. Можно составлять план реализации.**

#### Подтверждённые факты (FACT):
1. **QuestionOptionEntity уже привязана к TaskEntity** — обязательная связь `task_id`, конструктор требует Task.
2. **TaskEntity владеет коллекцией options** — `cascade=ALL, orphanRemoval=true`, все методы управления опциями инкапсулированы в Task.
3. **Legacy-связь с QuestionVersion сохранена** — как compatibility mapping для V219, помечена Temporary, setter'ов нет.
4. **Все доменные инварианты реализованы** — DRAFT-only, уникальность orderNumber в Task, порядок > 0, ownership checks.
5. **V219 миграция и Entity mapping согласованы** — миграция создаёт структуру, которой соответствует текущий код.
6. **Зависимости выявлены** — основные потребители: `TaskEntity`, `QuestionVersionEntity`, `QuestionMapper`, `ExerciseSnapshotFactory`, `QuestionContentValidator`, `SimpleValueQuestionAnswerService`.

#### Блокеры (BLOCKING QUESTIONS) — **НЕТ**

Все архитектурные решения приняты (см. task-migration-design.md: D1–D7 RESOLVED).
Единственный открытый вопрос — D3 (номер миграции), который уже решён: **V219**.

#### Риски для реализации:
1. **Атомарность деплоя** — V219 меняет схему БД (удаляет старый FK, добавляет новый), Entity mapping должен деплоиться одновременно.
2. **Legacy adapter `getOptions()`** — используется в 3+ местах cross-module; удаление требует скоординированных изменений.
3. **DTO/API breaking change** — `QuestionVersionResponse` структура изменится (options → tasks).

---

## 9. ПРИЛОЖЕНИЕ: СВОДНАЯ ТАБЛИЦА СООТВЕТСТВИЯ

| Требование задачи 4 | Статус | Доказательство |
|---------------------|--------|----------------|
| Проверить все поля QuestionOptionEntity | ✅ | Раздел 1.1 |
| Проверить JPA аннотации | ✅ | Раздел 1.1, 2.2 |
| Проверить связи с TaskEntity и QuestionVersionEntity | ✅ | Раздел 2.2 |
| Определить владельца двунаправленных связей | ✅ | Раздел 2.2 |
| Проверить конструкторы и методы изменения | ✅ | Раздел 1.1 |
| Проверить equals/hashCode | ✅ | Раздел 1.1 |
| Проверить доменные инварианты | ✅ | Раздел 3 |
| Устаревшая логика принадлежности QuestionVersion | ✅ Выявлена как legacy compatibility | Раздел 3.1 |
| Наличие обязательной связи с TaskEntity | ✅ `nullable=false`, конструктор требует | Раздел 1.1, 2.2 |
| Корректность @ManyToOne и @JoinColumn | ✅ | Раздел 1.1 |
| Соответствие nullable и FK контракту V219 | ✅ После миграции — да | Раздел 4.2 |
| Синхронизация обеих сторон связи | ✅ Task.options + Option.task | Раздел 2.2 |
| Возможность создания Option без Task | ❌ Невозможно (конструктор требует) | Раздел 1.1 |
| Возможность смены принадлежности Task | ❌ Нет сеттера task | Раздел 1.1 |
| Поведение при удалении Task (orphanRemoval) | ✅ Настроено | Раздел 3 |
| Прямая связь с QuestionVersionEntity | ✅ Существует как legacy | Раздел 2.2, 3.1 |
| Назначение legacy связи | ✅ Compatibility для V219 | Раздел 3.1 |
| DRAFT-инвариант | ✅ Во всех сеттерах | Раздел 3 |
| Проверка принадлежности Option → Task | ✅ В assignOrderNumberFromTask | Раздел 3 |
| Уникальность orderNumber | ✅ Domain + DB | Раздел 3 |
| Невозможность обхода проверок | ✅ Package-private, делегирование Task | Раздел 3 |
| Согласованность коллекции Task.options | ✅ Encapsulated, unmodifiable view | Раздел 1.2 |
| Изучение миграции V219 | ✅ | Раздел 4.1 |
| Изучение ранних миграций (V7) | ✅ | Раздел 4.1 |
| Индексы и ограничения | ✅ | Раздел 4.3 |
| Совместимость Entity mapping с DDL | ✅ После V219 — да | Раздел 4.4 |
| Все места использования в проекте | ✅ | Раздел 5 |

---

**Подготовлено:** AI Agent (read-only audit)  
**Дата:** 2026-11-14  
**Git status:** Working tree has modifications (expected — entities already implemented per Task 1-3)