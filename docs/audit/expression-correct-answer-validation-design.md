# Проект механизма валидации `correctAnswer` для EXPRESSION v1

## 1. Краткое описание предлагаемого решения

Предлагается проверять эталонный ответ **только в точках записи при создании и редактировании заданий** и только тогда, когда значение является новым или изменённым.

Основа решения:

1. Действующий whitelist остаётся в `InputContractValidator` без изменений: legacy-набор объявлен в `InputContractValidator.java:40-47`, канонические формы проверяются в `:138-196`.
2. У `InputContractValidator` добавляется узкий публичный метод проверки только `correctAnswer`. Сейчас публичный `validate(request)` проверяет и эталон, и ответ ученика (`InputContractValidator.java:65-80`), а проверка ответа ученика вернёт ошибку для authoring-запроса (`:209-232`). Повторно реализовывать whitelist нельзя.
3. Добавляется тонкий application-компонент `ExpressionReferenceAnswerValidator`, который:
   - знает, является ли операция созданием или обновлением;
   - для обновления сравнивает сохранённое и входящее значения;
   - при необходимости вызывает reference-only метод `InputContractValidator`;
   - преобразует отрицательный результат в существующий `BusinessException`.
4. В путях создания и обновления assessment и legacy вызывается соответствующий метод этого компонента.
5. Пути чтения, публикации, копирования версий и создания/чтения Snapshot **не вызывают** новую проверку.

Классификация эталона определяется не новым persisted-флагом, а контекстом вызова:

| Категория | Определение |
|---|---|
| Новый | Операция создания с целевым типом `EXPRESSION`; сохранённого эталона ещё нет |
| Изменённый | Операция обновления с целевым типом `EXPRESSION`; существующее значение не совпадает со входящим после `trim()` |
| Неизменённый исторический | Операция обновления, оба типа — `EXPRESSION`, и сохранённое значение совпадает со входящим после `trim()` |
| Скопированный без изменений | Копирование версии/задания через существующие copy-методы; проверка не вызывается |

### 1.1. Обязательный инвариант после внедрения

**Инвариант V-1:** после внедрения механизма любая операция, которая создаёт или изменяет `EXPRESSION.correctAnswer`, обязана до записи пройти через `ExpressionReferenceAnswerValidator`, и whitelist-проверка должна завершиться успешно.

Следствия инварианта:

1. Единственными разрешёнными точками записи нового или изменённого скалярного `EXPRESSION.correctAnswer` являются:
   - `QuestionCommandService.createQuestion`;
   - `QuestionCommandService.updateQuestionVersion`;
   - `AdminQuestionService.create`;
   - `AdminQuestionService.update`.
2. Обход этих точек записи запрещён. Прямые вызовы domain-примитивов (`TaskEntity.addOption`, `QuestionVersionEntity.addOption`, `QuestionOptionEntity.setText`) для новых или изменённых EXPRESSION-эталонов не допускаются.
3. Copy-пути могут переносить неизменённый эталон без whitelist-проверки. Если copy-путь когда-либо изменит текст эталона, он перестаёт быть копированием и должен использовать одну из разрешённых точек записи.
4. Обычное чтение, публикация, создание и чтение Snapshot не должны повторно проверять неизменённые исторические значения.
5. Если обнаружен дополнительный production-путь записи, он обязан быть интегрирован в `ExpressionReferenceAnswerValidator` либо явно обоснован как операция копирования неизменённого значения. Допускать неклассифицированные пути записи запрещено.
6. Если изменение статуса эталона нельзя достоверно классифицировать, значение считается изменённым и проходит whitelist.

### 1.2. Семантика сравнения через `trim()`

Для сценария `EXPRESSION → EXPRESSION` при достоверно известном сохранённом значении для принятия решения об изменённости используется сравнение `trim(old) == trim(new)`.

Явно фиксируется:

- если значения совпадают после `trim()`, whitelist не вызывается;
- при таком обновлении сохраняется исходное значение из БД, а не входящая строка;
- пробельные изменения не должны изменять физическое значение исторического эталона;
- при целевом типе `EXPRESSION` и различии значений после `trim()` применяется whitelist;
- сравнение не нормализует, не переписывает и не мигрирует исторические данные.

Основание: frontend отправляет `correctAnswer.trim()` (`questionPayload.ts:140-144`), а reference-only проверка работает с trimmed-значением (`InputContractValidator.java:103,113-121`).  Если сохранённое историческое значение содержит пробелы, повторная отправка того же логического значения через существующий UI не должна автоматически переводить его в разряд редактируемых. Сравнение используется только для классификации; запись должна использовать `stored`, а не `incoming`.

