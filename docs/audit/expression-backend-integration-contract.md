# Backend Integration Contract: EXPRESSION v1 in Student Answer Flow

**Статус:** утверждённый интеграционный контракт — основание для реализации
**Источник истинны:** текущий исходный код + `docs/specifications/expression-v1.md`
**Внедрение:** документ не содержит реализационного кода; его изменение не означает, что реализация уже выполнена

---

## 1. Executive Summary

EXPRESSION v1 должен быть интегрирован в поток проверки ответов ученика (Student Answer Flow) как отдельный тип вопроса `EXPRESSION`, аналогично `SHORT_TEXT`/`NUMBER`, но со своей логикой математической проверки через `ExpressionValidator`.

Ключевые принципы:
- Ошибки конфигурации эталона (`MISSING_CORRECT_ANSWER`, `INVALID_CANONICAL_FORMAT`, `CORRECT_ANSWER_TOO_LONG`) → HTTP 500, без создания attempt.
- Ошибка отсутствия ответа ученика (`MISSING_STUDENT_ANSWER`) → HTTP 400, без создания attempt.
- Математические результаты (`VERIFIED`, `NOT_VERIFIED`, `INVALID_SYNTAX`, `NON_EVALUABLE`) → создаются attempts с 0 или полными баллами, публичный feedback подчиняется `AnswerFeedbackModePolicy`.
- `diagnosticInfo` логируется на сервере, но не попадает в HTTP-ответ.
- **Утверждённые решения PO:** в `InputAnswerResult` добавляется поле `publicErrorCode`; в `InputEvaluationStatus` добавляются значения `INVALID_SYNTAX` и `NON_EVALUABLE`. Публичный каталог `ExpressionPublicErrorCode` из четырёх кодов (`EMPTY_ANSWER`, `INVALID_FORMAT`, `EXPRESSION_TOO_LONG`, `NON_EVALUABLE`) с утверждённой таблицей соответствий `ExpressionStudentErrorCode → ExpressionPublicErrorCode`.

---

## 2. Current Architecture

### 2.1 Question types

`QuestionType` enum — `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionType.java` — уже содержит `EXPRESSION`, классифицируемый как **Simple Value** тип (рядом с `SHORT_TEXT`, `NUMBER`). Для Simple Value типов хранилище — поле `correctAnswer` в единственной correct-опции `QuestionOptionEntity` (position = 1) primary task. `contentJson` и `options` должны быть null/пустыми.

### 2.2 QuestionAnswerController

`backend/src/main/java/ru/ildar/schoolpoint/assessment/controller/QuestionAnswerController.java`:
- `GET /api/v1/questions/{questionId}/student` — маршрутизирует по `QuestionType`: INPUT/FILL_GAPS/FILL_IN_BLANKS → `InputQuestionAnswerService`; SHORT_TEXT/NUMBER → `SimpleValueQuestionAnswerService`; остальные → `BusinessException` (400).
- `POST /api/v1/questions/{questionVersionId}/answer` — та же маршрутизация. Проверяет совпадение `questionVersionId` в path и body.

### 2.3 SimpleValueQuestionAnswerService

`backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/SimpleValueQuestionAnswerService.java`:
- Поддерживает только `SHORT_TEXT` и `NUMBER` (явная проверка в `getStudentQuestion` и `submitAnswer`).
- Извлекает `correctAnswer` из `primaryTask()` (единственная correct-опция) через `extractCorrectAnswer()`.
- Валидирует ответ через `InputAnswerValidator` (TEXT или NUMBER).
- Сохраняет `QuestionAttemptEntity` с `correct` и `earnedPoints`.
- Применяет `AnswerFeedbackModePolicy.applyPolicy()` перед возвратом клиенту.

### 2.4 InputQuestionAnswerService

`backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/InputQuestionAnswerService.java`:
- Поддерживает INPUT, FILL_GAPS, FILL_IN_BLANKS.
- Использует `content_json` (структурированный контент), а не `correctAnswer`.
- Проверяет каждый input независимо.

### 2.5 Entities

- `QuestionEntity` — aggregate root, имеет `getPublishedVersion()`, `getExercise()`.
- `QuestionVersionEntity` — содержит `questionType`, `points`, `answerFeedbackMode`, `content_json`, `tasks`, `status`. Создаёт primary task (position=1) в конструкторе.
- `TaskEntity` — содержит `taskType`, `content`, `contentJson`, `generalExplanation`, `options`.
- `QuestionOptionEntity` — `text`, `isCorrect`, `orderNumber`. Для EXPRESSION correct-опция хранит `correctAnswer`.
- `QuestionAttemptEntity` — `studentId`, `questionVersionId`, `answerJson`, `snapshotJson`, `correct` (Boolean, nullable), `earnedPoints` (Integer, nullable).

### 2.6 AnswerFeedbackModePolicy

`backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/AnswerFeedbackModePolicy.java`:
- `applyPolicy(realResult, mode, assignmentCompleted)` — маскирует вердикт (`correct`, `earnedPoints`, `evaluationStatus`, `inputStatuses`, `publicErrorCode`) в зависимости от режима и состояния завершения работы.
- `IMMEDIATE` — pass-through (полный результат).
- `AFTER_COMPLETION` — маскирует до `assignmentCompleted == true`.
- `CREATOR_ONLY` — всегда маскирует: `evaluationStatus` = PENDING, `inputStatuses` = HIDDEN, `correct` = null, `earnedPoints` = null, `publicErrorCode` = null, `explanation` = null.
- `discloseExplanation()` — объяснение открывается только после завершения работы и только не в CREATOR_ONLY.

### 2.7 InputAnswerResult

`backend/src/main/java/ru/ildar/schoolpoint/assessment/application/dto/InputAnswerResult.java`:
- Поля: `questionVersionId`, `evaluationStatus` (QuestionEvaluationStatus), `inputStatuses` (Map<String, InputEvaluationStatus>), `correct` (Boolean), `earnedPoints` (Integer), `maxPoints` (int), `assignmentCompleted` (boolean), `explanation` (String).
- **Решение PO:** добавить отдельное поле `publicErrorCode` типа `String`. В текущем коде DTO такого поля ещё нет; §5.2 описывает целевой контракт после реализации решения PO.

### 2.8 Enums

- `QuestionEvaluationStatus` — EVALUATED, PENDING, NOT_EVALUATED.
- `InputEvaluationStatus` — CORRECT, INCORRECT, HIDDEN, NOT_EVALUATED; **решение PO:** добавить `INVALID_SYNTAX` и `NON_EVALUABLE` (в текущем коде enum этих значений ещё нет). При скрытом результате оба новых значения маскируются в `HIDDEN` (§6).
- `AnswerFeedbackMode` — CREATOR_ONLY, IMMEDIATE, AFTER_COMPLETION.

### 2.9 ExpressionValidator и связанные типы

- `ExpressionValidator` — `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidator.java` — интерфейс, `validate(ExpressionValidationRequest)` → `ExpressionValidationResult`.
- `ExpressionValidationRequest` — `correctAnswer` (String), `studentAnswer` (String).
- `ExpressionValidationResult` — статусы: VERIFIED, NOT_VERIFIED, INVALID_CONTRACT, INVALID_SYNTAX, NON_EVALUABLE; поля `studentErrorCode`, `contractErrorCode`, `diagnosticInfo`.
- `ExpressionContractException` — для ошибок эталона (MISSING_CORRECT_ANSWER, INVALID_CANONICAL_FORMAT, CORRECT_ANSWER_TOO_LONG) → HTTP 500.
- `ExpressionRequestException` — для MISSING_STUDENT_ANSWER → HTTP 400.
- `ErrorCodeHttpStatusResolver` — маппинг кодов на HTTP-статусы (уже обновлён).

### 2.10 InputContractValidator

`backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/InputContractValidator.java`:
- Проверяет `correctAnswer`: null/blank → `MISSING_CORRECT_ANSWER` (INVALID_CONTRACT); длина > 500 после trim → `CORRECT_ANSWER_TOO_LONG` (INVALID_CONTRACT); не в whitelist (canonical §4.1 + legacy §4.3) → `INVALID_CANONICAL_FORMAT` (INVALID_CONTRACT).
- Проверяет `studentAnswer`: null → `MISSING_STUDENT_ANSWER` (INVALID_CONTRACT); blank → `EMPTY_ANSWER` (INVALID_SYNTAX); длина > 1000 после trim → `EXPRESSION_TOO_LONG` (INVALID_SYNTAX).
- Возвращает `null` если контракт валиден — дальнейшая обработка передаётся в `ExpressionValidator` implementation.

---

## 3. EXPRESSION Integration Point

### 3.1 Маршрутизация

EXPRESSION должен маршрутизироваться в `QuestionAnswerController` аналогично SHORT_TEXT/NUMBER — через dedicated-сервис или отдельную ветку обработки.

**Рекомендация:** создать отдельную ветку обработки (не расширять `SimpleValueQuestionAnswerService`), потому что:
- `SimpleValueQuestionAnswerService` жёстко привязан к `InputAnswerValidator` (TEXT/NUMBER) и к логике "все или ничего" для одного поля.
- EXPRESSION требует вызова `ExpressionValidator`, который возвращает типизированный `ExpressionValidationResult` с 5 статусами, а не булево `isCorrect`.
- Расширение `SimpleValueQuestionAnswerService` потребует добавления зависимостей и условной логики, что нарушит принцип единственной ответственности.

**Классы и методы:**
- `QuestionAnswerController.getStudentQuestion()` — добавить ветку `type == QuestionType.EXPRESSION`.
- `QuestionAnswerController.submitAnswer()` — добавить ветку `type == QuestionType.EXPRESSION`.
- Нужно либо novoе dedicated-сервис (например, `ExpressionQuestionAnswerService`), либо вынести логику в отдельный компонент.

### 3.2 Извлечение эталона

