# Exercise Snapshot и Copy-on-Write

## 1. Назначение и статус документа

Этот документ — каноническая точка входа для ИИ-агентов по темам `Exercise`, `ExerciseReference`, `ExerciseSnapshotV1`, `ExerciseSnapshotV2` и Copy-on-Write (CoW). Он даёт контракты и инварианты, которые нужно знать до чтения исходного кода.

Статус материалов:

| Категория | Что относится | Как использовать |
|-----------|---------------|------------------|
| Действующее архитектурное решение | ADR-002 «Copy-on-Write for Published Programs» в `docs/ai/decisions.md` | Источник принятого решения по Program CoW |
| Канонический контракт темы | Настоящий документ | Первичное чтение по Exercise Snapshot/CoW |
| Справочная документация | `docs/ai/content-studio.md`, `docs/ai/database.md`, `docs/ai/architecture.md`, `docs/developer/exercise-creation-and-document-export.md`, `docs/ai/student-question-attempt-audit.md` | Детали моделей, жизненного цикла и связей |
| Исторические отчёты | `REPORT_EXERCISE_REFERENCE_LIFECYCLE.md`, `docs/ai/snapshot-audit-report.md`, `docs/ai/QUESTION_OPTION_ENTITY_AUDIT_REPORT.md`, `docs/ai/TECHNICAL_REPORT_C1_TASK_MIGRATION.md`, `FIXED_ARCHITECTURE_DOCUMENT.md` | Свидетельства и объяснения; не перезаписывают принятые решения |

Контекст задачи сообщал о завершённой реализации CoW; подтверждённого перечня этапов 1–7 в репозитории нет, поэтому документ на него не опирается. Настоящий документ не проводит повторный аудит реализации и не пересматривает архитектурные решения; он фиксирует уже описанные контракты. Документ зарегистрирован в `AGENTS.md` и `docs/ai/README.md` как обязательный для задач по Exercise, ExerciseReference, ExerciseSnapshotV1/V2, ProgramDraftFactory и CoW.

## 2. Доменная модель

| Сущность | Роль |
|----------|------|
| `Exercise` | Переиспользуемый объект библиотеки контента (`Exercise.id`: `Long`). Не привязан к одному уроку. Содержит `Question`, имеет `code`, статус `DRAFT → PUBLISHED → ARCHIVED`, `usageCount`, school scope и связи с grade/topic/tag. Источник данных для authoring и для построения снимка. |
| `Activity` | Использование `Exercise` внутри урока (`Activity.id`: `Long`). `activity.exercise_id` указывает на CoW-копию `Exercise`; может хранить связь с неизменяемым снимком (`exerciseReferenceId`). Для snapshot-backed Activity представление берётся из снимка. |
| `ExerciseReference` | Неизменяемый holder снимка, привязанный к `Activity` (`ExerciseReference.id`: `Long`). Поля: `originalExerciseId` (`Long`, ID исходного Exercise), `activityId` (`Long`), `capturedAt`, `snapshotSchemaVersion`, `snapshot`. Логически 1:1 с `Activity`. |
| `ExerciseSnapshotV1` | Плоская денормализованная JSON-структура схемы `1`: exercise metadata (`exerciseId`: `Long`, ID CoW-копии), subject/topics/grades/tags, `questions[].options[]`, статистика. |
| `ExerciseSnapshotV2` | Структура схемы `2` с полной модели `Question → Tasks[] → Options[]`; `exerciseId`: `Long`, ID той же CoW-копии. Дополнительно сохраняет `questions[].options[]`, взятые из primary task, для совместимости с V1-потребителями. |

Связи:

```text
Exercise ──1:N──> Activity        (activity.exercise_id указывает на Exercise)
Activity ──0/1──> ExerciseReference (через exerciseReferenceId)
ExerciseReference ──1:1──> Activity (activity_id)
ExerciseReference ──provenance only──> Exercise (original_exercise_id = ID исходника, без FK)
ExerciseSnapshot ──exerciseId──> та же CoW-копия Exercise
ExerciseReference ──содержит──> ExerciseSnapshotV1 или ExerciseSnapshotV2 (JSONB)
```

Подтверждённые типы идентификаторов:

