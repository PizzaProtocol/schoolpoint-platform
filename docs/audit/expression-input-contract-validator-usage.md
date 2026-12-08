# Аудит применения `InputContractValidator` для EXPRESSION

## 1. Объект и метод аудита

Проверено текущее рабочее дерево без запуска тестов, сборок, миграций и операций записи в БД.

Контрольное требование из `docs/specifications/expression-v1.md:504` (§11.6 G):

- новые и редактируемые эталоны проверяются по действующим правилам и закрытому whitelist;
- неизменяемые исторические эталоны временно пропускаются без whitelist;
- при редактировании исторического эталона применяются обычные правила.

Source-by-source поиск выполнялся по `backend/src` и `frontend/src` для:

```text
InputContractValidator
ExpressionValidationRequest
ExpressionValidator
validateCorrectAnswer
new ExpressionValidationRequest
```

Файлы из `backend/target` — скомпилированные артефакты и не могут считаться местами вызова в исходном коде; в аудит включены только source-файлы.

## 2. Все найденные места создания и вызова

| Объект | Место | Характер |
|---|---|---|
| `InputContractValidator` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/InputContractValidator.java:30-31` | Объявление `@Component`; production-инстанцирование вручную не найдено |
| `InputContractValidator.validate(ExpressionValidationRequest)` | Там же, `:65-81` | Публичный метод whitelist-проверки; **вызовов вне класса не найдено** |
| `validateCorrectAnswer(String)` | Там же, `:94-124` | Приватный метод; единственный вызов — `:67` |
| `CORRECT_ANSWER_WHITELIST` | Там же, `:40-47` | Legacy-набор `15/10`, `20/2`, `1.5`, `-0.5`, `5/1`, `0/5`; канонические формы проверяются в `:138-196` |
| `ExpressionValidationRequest` | `.../expression/ExpressionValidationRequest.java:38-42` | Record; **созданий в `backend/src/main` не найдено** |
| `new ExpressionValidationRequest(...)` | `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationContractTest.java:30,36,38,45,50,56` | Только тестовые создания |
| `ExpressionValidator` | `.../expression/ExpressionValidator.java:41-50` | Интерфейс; реализаций (`implements ExpressionValidator`) не найдено |
| `package-info.java` | `.../expression/package-info.java:10,15` | Только документация |

**Факт:** `InputContractValidator` не вызывается ни одним production-компонентом. `ExpressionValidationRequest` не создаётся в production-коде. `validateCorrectAnswer()` доступен только внутри самого validator. Тесты не создают `InputContractValidator` и не вызывают его `validate()`.

## 3. Пути передачи `correctAnswer`

### 3.1. Authoring: ручной ввод и «Использовать как ответ»

- Поле ручного ввода записывает строку в state без валидации формата: `frontend/src/features/question-editor/composer/components/panels/AnswerPanel.tsx:182-199`.
- Computed-значение записывается в то же поле `correctAnswer`: `frontend/src/features/question-editor/composer/hooks/useQuestionComposerState.ts:702-724`.
- Для `EXPRESSION` используется scalar-путь: `frontend/src/features/content-studio/exercises/components/questionPayload.ts:83-86`; значение включается в payload после `trim`: `:140-144`.
- Payload собирается в `:147-202`; математический engine при этом не вызывается.
- Frontend-проверка требует только непустого значения: `frontend/src/features/question-editor/composer/utils/validation.ts:38-40`.

### 3.2. Создание нового задания assessment

Цепочка:

```text
POST /api/v1/questions
  → QuestionBankController.createQuestion
  → QuestionBankService.createQuestion
  → QuestionCommandService.createQuestion
  → QuestionContentValidator.validate
  → QuestionContentValidator.applyContent
  → TaskEntity.addOption
  → question_option.text