Это технически совместимо с текущими update-потоками:

- assessment: старое значение доступно до `version.clearOptions()` (`QuestionCommandService.java:181`), поэтому решение о сохранении `stored` должно быть принято до очистки, а в `applyContent()` (`QuestionCommandService.java:204-206`) следует передавать выбранное значение;
- legacy: старое значение доступно до setters (`AdminQuestionService.java:67-74`), поэтому при `trim(old) == trim(new)` вызов `setCorrectAnswer()` должен получить `stored`, а не `incoming`.

Правило не меняется без отдельного обоснования.

## 2. Инвентаризация всех production-путей записи `correctAnswer`

Проведён read-only поиск по `backend/src/main` и `frontend/src` по следующим признакам:

```text
correctAnswer
correct_answer
setCorrectAnswer
addOption
clearOptions
copyOptionsFrom
new QuestionOptionEntity
CreateQuestionRequest / UpdateQuestionRequest
```

Отдельно проверены controller, application service, domain-мутаторы, repository save-вызовы, Flyway-миграции, bootstrap/import-компоненты и frontend payload builders.

### 2.1. Найденные пути записи

| № | Путь | Физическое место записи | Принадлежит ли к разрешённой точке валидации |
|---|---|---|---|
| 1 | `QuestionBankController.createQuestion` → `QuestionBankService.createQuestion` → `QuestionCommandService.createQuestion` (`QuestionBankController.java:99-105`, `QuestionBankService.java:27-30`, `QuestionCommandService.java:70-130`) | `question_option.text` через `applyContent` и `task.addOption` (`QuestionContentValidator.java:259-273`) | Да: `QuestionCommandService.createQuestion` |
| 2 | `ActivityController.createQuestionForActivity` → `questionCommandService.createQuestion` (`ActivityController.java:146-184`) | Тот же путь, что и №1 | Да: обходит `QuestionBankService`, но входит в `QuestionCommandService.createQuestion`, поэтому validator на уровне service сработает |
| 3 | `QuestionBankController.updateQuestionVersion` → `QuestionBankService.updateQuestionVersion` → `QuestionCommandService.updateQuestionVersion` (`QuestionBankController.java:107-115`, `QuestionBankService.java:67-70`, `QuestionCommandService.java:133-219`) | `question_option.text`: `clearOptions()` на `:181`, затем `applyContent()` на `:206` | Да: `QuestionCommandService.updateQuestionVersion`, проверка до `:181` |
| 4 | `FillGapsQuestionService.createFillGapsQuestion` → `QuestionBankService.createQuestion` (`FillGapsQuestionService.java:68-86`) | Тот же путь, что и №1 | Не является отдельным путём для EXPRESSION: метод явно отклоняет любой тип, кроме FILL_GAPS (`:70-73`) |
| 5 | `FillGapsQuestionService.updateFillGapsDocument` → `QuestionBankService.updateQuestionVersion` (`FillGapsQuestionService.java:96-117`) | Тот же путь, что и №3 | Не является отдельным путём для EXPRESSION: метод явно отклоняет любой тип, кроме FILL_GAPS (`:99-102`) |
| 6 | `QuestionVersionService.createNewVersion` → `QuestionEntity.createDraftFromCurrent` → `copyAsDraft` → `copyTasksFrom` → `copyOptionsFrom` (`QuestionVersionService.java:38-43`, `QuestionEntity.java:214-225`, `QuestionVersionEntity.java:176-188,201-219`, `TaskEntity.java:383-411`) | Новые UUID options, но текст копируется без изменения (`TaskEntity.java:401-408`) | Нет: разрешённый copy-путь неизменённого эталона |
| 7 | `ProgramDraftFactory.copyQuestions` → `QuestionEntity.addDraftCopyOf` → `copyAsDraft` → `copyTasksFrom` → `copyOptionsFrom` (`ProgramDraftFactory.java:335-357`, `QuestionEntity.java:239-245`) | Тот же механизм копирования | Нет: разрешённый copy-путь неизменённого эталона |
| 8 | `AdminQuestionController.create` → `AdminQuestionService.create` (`AdminQuestionController.java:31-36`, `AdminQuestionService.java:32-55`) | `questions.correct_answer` через `setCorrectAnswer` (`:47`, `:207-223`) | Да: `AdminQuestionService.create` |
| 9 | `AdminQuestionController.update` → `AdminQuestionService.update` (`AdminQuestionController.java:38-42`, `AdminQuestionService.java:57-82`) | `questions.correct_answer` через `setCorrectAnswer` (`:74`, `:207-223`) | Да: `AdminQuestionService.update` |
| 10 | Frontend composer → `buildQuestionPayloadFields` → create/update mutation (`questionPayload.ts:140-144,147-202`, `QuestionComposer.tsx:682-703`) | Непосредственной БД-записи нет; отправляет `correctAnswer` через №1 или №3 | Да: конечный backend service-covered путь |
| 11 | Snapshot creation/serialization (`ActivityCommandService.java:191-217`, `ProgramDraftFactory.java:295-318`, `ExerciseSnapshotFactory.java:210-235,300-353`) | `exercise_references.snapshot`, текст option копируется в `OptionSnapshot.text` | Нет: производный путь копирования; повторная whitelist-проверка запрещена |

