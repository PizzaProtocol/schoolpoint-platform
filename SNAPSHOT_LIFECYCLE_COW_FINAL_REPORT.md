# Заключительная проверка Snapshot Lifecycle и CoW Consistency для Math System v1

**Дата:** 2025-11-23  
**Стадия:** Stage 3 — Final Verification  
**Репозиторий:** SchoolPoint-Monorepo  
**Контекст:** Использованы три предыдущих read-only аудита как исходная доказательная база

---

## 1. Snapshot Lifecycle — Фактический порядок создания и публикации

### 1.1 Момент создания ExerciseReference и фиксации Snapshot

**Факт:** `ExerciseReference` создаётся в **двух** сценариях:

| Сценарий | Метод | Момент создания |
|----------|-------|-----------------|
| **Program Draft (CoW)** | `ProgramDraftFactory.createExerciseReferenceV2()` (line 291-322) | После копирования Exercise, Questions, Tasks, Options — **в рамках одной транзакции** `createDraft()` |
| **Прямое прикрепление к Activity** | `ActivityCommandService.createExerciseReference()` (line 191-217) | При обновлении Activity (`update()` / `patch()`) с новым `exerciseId` |

**Доказательство:**
- `ProgramDraftFactory.java:154-161` — `createCoWExercise()` → `copyQuestions()` → `createExerciseReferenceV2()` всё в одной `@Transactional` методе `createDraft()`
- `ActivityCommandService.java:54-57` — при смене `exerciseId` вызывается `createExerciseReference()` после валидации

### 1.2 Может ли Snapshot быть создан из DRAFT QuestionVersion?

**Факт:** **Да**, Snapshot может быть создан из DRAFT QuestionVersion.

**Сценарий:**
1. В `ProgramDraftFactory.copyQuestions()` (line 339-344) выбор версии:
   ```java
   QuestionVersionEntity sourceVersion = sourceQuestion.getPublishedVersion()
           .orElseGet(() -> sourceQuestion.getVersions().stream()
                   .filter(v -> v.getStatus() == QuestionStatus.DRAFT)
                   .max(Comparator.comparingInt(QuestionVersionEntity::getVersionNumber))
                   .orElse(null));
   ```
2. Если `PUBLISHED` версии нет, берётся **последняя DRAFT** версия
3. Эта версия копируется через `addDraftCopyOf()` → создаётся новая DRAFT версия в CoW Exercise
4. Snapshot строится от **CoW Exercise** с его скопированными DRAFT версиями

**Доказательство:**
- `ExerciseSnapshotFactory.snapshotQuestionsV2()` (line 287-289) использует ту же логику выбора: `getPublishedVersion().or(() -> getCurrentVersion())`
- `getCurrentVersion()` возвращает последнюю версию (включая DRAFT)

**Риск:** Если исходный Exercise имеет только DRAFT версию вопросов, Snapshot зафиксирует **неопубликованное** содержимое. Это нарушает ожидание, что Snapshot отражает "опубликованное задание".

### 1.3 Может ли ученик получить Snapshot, не соответствующий опубликованному заданию?

**Факт:** **Да**, возможны два сценария расхождения:

| Сценарий | Причина | Последствие |
|----------|---------|-------------|
| **Program Draft → Publish** | Ученик открыл Activity из опубликованной версии, затем автор обновил Program (создал новый Draft, опубликовал) | Ученик продолжает работать со **старым** Snapshot (ExerciseReference не меняется). Новая публикация создаёт **новые** Activity с новыми ExerciseReference |
| **DRAFT-в-Snapshot** | См. 1.2 — Snapshot может зафиксировать DRAFT версию вопроса | Ученик получает содержимое, которое **никогда не публиковалось** в Library |

**Гарантия:** После публикации Program старые Activity (и их ExerciseReference) остаются неизменными. Новые ученики получат новые Activity. Но текущий ученик в процессе решения видит **зафиксированный** Snapshot, который может быть основан на DRAFT.

### 1.4 Гарантии целостности между публикацией Program, Activity и ExerciseReference

