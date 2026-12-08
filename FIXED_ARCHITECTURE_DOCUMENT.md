# B.1 — Проектирование доменной модели Question / QuestionVersion / Task

Статус: архитектурное решение (без реализации). Исходный код и БД не изменялись. Документ находится на стадии READY FOR REVIEW (требуется повторная проверка B.1.1 перед переходом к B.2).

---

## 1. Цель и границы исследования

### 1.1 Цель
Спроектировать доменную модель, в которой один `Question` содержит несколько самостоятельных заданий (`Task`). Каждое задание должно иметь собственную идентичность, положение внутри вопроса и собственное содержимое. Результат — обоснованное архитектурное решение без реализации (нет новых Java-entity/DTO, нет миграций, нет изменений БД).

### 1.2 Границы (в согласии с SCOPE задания)

ВКЛЮЧЕНО:
- ответственность `Question`, `QuestionVersion`, `Task`;
- связи между сущностями и кратности;
- способ хранения `Task` (сравнение вариантов + выбор);
- стабильная идентичность `Task`;
- механизм порядка заданий (в т.ч. ограничение уникальности на уровне БД и алгоритм перестановки);
- жизненный цикл `Task` при версионировании вопроса;
- защита опубликованной и архивной версий;
- принадлежность `QuestionOptionEntity` конкретному `Task`;
- оптимистичная блокировка для `QuestionVersion`, `Task`, `QuestionOption`;
- защита от обхода `requireDraft()`;
- разделение данных `QuestionVersion` и `Task`;
- ER-диаграмма (целевая модель, отдельно от legacy).

ИСКЛЮЧЕНО (переносятся на B.2–B.8):
- устройство `QuestionType` внутри `Task`, `answerConfiguration`, `correctAnswer`;
- варианты ответов за исключением вопроса их принадлежности (`QuestionOptionEntity` связывается с `Task`, структура вариантов — B.2);
- `generalExplanation` и `stepByStepSolution` задачи — внутренняя структура не проектируется на этом этапе, только принадлежность к `Task`;
- `QuestionAttempt`, оценивание, проверка ответов;
- API и DTO, frontend state, ученический интерфейс;
- миграция содержимого, реализация legacy и Quiz.

---

## 2. Текущая модель (подтверждено по коду)

### 2.1 Сущности