### 2.2. Пути, в которых запись `correctAnswer` не обнаружена

| Путь | Результат проверки | Подтверждение |
|---|---|---|
| Assessment `changeQuestionExercise`, `deleteQuestion` | Изменяют exercise/deleted-поля, не меняют `correctAnswer` | `QuestionCommandService.java:221-270` |
| Assessment bulk publish/archive/delete/tags | Не меняют `correctAnswer` | `QuestionBulkService.java:23-80`, `QuestionBankController.java:156-174` |
| Legacy `deactivate` | Изменяет только `active` | `AdminQuestionService.java:84-94` |
| Bootstrap/import | question-related bootstrap/import-компонентов не найдено | `BootstrapCoordinator.java:21-32` содержит только admin synchronization |
| Flyway-миграции | Не создают и не изменяют значения `correctAnswer`; V219 меняет только `task_id` | `V11__create_legacy_questions.sql:25`, `V219__create_task_table_and_migrate_data.sql:99-141` |
| Старый `QuestionDialog` | Не имеет production import и не формирует scalar `correctAnswer` для EXPRESSION | Payload-ветки отправляют только options/content (`QuestionDialog.tsx:240-338`) |
| Другие frontend-редакторы | Работают с structured `content.inputs[].correctAnswers` или PDF fields, не с scalar EXPRESSION `correctAnswer` | `TaskActivityEditor.tsx:151-168`, `ExerciseEditorPage.tsx:386-394,453-460,529-535` |

### 2.3. Таблица покрытия валидацией

| Production-путь записи | Проверка нового или изменённого эталона | Проверка неизменённого исторического эталона | Итог покрытия |
|---|---|---|---|
| Assessment create через `QuestionBankController` | `validateCreate()` в `QuestionCommandService` | Неприменимо | Покрыт |
| Assessment create через `ActivityController` | Тот же вызов на уровне сервиса | Неприменимо | Покрыт |
| Assessment update | `validateUpdate()` в `QuestionCommandService` | Пропуск при `trim(old)==trim(new)` | Покрыт |
| Legacy create | `validateCreate()` в `AdminQuestionService` | Неприменимо | Покрыт |
| Legacy update | `validateUpdate()` в `AdminQuestionService` | Пропуск при `trim(old)==trim(new)` | Покрыт |
| Frontend create/update | Покрыт через backend endpoint | Покрыт через backend endpoint | Покрыт |
| Copy версии `createNewVersion` | Не требуется | Разрешён без проверки | Обоснованное исключение |
| Copy-on-write `ProgramDraftFactory` | Не требуется | Разрешён без проверки | Обоснованное исключение |
| Snapshot creation | Не требуется | Разрешён без проверки | Обоснованное исключение |
| Domain `addOption`/`setText` напрямую | Запрещено инвариантом V-1 | Запрещено как обход классификации | Требуется архитектурный контроль |

## 3. Схемы потоков

### 3.1. Assessment: создание

```text
QuestionComposer / payload builder
  → correctAnswer.trim()
  → POST /api/v1/questions
  → QuestionBankController.createQuestion
  → QuestionBankService.createQuestion
  → QuestionCommandService.createQuestion
  → QuestionContentValidator.validate          // структура, не whitelist
  → ExpressionReferenceAnswerValidator.validateCreate
  → InputContractValidator.validateCorrectAnswerForAuthoring
  → QuestionContentValidator.applyContent
  → QuestionOptionEntity.text
```