| Уровень | Гарантия | Механизм |
|---------|----------|----------|
| **Program** | Только опубликованная программа может иметь Draft | `ProgramService.createDraft()` проверяет `source.isPublished()` (line 201-205) |
| **Program** | Только один активный Draft на Program | Partial unique index на `copied_from_program_id` + `is_deleted = false` (ADR-002) |
| **Activity** | При смене Exercise создаётся новый ExerciseReference | `ActivityCommandService.update()/patch()` вызывает `createExerciseReference()` |
| **ExerciseReference** | Snapshot неизменяем после создания | `updatable = false` на полях `snapshot`, `captured_at`; нет мутирующих методов |
| **ExerciseReference** | Один активный на Activity | Partial unique index `uq_exercise_reference_activity_active WHERE is_deleted = false` |
| **Транзакция** | CoW Exercise + Questions + Snapshot — атомарно | `ProgramDraftFactory.createDraft()` — единый `@Transactional` метод |

**Открытый вопрос:** Нет явной проверки, что ExerciseReference создаётся только для **опубликованных** Exercise. `ActivityCommandService.validateExerciseForAttachment()` блокирует только `DELETED` и `ARCHIVED`, но **позволяет `DRAFT`**.

---

## 2. Historical Attempts — Идентификация исторических попыток

### 2.1 Идентификаторы в `student_question_attempts` для Snapshot Flow

**Факт:** Для Snapshot Flow сохраняются следующие идентификаторы (Migration V221 + Entity):

| Поле | Тип | Назначение |
|------|-----|------------|
| `attempt_source` | `VARCHAR(20)` | `SNAPSHOT` / `LEGACY` — источник попытки |
| `exercise_reference_id` | `BIGINT` | FK к ExerciseReference (nullable для LEGACY) |
| `question_snapshot_id` | `UUID` | ID вопроса в Snapshot (V1: `QuestionSnapshot.id`, V2: `QuestionSnapshotV2.id`) |
| `idempotency_key` | `UUID` | Ключ идемпотентности от клиента (для защиты от дублей) |
| `interaction_id` | `UUID` | Trace ID запроса (серверный, генерируется при каждом вызове) |
| `attempt_type` | `VARCHAR(20)` | `LEARNING` / `ONBOARDING` |
| `answer_payload` | `TEXT` | JSON с ответами студента (ключи: `taskId:answer` или `answer`) |

### 2.2 Достаточно ли для однозначной связи с историческими сущностями?

**Таблица связности:**

| Связь | Достаточность | Доказательство |
|-------|---------------|----------------|
| Attempt → ExerciseReference | ✅ **Да** | `exercise_reference_id` (BIGINT, FK по смыслу, но без DB FK) |
| Attempt → QuestionSnapshot | ✅ **Да** | `question_snapshot_id` (UUID) + `exercise_reference_id` |
| Attempt → TaskSnapshot (V2) | ❌ **Нет** | В `answer_payload` ключи содержат `taskId` (`<taskId>:answer`), но TaskSnapshot ID **не сохраняется** отдельно |
| Attempt → OptionSnapshot | ❌ **Нет** | Option ID передаётся в ответе, но не сохраняется структурно |

**Вывод:** Можно однозначно найти **ExerciseReference** и **QuestionSnapshot**. Для V2 **TaskSnapshot** и **OptionSnapshot** нужно парсить `answer_payload` и сопоставлять с данными из Snapshot.

### 2.3 Можно ли установить, по какой версии математического задания была проверка?

**Факт:** **Да, но с оговорками.**

| Что можно определить | Как |
|----------------------|-----|
| ExerciseReference (снимок Exercise) | По `exercise_reference_id` |
| QuestionSnapshot (снимок вопроса) | По `question_snapshot_id` внутри ExerciseReference |
| TaskSnapshot (V2) | Парсинг `answer_payload` ключей (`taskId:answer`) + поиск в `question.tasks[]` |
| Версия QuestionVersionEntity (live) | **НЕТ** — связь с live QuestionVersion потеряна; Snapshot содержит только денормализованные данные |