```

Подтверждения:

- `QuestionBankController.java:99-105`;
- `QuestionBankService.java:27-30`;
- `QuestionCommandService.java:70-130`, проверка `:96`, запись `:114-117`;
- `CreateQuestionRequest.java:38-55` — `@Size(max = 500)` для `correctAnswer`;
- `QuestionContentValidator.java:184-201` — для `EXPRESSION` проверяются только отсутствие options, непустота `correctAnswer`, отсутствие `content` и `sentenceBuilderContent`;
- `QuestionContentValidator.java:259-273` — `task.addOption(correctAnswer, true, 1)`;
- `TaskEntity.java:252-283` — option создаётся как есть; `QuestionOptionEntity.java:198-204` проверяет только неblank-текст.

Whitelist не применяется. `InputContractValidator` не вызывается.

### 3.3. Редактирование существующего задания assessment

Цепочка:

```text
PUT /api/v1/questions/{questionId}/versions/{versionId}
  → QuestionBankController.updateQuestionVersion
  → QuestionBankService.updateQuestionVersion
  → QuestionCommandService.updateQuestionVersion
  → загрузка version
  → QuestionContentValidator.validate
  → version.clearOptions()
  → QuestionContentValidator.applyContent
  → новая question_option с тем же или изменённым текстом