Существующие точки:

- payload: `frontend/src/features/question-editor/composer/components/questionPayload.ts:140-144,147-202`;
- controller: `QuestionBankController.java:99-105`;
- service facade: `QuestionBankService.java:27-30`;
- command service: `QuestionCommandService.java:70-130`;
- structural validator: `QuestionCommandService.java:96` и `QuestionContentValidator.java:184-201`;
- запись: `QuestionCommandService.java:114-117` и `QuestionContentValidator.java:259-273`.

Новая проверка размещается после `:96` и до `:117`.

### 3.2. Assessment: редактирование

```text
PUT /api/v1/questions/{questionId}/versions/{versionId}
  → QuestionBankController.updateQuestionVersion
  → QuestionBankService.updateQuestionVersion
  → QuestionCommandService.updateQuestionVersion
  → загрузка version
  → QuestionContentValidator.validate
  → чтение старого correctAnswer из primary task
  → ExpressionReferenceAnswerValidator.validateUpdate(oldType, newType, old, new)
  → выбрать valueToWrite: unchanged ? stored : incoming
  → version.clearOptions()
  → version.applyUpdate()
  → QuestionContentValidator.applyContent(valueToWrite)
  → новая QuestionOption
```

Существующие точки:

- controller: `QuestionBankController.java:107-115`;
- facade: `QuestionBankService.java:67-70`;
- command service: `QuestionCommandService.java:133-219`;
- structural validation: `:165`;
- `clearOptions()`: `:181`;
- `applyUpdate()`: `:192-199`;
- запись нового ответа: `:204-206`.

Старое значение должно быть прочитано **до `clearOptions()`** (`QuestionCommandService.java:181`). После очистки options исходный эталон недоступен в этом сценарии.

Если `validateUpdate()` классифицировал пару как неизменённую, в `applyContent()` (`QuestionCommandService.java:206`) должно быть передано сохранённое значение `stored`. Текущий код передаёт `request.correctAnswer()` (`QuestionCommandService.java:206`, `QuestionContentValidator.java:271-273`), поэтому одного пропуска whitelist недостаточно: без выбора `stored` whitespace-отличие во входящем request изменило бы физическое значение эталона. Это изменение оркестрации является обязательной частью проекта, но не меняет whitelist и не добавляет новую сущность.

### 3.3. Assessment: копирование версии

Существующие пути копирования:

```text
POST /api/v1/questions/{id}/versions
  → QuestionBankService.createNewVersion
  → QuestionVersionService.createNewVersion
  → QuestionEntity.createDraftFromCurrent
  → QuestionVersionEntity.copyAsDraft
  → TaskEntity.copyOptionsFrom
```

и Copy-on-Write:

```text
ProgramDraftFactory.copyQuestions
  → QuestionEntity.addDraftCopyOf
  → QuestionVersionEntity.copyAsDraft
  → TaskEntity.copyOptionsFrom
```

Подтверждения:

- `QuestionBankController.java:118-123`;
- `QuestionBankService.java:72-75`;
- `QuestionVersionService.java:38-43`;
- `QuestionEntity.java:214-225,239-245`;
- `QuestionVersionEntity.java:176-188,201-219`;
- `TaskEntity.java:383-411`;
- `ProgramDraftFactory.java:335-357`.

Эти пути должны остаться без вызова `ExpressionReferenceAnswerValidator`. Текст options копируется как есть (`TaskEntity.java:401-408`), новый UUID option не является признаком редактирования эталона.

### 3.4. Legacy: создание и обновление

Создание:

```text
AdminQuestionController.create
  → AdminQuestionService.create
  → validateContent
  → ExpressionReferenceAnswerValidator.validateCreate
  → resolveCorrectAnswer
  → questions.correct_answer
```

Обновление:

```text
AdminQuestionController.update
  → AdminQuestionService.update
  → сохранить oldType и oldCorrectAnswer
  → validateContent
  → ExpressionReferenceAnswerValidator.validateUpdate
  → выбрать valueToWrite: unchanged ? stored : incoming
  → setQuestionType / setCorrectAnswer(valueToWrite) / остальные setters
  → questions.correct_answer
```

Подтверждения:

- controller: `AdminQuestionController.java:31-41`;
- create: `AdminQuestionService.java:32-55`;
- update: `AdminQuestionService.java:57-82`;
- structural validation: `:37`, `:65` и `:149-159`;
- mutation: `:67-74`;
- сохранение строки: `:47`, `:74` и `:207-223`;
- legacy DTO length: `CreateQuestionRequest.java:42-43`, `UpdateQuestionRequest.java:42-43`.