**Критическое ограничение:** Snapshot **не хранит** `QuestionVersionEntity.id` (UUID версии вопроса). Хранит только `QuestionSnapshot.id` (UUID вопроса в снимке) и `QuestionEntity.id` (UUID вопроса). Невозможно восстановить, какая именно версия вопроса (по version_number) была источником для Snapshot.

### 2.4 Данные для воспроизведения исторической математической проверки

**Необходимый набор (V221 Migration):**

| Поле | Назначение для воспроизведения |
|------|-------------------------------|
| `answer_payload` | Исходные ответы студента (JSON) |
| `exercise_reference_id` | Загрузка ExerciseReference → Snapshot (V1/V2) |
| `question_snapshot_id` | Поиск QuestionSnapshot в Snapshot |
| `max_points` | Максимальный балл вопроса (для оценки) |
| `xp_awarded`, `xp_gain_*` | Результат геймификации (для полного воспроизведения) |
| `correct`, `earned_points` | Ожидаемый результат проверки |

**Что НЕ сохраняется (требует доступа к Snapshot):**
- `contentJson` вопроса/задачи (Input, FillGaps, SentenceBuilder)
- Правильные ответы (`OptionSnapshot.isCorrect`, `contentJson` правильные значения)
- `taskType` для каждого Task (V2)
- `evaluationMode` для structured inputs

**Вывод:** Для воспроизведения проверки **обязателен доступ к ExerciseReference.snapshot**. Сама таблица `student_question_attempts` содержит только ответы и результат, но не эталонные данные.

---

## 3. CoW Consistency — Соответствие Snapshot и CoW-копии

### 3.1 Соответствует ли Snapshot содержимому CoW-копии Exercise?

**Факт:** **Да, гарантировано порядком операций в одной транзакции.**

**Последовательность в `ProgramDraftFactory.createDraft()` (single @Transactional):**
1. `createCoWExercise()` — создаёт копию Exercise (line 176-284)
2. `copyQuestions()` — копирует Questions, создаёт DRAFT версии, копирует Tasks/Options (line 329-359)
3. `createExerciseReferenceV2()` — загружает CoW Exercise **с загруженными вопросами** (`findByIdAndSchoolIdWithQuestions`, line 299) и строит Snapshot (line 304-305)

**Доказательство:**
- `ExerciseSnapshotFactory.buildSnapshotV2()` (line 117-156) читает `exercise.getQuestions()` — это только что созданные CoW копии
- Все изменения происходят до `exerciseReferenceRepository.save()` (line 316)

### 3.2 Согласованы ли Question, Task, Option между CoW-копией и Snapshot?

**Факт:** **Да, это одни и те же объекты в памяти на момент сериализации.**

| Сущность | CoW копия | Snapshot источник | ID совпадают? |
|----------|-----------|-------------------|---------------|
| Exercise | Новый `Exercise` (новый Long ID) | `exercise.getId()` | ✅ Да (snapshot.exerciseId) |
| Question | Новый `QuestionEntity` (новый UUID) | `question.getId()` | ✅ Да (QuestionSnapshot.id) |
| QuestionVersion | Новый `QuestionVersionEntity` (новый UUID) | `version.getTitle()`, `contentJson`, etc. | ❌ Version ID **не сохраняется** в Snapshot |
| Task | Новый `TaskEntity` (новый UUID) | `task.getId()` | ✅ Да (TaskSnapshot.id) |
| Option | Новый `QuestionOptionEntity` (новый UUID) | `option.getId()` | ✅ Да (OptionSnapshot.id) |

**Важно:** Snapshot хранит **содержимое** (title, text, contentJson, options, tasks), но **не** `QuestionVersionEntity.id`. Связь с версией вопроса теряется.

### 3.3 Есть ли сценарий, когда Snapshot фиксирует данные, отличные от тех, что получает ученик?

**Факт:** **Да, три сценария:**