| Идентификатор | Тип | Назначение |
|---------------|-----|------------|
| `Exercise.id` | `Long` | ID библиотечного Exercise |
| `Activity.id`, `activity.exercise_id` | `Long` | ID Activity и ссылка на CoW-копию Exercise |
| `ExerciseReference.id`, `activityId` | `Long` | ID reference и связь 1:1 с Activity |
| `original_exercise_id` | `Long` | ID исходного Exercise, provenance only |
| `snapshot.exerciseId` | `Long` | ID той же CoW-копии Exercise, что и `activity.exercise_id` |
| `QuestionEntity.id` | `UUID` | ID сущности вопроса; тип не выводится из snapshot-поля |
| `QuestionSnapshot.id` (V1) | `UUID` | ID вопроса в V1 snapshot |
| `QuestionSnapshotV2.id` | `UUID` | ID вопроса в V2 snapshot по определению V2 |
| `QuestionVersionEntity.id` | `UUID` | ID версии вопроса; не является `QuestionSnapshot.id` |
| `TaskEntity.id`, `TaskSnapshot.id` (V2) | `UUID` | ID task и его snapshot-представление |
| `QuestionOptionEntity.id`, `OptionSnapshot.id` (V1/V2) | `UUID` | ID option и его snapshot-представление |
| Subject / Topic / Grade ID | `Long` | ID справочных сущностей |
| `Tag.id`, `tagIds[]` | `UUID` | ID тегов |

Источники типов — Java-объявления: `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEntity.java`, `QuestionVersionEntity.java`, `TaskEntity.java`, `QuestionOptionEntity.java`; `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseSnapshotV1.java`, `ExerciseSnapshotV2.java`. Все перечисленные ID Question/QuestionVersion/Task/Option объявлены как `UUID`.

Типы V1 и V2 snapshot-идентификатора вопроса совпадают: оба `UUID` по объявлениям `ExerciseSnapshotV1.QuestionSnapshot.id` и `ExerciseSnapshotV2.QuestionSnapshotV2.id`. Это не ID версии вопроса.

`original_exercise_id` — не навигация во время выполнения и не `snapshot.exerciseId`: это ID исходного Exercise, зафиксированный только для provenance. `ExerciseSnapshotV1/V2` — Java-record, не JPA-сущность; данные хранятся в JSONB-колонке `snapshot`.

## 3. Copy-on-Write

### Когда и зачем

Причиной CoW является запрет изменять опубликованную версию: редактирование published Program должно создавать рабочий draft, а не мутировать исходник. Это зафиксировано в ADR-002:

- при редактировании published program создаётся draft через `copied_from_program_id`;
- на program допускается только один активный draft (partial unique index);
- `education_program.copied_from_program_id` обеспечивает traceability.

Не смешивать этот Program-уровневый lifecycle с правилами копирования `Exercise` внутри draft: первое определяет, когда создаётся draft программы, второе — какие независимые копии получает draft-activity.

### Роль `ProgramDraftFactory`

`ProgramDraftFactory` — фабрика прикладного слоя (application service), которая строит структуру draft programs. В документации зафиксированы его обязанности по Exercise/CoW:

- `copyActivities()` создаёт независимый `Exercise` для activity draft, связывает новую activity с этим exercise, создаёт `ExerciseReference` со snapshot и обновляет `usageCount`;
- `copyQuestions()` находит исходные вопросы по `sourceExerciseId`, создаёт копию вопроса, перепривязывает её к целевому `Exercise` через `changeExercise()` и копирует версию через `addDraftCopyOf()`;
- копирование контента вопроса делегируется доменным методам; `ProgramDraftFactory` не создаёт `Task` и `Option` напрямую.

Исторические отчёты описывали часть этих действий как missing/требуемую; текущая задача считает CoW завершённым. Настоящий документ описывает контракт, а не текущее состояние конкретных строк кода.

### Правила копирования Questions, QuestionVersions, Tasks и Options

Зафиксированная доменная цепочка:

1. `ProgramDraftFactory.copyQuestions()` создаёт независимую копию `QuestionEntity`; как новая запись Question она получает собственный ID типа `UUID`.
2. `QuestionEntity.addDraftCopyOf(sourceVersion)` создаёт новую независимую DRAFT-версию question через `sourceVersion.copyAsDraft(...)`; как новая запись `QuestionVersionEntity` она получает собственный ID типа `UUID`.
3. `QuestionVersionEntity.copyAsDraft()` копирует контент версии (включая `contentJson`, заголовок, текст, объяснение, тип, сложность, баллы, теги) и очищает коллекцию `tasks`.
4. `copyTasksFrom()` для каждого исходного `TaskEntity` создаёт независимую запись `Task` с новым ID типа `UUID`.
5. `copyOptionsFrom()` для каждой опции создаёт независимую запись `QuestionOptionEntity` с новым ID типа `UUID`.
6. Исходные `Question`, `QuestionVersion`, `Task` и `Option` не изменяются; изменения новых записей не влияют на исходные.
7. Скопированные `Task` и `Option` принадлежат новой версии question; ID исходных записей не переиспользуются как ID новых.