В legacy update старые `questionType` и `correctAnswer` должны быть сохранены до вызовов setters в `:67-74`.

Если `validateUpdate()` классифицировал пару как неизменённую, `setCorrectAnswer()` должен получить `stored`, а не `incoming`. Текущий код всегда передаёт `resolveCorrectAnswer(...)` с входящим значением (`AdminQuestionService.java:74,207-223`), поэтому без выбора `stored` whitespace-отличие изменило бы физическое значение legacy-эталона. Остальные поля задания продолжают обновляться обычным порядком.

## 4. Механизм различения изменённого и неизменённого эталона

### 4.1. Assessment

Источник старого значения — правильная option primary task:

```text
version.primaryTask()
  → options
  → isCorrect == true
  → getText()
```

Существующие helpers показывают, что это канонический способ получения эталона: `SimpleValueQuestionAnswerService.java:292-307`. В текущем обновлении тот же поиск должен выполняться до `version.clearOptions()` (`QuestionCommandService.java:181`).

Правила классификации:

| Условие | Классификация |
|---|---|
| Create-путь с целевым типом `EXPRESSION` | Новый → whitelist |
| `oldType == EXPRESSION`, `newType == EXPRESSION`, `trim(old) == trim(new)` | Неизменённый исторический → без whitelist |
| `oldType == EXPRESSION`, `newType == EXPRESSION`, значения различаются | Изменённый → whitelist |
| `SHORT_TEXT → EXPRESSION` | Новый EXPRESSION-эталон → whitelist |
| `NUMBER → EXPRESSION` | Новый EXPRESSION-эталон → whitelist |
| Другой старый тип, новый тип `EXPRESSION` | Считается изменённым → whitelist |
| Старый тип `EXPRESSION`, новый тип `SHORT_TEXT` | EXPRESSION-whitelist не применяется; действует структурный контракт `SHORT_TEXT` (`QuestionContentValidator.java:97-114`) |
| Старый тип `EXPRESSION`, новый тип `NUMBER` | EXPRESSION-whitelist не применяется; действует структурный контракт `NUMBER` (`QuestionContentValidator.java:97-114`) |
| Старый тип `EXPRESSION`, новый тип из числа других поддерживаемых целевых типов | Применяется структурный контракт целевого типа; whitelist EXPRESSION не вызывается |
| Старый эталон отсутствует, неоднозначен или не может быть прочитан при целевом типе `EXPRESSION` | Считается изменённым → whitelist |

Последнее правило исключает обход проверки через повреждённые или неполные данные.

### 4.2. Legacy

Источник старого значения — `question.getCorrectAnswer()` до мутации сущности (`AdminQuestionService.java:67-74`).

Правила учитывают поддерживаемые legacy-типы:

- create `EXPRESSION` → whitelist;
- update `EXPRESSION → EXPRESSION` и `trim(old) == trim(new)` → пропуск проверки, в БД сохраняется `stored`;
- update `EXPRESSION → EXPRESSION`, значения различаются после `trim()` → whitelist;
- `SHORT_TEXT → EXPRESSION` и `NUMBER → EXPRESSION` → новый EXPRESSION-эталон проверяется по whitelist;
- `EXPRESSION → SHORT_TEXT` → EXPRESSION-whitelist не применяется; действует контракт legacy `SHORT_TEXT`: непустой `correctAnswer`, отсутствие options (`AdminQuestionService.java:136-145`);
- `EXPRESSION → NUMBER` → EXPRESSION-whitelist не применяется; действует контракт legacy `NUMBER`: непустой `correctAnswer`, отсутствие options (`AdminQuestionService.java:136-145`);
- переходы между другими поддерживаемыми legacy-типами → применяется структурный контракт целевого типа; неподдерживаемые целевые типы отклоняются существующей проверкой (`AdminQuestionService.java:160-167`).

### 4.3. Почему не добавляется persisted-флаг provenance

Флаг «исторический» потребовал бы изменений entity/DTO/API/БД и новых правил миграции. Для временного решения достаточно знать контекста операции и текущего сохранённого значения:

- create и update различаются уже существующими endpoint-ами;
- старое значение доступно в entity до записи;
- пути копирования не проходят через валидатор authoring.

Поэтому persisted-флаг не обязателен и не предлагается.