| Сценарий | Различие | Влияние на ученика |
|----------|----------|-------------------|
| **DRAFT-в-Snapshot** (см. 1.2) | Snapshot из DRAFT версии вопроса | Ученик видит **неопубликованное** содержимое |
| **Program Publish Race** | Ученик загрузил Activity до публикации новой версии программы | Ученик работает со **старой** версией (корректно — изоляция) |
| **Live Question vs Snapshot** | Проверка ответа в Legacy flow идёт по live `QuestionVersionEntity`, в Snapshot flow — по Snapshot | **Разные эталонные ответы** если вопрос обновился после создания Snapshot |

**Критический разрыв:** В `SnapshotQuestionAttemptService` проверка идёт **только по Snapshot** (line 169-188). В обычном `QuestionService` — по live `QuestionEntity.getPublishedVersion()` (student-question-attempt-audit.md line 162). Если автор обновил вопрос после создания Snapshot, **ученик в Snapshot flow получит старый эталон**, а в Legacy flow — новый.

### 3.4 Гарантии транзакции и ограничений БД

| Гарантия | Реализация | Ограничение |
|----------|------------|-------------|
| Атомарность CoW + Snapshot | Единый `@Transactional` метод `createDraft()` | Только для Program Draft. Прямое `ActivityCommandService.update()` — отдельная транзакция |
| Неизменяемость Snapshot | `updatable = false` + нет сеттеров | Только на уровне JPA; прямой SQL может изменить |
| Уникальность ExerciseReference на Activity | Partial unique index `WHERE is_deleted = false` | Soft-delete позволяет пересоздать |
| Целостность CoW копий | Каскадные сохранения в одной транзакции | Нет DB-level FK между ExerciseReference и CoW Exercise (только provenance `original_exercise_id`) |
| Идемпотентность Snapshot попыток | Partial unique index на `(student_profile_id, idempotency_key) WHERE attempt_source='SNAPSHOT'` | Требует client-generated `idempotency_key` |

---

## 4. Итоговая таблица

| Вопрос | Результат | Доказательство | Влияние на Math System v1 |
|--------|-----------|----------------|---------------------------|
| **Lifecycle: Момент создания ExerciseReference** | В Program Draft — после копирования Questions/Tasks/Options в одной транзакции. В Activity update — при смене exerciseId. | `ProgramDraftFactory.java:154-161`, `ActivityCommandService.java:54-57` | Math System должен знать: Snapshot создаётся **после** полного CoW копирования контента |
| **Lifecycle: DRAFT в Snapshot** | **Да, возможно** — если у исходного вопроса нет PUBLISHED версии, берётся последняя DRAFT | `ProgramDraftFactory.java:339-344`, `ExerciseSnapshotFactory.java:287-289` | **Риск:** Математическое задание в Snapshot может быть неопубликованным. Math System должен либо требовать PUBLISHED, либо документировать поведение |
| **Lifecycle: Ученик получает несоответствующий Snapshot** | **Да** — DRAFT-в-Snapshot или изоляция от новых публикаций программы | См. выше | Принцип: ученик работает с зафиксированным снимком. Math System должен использовать **только Snapshot** для проверки |
| **Lifecycle: Гарантии целостности Program-Activity-ExerciseReference** | Атомарная транзакция для Draft; Partial unique indexes; Snapshot immutable | `ProgramDraftFactory` @Transactional, ADR-002, ExerciseReference.java | Достаточно для корректной работы, если Math System доверяет Snapshot как source of truth |
| **Historical: Идентификаторы в attempts** | `exercise_reference_id`, `question_snapshot_id`, `idempotency_key`, `answer_payload` | Migration V221, StudentQuestionAttemptEntity.java | Достаточно для связи с ExerciseReference и QuestionSnapshot |
| **Historical: Связь с TaskSnapshot/OptionSnapshot** | **Через парсинг answer_payload** — не структурно | `answer_payload` содержит `taskId:answer` | Для воспроизведения V2 проверки нужно: загрузить Snapshot → найти Task по ID из payload |
| **Historical: Версия QuestionVersionEntity** | **НЕТ** — QuestionVersion ID не сохраняется | Snapshot хранит только QuestionSnapshot.id (не version ID) | Math System не сможет восстановить "по какой версии вопроса" была проверка. Только "по какому Snapshot" |
| **Historical: Данные для воспроизведения проверки** | `answer_payload` + ExerciseReference.snapshot (обязательно) | SnapshotQuestionAttemptService.java:160-188 | Math System должен иметь доступ к ExerciseReference для исторического replay |
| **CoW: Snapshot = CoW копия** | **Да** — одна транзакция, чтение после всех копирований | ProgramDraftFactory.java:299-305 | Гарантировано |
| **CoW: Question/Task/Option ID согласованы** | **Да** для Exercise/Question/Task/Option ID. **Нет** для QuestionVersion ID | ExerciseSnapshotFactory.java:298-344 | QuestionVersion ID потери не критично для проверки (используется contentJson) |
| **CoW: Сценарии расхождения Snapshot vs ученик** | **Да** — DRAFT-в-Snapshot, Legacy vs Snapshot flow разные эталоны | ProgramDraftFactory.java:340, SnapshotQuestionAttemptService vs QuestionService | **Критично:** Math System v1 должен **только** использовать Snapshot flow для Snapshot-backed Activity. Не смешивать с Legacy проверкой |