Эталон `correctAnswer` хранится в `QuestionOptionEntity.text` с `isCorrect=true` в primary task (position = 1) `QuestionVersionEntity`. Метод `extractCorrectAnswer(TaskEntity)` в `SimpleValueQuestionAnswerService` уже реализует этот паттерн: фильтрует опции по `isCorrect`, требует ровно одну, возвращает `text`.

Для EXPRESSION та же логика применима: `version.primaryTask()` → `task.getOptions().stream().filter(QuestionOptionEntity::isCorrect)` → ровно одна → `getText()`.

### 3.3 Валидация эталона и ответа

Интеграционный сервис выполняет **один вызов** `ExpressionValidator.validate(ExpressionValidationRequest)` для пары `correctAnswer` / `studentAnswer`. Отдельного предварительного вызова `InputContractValidator.validate()` из сервиса не требуется и не выполняется.

`ExpressionValidatorImpl` самостоятельно вызывает `InputContractValidator.validate(request)` первым шагом своего `validate()`:
- если он вернул `ExpressionValidationResult` (не `null`), реализация немедленно возвращает этот результат, и математическая проверка не выполняется;
- если он вернул `null`, реализация продолжает разбор, вычисление и сравнение.

`InputContractValidator` **не выбрасывает** `ExpressionContractException` или `ExpressionRequestException`. Он возвращает `ExpressionValidationResult` со статусом `INVALID_CONTRACT` и заполненным `contractErrorCode` (`MISSING_CORRECT_ANSWER`, `INVALID_CANONICAL_FORMAT`, `CORRECT_ANSWER_TOO_LONG`, `MISSING_STUDENT_ANSWER`), статусом `INVALID_SYNTAX` для пустого/слишком длинного ответа ученика или `null`, если входной контракт валиден.

#### 3.3.1 Преобразование `INVALID_CONTRACT` в HTTP-исключения

Интеграционный сервис анализирует `contractErrorCode` результата со статусом `INVALID_CONTRACT` и преобразует его в исключение. Новые коды ошибок не вводятся.

| `contractErrorCode` | Исключение | HTTP | Attempt | Points |
|---|---|---|---|---|
| `MISSING_CORRECT_ANSWER` | `ExpressionContractException` | 500 | не создаётся | не начисляются |
| `INVALID_CANONICAL_FORMAT` | `ExpressionContractException` | 500 | не создаётся | не начисляются |
| `CORRECT_ANSWER_TOO_LONG` | `ExpressionContractException` | 500 | не создаётся | не начисляются |
| `MISSING_STUDENT_ANSWER` | `ExpressionRequestException` | 400 | не создаётся | не начисляются |

Для всех четырёх случаев:
- attempt не создаётся, points не начисляются;
- результат **не обрабатывается как обычный математический результат** — не строится `InputAnswerResult`, не применяется `AnswerFeedbackModePolicy`;
- `diagnosticInfo` из `ExpressionValidationResult` передаётся в конструктор соответствующего исключения для серверного логирования и **не раскрывается клиенту**.

---

## 4. Input Contract

### 4.1 Запрос

Использовать существующий `SubmitInputAnswerRequest`:
```java
public record SubmitInputAnswerRequest(
        @NotNull UUID questionVersionId,
        @NotNull @NotEmpty Map<String, String> answers
)
```

Для EXPRESSION (один скалярный ответ):
- `questionVersionId` — версия EXPRESSION вопроса.
- `answers` — должен содержать ключ `"answer"` со строкой ответа ученика.

### 4.2 Поведение для различных вариантов `answers`