## 5. Граница валидации

 whitelist-проверка выполняется только здесь:

| Поток | Точка |
|---|---|
| Assessment create | `QuestionCommandService.java:96` → сразу после structural validation |
| Assessment update | `QuestionCommandService.java:165` → после structural validation, до `clearOptions()` на `:181` |
| Legacy create | `AdminQuestionService.java:37` → после `validateContent` |
| Legacy update | `AdminQuestionService.java:65` → после `validateContent`, до мутации на `:67` |

 whitelist-проверка **не выполняется** в следующих путях:

| Путь | Подтверждение |
|---|---|
| Authoring read | `QuestionQueryService.java:29-56`, `QuestionMapper.java:57-107` |
| Publish | `QuestionVersionService.java:45-69`, `QuestionBulkService.java:23-39` |
| Snapshot creation | `ActivityCommandService.java:191-217`, `ProgramDraftFactory.java:295-318` |
| Snapshot serialization | `ExerciseSnapshotFactory.java:117-167,210-235,300-353` |
| Snapshot read | `StudentExerciseSnapshotService.java:187-224,280-334,360-463` |
| Student answer outside snapshot | `QuestionAnswerController.java:60-125` — `EXPRESSION` unsupported |
| Snapshot answer check | `SnapshotQuestionAttemptService.java:104-112,232-256,264-287` — `EXPRESSION` unsupported |
| Legacy student flow | `QuestionService.java:74-100`, `AbstractQuestionFlowProcessor.java:31-57` |

Это обязательное условие: повторная проверка при чтении или создании snapshot применила бы whitelist к неизменённым историческим значениям и нарушила временное PO-решение.

## 6. Взаимодействие с существующими валидаторами

### 6.1. `QuestionContentValidator`

Остаётся generic structural validator:

- EXPRESSION: options/content/sentenceBuilderContent запрещены, `correctAnswer` должен быть непустым (`QuestionContentValidator.java:184-201`);
- запись эталона как правильной option выполняется в `:259-273`.

В whitelist-логику он не добавляется. Причина: у него нет сведений о новом/изменённом/историческом эталоне, а один и тот же метод вызывается create и update (`QuestionCommandService.java:96,165`).

### 6.2. `InputContractValidator`

Остаётся единственным источником whitelist-правил:

- legacy-set: `InputContractValidator.java:40-47`;
- проверка длины и пустоты: `:94-111`;
- canonical-form logic: `:113-121,138-196`.

Требуется добавить публичный reference-only entry point, например:

```text
ExpressionValidationResult validateCorrectAnswerForAuthoring(String correctAnswer)
```

Он должен делегировать существующему приватному `validateCorrectAnswer()` (`:94-124`) и не проверять `studentAnswer`.

Почему нельзя вызывать текущий `validate(ExpressionValidationRequest)`:

- он всегда проверяет и эталон, и ответ ученика (`:65-80`);
- при отсутствии student answer вернёт `MISSING_STUDENT_ANSWER` (`:209-216`);
- запрос на редактирование эталона не содержит ответа ученика.

`ExpressionValidationRequest` и `ExpressionValidator` остаются без изменений.

### 6.3. `ExpressionReferenceAnswerValidator`

Новый тонкий компонент необходим, чтобы:

- не дублировать whitelist в assessment и legacy;
- централизовать сравнение old/new и правила типов;
- единообразно преобразовать `ExpressionValidationResult` в `BusinessException`;
- оставить `QuestionContentValidator` свободным от provenance-логики.

Предлагаемый контракт:

```text
void validateCreate(QuestionType type, String incoming)
boolean validateUpdate(QuestionType oldType, QuestionType newType,
                       String stored, String incoming)
```

Внутри:

```text
if newType != EXPRESSION → return false
if oldType == EXPRESSION and stored != null and trim(stored) == trim(incoming) → return true
call inputContractValidator.validateCorrectAnswerForAuthoring(incoming)
if result != null → throw BusinessException
return false
```

## 7. Необходимые изменения архитектуры и обоснование