UUID-идентификаторы новых Question, QuestionVersion, Task и Option — это идентификаторы сущностей; они не подменяют snapshot-поля `QuestionSnapshot.id`, `QuestionSnapshotV2.id`, `TaskSnapshot.id` и `OptionSnapshot.id`.

Эти правила относятся к версиям вопроса и их содержимому. Они не отменяют и не заменяют Program lifecycle из ADR-002.

### Идентификаторы Exercise в CoW и Snapshot

- `activity.exercise_id` указывает на CoW-копию `Exercise`, созданную для draft activity.
- `snapshot.exerciseId` содержит ID этой же CoW-копии, что делает снимок self-contained.
- `original_exercise_id` содержит ID исходного `Exercise` и используется только для provenance; FK отсутствует, исходный exercise может быть удалён. В CoW-сценарии это значение не совпадает с `snapshot.exerciseId`.
- Questions перепривязываются к CoW-копии; `usageCount` исходного и нового exercise обновляется в рамках описанной последовательности.
- Для созданной activity формируется `ExerciseReference` со снимком; `activity.exerciseReferenceId` указывает на этот reference.
- Документированная последовательность операций CoW (exercise → questions → `exerciseId` → reference/snapshot → `usageCount` → сохранение activity) должна быть атомарной, в одной транзакции; это зафиксировано в историческом отчёте как требование контракта.

## 4. Snapshot

### V1 и V2

| Аспект | V1 | V2 |
|--------|----|----|
| `schemaVersion` | `1` | `2` |
| `exerciseId` | `Long`, ID CoW-копии Exercise | Тот же ID CoW-копии; `original_exercise_id` остаётся только в reference |
| Question identity | `QuestionSnapshot.id`: `UUID` (по определению V1) | `QuestionSnapshotV2.id`: `UUID` (по определению V2); это не ID версии вопроса |
| Структура вопросов | `questions[].options[]` — плоский список опций | `questions[].tasks[].options[]` — полная вложенность; `questions[].options[]` сохранён как V1-совместимое представление primary task |
| Task identity | Отсутствует | `TaskSnapshot.id` (`UUID`), `position`, `taskType`, `content`, `contentJson`, `generalExplanation`, `stepByStepSolution`, `options[]` |
| Назначение | Legacy flat snapshot для self-contained rendering | Snapshot с полной task-based моделью вопроса |
| Идентификаторы | `QuestionSnapshot.id` (`UUID`) и `OptionSnapshot.id` (`UUID`) копируются в snapshot без генерации при snapshotting | `QuestionSnapshotV2.id`, `TaskSnapshot.id`, `OptionSnapshot.id` — `UUID`; те же правила происхождения |

Оба определения snapshot — V1 и V2 — объявляют question ID как `UUID`: `ExerciseSnapshotV1.QuestionSnapshot.id` и `ExerciseSnapshotV2.QuestionSnapshotV2.id`.

V2 не заменяет V1 автоматически: версия снимка хранится в `ExerciseReference.snapshotSchemaVersion`, и документально описана совместимость чтения V1 как V1 и V2 как V2. V1-совместимое поле `questions[].options[]` в V2 берётся из primary task (`position = 1`).

### Создание и хранение

- Snapshot строится `ExerciseSnapshotFactory` на основе `Exercise` и его questions/versions; V1/V2 различаются методами построения и сериализации.
- Сериализованный JSON хранится в `exercise_references.snapshot` (JSONB).
- Рядом хранятся `snapshot_schema_version`, `captured_at`, `original_exercise_id` и `activity_id`.
- `ActivityCommandService.createExerciseReference()` — документированная точка создания reference и установки `activity.exerciseReferenceId`.

### Неизменяемость

- `ExerciseReference.snapshot` и `capturedAt` помечены `updatable = false`.
- Документально зафиксировано, что mutation-методов для snapshot нет.
- После создания reference снимок не меняется; изменения библиотечного exercise или вопросов не переписывают существующий snapshot.

### Совместимость чтения V1/V2