```

Подтверждения:

- `QuestionBankController.java:107-115`;
- `QuestionBankService.java:67-70`;
- `QuestionCommandService.java:133-219`: версия загружается `:136-137`, проверка `:165`, `version.clearOptions()` `:181`, запись `:204-206`;
- состояние формы восстанавливается из правильной опции ответа: `frontend/src/features/question-editor/composer/utils/contentBlocks.ts:153-166`;
- `UpdateQuestionRequest.java:37-54` — `@Size(max = 500)`.

Сервис **не сравнивает** `request.correctAnswer()` со старым значением правильной опции. Старая опция удаляется до записи новой. Поэтому изменённый и неизменный исторический эталон обрабатываются одинаково: как обычный request редактирования. Whitelist не применяется ни к одному из них.

### 3.4. Создание новой версии из опубликованной

- `QuestionBankController.java:118-123`;
- `QuestionBankService.java:72-75`;
- `QuestionVersionService.java:38-43`;
- `QuestionEntity.java:214-225`;
- `QuestionVersionEntity.java:176-188,201-219`;
- `TaskEntity.java:383-408`.

Версия создаётся копированием задач и option-строк. `correctAnswer` не проходит через validator и не сравнивается с источником. Если копируется историческое значение, оно сохраняется без whitelist-проверки; признак «скопированный исторический эталон» в модели отсутствует.

### 3.5. Публикация версии

- `QuestionBankController.java:125` и `QuestionBulkService.java:23-39`;
- `QuestionBankService.java:77-80`;
- `QuestionVersionService.java:45-69`.

Перед публикацией проверяются только:

- `INPUT`, `FILL_IN_BLANKS` — `InputContentValidator`;
- `FILL_GAPS` — `FillGapsDocumentValidator`.

Для `EXPRESSION` проверки нет. `QuestionEntity.publishVersion` меняет только статус (`QuestionEntity.java:248-269`). Whitelist на публикации не применяется; публикация не является компенсирующей проверкой для новых или отредактированных эталонов.

### 3.6. Получение опубликованного задания

Authoring/read path:

- `QuestionQueryService.java:29-56`;
- `QuestionMapper.java:57-107`, включая `:101` — option-строки, в том числе правильный ответ, попадают в `QuestionVersionResponse`.

Ни один из этих методов не вызывает `InputContractValidator` и не применяет whitelist.

Student read path:

- `QuestionAnswerController.java:60-89` — для `EXPRESSION` явно выбрасывается `Unsupported question type for student view`.

### 3.7. Выполнение задания учеником вне snapshot

- `QuestionAnswerController.java:92-125` — `EXPRESSION` явно не поддерживается в `/answer`;
- `SimpleValueQuestionAnswerService.java:107-109,154-171` — service допускает только `SHORT_TEXT` и `NUMBER`.

До `InputContractValidator` управление не доходит.的规则 whitelist для `correctAnswer` не выполняется; математическая проверка EXPRESSION в этом потоке отсутствует.

### 3.8. ExerciseSnapshot V1/V2

Создание:

- `ActivityCommandService.java:191-217`;
- `ProgramDraftFactory.java:295-318`;
- `ExerciseSnapshotFactory.java:117-167,300-353`.

`QuestionOptionEntity.text` копируется в `OptionSnapshot.text` без преобразования (`ExerciseSnapshotFactory.java:210-235,329-352`). ни whitelist, ни `InputContractValidator` в этом пути не участвуют. `buildSnapshotV1()` используется только в тестах; production-пути создают V2.

Чтение snapshot:

- физическое поле — `exercise_references.snapshot JSONB`, `ExerciseReference.java:51-64`;
- десериализация V1/V2 — `StudentExerciseSnapshotService.java:187-224`;
- student-safe представление V1/V2 — `:280-334,360-463`;
- для `EXPRESSION` student-safe view создаёт input-поле, но не раскрывает эталон (`:321-325`, `:451-463`).

Проверка ответа по snapshot:

- `SnapshotQuestionAttemptController.java:59-66`;
- `SnapshotQuestionAttemptService.java:119-195`;
- `EXPRESSION` входит в `UNSUPPORTED_TYPES` (`:104-112`);
- V1 возвращает отрицательный результат для unsupported type (`:232-256`);
- V2 возвращает отрицательный результат для unsupported task type (`:264-287`);
- чтение `OptionSnapshot.text` как correct answer реализовано только для simple-value типов (`:440-486`, `:664-675`).

Вывод: `OptionSnapshot.text` для EXPRESSION может сохраняться в snapshot, но не используется mathematical validator. Whitelist не применяется ни при создании snapshot, ни при его чтении, ни при проверке попытки.

### 3.9. Legacy-хранилище `questions.correct_answer`

- `AdminQuestionController.java:31-42`;
- `AdminQuestionService.java:32-55` (создание), `:57-82` (обновление);
- проверка EXPRESSION только на непустоту: `:149-159`;
- сохранение строки без преобразования: `:207-223`;
- `@Size(max = 500)` в legacy DTO: `CreateQuestionRequest.java:42-43`, `UpdateQuestionRequest.java:42-43`.

Выполнение legacy-вопроса:

- `QuestionService.java:74-100,108-117`;
- `AbstractQuestionFlowProcessor.java:31-57`;
- `ExactQuestionAnswerChecker.java:29-42` — trim + lowercase + точное строковое сравнение.

Whitelist не применяется. Legacy checker может признать ответ неверным, но не проверяет формат эталона.

## 4. Сводная таблица сценариев

| Сценарий | Вызывается `InputContractValidator` | Применяется whitelist | Можно отличить новый / изменённый / неизменённый исторический | Оценка относительно временного PO-решения |
|---|---|---|---|---|
| Создание assessment-задания | Нет | Нет | Новый — по endpoint/сценарию; исторический неприменим | **Несоответствие:** новый эталон не проверяется |
| Редактирование assessment-задания | Нет | Нет | Редактирование известно по endpoint, но changed vs unchanged не определяется | **Несоответствие:** отредактированный эталон не проверяется |
| Создание новой версии копированием | Нет | Нет | Нет маркера provenance | Исторический пропускается; новый/изменённый не проверяется |
| Публикация версии | Нет | Нет | Нет | Проверка отсутствует для всех EXPRESSION |
| Authoring-чтение опубликованной версии | Нет | Нет | Нет | Исторические значения не отклоняются |
| Student view / answer вне snapshot | Нет; EXPRESSION unsupported | Нет | Неприменимо | Etalon не проверяется; тип вообще не выполняется |
| Создание Snapshot V2 | Нет | Нет | Нет | Историческое значение копируется; новые не проверяются |
| Чтение Snapshot V1/V2 | Нет | Нет | Нет provenance эталона | Whitelist не применяется |
| Проверка ответа по Snapshot | Нет | Нет | Неприменимо: EXPRESSION unsupported | Etalon не проверяется; попытка всегда отрицательная |
| Legacy create/update | Нет | Нет | Нет сравнения со старым значением | **Несоответствие:** новые и редактируемые значения не проверяются |
| Legacy student flow | Нет | Нет | Нет | Только точное строковое сравнение |

## 5. Можно ли отличить категории эталона

**Новый эталон:** отличается в create-сценарии по вызову `POST /api/v1/questions` и отсутствию исходной версии.

**Изменённый эталон:** не отличается от неизменного. `QuestionCommandService.updateQuestionVersion` получает полный `UpdateQuestionRequest`, загружает версию, но не сравнивает `request.correctAnswer()` с существующим правильным option перед `clearOptions()` (`QuestionCommandService.java:136-137,165,181,206`).

**Неизменённый исторический эталон:** не имеет явного признака ни в DTO, ни в entity, ни в option, ни в snapshot. Статус `PUBLISHED`, номер версии и `snapshot_schema_version` описывают жизненный цикл задания/снимка, но не происхождение эталонной строки.

Следовательно, текущая архитектура не может применить исключение только к неизменным историческим значениям в момент редактирования. В настоящее время исключение возникает неявно: ни один эталон нигде не проверяется.

## 6. Альтернативные проверки, способные повлиять на исторические значения

| Проверка | Место | Действие | Whitelist? |
|---|---|---|---|
| `@Size(max = 500)` | `CreateQuestionRequest.java:51`, `UpdateQuestionRequest.java:49`, legacy DTO `:42-43` | Отклоняет строки длиннее 500 на create/update | Нет |
| `QuestionContentValidator` | `QuestionContentValidator.java:184-201` | Отклоняет null/blank и некорректные сочетания каналов | Нет |
| `QuestionOptionEntity.validateText` | `QuestionOptionEntity.java:198-204` | Отклоняет null/blank option-текст | Нет |
| `TaskEntity.addOption` | `TaskEntity.java:252-283,301-307` | Проверяет draft, order и поддержку options типом; EXPRESSION разрешён | Нет |
| Frontend validation | `validation.ts:38-40` | Требует непустую строку | Нет |
| `InputContentValidator` | `InputContentValidator.java:197-229` | Проверяет structured `inputs[].correctAnswers` | Нет; для EXPRESSION не вызывается |
| `FillGapsDocumentValidator` | `FillGapsDocumentValidator.java:41-53` | Только FILL_GAPS | Нет |
| `SentenceBuilderContentValidator` | вызывается из `QuestionContentValidator.java:139-160` | Только SENTENCE_BUILDER | Нет |
| `InputAnswerValidator` | `InputAnswerValidator.java:12-16`; вызовы в simple/snapshot service | Проверяет ответ ученика, не эталон | Нет |
| `ExactQuestionAnswerChecker` | `ExactQuestionAnswerChecker.java:29-42` | Точное сравнение ответа с legacy-эталоном | Нет |

Ни одна из найденных альтернатив не реализует whitelist §4.1/§4.3 для `correctAnswer`.

## 7. Ограничения и неустановленные факты

- Аудит выполнялся только по current source tree; тесты и сборки не запускались.
- Вывод «нет вызовов» основан на полнотекстовом поиске по `backend/src` и `frontend/src`; динамический reflection-вызов не проверялся.
- Пакет expression validator является untracked в текущем рабочем дереве; это не меняет вывода об отсутствии вызовов.
- `ExpressionValidator` не имеет реализации, поэтому нельзя подтвердить existence законченного backend math-validation pipeline.
- Фактические production-данные не проверялись; временное PO-решение касается обработки historical values, а не их наличия.
- Не проверялось поведение compiled-артефактов из `backend/target`, так как они не являются source code.
- Тесты expression package создают request, но не проверяют интеграцию validator; их ожидания не должны расцениваться как доказательство runtime-поведения.

## 8. Заключение

**Текущая реализация НЕ соответствует временному PO-решению.**

Конкретные несоответствия:

1. **Создание новых EXPRESSION-эталонов:** whitelist не применяется.
2. **Редактирование EXPRESSION-эталонов:** whitelist не применяется; changed и unchanged historical значения не различаются.
3. **Legacy create/update:** whitelist не применяется.
4. **Публикация, authoring read, snapshot creation/read и student flow:** whitelist не применяется ни к одним значениям.

Для неизменяемых исторических значений результат «whitelist не применяется» формально совпадает с временным исключением, но достигается из-за полного отсутствия validator во всех потоках, а не из-за явного механизма provenance. Из-за этого одновременно пропускаются новые и отредактированные значения. `InputContractValidator` содержит нужный whitelist, но не подключён к authoring, publication, snapshot или student flow и не различает provenance эталона.