| Изменение | Обоснование |
|---|---|
| Добавить reference-only метод в `InputContractValidator` | Сейчас доступен только общий `validate()`, который требует student answer (`InputContractValidator.java:65-80,209-216`) |
| Добавить `ExpressionReferenceAnswerValidator` | Одинаковая политика нужна assessment и legacy; дублирование приведёт к расхождению whitelist и правил изменения |
| Вызвать validator в `QuestionCommandService.createQuestion` | Иначе новые assessment-эталоны не проверяются |
| Вызвать validator в `QuestionCommandService.updateQuestionVersion` до `clearOptions()` | Иначе изменённые эталоны не проверяются, а старое значение становится недоступным после `:181` |
| Прочитать старый correctAnswer из primary task в update | Сейчас старое значение не сохраняется и не сравнивается (`QuestionCommandService.java:133-219`) |
| Возвращать из `validateUpdate()` признак неизменённости и передавать в запись `stored` при `trim(old) == trim(new)` | Без этого assessment `applyContent()` и legacy `setCorrectAnswer()` запишут входящую строку и физически изменят пробелы исторического эталона |
| Вызвать validator в `AdminQuestionService.create/update` | Legacy-поток хранит отдельный `questions.correct_answer` (`AdminQuestionService.java:32-82`) |
| Сохранить oldType/oldCorrectAnswer до legacy setters | После `:67-74` исходное состояние недоступно |
| Не добавлять валидатор в пути чтения, публикации, snapshot и копирования | Иначе неизменённые исторические значения будут проверяться повторно |
| Не менять DTO/API/БД/миграции | Create/Update запросы уже содержат `correctAnswer`, а старое значение доступно из сущности |
| Не менять whitelist | Требуется только подключить существующие правила (`InputContractValidator.java:40-47,94-196`) |
| Зафиксировать инвариант V-1 и запрет обхода разрешённых точек записи | Проверка на уровне сервиса не защищает от будущего прямого вызова domain-мутаторов или нового контроллера/сервиса без вызова валидатора |
| Сохранить общую проверку на уровне сервиса для `ActivityController.createQuestionForActivity` | Endpoint уже вызывает общий `QuestionCommandService.createQuestion`; отдельная точка валидации не требуется (`ActivityController.java:146-184`) |
| Не добавлять валидатор в пути копирования, создания версии и snapshot | Эти пути переносят неизменённый текст; повторная проверка нарушила бы временное PO-решение |

## 8. Риски, ограничения и нерешённые вопросы

### Риски и неустранённые ограничения

1. **Сравнение после `trim()`**. Изменение только пробелов не считается изменением эталона. Это зафиксированная семантика, не нормализация данных. Без обязательной записи `stored` whitespace-отличие изменило бы физический текст; поэтому выбор `stored` является частью обязательной оркестрации обновления.
2. **Обход через domain-мутаторы**. `TaskEntity.addOption`, `QuestionVersionEntity.addOption` и `QuestionOptionEntity.setText` остаются низкоуровневыми mutation API (`TaskEntity.java:252-283`, `QuestionVersionEntity.java:257-260`, `QuestionOptionEntity.java:128-134`). В текущем production-коде прямых caller для новых/changed EXPRESSION-эталонов кроме guarded `applyContent` не найдено, но будущие caller должны быть запрещены инвариантом V-1. Для более жёсткой compile-time гарантии потребуется отдельно ограничить видимость этих API; в минимальный проект это не входит.
3. **Отсутствие или неоднозначность старого option**. В assessment update может быть несколько правильных options или ни одного. Такое состояние должно считаться изменённым и проходить whitelist, иначе можно обойти проверку.
4. **Смена типа вопроса**. Для `SHORT_TEXT` и `NUMBER` `correctAnswer` обязателен (`QuestionContentValidator.java:97-114`, `AdminQuestionService.java:136-145`); он не должен отсутствовать. Переходы `EXPRESSION → SHORT_TEXT/NUMBER` не вызывают EXPRESSION-whitelist и подчиняются контракту целевого типа. Переходы `SHORT_TEXT/NUMBER → EXPRESSION` создают новый EXPRESSION-эталон и требуют whitelist. Для типов, где `correctAnswer` запрещён, отсутствие поля проверяется соответствующими ветками `QuestionContentValidator.java:79-96,116-181`.
5. **Legacy derived answer**. Для choice-типов legacy `correctAnswer` выводится из options (`AdminQuestionService.java:207-223`), но whitelist применяется только когда новый тип `EXPRESSION`.
6. **Существующие Snapshot**. Изменение не исправляет и не перепроверяет уже созданные snapshot; это соответствует требованию не выполнять проверку при чтении.
7. **Внешние записи в БД**. Инвентаризация охватывает application code и migrations. Прямые SQL/административные изменения вне приложения не контролируются этим механизмом.
8. **Будущие production-пути**. Новый endpoint, admin-импорт или внутренний сервис, который пишет `correctAnswer`, должен быть добавлен в coverage table до выхода в production; иначе инвариант V-1 нарушается.
9. **Текущая незавершённость validators**. В проверенном рабочем дереве package expression validator является untracked, а `ExpressionValidator` не имеет реализаций. Проект решения предполагает, что reference-only метод станет частью Baseline перед реализацией.
10. **Production-данные**. Инвентаризация исторических значений остаётся открытой; решение не зависит от фактического состава, но не закрывает F-09.
11. **Формальная проверка отсутствия path**. Отсутствие дополнительных caller установлено поиском по current source tree; CI/architecture rule, предотвращающая появление прямых обходов, не проектировалась в этой задаче.