- Reader выбирает структуру по `snapshotSchemaVersion`.
- V1 остаётся читаемым без миграции снимков.
- V2 читается как task-based структура; сохранённый `questions[].options[]` поддерживает V1-совместимое представление.
- ID внутри snapshot сохраняют traceability к исходным сущностям, но не используются для live-подстановки при rendering.

## 5. Runtime-контракт

Для `Activity`, у которого есть активный `ExerciseReference`, источником данных для отображения является `ExerciseReference.snapshot`. Живые таблицы `Exercise`/`Question` не запрашиваются для runtime-представления такого activity.

Если reference отсутствует, исторический отчёт описывает fallback на live exercise path. Наличие/отсутствие reference не должно подменять правило: snapshot-backed activity использует снимок.

Разграничение данных:

| Данные | Назначение runtime |
|--------|--------------------|
| `snapshot.title`, `code`, subject/topic/grade/tag metadata, stats | Отображение exercise |
| `questions[].title/questionText/type/points/contentJson/options[]`, V2 `tasks[]` | Отображение question/task и безопасный рендеринг |
| `snapshot.exerciseId`, `activity.exercise_id` | Один и тот же ID CoW-копии Exercise; не provenance |
| `question.id`, V2 `task.id`, option ID — `UUID` | Маршрутизация и отображение; не live-загрузка контента |
| `QuestionSnapshot.id` (V1: `UUID`) | Snapshot-поле; не подменять им runtime `question.id` (`UUID`) |
| `original_exercise_id` | Provenance/аналитика; не runtime-источник |
| `isCorrect`, правильные ответы в `contentJson` | Хранятся в снимке, но не раскрываются student DTO |

Ответы ученика и проверка: snapshot — read-only и даёт студенту только rendering data. Submit/grade идут через существующие student question endpoints и живые published question version. Snapshot не является вторым answer-check механизмом для **большинства типов** заданий.

**[СТАТУС РЕАЛИЗАЦИИ, 2026-11-23]** Для типа `EXPRESSION` реализован отдельный Snapshot Submit Flow: `SnapshotQuestionAttemptService.checkExpressionV1/checkExpressionV2ForTask()` проверяет ответ по замороженному Snapshot через `ExpressionValidator`, не обращаясь к live `QuestionVersion`. Это единственное подтверждённое исключение из общего правила; остальные типы по-прежнему проверяются описанным выше путём. См. `docs/architecture/math-system-v1-snapshot-integration-contract.md` и `EXPRESSION_SNAPSHOT_RUNTIME_VERIFICATION_REPORT_CORRECTED.md`.

## 6. Архитектурные инварианты

Ниже — уже принятые/подтверждённые правила, а не новые решения:

1. Опубликованный Program не мутируется при редактировании: создаётся draft через `copied_from_program_id` (ADR-002).
2. На Program может быть только один активный draft (ADR-002).
3. `ExerciseReference.snapshot` неизменяем после создания.
4. Для snapshot-backed Activity snapshot — единственный источник данных отображения; live `Exercise`/`Question` не используются для этого пути.
5. `activity.exercise_id` и `snapshot.exerciseId` указывают на одну и ту же CoW-копию `Exercise`; `original_exercise_id` — provenance only (ID исходного Exercise), и отсутствие исходного Exercise не влияет на reference.
6. Идентификаторы в snapshot фиксируются при создании и не генерируются заново при snapshotting: `QuestionSnapshot.id`, `QuestionSnapshotV2.id`, `TaskSnapshot.id`, `OptionSnapshot.id` — `UUID`. При CoW-копировании создаются новые независимые записи: `Question`, `QuestionVersion`, `Task` и `Option` получают собственные ID типа `UUID`. Тип snapshot-поля и тип идентификатора сущности — разные вопросы.
7. Исходные `QuestionVersion`, `Task` и `Option` не изменяются при создании draft-копии; скопированный контент становится независимым.
8. Snapshot используется для чтения/отображения, а проверка ответов выполняется через live published version — **кроме подтверждённого исключения `EXPRESSION`** (2026-11-23): Snapshot V1/V2 проверяет EXPRESSION через `ExpressionValidator` по замороженным данным снимка. Остальные типы не изменены.
9. Student-представление не раскрывает `isCorrect` и правильные ответы.
10. Program lifecycle и Exercise copy rules — разные уровни: ADR-002 описывает создание draft программы, правила `copyAsDraft/copyTasksFrom/copyOptionsFrom` описывают копирование контента вопроса.

## 7. Связанные документы и исторические отчёты

### Действующие решения и справочные документы