---

## 5. Заключение: Готовность к Gap Analysis и проектированию Snapshot Integration Contract

### ✅ Достаточно информации для перехода к Gap Analysis

**Подтверждённые факты, позволяющие проектировать Integration Contract:**

1. **Snapshot — единственный источник правды** для Snapshot-backed Activity (ActivityQueryService, StudentExerciseSnapshotService)
2. **Структура Snapshot V2** полностью покрывает Task-based модель (Question → Tasks[] → Options[])
3. **Идентификаторы** для связи Attempt ↔ ExerciseReference ↔ QuestionSnapshot ↔ TaskSnapshot существуют (через answer_payload для Task)
4. **Идемпотентность** реализована на уровне БД (V221 migration)
5. **Проверка ответа в Snapshot flow** реализована в `SnapshotQuestionAttemptService` (поддерживает все типы кроме EXPRESSION, INTERACTIVE_*)

### ⚠️ Открытые вопросы, требующие решения в Gap Analysis

| Вопрос | Требует решения? | Комментарий |
|--------|------------------|-------------|
| **EXPRESSION type support в Snapshot flow** | **ДА** | `UNSUPPORTED_TYPES` включает EXPRESSION (SnapshotQuestionAttemptService.java:111). Math System v1 требует EXPRESSION. |
| **DRAFT-в-Snapshot: запретить или разрешить?** | **ДА** | Сейчас возможно. Для Math System v1: либо требовать PUBLISHED версию при создании Snapshot, либо документировать. |
| **QuestionVersion ID в Snapshot** | **НЕТ** (не блокирует) | Не сохраняется. Для воспроизведения проверки не нужен (используется contentJson). Для аудита — может понадобиться. |
| **Единый evaluator для Legacy и Snapshot** | **ДА** | Сейчас два разных пути проверки. Math System v1 должен обеспечить одинаковый результат. |
| **Historical replay API** | **ДА** | Нужен endpoint для загрузки Snapshot + attempt + воспроизведения проверки. |

### 📋 Рекомендация

**Переход к Gap Analysis и проектированию Snapshot Integration Contract — АППРУВЕН.**

Имеющаяся информация **достаточна** для:
- Определения контракта данных между Math System v1 и Snapshot V2
- Проектирования EXPRESSION evaluator integration в Snapshot flow
- Проектирования Historical Replay API
- Определения требований к версии вопроса (PUBLISHED only) при создании Snapshot

**Не требуется дополнительное исследование** кода Snapshot/CoW/Attempts. Следующий этап — проектирование интеграции с учетом выявленных рисков (EXPRESSION, DRAFT-в-Snapshot, единый evaluator).

---

**Подготовлено:** AI Agent (DeepSeek Harness)  
**Метод:** Статический анализ исходного кода SchoolPoint-Monorepo  
**Дата:** 2025-11-23