### Ограничения

- Решение не определяет окончательную политику для исторических значений вне whitelist.
- Решение не добавляет окончательные параметры resource guard, проверки глубины AST или математический parser/evaluator.
- Решение не меняет текущую поддержку EXPRESSION в student flow; этот тип остаётся неподдерживаемым в `/answer` и snapshot evaluator.
- Подход опирается на полный `UpdateQuestionRequest`, который уже используется assessment API (`UpdateQuestionRequest.java:37-54`).

### Нерешённые PO-вопросы

- Окончательная политика обработки исторических значений вне whitelist.
- Категории результата для невычисляемых исторических значений.
- Необходимость миграции исторических значений.
- Критерии завершения инвентаризации и повторного PO-решения.

Все они уже зафиксированы в `docs/specifications/expression-v1.md:504` и настоящим проектом не закрываются.

## 9. Соответствие требованиям временного PO-решения

| Требование | Как обеспечивается | Статус |
|---|---|---|
| Новые `correctAnswer` проверяются по whitelist | `validateCreate()` вызывается в assessment create и legacy create | Соответствует |
| Изменённый historical `correctAnswer` проверяется | `validateUpdate()` сравнивает старое и новое значение; при различии вызывается whitelist | Соответствует |
| Неизменённый historical `correctAnswer` пропускается | `validateUpdate()` не вызывает whitelist при том же типе и равном trimmed-значении; в запись передаётся `stored` | Соответствует |
| Копирование версии не считается редактированием | Copy-пути не вызывают validator; `copyOptionsFrom` копирует текст как есть | Соответствует |
| Учитывается assessment-поток | Точки в `QuestionCommandService` create/update | Соответствует |
| Учитывается legacy-поток | Точки в `AdminQuestionService` create/update | Соответствует |
| Нет повторной проверки при чтении | Мappers/services чтения не вызывают validator | Соответствует |
| Нет повторной проверки при публикации | Publish services не вызывают validator | Соответствует |
| Нет повторной проверки при создании/чтении Snapshot | Snapshot factory и reader не вызывают validator | Соответствует |
| Whitelist не расширяется | Используется существующий `InputContractValidator` без изменений правил | Соответствует |
| Временное PO-решение не изменяется | Окончательная политика исторических значений остаётся открытой | Соответствует |
| Все найденные production-пути записи покрыты | 4 разрешённые точки на уровне сервисов; альтернативный `ActivityController` использует тот же сервис создания; пути копирования и snapshot обоснованно исключены | Соответствует при соблюдении инварианта V-1 |
| Обход новых/изменённых значений запрещён | Инвариант V-1 требует интеграции любого дополнительного пути записи или обоснования его как копирования | Соответствует как архитектурное требование |

## 10. Заключение

**Предложенная архитектура охватывает все найденные production-пути записи `EXPRESSION.correctAnswer` и позволяет выполнить временное PO-решение без повторной валидации неизменённых исторических значений.**

Покрытие безопасно при одновременном соблюдении четырёх условий:

1. whitelist-проверка размещается в четырёх разрешённых точках на уровне сервисов: создание и обновление в assessment и legacy;
2. инвариант V-1 запрещает любой обход этих точек и требует интеграции каждого нового пути записи;
3. при `trim(old) == trim(new)` обновление записывает `stored`, а не `incoming`;
4. пути копирования, создания версии, snapshot, чтения и публикации остаются вне проверки и переносят эталон без изменения текста.

Если любой новый production-путь записи появится без интеграции в `ExpressionReferenceAnswerValidator` и без обоснования как копирование неизменённого значения, решение станет небезопасным. Проект не закрывает F-09 и не принимает окончательную политику обратной совместимости.