- `docs/ai/decisions.md` — ADR-002, принятое решение по Program CoW.
- `docs/ai/content-studio.md` — lifecycle и frontend/backend контекст Content Studio.
- `docs/ai/database.md` — `copied_from_program_id`, `exercise_references`, история миграций.
- `docs/ai/architecture.md` — место Exercise в иерархии контента.
- `docs/ai/assessment.md` — тип `QuestionVersionEntity.id` (UUID PK).
- Java-классы сущностей и snapshot-record: `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/{QuestionEntity,QuestionVersionEntity,TaskEntity,QuestionOptionEntity}.java`, `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/{ExerciseSnapshotV1,ExerciseSnapshotV2}.java` — точные объявления ID.
- `docs/developer/exercise-creation-and-document-export.md` — модель Exercise, Question, `ExerciseReference`, V1, `ExerciseSnapshotFactory`.
- `docs/ai/student-question-attempt-audit.md` — identity, связи и инварианты `ExerciseReference`.

### Исторические отчёты и справочные материалы

- `REPORT_EXERCISE_REFERENCE_LIFECYCLE.md` — детальный разбор V1, предлагаемой V2, CoW-последовательности и рисков; содержит статус «не реализовано», характерный для момента аудита.
- `docs/ai/snapshot-audit-report.md` — исторический аудит идентификаторов V1/V2, JSON-представления, answer flow; его UUID-формулировки для Question/Task/Option совпадают с текущими Java-объявлениями, но отчёт не является источником истины.
- `docs/ai/QUESTION_OPTION_ENTITY_AUDIT_REPORT.md` — цепочка `copyAsDraft() → copyTasksFrom() → copyOptionsFrom()` и роль `ProgramDraftFactory`.
- `docs/ai/TECHNICAL_REPORT_C1_TASK_MIGRATION.md` — переход к Task-based модели и место snapshot/ProgramDraftFactory.
- `FIXED_ARCHITECTURE_DOCUMENT.md` — формулировки copy-on-write и версионирования QuestionVersion.

### Классификация расхождений

Пункты 1–4 и 6–7 разрешены по доступным источникам и не являются открытыми вопросами. Исторические отчёты сохранены как контекст, но не используются как источник истины. Только пункт 5 остаётся неподтверждённым.

1. **ADR-014 vs ADR-002 — разрешено.** Актуальный принятый ADR — ADR-002 в `docs/ai/decisions.md`; ADR-014 в этом файле отсутствует. Ссылки на ADR-014 в `docs/ai/architecture.md` и `docs/ai/content-studio.md` были ошибочны и исправлены на ADR-002; настоящий документ использует ADR-002.
2. **Статус V2 — разрешено.** `ExerciseSnapshotV2` реализована: record, `buildSnapshotV2()`/`serializeV2()`, диспетчеризация V1/V2 в `ActivityQueryService` и интеграционный тест подтверждают текущую реализацию. Утверждения historic reports о «не реализовано» относятся к прежнему состоянию.
3. **UNIQUE constraint `activity_id` — разрешено.** V174 создавал plain UNIQUE, но V210 заменил его partial unique index `WHERE is_deleted = false`. Текущая schema и комментарий `ExerciseReference.java` фиксируют partial unique; soft-deleted строки не блокируют повторное создание reference.
4. **Сериализация snapshot — разрешено.** Текущий путь создания reference использует `serializeV2`; упоминание generic `serialize(snapshot)` в историческом аудите устарело.
5. **Формулировка «этапы 1–7» — неподтверждено.** Подтверждённого перечня принятых этапов 1–7 в репозитории нет. Не считать их подтверждённым планом, не восстанавливать по предположениям и не использовать как основу для контрактов.
6. **Типы ID Task/Option — разрешено.** Java-объявления `TaskEntity.id`, `QuestionOptionEntity.id`, `TaskSnapshot.id`, `OptionSnapshot.id` дают `UUID`. Прежние утверждения о `Long` в этом документе были ошибочными.
7. **Тип `QuestionSnapshot.id` — разрешено.** `ExerciseSnapshotV1.QuestionSnapshot.id` и `ExerciseSnapshotV2.QuestionSnapshotV2.id` объявлены как `UUID`. Прежние утверждения о `Long` были ошибочными.

При конфликте в документах нужно руководствоваться `Hierarchy of Truth` из `AGENTS.md`: сначала сверять текущий код, схему/тесты и контракты; настоящий документ не подменяет эту иерархию.