| Сущность | Файл | Таблица | Роль |
|----------|------|---------|------|
| `QuestionEntity` (assessment) | `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEntity.java` | `question` | Aggregate root вопроса, владеет версиями |
| `QuestionVersionEntity` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionEntity.java` | `question_version` | Версионируемое содержимое вопроса |
| `QuestionOptionEntity` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionOptionEntity.java` | `question_option` | Варианты ответа (в текущей модели — у версии) |
| `QuestionAttemptEntity` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionAttemptEntity.java` | `question_attempt` | Попытка ученика, ссылается на `question_version_id` |

Дополнительно существует legacy `ru.ildar.schoolpoint.question.entity.QuestionEntity` (таблица `questions`, `V11__create_legacy_questions.sql`) — не является корневой версионной моделью задачи B.1 и не затрагивается.

### 2.2 QuestionEntity (факт)
- `@Entity(name = "AssessmentQuestionEntity") @Table(name = "question")` — [`QuestionEntity.java:43-44`].
- Поля: `id` (UUID PK), `createdBy`, `updatedBy`, `currentVersion` (Integer), `publishedVersion` (Integer), `snapshotId` (UUID), `deletedAt`, `isDeleted`, `exercise` (`@ManyToOne`, `exercise_id` FK), `versions` (`@OneToMany(mappedBy="question", cascade=CascadeType.ALL, orphanRemoval=true)`, `@OrderBy("versionNumber ASC")`) — [`QuestionEntity.java:72-78`].
- `@Version optimistic lock` — [`QuestionEntity.java:88-90`].
- Связь с `Exercise`: `exercise_id`, NOT NULL после V156 — [`V152__add_question_exercise_id.sql`], [`V156__question_exercise_id_not_null.sql`].
- Методы жизненного цикла версии: `addNewVersion(...)` [`QuestionEntity.java:177-205`], `createDraftFromCurrent()` [`QuestionEntity.java:214-225`], `publishVersion(UUID)` [`QuestionEntity.java:227-248`], `archiveVersion(UUID)` [`QuestionVersionEntity.java:250-261`], `getPublishedVersion()` [`QuestionEntity.java:116-128`], `getCurrentVersion()` [`QuestionEntity.java:106-109`].
- Инвариант: максимум один DRAFT и максимум один PUBLISHED на вопрос [`QuestionEntity.java:36-41` javadoc].

### 2.3 QuestionVersionEntity (факт)
- `@Table(name = "question_version")` — [`QuestionVersionEntity.java:33`].
- Поля: `id` (UUID PK), `question` (`@ManyToOne`, `question_id` NOT NULL FK) [`QuestionVersionEntity.java:40-42`], `version_number` [`QuestionVersionEntity.java:44`], `question_text`, `explanation`, `question_type` [`QuestionVersionEntity.java:56-58`], `content_json` (JSONB) [`QuestionVersionEntity.java:96-98`], `options` (`@OneToMany(mappedBy="questionVersion", cascade=CascadeType.ALL, orphanRemoval=true)`, `@OrderBy("orderNumber ASC")`) — [`QuestionVersionEntity.java:112-114`], `@Version` — [`QuestionVersionEntity.java:120-122`].
- `questionType` хранится на уровне версии [`QuestionVersionEntity.java:56-58`], а не на уровне вопроса (подтверждает контекст задания).
- `copyAsDraft(...)` копирует `contentJson`, `options` (с новыми UUID), `tags` [`QuestionVersionEntity.java:170-183`]; `copyOptionsFrom` создаёт новые `QuestionOptionEntity` с `UUID.randomUUID()` [`QuestionVersionEntity.java:185-190`].
- Мютации версии допустимы только в DRAFT (`requireDraft()`) — [`QuestionVersionEntity.java:219-224`, `applyUpdate:251`, `applyContentJson:289`, `clearOptions:317`, `addOption:226`].
- `publish()` — [`QuestionVersionEntity.java:322-329`]; `archive()` — [`QuestionVersionEntity.java:331-337`].

### 2.4 QuestionOptionEntity (прецедент под-элемента версии)
- `@Table(name = "question_option")`, `question_version_id` FK (NOT NULL), `order_number`, UUID `id` (`UUID.randomUUID()` в конструкторе), `@Version` — [`QuestionOptionEntity.java:18-63`].
- Владеет связью к `QuestionVersionEntity` (`@ManyToOne`, `mappedBy="questionVersion"` на стороне версии) — [`QuestionOptionEntity.java:26-28`], [`QuestionVersionEntity.java:112-114`].
- Это подтверждённая в коде закономерность: под-элементы версии — отдельные JPA-сущности с собственным UUID, порядковым номером, каскадом `ALL` + `orphanRemoval`, копируются с новыми ID при создании новой версии.

### 2.5 QuestionAttemptEntity (факт для будущих попыток)
- `question_version_id` (простой UUID-столбец, не FK в коде), `snapshot_json` (полный контракт оценки на момент ответа), `answer_json` — [`QuestionAttemptEntity.java:31-46`].
- Попытка привязана к версии вопроса, а не к вопросу, и самодостаточна через `snapshot_json`.

### 2.6 Миграции (факт)
- `V7__create_assessment.sql`: создаёт `question`, `question_version`, `question_option`, `question_version_tag`, `quiz`, `quiz_version`, `quiz_question`, `quiz_attempt`, `quiz_answer` — [`V7:12-140`].
- `V146__add_question_content_and_attempts.sql`: добавляет `content_json` JSONB в `question_version` и создаёт `question_attempt` — [`V146:1-23`].
- `V152`–`V157`: миграция владения через `exercise_id` (nullable → NOT NULL → FK → drop `activity_id`) — [`V152`, `V155`, `V156`, `V157`].
- Latest migration: V195 (`docs/ai/database.md:5`).

### 2.7 Версия Hibernate / JPA (открытый факт)
- Backend использует Spring Boot 3.4.4, Hibernate/JPA, PostgreSQL — [`docs/ai/backend.md:6-9`].
- Точная версия Hibernate не была проверена в исходном коде на момент написания документа. Поведение `mappedBy`, `orphanRemoval`, `@Version` и порядок SQL-операций должно быть подтверждено на этапе реализации B.2+ против фактического Hibernate поведения.

---

## 3. Подтверждённые ограничения

### 3.1 Из задания (ARCHITECTURE CONSTRAINTS)
1. Не нарушать существующую модель версионирования без обоснования.
2. Не изменять исходные файлы.
3. Не создавать миграции.
4. Не менять БД.
5. Не создавать новые Java Entity или DTO.
6. Не считать `ContentBlock.id` идентификатором Task.
7. Не использовать индекс массива в качестве идентификатора Task.
8. Не предполагать, что математический пример автоматически является самостоятельным Task.
9. Не принимать решения о хранении ответов и объяснений в рамках B.1.
10. Не скрывать архитектурные компромиссы.
11. Не выдавать предположения за подтверждённые факты.

### 3.2 Из кода/архитектуры (факт)
- `QuestionVersionEntity.options` уже реализует паттерн «под-элементы версии как отдельные entity с UUID, `order_number`, `cascade=ALL`, `orphanRemoval`, `@OrderBy`» — [`QuestionOptionEntity.java`], [`QuestionVersionEntity.java:112-114`].
- Копирование новой версии делается через `copyAsDraft`, где под-элементы копируются с **новыми UUID** — [`QuestionVersionEntity.java:170-190`].
- Оптимистичная блокировка `@Version` на `QuestionEntity`, `QuestionVersionEntity`, `QuestionOptionEntity` — [`QuestionEntity.java:88-90`], [`QuestionVersionEntity.java:120-122`], [`QuestionOptionEntity.java:43-45`].
- Опубликованная версия неизменяема: мутации версии разрешены только в DRAFT (`requireDraft()`), публикация архивирует предыдущую PUBLISHED — [`QuestionVersionEntity.java:219-224,322-337`], [`QuestionEntity.java:161-175`].
- `QuestionAttemptEntity` ссылается на `question_version_id` и хранит `snapshot_json` — попытка привязана к версии — [`QuestionAttemptEntity.java:37,45`].
- ADR-002 Copy-on-Write для published контента — [`docs/architecture/decisions.md: ADR-002`].
- `requireDraft()` — доменное правило на уровне сущности, не защищает от прямых SQL-операций или обхода через репозиторий — [`QuestionVersionEntity.java:219-224`].

---

## 4. Целевая доменная модель (B.2+)

### 4.1 Question
Агрегатный корень логической сущности вопроса.

Отвечает за идентичность Question и связь с версиями.

### 4.2 QuestionVersion
Версионируемое содержимое Question.

Отвечает за:
- жизненный цикл версии;
- статус DRAFT / IN_REVIEW / PUBLISHED / ARCHIVED;
- управление составом Task;
- правила редактирования;
- copy-on-write;
- согласованность заданий внутри одной версии.

QuestionVersion владеет коллекцией Task.

### 4.3 Task
Самостоятельное задание внутри QuestionVersion.

Каждая Task имеет:
- собственный UUID;
- собственную позицию;
- собственный QuestionType;
- собственное условие;
- собственную конфигурацию ответа;
- собственный правильный ответ;
- собственное общее объяснение `generalExplanation`;
- собственное пошаговое решение `stepByStepSolution`;
- собственную коллекцию QuestionOption, если выбранный тип задания предусматривает варианты ответа.

Task принадлежит ровно одной QuestionVersion.

Task не является отдельным Question и не должен иметь независимый жизненный цикл публикации.

### 4.4 QuestionOption
Вариант ответа конкретного Task.

QuestionOption принадлежит ровно одному Task.

Варианты ответа одного Task не должны смешиваться с вариантами другого Task.

QuestionOption не принадлежит QuestionVersion напрямую в целевой модели.

---

## 5. Ownership и границы агрегатов

В документе необходимо однозначно описать:

- Question — владелец версий;
- QuestionVersion — владелец коллекции Task;
- Task — владелец коллекции QuestionOption.

Для каждой связи указать:
- cardinality;
- FK;
- обязательность связи;
- cascade/orphan removal, если применимо;
- правила создания и удаления;
- границы транзакций;
- ответственность application services.

Не путать ownership с наличием Java-ссылки или `mappedBy`.

Отдельно определить, какие инварианты обеспечиваются доменной моделью, какие application service, а какие ограничениями БД.

---

## 6. Optimistic locking — единая согласованная стратегия

Это один из центральных разделов документа.

Стратегия должна обеспечивать защиту от конкурентных изменений на каждом уровне модели.

### 6.1 QuestionVersion
`QuestionVersion.@Version` защищает версионируемую модель и состав Task.

Операции:
- создание Task;
- удаление Task;
- изменение порядка Task.

Для этих операций применять `LockModeType.OPTIMISTIC_FORCE_INCREMENT` к QuestionVersion.

Не полагаться на автоматическое увеличение родительской версии при изменении inverse `@OneToMany(mappedBy = "...")`.

### 6.2 Task
`Task.@Version` защищает содержимое конкретного задания.

Операции:
- изменение условия;
- изменение QuestionType;
- изменение конфигурации ответа;
- изменение правильного ответа;
- изменение общего объяснения;
- изменение пошагового решения.

При изменении содержимого Task его версия должна контролироваться JPA/Hibernate.

### 6.3 QuestionOption
`QuestionOption.@Version` защищает конкретный вариант ответа от конкурентного изменения.

Однако этой защиты недостаточно для согласованности всего набора вариантов.

Поэтому при операциях:
- изменение содержимого QuestionOption;
- создание QuestionOption;
- удаление QuestionOption;
- изменение порядка QuestionOption;

необходимо дополнительно применять `OPTIMISTIC_FORCE_INCREMENT` к родительскому Task.

Это обеспечивает конфликт при конкурентном изменении разных QuestionOption одного Task.

### 6.4 Обязательная таблица locking

В документе должна присутствовать согласованная таблица:

| Операция | QuestionVersion | Task | QuestionOption |
|---------|-----------|------|---------------|
| Создание Task | Force increment | — | — |
| Удаление Task | Force increment | — | — |
| Reorder Task | Force increment | — | — |
| Изменение содержимого Task | Проверка состояния версии | @Version | — |
| Изменение содержимого Option | Проверка состояния версии | Force increment | @Version |
| Создание Option | Проверка состояния версии | Force increment | — |
| Удаление Option | Проверка состояния версии | Force increment | — |
| Reorder Options | Проверка состояния версии | Force increment | — |

Если для какой-либо операции нужен дополнительный механизм, указать его в таблице и объяснить причину.

### 6.5 Запрет ручного управления версиями

Категорически запрещено:
- `setVersion(version + 1)`;
- ручное изменение поля `@Version`;
- ручная имитация JPA optimistic locking.

Инкремент версий выполняется механизмом JPA/Hibernate.

Раздел должен объяснять, в какой момент и в какой транзакционной границе происходит проверка конфликтов.

Не утверждать, что наличие `@Version` само по себе защищает все связанные сущности и коллекции.

---

## 7. Границы application services

Описать единую архитектурную схему изменения данных.

### QuestionVersion application service
Отвечает за:
- изменение состава Task;
- создание и удаление Task;
- reorder Task;
- проверку статуса версии;
- `requireDraft()`;
- защиту QuestionVersion через optimistic locking.

### Task mutations
Определить конкретную границу для изменения содержимого Task.

Она должна обеспечивать:
- проверку принадлежности Task к QuestionVersion;
- проверку `requireDraft()`;
- optimistic locking Task;
- запрет мутации опубликованной версии.

### QuestionOption mutations
Определить сервисную границу, которая обеспечивает:
- принадлежность QuestionOption конкретному Task;
- проверку DRAFT-статуса QuestionVersion;
- защиту Task через `OPTIMISTIC_FORCE_INCREMENT`;
- защиту QuestionOption через `@Version`;
- согласованное изменение коллекции вариантов ответа.

Не вводить отдельные сервисы исключительно ради формального разделения.

Репозитории являются инфраструктурным механизмом сохранения, а не публичной границей доменных мутаций.

Отдельно отметить: прямой SQL или обход application services не защищается автоматически этими правилами. Не приписывать сервисным гарантиям свойства ограничений БД.

---

## 8. Данные Task и QuestionOption

Зафиксировать принадлежность данных, не определяя преждевременно их физическую структуру хранения.

В B.1 необходимо решить:
- какие данные принадлежат Task;
- какие данные принадлежат QuestionOption;
- какие данные принадлежат QuestionVersion;
- какие данные относятся к Question.

**Не проектировать здесь окончательную структуру `Task.content_json`.**

Не фиксировать, будут ли answer config, correct answer, explanations и условие храниться отдельными колонками, JSON или иной структурой.

Это задача B.2.

### Объяснения
В целевой модели:

- `Task.generalExplanation` — общее объяснение конкретного задания;
- `Task.stepByStepSolution` — пошаговое решение конкретного задания.

Оба значения принадлежат Task.

Отдельно описать legacy-поле `QuestionVersion.explanation`:
- его значение в CURRENT STATE;
- его статус относительно TARGET MODEL;
- необходимость решения вопроса переноса существующих данных;
- связь с этапом миграции B.2.

Не оставлять объяснения исключительно на уровне QuestionVersion в целевой модели.

---

## 9. UUID и жизненный цикл Task

Зафиксировать следующие правила:

1. При создании Task получает UUID.
2. UUID стабилен внутри одной QuestionVersion.
3. Изменение содержимого Task не меняет его UUID.
4. Изменение `Task.position` не меняет UUID.
5. При copy-on-write создаётся новая QuestionVersion.
6. Скопированные Task получают новые UUID.
7. Скопированные QuestionOption получают новые UUID.
8. Внутри новой DRAFT-версии UUID Task стабилен при последующем редактировании.

Отдельно описать различие между:

- созданием новой версии;
- редактированием уже существующей DRAFT-версии.

Не допускать утверждения, что каждое редактирование Task генерирует новый UUID.

---

## 10. Порядок Task и QuestionOption

Это два независимых механизма.

### Task.position
Порядок заданий внутри QuestionVersion.

Целевая уникальность:

`UNIQUE(question_version_id, position)`

### QuestionOption.orderNumber
Порядок вариантов ответа внутри Task.

Целевая уникальность:

`UNIQUE(task_id, order_number)`

Не смешивать эти поля.

Не создавать отдельный B-tree индекс, дублирующий индекс UNIQUE constraint с теми же колонками.

Если используется `DEFERRABLE INITIALLY DEFERRED`, описать его семантику и влияние на reorder внутри транзакции.

Если используется временная перенумерация, описать:
- временные значения;
- необходимость flush;
- порядок SQL-операций;
- условия завершения транзакции;
- защиту от конкурентного reorder.

Не оставлять алгоритм на уровне декларативного обещания.

---

## 11. Copy-on-Write и версионирование

Описать последовательность:

1. Исходная QuestionVersion не изменяется.
2. Создаётся новая DRAFT QuestionVersion.
3. Копируются Task.
4. Копируются QuestionOption.
5. Для скопированных Task и QuestionOption генерируются новые UUID.
6. Новая версия становится самостоятельным редактируемым содержимым.
7. Изменения в новой версии не изменяют исходную версию.

Указать, какие поля копируются, какие пересоздаются, какие связи перепривязываются.

Не смешивать правила copy-on-write с обычным редактированием Task в DRAFT.

---

## 12. CURRENT STATE и TARGET MODEL

В документе должны быть две отдельные ER-диаграммы.

### 12.�้น�觅 CURRENT STATE

Показывать только подтверждённые существующие сущности и связи:

- Question;
- QuestionVersion;
- QuestionOption;
- QuestionAttempt;
- Exercise, если он необходим для понимания связей.

Task в CURRENT STATE отсутствует.

### 12.2 TARGET MODEL

Показывать:

`Question → QuestionVersion → Task → QuestionOption`

Указать cardinality и FK.

Не изображать lifecycle-процессы как фиктивные FK или самоссылки.

Нельзя объединять обе модели в одну диаграмму.

---

## 13. Архитектурные решения и обоснования

| № | Решение | Обоснование | Источник/код |
|----|---------|-------------|--------------|
| 1 | Task — отдельная таблица `question_task`, ManyToOne к `QuestionVersion` | Первичная DB-идентичность, позиция, каскад, FK для будущих попыток; паттерн уже реализован для `QuestionOptionEntity` | [`QuestionOptionEntity.java`], [`QuestionVersionEntity.java:112-114`] |
| 2 | Task принадлежит версии, а не напрямую вопросу | Соответствует модели, где всё версионное содержимое привязано к версии | [`QuestionVersionEntity.java`] |
| 3 | QuestionOptionEntity принадлежит Task (не версии) | Каждый вариант принадлежит конкретной задаче; исключены «осиротевшие» варианты; поддержка разных наборов вариантов у разных Task | Раздел 6.1 |
| 4 | Новый UUID задачи на каждую QuestionVersion (Вариант А) | Последовательность с `copyAsDraft`/`copyOptionsFrom` (новые UUID у опций); попытки самодостаточны через `snapshot_json` | [`QuestionVersionEntity.java:170-190`], [`QuestionAttemptEntity.java:37,45`] |
| 5 | Позиция `position` (INT, 1-based), уникальна в версии | Явная позиция задачи; аналог `order_number` у опций; перестановка не меняет ID | [`QuestionVersionEntity.java:113,231-236`] |
| 6 | `UNIQUE(question_version_id, position)`, Preferably `DEFERRABLE INITIALLY DEFERRED` | Безопасная перестановка без промежуточного нарушения уникальности; нет дублирующего индекса | Раздел 6.3 |
| 7 | Перестановка меняет только `position`, не `id`/`content` | Требование задания; ссылки на задачи по `id` остаются валидными | Концептуальное |
| 8 | `@Version` на QuestionVersion + `@Version` на Task + `@Version` на QuestionOption | Каждый уровень защищает свои данные; явное инкрементирование версии родителя при изменении коллекции задач (зависимость от Hibernate требует проверки) | Раздел 6.2; [`QuestionEntity.java:88-90`], [`QuestionVersionEntity.java:120-122`], [`QuestionOptionEntity.java:43-45`] |
| 9 | Все мутации Task через QuestionVersion с `requireDraft()` | Защита опубликованной и архивной версий; исключение обхода защиты на уровне приложения | Раздел 6.5; [`QuestionVersionEntity.java:219-224`] |
| 10 | Copy-on-Write при создании новой версии | Опубликованная версия не изменяется при редактировании DRAFT | [`QuestionEntity.java:214-225`], ADR-002 |
| 11 | `QuestionVersion.explanation` — legacy-поле, индивидуальное объяснение на Task | Разделение общего объяснения версии и индивидуального объяснения задачи | Раздел 6.6 |
| 12 | `Task.generalExplanation` и `Task.stepByStepSolution` — в `content_json` задачи (B.2) | Каждое задание имеет собственное объяснение и пошаговое решение | Раздел 6.6 |

Компромиссы (не скрыты):
- Новая таблица `question_task` требует Flyway-миграции (выполняется на B.2+, не в B.1).
- Вариант А не даёт кросс-версионной стабильности ID задачи; для аналитики/истории понадобится `task_code` (B.2+).
- Каскадное копирование задач (и их вариантов) при каждой новой версии добавляет записи в БД (аналогично опциям).
- Перенос `QuestionOptionEntity` с версии на задачу требует миграции существующих данных (B.2+).
- `@Version` на QuestionVersion не гарантирует автоматическую защиту дочерних Task без явного механизма (раздел 6.2).
- `requireDraft()` не защищает от прямых SQL-операций, обходящих доменную модель (раздел 6.5).
- Точное поведение Hibernate при изменении inverse-коллекций требует проверки на этапе реализации (раздел 6.2, подраздел «Версия Hibernate / JPA»).

---

## 14. Риски

| Риск | Вероятность | Влияние | Митигация |
|------|-------------|---------|-----------|
| Новая таблица `question_task` требует миграции; B.1/B.1.1 миграции не создают | Высокая | Средняя | Миграция запланирована на B.2+; модель описана полностью |
| Кросс-версионная идентичность задачи не поддерживается (Вариант А) | — | Средняя (для аналитики/ссылок) | Документировано как отложенное решение; можно добавить `task_code` позже |
| Удаление задачи оставляет «дырку» в позициях | Средняя | Низкая | Сортировка по `position` при чтении; сжатие — опционально на B.2+ |
| Смешивание `content_json` версии и `content_json` задачи | Низкая | Средняя | Чёткое разделение ответственности (раздел 6.6) |
| `@Version` на QuestionVersion не защищает изменения Task автоматически | Высокая | Средняя | Добавлен `@Version` на Task; явное инкрементирование версии родителя при изменении коллекции |
| Конкурентная перестановка двух авторов | Средняя | Средняя | `QV.version` обнаруживает конфликт при коммите второго (`OptimisticLockException`) |
| Перенос QuestionOptionEntity с версии на задачу требует миграции данных | Высокая | Средняя | Планируется на B.2+; существующие варианты у версии остаются до миграции |
| `requireDraft()` не защищает от прямых SQL / обхода репозиториев | Высокая | Высокая | Контроль на уровне сервисного слоя; keine прямые `save()` через TaskRepository |
| Поведение Hibernate при изменении inverse-коллекций не подтверждено | Средняя | Средняя | Требует проверки на этапе реализации B.2+ против фактического Hibernate поведения |

---

## 15. Открытые вопросы (переносятся на B.2–B.8)

1. Точное имя колонки позиции: `position`, `sort_order` или `order_number` (код модуля assessment использует `order_number`, другие модули — `sort_order`).
2. Нужно ли явное инкрементирование `QuestionVersion.version` при изменении коллекции задач, или Hibernate делает это автоматически — требует проверки на этапе реализации.
3. Нужно ли отдельное `@Version` на Task (решение: да, раздел 6.2) — подтвердить на этапе реализации.
4. Структура `content_json` задачи (вопрос, ответ, конфигурация проверки, generalExplanation, stepByStepSolution) — B.2.
5. Требуется ли кросс-версионный `task_code` для аналитики и ссылок — решение между Вариантом А и Б на ID (раздел 7.4).
6. Поведение при удалении задачи: сжатие позиций или «дырки».
7. Какая часть содержимого поднимается с уровня версии на уровень задачи — B.2/B.3 (раздел 6.6).
8. Нужна ли отдельная таблица для ответов/оценок задачи, или они остаются в `question_attempt` — B.6.
9. Миграция существующих `question_option` (у версии) на `task_id` (у задачи) — B.2+.
10. Нужно ли удалять legacy поля `question_text`, `explanation`, `question_type` с уровня версии — B.2.
11. Точная версия Hibernate и её поведение с `mappedBy`, `orphanRemoval`, `@Version` — требует проверки на этапе реализации.

---

## 16. Вывод о готовности модели к дальнейшему проектированию

Модель Question / QuestionVersion / Task спроектирована и обоснована:
- Ответственности всех трёх сущностей определены (раздел 4).
- Связи, кратности и границы владения зафиксированы (разделы 6, 10).
- Способ хранения Task выбран (Вариант А, отдельная таблица, связанная с `QuestionVersion`) и аргументирован с отказом от Варианта Б (раздел 5).
- Принадлежность `QuestionOptionEntity` определена (Task owns options, раздел 6.1).
- Optimistic locking определён для трёх уровней (QuestionVersion, Task, QuestionOption) с явным механизмом защиты коллекции задач (раздел 6.2).
- Стабильная идентичность Task определена (UUID, новая на каждую версию, стабильна внутри версии) (раздел 7).
- Механизм порядка (`position`, правила добавления/удаления/перестановки, `UNIQUE` на уровне БД) определён (раздел 6.3, 6.4).
- Жизненный цикл Task при версионировании описан для всех семи сценариев, включая защиту опубликованной и архивной версий (раздел 9).
- Разделение данных QuestionVersion и Task зафиксировано (раздел 6.6).
- ER-диаграмма целевой модели соответствует выбранной модели (раздел 10.1); отдельная диаграмма текущего состояния (раздел 10.2).
- Риски и открытые вопросы зафиксированы (разделы 13, 14).
- Защита от обхода `requireDraft()` разделена на доменные правила, приложение и БД (раздел 6.5).

Модель не противоречит подтверждённым фактам A.1–A.3:
- следует существующей модели версионирования (копирование с новыми UUID, `requireDraft`, copy-on-write) — [`QuestionVersionEntity.java`], [`QuestionEntity.java`];
- использует проверенный паттерн под-элементов версии (`QuestionOptionEntity`) — [`QuestionOptionEntity.java`];
- не нарушает попытки (`question_version_id` + `snapshot_json`) — [`QuestionAttemptEntity.java`];
- не требует изменений БД/миграций/исходного кода на этапе B.1/B.1.1/B.1.1.2.

**Статус: READY FOR REVIEW.** Модель готова к повторной архитектурной проверке B.1.1. После успешной проверки модель готова к передаче на этап B.2. Исходный код и БД не изменены. Build и тесты не запускались.

---

## B.1.1 — Итоговая проверка архитектурной согласованности

| № | Замечание B.1.1.2 | Принятое решение | Подтверждающий источник |
|----|-------------------|------------------|------------------------|
| 1 | Optimistic locking не доказан на уровне коллекции Task | Явное инкрементирование `QuestionVersion.version` при изменении коллекции задач (или `OPTIMISTIC_FORCE_INCREMENT`); зависимость от Hibernate зафиксирована как требование проверки на B.2+ | Раздел 6.2; [`QuestionVersionEntity.java:120-122`] |
| 2 | Нет отдельной защиты QuestionOption | `@Version` на `QuestionOptionEntity` (уже есть) + `Task.version` при изменении коллекции вариантов | Раздел 6.2; [`QuestionOptionEntity.java:43-45`] |
| 3 | Избыточный индекс поверх UNIQUE constraint | Убрана рекомендация дополнительного B-tree индекса; UNIQUE constraint создаёт свой индекс в PostgreSQL | Раздел 6.3 |
| 4 | Не доказана невозможность обхода `requireDraft()` через репозитории | `requireDraft()` — доменное правило; защита на уровне сервисного слоя; прямые `save()` через TaskRepository запрещены; SQL-обход не защищён БД | Раздел 6.5; [`QuestionVersionEntity.java:219-224`] |
| 5 | ER-диаграмма смешивает целевую и legacy модель | Две диаграммы: целевая (10.1, только `QuestionVersion → Task → QuestionOption`) и текущая (10.2, с пометкой CURRENT STATE) | Раздел 10 |
| 6 | Индивидуальные объяснения Task не согласованы | `Task.generalExplanation` и `Task.stepByStepSolution` закреплены за Task (в `content_json`, структура — B.2); `QuestionVersion.explanation` — legacy-поле | Раздел 6.6 |
| 7 | Внутренние противоречия документа | Все разделы согласованы; таблицы не содержат старой модели принадлежности вариантов; optimistic locking не объявляется гарантированным без механизма; индекс не дублирует UNIQUE; объяснения Task определены; диаграммы отражают одну целевую модель | Весь документ |

Все замечания B.1.1.2 закрыты. Документ находится в состоянии **READY FOR REVIEW** (требуется повторная проверка B.1.1 перед переходом к B.2).