| Случай | Поведение | Основание |
|--------|-----------|-----------|
| Ключ `"answer"` отсутствует | `ExpressionRequestException(MISSING_STUDENT_ANSWER)` — HTTP 400 | `studentAnswer` null → `INVALID_CONTRACT` по `InputContractValidator` |
| `answers.get("answer")` == null | `ExpressionRequestException(MISSING_STUDENT_ANSWER)` — HTTP 400 | `studentAnswer` null → `INVALID_CONTRACT` по `InputContractValidator` |
| `answers` пустая карта | `@NotEmpty` на уровне DTO → 400 (Bean Validation) | `SubmitInputAnswerRequest.answers` помечен `@NotEmpty` |
| `answers` содержит дополнительные ключи (включая `"answer") | **Открытый вопрос** — существующий код не регламентирует лишние ключи для EXPRESSION | Нет явного правила в коде или спецификации |
| `answers` содержит `"answer"` + дополнительные ключи | **Открытый вопрос** — существующий код не регламентирует | Нет явного правила в коде или спецификации |

**Обоснование:** `SimpleValueQuestionAnswerService.submitAnswer()` требует ровно один ключ `"answer"` (бросает `BusinessException` иначе), но это поведение specificalно для SHORT_TEXT/NUMBER и не переносится на EXPRESSION без отдельного решения. Спецификация EXPRESSION v1 (§7.1-7.2) не определяет формат ключей/каналов передачи.

### 4.3 Get student question

`GET /api/v1/questions/{questionId}/student` для EXPRESSION возвращает:
- `questionVersionId` — для последующей отправки ответа.
- Текст вопроса, тип, баллы, режим feedback, статус завершения работы.
- Не возвращает `correctAnswer` (уже не возвращается для SHORT_TEXT/NUMBER).

---

## 5. Mathematical Result Contract

### 5.1 Использование `InputAnswerResult` для EXPRESSION

**Да, с учётом утверждённых решений PO:**

После реализации решений PO `InputAnswerResult` содержит поля, применимые к EXPRESSION:
- `questionVersionId` — да.
- `evaluationStatus` — да (EVALUATED для всех математических результатов EXPRESSION).
- `inputStatuses` — одна запись `"answer"`; для `INVALID_SYNTAX` и `NON_EVALUABLE` используются отдельные значения `InputEvaluationStatus`, при скрытом результате — `HIDDEN`.
- `correct` — да (true для VERIFIED, false для NOT_VERIFIED/INVALID_SYNTAX/NON_EVALUABLE).
- `earnedPoints` — да (полные баллы для VERIFIED, 0 для остальных).
- `maxPoints` — да.
- `assignmentCompleted` — да.
- `explanation` — да, подчиняется `AnswerFeedbackModePolicy`.
- `publicErrorCode` — новое поле по решению PO; источник и правила маскирования — §5.2 и §6.4.

**Нюансы:**
- `INVALID_SYNTAX` и `NON_EVALUABLE` — математические статусы; по решению PO они получают отдельные значения `InputEvaluationStatus`, а не `INCORRECT`. Оба дают 0 points.
- `evaluationStatus` для EXPRESSION всегда `EVALUATED` (оценка всегда проводится, даже если результат — ошибка синтаксиса), в отличие от `NOT_EVALUATED` для всех NO_EVALUATION inputs.
- Текущие `InputAnswerResult` и `InputEvaluationStatus` в исходном коде ещё не содержат решений PO; контракт ниже описывает целеповедение, а не факт реализации.

### 5.2 Математические статусы и их маппинг

Значения `inputStatuses["answer"]` и `publicErrorCode` указаны **до применения** `AnswerFeedbackModePolicy`; при скрытом результате они маскируются (§6).

**Утверждённая таблица соответствий `ExpressionStudentErrorCode → ExpressionPublicErrorCode`** (по решению PO):

| ExpressionStudentErrorCode | ExpressionPublicErrorCode | Категория |
|---|---|---|
| `EMPTY_ANSWER` | `EMPTY_ANSWER` | Исправляемая ошибка выражения |
| `INVALID_FRACTION` | `INVALID_FORMAT` | Исправляемая ошибка выражения |
| `UNEXPECTED_TOKEN` | `INVALID_FORMAT` | Исправляемая ошибка выражения |
| `MISSING_PARENTHESIS` | `INVALID_FORMAT` | Исправляемая ошибка выражения |
| `AST_DEPTH_EXCEEDED` | `INVALID_FORMAT` | Исправляемая ошибка выражения |
| `EXPRESSION_TOO_LONG` | `EXPRESSION_TOO_LONG` | Исправляемая ошибка выражения |
| `UNSUPPORTED_OPERATION` | `NON_EVALUABLE` | Ограничение и ошибка обработки |
| `DIVISION_BY_ZERO` | `NON_EVALUABLE` | Ограничение и ошибка обработки |
| `MISSING_OPERAND` | `null` | Не создаётся в production |
| `EVALUATION_ERROR` | `null` | Не создано публичное соответствие |
| `COMPUTATION_LIMIT_EXCEEDED` | `null` | Не создаётся в production, F-07 открыт |

| Статус валидатора | evaluationStatus | inputStatuses["answer"] | correct | earnedPoints | publicErrorCode |
|---|---|---|---|---|---|
| VERIFIED | EVALUATED | CORRECT | true | maxPoints | `null` |
| NOT_VERIFIED | EVALUATED | INCORRECT | false | 0 | `null` |
| INVALID_SYNTAX | EVALUATED | `INVALID_SYNTAX` (при скрытом результате `HIDDEN`) | false | 0 | по таблице выше из `ExpressionValidationResult.studentErrorCode` |
| NON_EVALUABLE | EVALUATED | `NON_EVALUABLE` (при скрытом результате `HIDDEN`) | false | 0 | по таблице выше из `ExpressionValidationResult.studentErrorCode` |

**Источник кода:**
- Конструктор `ExpressionValidationResult` требует `studentErrorCode != null` для `INVALID_SYNTAX` и `NON_EVALUABLE` и запрещает его для `VERIFIED`/`NOT_VERIFIED`. Поэтому для двух ошибочных математических статусов источник публичного кода — `ExpressionValidationResult.studentErrorCode` типа `ExpressionStudentErrorCode`; для VERIFIED и NOT_VERIFIED `publicErrorCode` остаётся `null`.
- `COMPUTATION_LIMIT_EXCEEDED` присутствует в enum, но параметры вычислительных ограничений остаются открытыми (§12 №4); наличие значения enum не означает, что лимит реализован.

---

## 6. AnswerFeedbackModePolicy Behavior

Политика применяется к математическому результату EXPRESSION так же, как к INPUT/SHORT_TEXT/NUMBER.

### 6.1 IMMEDIATE

Все поля доступны сразу: `correct`, `earnedPoints`, `evaluationStatus`, `inputStatuses`, `publicErrorCode` (если есть), `explanation` (если есть).

### 6.2 AFTER_COMPLETION

До завершения работы: `correct` = null, `earnedPoints` = null, `evaluationStatus` = PENDING, `inputStatuses` = HIDDEN, `publicErrorCode` = null, `explanation` = null.
После завершения: все поля раскрываются, включая `publicErrorCode`.

### 6.3 CREATOR_ONLY

Ученик никогда не видит результат: `evaluationStatus` = PENDING, `inputStatuses` = HIDDEN, `correct` = null, `earnedPoints` = null, `publicErrorCode` = null, `explanation` = null.

### 6.4 Публичный error code

`publicErrorCode` — отдельное поле `InputAnswerResult`. Для `INVALID_SYNTAX` и `NON_EVALUABLE` оно заполняется из `ExpressionValidationResult.studentErrorCode` по утверждённой таблице соответствий §5.2; VERIFIED и NOT_VERIFIED не требуют публичного error code и оставляют поле `null`.

`AnswerFeedbackModePolicy` маскирует `publicErrorCode` вместе с остальными результатами проверки:
- IMMEDIATE — значение доступно сразу;
- AFTER_COMPLETION — значение скрыто до подтверждённого завершения работы и раскрывается вместе с вердиктом;
- CREATOR_ONLY — значение не раскрывается никогда.

При скрытом вердикте `publicErrorCode` не передаётся клиенту (`null`).

---

## 7. Attempt Persistence and Points

### 7.1 Сохранение attempt

`QuestionAttemptEntity` сохраняется для всех математических результатов EXPRESSION (VERIFIED, NOT_VERIFIED, INVALID_SYNTAX, NON_EVALUABLE):
- `correct` = true для VERIFIED, false для остальных.
- `earnedPoints` = maxPoints для VERIFIED, 0 для остальных.
- `snapshotJson` — сохранение и структура снимка для EXPRESSION **не определены текущей реализацией** (см. §8.1–8.3). Не следует считать, что snapshot для EXPRESSION уже поддерживается: `SnapshotQuestionAttemptService` включает EXPRESSION в `UNSUPPORTED_TYPES`, а поле `"answer"` в `StudentExerciseSnapshotService` — лишь студенческое DTO, а не snapshot сохранённой попытки.

**Не сохраняется attempt для:**
- `MISSING_STUDENT_ANSWER` (HTTP 400, ошибка запроса).
- `MISSING_CORRECT_ANSWER`, `INVALID_CANONICAL_FORMAT`, `CORRECT_ANSWER_TOO_LONG` (HTTP 500, ошибка конфигурации).

### 7.2 Начисление points

| Результат | earnedPoints | correct |
|---|---|---|
| VERIFIED | maxPoints | true |
| NOT_VERIFIED | 0 | false |
| INVALID_SYNTAX | 0 | false |
| NON_EVALUABLE | 0 | false |

### 7.3 Assignment completion

`StudentAssignmentCompletionService.isCompleted(exerciseId, studentId)` — проверяет, есть ли attempt студента на каждый вопрос работы. Attempt для EXPRESSION считается как попытка прохождения элемента работы, независимо от correctness.

---

## 8. Snapshot Mechanism — Fact Check

### 8.1 Фактическое состояние

**`SnapshotQuestionAttemptService`** — `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/snapshot/SnapshotQuestionAttemptService.java`:
- `UNSUPPORTED_TYPES` — `List.of(INTERACTIVE_PDF, INTERACTIVE_IMAGE, MATCHING, ORDERING, EXPRESSION)` (строка 106-111).
- Для типов из `UNSUPPORTED_TYPES` `checkAnswerV1` и `checkAnswerV2` возвращают `AnswerCheckResult(false, 0)` — попытка считается неверной с 0 баллами.
- EXPRESSION **не входит** в `SUPPORTED_TYPES` и не обрабатывается никаким из `check*V1`/`check*V2` методов.

**`StudentExerciseSnapshotService`** — `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/StudentExerciseSnapshotService.java`:
- Для EXPRESSION (рядом с SHORT_TEXT, NUMBER) создаётся студенческое представление с одним input полем `"answer"` типа `InputType.TEXT` (строки 321-327, 451-456).
- В комментарии прямо указано: *"EXPRESSION type is not yet supported by Snapshot evaluator (in UNSUPPORTED_TYPES), but the DTO structure is provided for future compatibility."*
- Эталонный ответ **не Exposes** студенту (хранится во внутреннем snapshot, не в студенческом DTO).

### 8.2 Что сохраняется в `snapshotJson`

`QuestionAttemptEntity.snapshotJson` — JSONB колонка, содержит полный снимок evaluation contract на момент ответа. Для EXPRESSION в контексте snapshot-механизма:
- Содержимое `snapshotJson` для EXPRESSION **не определено** фактическим кодом — snapshot evaluator не поддерживает EXPRESSION.
- В `StudentExerciseSnapshotService` для EXPRESSION создаётся структурное представление (одно поле `"answer"`), но это студенческое DTO, не snapshot для сохранения попытки.

### 8.3 Вывод

**Snapshot-механизм НЕ совместим с EXPRESSION в текущем состоянии.** EXPRESSION явно перечислен в `UNSUPPORTED_TYPES` в `SnapshotQuestionAttemptService`. Любое утверждение о том, что `snapshotJson` для EXPRESSION содержит эталон и конфигурацию проверки, **не подтверждено исходным кодом**.

Включение EXPRESSION в snapshot evaluator — отдельная задача, не входящая в текущий интеграционный контракт.

---

## 9. Error Handling Matrix

`publicErrorCode` — значение публичного каталога `ExpressionPublicErrorCode` (§5.2); коды исключений передаются отдельно, в `ErrorResponse.code`, и не являются значениями `publicErrorCode`. HTTP-семантика кодов не изменяется.

| Случай | Тип | HTTP | Attempt | Points | `publicErrorCode` (`ExpressionPublicErrorCode`) | Код ошибки API/исключения (`ErrorResponse.code`) | Feedback policy |
|---|---|---|---|---|---|---|---|
| VERIFIED | InputAnswerResult | 200 | Да | maxPoints | `null` | — | Применяется |
| NOT_VERIFIED | InputAnswerResult | 200 | Да | 0 | `null` | — | Применяется |
| INVALID_SYNTAX | InputAnswerResult | 200 | Да | 0 | по таблице §5.2 (`EMPTY_ANSWER` / `INVALID_FORMAT` / `EXPRESSION_TOO_LONG`) | — | Применяется (маскируется вместе с `publicErrorCode`) |
| NON_EVALUABLE | InputAnswerResult | 200 | Да | 0 | по таблице §5.2 (`NON_EVALUABLE` или `null`) | — | Применяется (маскируется вместе с `publicErrorCode`) |
| MISSING_STUDENT_ANSWER | ExpressionRequestException | 400 | Нет | — | не применяется | `MISSING_STUDENT_ANSWER` | не применяется |
| MISSING_CORRECT_ANSWER | ExpressionContractException | 500 | Нет | — | не применяется | `MISSING_CORRECT_ANSWER` | не применяется |
| INVALID_CANONICAL_FORMAT | ExpressionContractException | 500 | Нет | — | не применяется | `INVALID_CANONICAL_FORMAT` | не применяется |
| CORRECT_ANSWER_TOO_LONG | ExpressionContractException | 500 | Нет | — | не применяется | `CORRECT_ANSWER_TOO_LONG` | не применяется |

---

## 10. Required API / DTO Changes

### 10.1 InputAnswerResult и InputEvaluationStatus (решения PO)

1. **Решение PO №1:** добавить отдельное поле `publicErrorCode` типа `String` в `InputAnswerResult`. Это изменение DTO и всех мест его создания; этот документ не изменяет Java-код.
2. **Решение PO №2:** добавить отдельные значения `INVALID_SYNTAX` и `NON_EVALUABLE` в `InputEvaluationStatus`. Это изменение enum; этот документ не изменяет Java-код.
3. **Решение PO №3:** публичный каталог `ExpressionPublicErrorCode` из четырёх кодов (`EMPTY_ANSWER`, `INVALID_FORMAT`, `EXPRESSION_TOO_LONG`, `NON_EVALUABLE`) с утверждённой таблицей соответствий `ExpressionStudentErrorCode → ExpressionPublicErrorCode` (§5.2).

### 10.2 SubmitInputAnswerRequest

Изменений не требуется — используется существующий DTO с ключом `"answer"`. Но поведение для дополнительных ключей не регламентировано (см. раздел 4.2).

### 10.3 QuestionAnswerController

Необходимо добавить маршрутизацию для `QuestionType.EXPRESSION` в оба endpoints (`getStudentQuestion`, `submitAnswer`).

---

## 11. Required Backend Changes

### 11.1 Controller

`QuestionAnswerController.java`:
- В `getStudentQuestion()`: добавить `else if (type == QuestionType.EXPRESSION)` → вызов нового сервиса.
- В `submitAnswer()`: добавить `else if (type == QuestionType.EXPRESSION)` → вызов нового сервиса.

### 11.2 New Service

Рекомендуется создание `ExpressionQuestionAnswerService` (или аналогичного):
- `getStudentQuestion(UUID questionId)` — analogous to `SimpleValueQuestionAnswerService.getStudentQuestion()`.
- `submitAnswer(SubmitInputAnswerRequest request)`:
  1. Загрузить и проверить `QuestionVersionEntity` по `questionVersionId` (`status == PUBLISHED`, `questionType == EXPRESSION`).
  2. Проверить авторизацию (`assertCanSubmit`).
  3. Извлечь `correctAnswer` из `primaryTask()`.
  4. Извлечь `studentAnswer` из `request.answers().get("answer")`.
  5. Вызвать `ExpressionValidator.validate()` **один раз**; `ExpressionValidatorImpl` сам вызывает `InputContractValidator.validate()` внутри этого вызова (см. §3.3).
  6. При статусе `INVALID_CONTRACT` преобразовать `contractErrorCode` в `ExpressionContractException` или `ExpressionRequestException` согласно §3.3.1 — без создания attempt и без начисления points.
  7. При одном из четырёх математических результатов (`VERIFIED`, `NOT_VERIFIED`, `INVALID_SYNTAX`, `NON_EVALUABLE`) построить `InputAnswerResult` согласно §5.
  8. Сохранить `QuestionAttemptEntity` только для математических результатов.
  9. Применить `AnswerFeedbackModePolicy.applyPolicy()`.
  10. Вернуть результат.

### 11.3 Exception handling

`GlobalExceptionHandler` уже обрабатывает `BaseException` (включая `ExpressionContractException` и `ExpressionRequestException`) и логирует `diagnosticInfo`. `ErrorCodeHttpStatusResolver` уже содержит маппинг кодов.

### 11.4 Attempt persistence

`QuestionAttemptRepository.save()` — используется для математических результатов. Не используется для ошибок запроса и конфигурации.

---

## 12. Open Questions

**Закрытые решения PO (больше не открытые вопросы):**
- №1 — добавлено поле `publicErrorCode` в `InputAnswerResult` (§5.2, §6.4, §10.1).
- №2 — добавлены значения `INVALID_SYNTAX` и `NON_EVALUABLE` в `InputEvaluationStatus` (§5.2, §10.1).
- №3 — утверждён публичный каталог `ExpressionPublicErrorCode` и таблица соответствий (§5.2, §10.1).

**Оставшиеся открытые вопросы:**

4. **Обработка исторических `correctAnswer` вне whitelist:** спецификация §8.2 помечает это как `[ОТКРЫТО]` — политика не выбрана PO. Исторический Backend-контракт допускал любую непустую строку, фактический состав таких значений не установлен.
5. **Дополнительные resource limits:** утверждено спецификацией §8.2, §8.3 и §9: ответ ученика длиной **> 1000 символов после `trim`** → `INVALID_SYNTAX`; **глубина AST ≥ 64** → `INVALID_SYNTAX`. Эти два правила не являются открытыми вопросами и не требуют повторного утверждения. Открытыми остаются только дополнительные ограничения: размер чисел и промежуточных значений, время вычисления, а также конкретные числовые параметры, единицы измерения и категория результата при превышении таких лимитов (спецификация §8.3, §9, §11.6 E). Новые продуктовые решения в этом контракте не принимаются.
6. **Название нового сервиса:** dedicated `ExpressionQuestionAnswerService` или иная организация кода.
7. **Snapshot механизм:** EXPRESSION в `UNSUPPORTED_TYPES` — планируется ли включение в snapshot evaluator?
8. **Поведение для дополнительных ключей в `answers`:** не регламентировано существующим кодом или спецификацией для EXPRESSION.

---

## 13. BLOCKER / NON-BLOCKER

### BLOCKER (без решения реализация невозможна или некорректна)

| № | Вопрос | Влияние |
|---|--------|---------|
| — | Нет блокирующих вопросов | Все решения PO, необходимые для реализации, утверждены. Оставшиеся вопросы (№4–8) не блокируют этап 5. |

### NON-BLOCKER (можно вынести за пределы текущего этапа)

| № | Вопрос | Обоснование |
|---|--------|-------------|
| 4 | Исторические `correctAnswer` вне whitelist | Текущее поведение (`INVALID_CONTRACT` → HTTP 500) сохраняется как ограничение этапа 5; обработка исторических значений вынесена в отдельную задачу. |
| 5 | Дополнительные resource limits | Ограничения длины (>1000) и глубины AST (≥64) уже утверждены spec и реализованы в `InputContractValidator`. Дополнительные лимиты (размер чисел, время) относятся к вопросу F-07, не блокируют интеграцию. |
| 6 | Название сервиса | Организационный вопрос, не влияющий на корректность интеграции. |
| 7 | Snapshot механизм | EXPRESSION в `UNSUPPORTED_TYPES`; snapshot flow независим от основного интеграционного контракта. |
| 8 | Дополнительные ключи в `answers` | Не регламентировано кодом или спецификацией; не блокирует реализацию базового сценария с ключом `"answer"`. |

---

## 14. Recommended Implementation Sequence

1. Добавить маршрутизацию `EXPRESSION` в `QuestionAnswerController` (оба endpoint).
2. Создать `ExpressionQuestionAnswerService` с логикой извлечения эталона, единственного вызова `ExpressionValidator.validate()` (внутри него `InputContractValidator` вызывается реализацией валидатора), преобразования `INVALID_CONTRACT`, сохранения attempt только для математических результатов и применения feedback policy.
3. Реализовать утверждённые PO изменения: `publicErrorCode` в `InputAnswerResult`, значения `INVALID_SYNTAX`/`NON_EVALUABLE` в `InputEvaluationStatus`, маскирование `publicErrorCode` в `AnswerFeedbackModePolicy` (§5.2, §6, §10.1); не вводить новые коды.
4. Проверить, что `ExpressionContractException` и `ExpressionRequestException` корректно маппятся через `ErrorCodeHttpStatusResolver` (уже настроено).
5. Документировать API изменения для `INVALID_SYNTAX`/`NON_EVALUABLE` публичных кодов ошибок.

---

## 15. References to Source Code and Specification

| Файл | Класс/Метод | Роль |
|------|-------------|------|
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/controller/QuestionAnswerController.java` | `getStudentQuestion()`, `submitAnswer()` | Маршрутизация по типам вопросов |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/SimpleValueQuestionAnswerService.java` | `getStudentQuestion()`, `submitAnswer()`, `extractCorrectAnswer()` | Паттерн для SHORT_TEXT/NUMBER — образец для EXPRESSION |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/InputQuestionAnswerService.java` | `submitAnswer()` | Паттерн для INPUT/FILL_GAPS/FILL_IN_BLANKS |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/AnswerFeedbackModePolicy.java` | `applyPolicy()`, `discloseExplanation()` | Маскировка результата по режимам |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/StudentAssignmentCompletionService.java` | `isCompleted()` | Проверка завершения работы |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionAuthorizationService.java` | `assertCanSubmit()`, `assertCanView()` | Авторизация |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionType.java` | `EXPRESSION` | Тип вопроса (Simple Value) |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionEntity.java` | `primaryTask()`, `getQuestionType()`, `getAnswerFeedbackMode()` | Доступ к эталону и метаданным |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/TaskEntity.java` | `getOptions()`, `getTaskType()` | Задача с correct-опцией |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionOptionEntity.java` | `isCorrect()`, `getText()` | Хранение `correctAnswer` |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionAttemptEntity.java` | конструктор, `correct`, `earnedPoints` | Сохранение попытки |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionAttemptRepository.java` | `save()` | Репозиторий попыток |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/dto/InputAnswerResult.java` | record | Контракт результата; решение PO — добавить `publicErrorCode` |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/dto/SubmitInputAnswerRequest.java` | record | Контракт запроса |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEvaluationStatus.java` | enum | Статусы оценки |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/InputEvaluationStatus.java` | enum | Статусы полей; решение PO — добавить `INVALID_SYNTAX`, `NON_EVALUABLE` |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/AnswerFeedbackMode.java` | enum | Режимы feedback |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidator.java` | `validate()` | Математическая проверка (интерфейс) |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationRequest.java` | record | Входные данные валидатора |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationResult.java` | record | Результат валидатора |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationStatus.java` | enum | Статусы валидатора |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionContractErrorCode.java` | enum | Коды ошибок эталона |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionStudentErrorCode.java` | enum | Коды ошибок ученика |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/InputContractValidator.java` | `validate()` | Проверка входного контракта (correctAnswer, studentAnswer) |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/exception/ExpressionContractException.java` | class | Исключение эталона (HTTP 500) |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/exception/ExpressionRequestException.java` | class | Исключение запроса (HTTP 400) |
| `backend/src/main/java/ru/ildar/schoolpoint/common/exception/ErrorCodeHttpStatusResolver.java` | `resolve()` | Маппинг кодов на HTTP |
| `backend/src/main/java/ru/ildar/schoolpoint/common/exception/GlobalExceptionHandler.java` | `handleBaseException()` | Обработка исключений, логирование diagnosticInfo |
| `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/snapshot/SnapshotQuestionAttemptService.java` | `UNSUPPORTED_TYPES`, `checkAnswerV1/V2` | Snapshot evaluator — EXPRESSION не поддерживается |
| `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/StudentExerciseSnapshotService.java` | строки 321-327, 451-456 | Студенческое DTO для EXPRESSION (future compatibility) |
| `docs/specifications/expression-v1.md` | спецификация | Канонический источник требований EXPRESSION v1 |
| `docs/audit/expression-public-error-code-proposal.md` | предложение | Утверждённый состав `ExpressionPublicErrorCode` и таблица соответствий |

---

## Подтверждение

- Документ отражает все утверждённые решения PO (поля `publicErrorCode`, значения `INVALID_SYNTAX`/`NON_EVALUABLE` в `InputEvaluationStatus`, каталог `ExpressionPublicErrorCode` и таблицу соответствий).
- Нет противоречий между интеграционным контрактом и канонической спецификацией.
- Все результаты EXPRESSION имеют определённую интеграционную семантику.
- Блокирующие и неблокирующие вопросы разделены.
- Подготовлен конкретный план реализации.
- Java-код, DTO, enum, тесты не изменяются.
- Snapshot Flow не входит в scope этапа 5.
- F-07 остаётся открытым.
