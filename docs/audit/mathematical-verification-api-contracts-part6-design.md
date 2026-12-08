# Stage 7 — Part 6: API Contracts and FE/BE Integration

| Атрибут | Значение |
|---|---|
| Документ | `docs/audit/mathematical-verification-api-contracts-part6-design.md` |
| Тип | Проектный документ концептуальных API-контрактов и FE/BE-интеграции |
| Статус | Проект Part 6, передан на ревью |
| Прогресс Stage 7 на входе | 5/10 (50 %); Parts 1–5 ACCEPTED |
| Граница | Концептуальные контракты, интеграция и обработка ошибок; Part 7 (хранение/SPE), Part 8 (лимиты/тарифы/sync-async) не проектируются |

**Легенда маркировки:**

- `[FACT]` — факт, прочитанный в актуальном коде/документах репозитория.
- `[STAGE 6.4]` — закрытое продуктовое решение.
- `[PART 1–5]` — принятое решение Stage 7.
- `[TECH PROPOSAL]` — техническое предложение Part 6.
- `[OPEN TECH QUESTION]` — открытый технический вопрос.
- `[OPEN PO QUESTION]` — открытый вопрос Product Owner.

---

## 1. Краткое резюме

- `[TECH PROPOSAL]` Цель Part 6 — определить концептуальные контракты отправки последовательности шагов и возврата результата пошаговой проверки, не изменяя принятую архитектуру Parts 1–5 и не дублируя математическую проверку на Frontend.
- `[FACT]` Существующий Snapshot-эндпоинт принимает только `Map<String,String> answers` и возвращает `SnapshotAttemptResult` с полями `correct`, `earnedPoints`, `maxPoints`, `xpAwarded`, `xpGainResult`, `answeredAt` — в нём нет вердиктов, шагов, первой ошибки, объяснения, флагов дефектов и версии набора правил.
- `[PART 1]` В Part 1 прямо зафиксировано: «correctAnswer — single value, not a sequence. No API accepts step sequences».
- `[PART 1–5]` Авторитетная проверка выполняется на Backend; Frontend Math Engine остаётся UX-помощником.
- `[TECH PROPOSAL]` Интеграция выполняется как расширение существующего Snapshot Submit Flow: добавляется необязательная последовательность шагов и расширенный результат, а одношаговый путь сохраняет обратную совместимость.
- `[STAGE 6.4]` Результат включает последовательность, результаты шагов, первую ошибку, вердикт (`VERIFIED` / `PARTIAL_CORRECT` / `NOT_VERIFIED` / `N/A`), оценку, объяснение, флаги дефекта задания и сбоя, идентификатор и версию набора правил.
- `[TECH PROPOSAL]` Все исходы алгоритма, включая ранние `N/A`, проходят через единый поток `Step-by-step Verification Engine` → `Explanation Composer` → `Verification Result Composer` → `SnapshotQuestionAttemptService`; API-слой только сериализует результат.
- `[TECH REQUIREMENT]` Технические исходы (`COMPUTATION_BUDGET_EXHAUSTED`) и дефекты задания (`REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`) формируются до Composer-слоя и не проходят через `Explanation Composer` / `Verification Result Composer`; API-слой сериализует их как отдельный `TechnicalFailure` / `TaskDefect` результат с `verdict=null` (`N/A`), `infrastructureFailure`/`problemDefect` флагами; поле `correct` отсутствует.
- `[TECH REQUIREMENT]` Ошибки входного контракта (`EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG`, `INVALID_CONTRACT`) — транспортные/контрактные ошибки (HTTP 400/500/409), отдельные от результата проверки; не входят в перечень исходов проверки.

---

## 2. Исследованное текущее состояние FE/BE

### 2.1. Backend

- `[FACT]` `backend/src/main/java/ru/ildar/schoolpoint/education/controller/SnapshotQuestionAttemptController.java`: `@RequestMapping("/api/v1/student/exercise-references")`, `POST /{exerciseReferenceId}/questions/{questionSnapshotId}/attempts`, `@PreAuthorize(...QUESTION_ANSWER)`, `@Valid @RequestBody SnapshotAttemptRequest`, ответ `ResponseEntity<SnapshotAttemptResult>`; описаны коды 200/400/403/404.
- `[FACT]` `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/snapshot/SnapshotAttemptRequest.java:16-21`: `exerciseReferenceId` и `questionSnapshotId` помечены `@NotNull`, `idempotencyKey` помечен `@NotNull`; поле `answers: Map<String,String>` (`:19`) **не** имеет `@NotNull`, `@NotEmpty` или `@Size`. Контроллер применяет `@Valid @RequestBody` (`SnapshotQuestionAttemptController.java:64`).
- `[FACT]` Таким образом, текущая валидация `answers` не запрещает запрос без карты ответов; добавление необязательной формы `steps` не требует ослабления существующих аннотаций `answers`, но требует новой cross-field проверки согласованности `answers` / `steps` и обработки `answers == null` в сервисе.
- `[FACT]` `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/snapshot/SnapshotAttemptResult.java`: `exerciseReferenceId`, `questionSnapshotId`, `correct`, `earnedPoints`, `maxPoints`, `xpAwarded`, `xpGainResult`, `answeredAt`.
- `[FACT]` `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/snapshot/SnapshotQuestionAttemptService.java`:
  - идемпотентный fast path выполняется до загрузки `ExerciseReference` и snapshot (`findByIdempotencyKeyAndStudentProfileId`);
  - при совпадении ключа, но другом exercise/question/answers выбрасывается `ConflictException`;
  - загрузка версии snapshot через `StudentExerciseSnapshotService.getRawSnapshot`, поддержка `ExerciseSnapshotV1` и `ExerciseSnapshotV2`;
  - проверка EXPRESSION delegating в `ExpressionValidator` (`checkExpressionV1`, `checkExpressionV2ForTask`), `INVALID_CONTRACT` → `ExpressionContractException` без сохранения попытки;
  - сохранение попытки блокирует `StudentProfile` через `findByUserIdForUpdate`, использует атомарную вставку по `idempotency_key`, дедуплицирует XP.
- `[FACT]` `backend/src/main/java/ru/ildar/schoolpoint/assessment/controller/QuestionAnswerController.java`: legacy-путь `POST /api/v1/questions/{questionVersionId}/answer` с `SubmitInputAnswerRequest` и `InputAnswerResult` (логический статус, статусы полей, `correct`, баллы, `assignmentCompleted`, `explanation`, `publicErrorCode`).
- `[FACT]` `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationStatus.java`: `VERIFIED`, `NOT_VERIFIED`, `INVALID_CONTRACT`, `INVALID_SYNTAX`, `NON_EVALUABLE`; это статус одного ответа, а не три вердикта Stage 6.4.
- `[FACT]` `backend/src/main/java/ru/ildar/schoolpoint/common/exception/GlobalExceptionHandler.java` и `ErrorCodeHttpStatusResolver.java`: `ErrorResponse` с `code`/`message`/`fieldErrors`; `MISSING_CORRECT_ANSWER`, `INVALID_CANONICAL_FORMAT`, `CORRECT_ANSWER_TOO_LONG` → 500, `MISSING_STUDENT_ANSWER` → 400; `ConflictException` → 409.
- `[FACT]` `backend/src/main/java/ru/ildar/schoolpoint/education/application/dto/student/StudentSnapshotQuestionResponse.java`: student-safe DTO без `isCorrect`, без `correctAnswers`, токены sentence builder перемешаны.

### 2.2. Frontend

- `[FACT]` `frontend/src/features/student/api/student-snapshot-answer.api.ts`: `studentSnapshotAnswerApi.submitSnapshotAttempt(exerciseReferenceId, questionSnapshotId, answers, idempotencyKey)` → `apiClient.post`.
- `[FACT]` `frontend/src/shared/api/endpoints.ts:205`: `studentSnapshotAttempt` — тот же путь `/api/v1/student/exercise-references/.../attempts`; `frontend/src/shared/api/endpoints.patch.ts` фиксирует патч-подход к добавлению endpoint.
- `[FACT]` `frontend/src/features/student/hooks/useSubmitSnapshotAnswer.ts`: `crypto.randomUUID()` как `idempotencyKey`, ротация ключа после успеха, сохранение ключа при ошибке, `freshKey` для намеренно изменённого payload.
- `[FACT]` `frontend/src/features/student/components/StudentSnapshotQuestionCard.tsx`: собирает `answers` по ключам полей/таск, сохраняет `lastFailedPayloadRef`, вызывает `submitSnapshotAttempt` и показывает `submissionResult` / `submissionError`.
- `[FACT]` `frontend/src/features/student/types/StudentActivity.ts`: student-safe типы вопроса/таск без эталонных ответов.
- `[FACT]` `frontend/src/features/student/types/SnapshotAttempt.ts:5-20`: `SnapshotAttemptResult.correct` объявлен как обязательный `boolean` (`:8`), а не `boolean | null` и не optional.
- `[FACT]` `frontend/src/features/student/components/StudentSnapshotQuestionCard.tsx:459-465`: `severity={submissionResult.correct ? "success" : "warning"}` и текст `"Ответ принят (верно)" / "Ответ принят (неверно)"`; любое не-`true` значение (включая `false`, `undefined`, `null`) старый клиент отобразит как неверный ответ ученика.
- `[FACT]` `frontend/src/features/student/hooks/useSubmitSnapshotAnswer.ts:30-44` и `student-snapshot-answer.api.ts:15-19` только передают типизированный результат дальше; перехвата и переинтерпретации `N/A` в текущем клиентском коде нет.
- `[FACT]` `frontend/src/shared/api/client/ApiClient.ts`: typed errors (`ConflictError`, `ValidationError`, `ServerError` и др.), `parseErrorData` разбирает `code`, `message`, `fieldErrors`.
- `[FACT]` `frontend/src/features/student/components/StudentLegacyQuestionCard.tsx`: отображает `publicErrorCode` для legacy EXPRESSION-ответов (`EMPTY_ANSWER`, `INVALID_FORMAT`, `EXPRESSION_TOO_LONG`).

---

## 3. Карта существующих API и DTO

| Контракт | Фактический путь/тип | Что покрывает | Расхождение с требованиями пошаговой проверки | Маркер |
|---|---|---|---|---|
| Snapshot attempt | `POST /api/v1/student/exercise-references/{refId}/questions/{questionId}/attempts` | Одношаговый ответ, V1/V2 snapshot, идемпотентность, XP | Нет последовательности шагов, нет step-результатов, первой ошибки, вердиктов, объяснения, id/версии правил | `[FACT]` + `[PART 1]` |
| `SnapshotAttemptRequest` | `Map<String,String> answers` + `idempotencyKey` | Ответы по ключам полей/таск | Нет модели шага и порядка шагов; `answers` не имеет `@NotNull`/`@NotEmpty`/`@Size` (`SnapshotAttemptRequest.java:19`) | `[FACT]` |
| `SnapshotAttemptResult` | `correct`, баллы, XP, время | Двоичный исход | Не различает `VERIFIED` / `PARTIAL_CORRECT` / `NOT_VERIFIED` / `N/A`; у старого клиента нет способа отличить `N/A` от неверного ответа ученика | `[FACT]` + `[STAGE 6.4]` |
| Legacy answer | `POST /api/v1/questions/{questionVersionId}/answer` → `InputAnswerResult` | EXPRESSION как один ответ | Имеет `INVALID_SYNTAX` / `NON_EVALUABLE` / `publicErrorCode`, но не пошаговую проверку | `[FACT]` |
| Student question DTO | `StudentSnapshotQuestionResponse` / TS `StudentSnapshotQuestion` | Student-safe контент | Нет поля для последовательности шагов; SPE не раскрывается и не должен раскрываться | `[FACT]` + `[PART 1–5]` |
| HTTP ошибки | `ErrorResponse`, `ErrorCodeHttpStatusResolver`, `ApiClient` typed errors | Контрактные/серверные ошибки | `INVALID_CONTRACT` мапится в 500, что не совпадает с `Verdict = N/A` без штрафа | `[FACT]` + `[STAGE 6.4]` |

- `[FACT]` Текущий контракт результата не содержит `N/A`, а старый FE (`SnapshotAttempt.ts:8`, `StudentSnapshotQuestionCard.tsx:459-465`) ожидает обязательный `boolean correct` и любое не-`true` считает неверным ответом; поэтому существующий endpoint **не является обратно совместимым** для `N/A`.
- `[TECH PROPOSAL]` Расхождения закрываются не заменой существующих контрактов, а добавлением необязательной step-формы запроса и расширенной формы результата внутри того же Snapshot flow.
- `[OPEN TECH QUESTION]` / `[OPEN PO QUESTION]` Допустимость и безопасность возврата расширенного результата через существующий endpoint при `N/A` требуют согласования с FE и PO; старые клиенты не обязаны интерпретировать новые исходы.
- `[PART 1–5]` Step-by-step движок, Rule Registry/Matcher и Composer-слой остаются на Backend; Frontend не получает авторитетный вердикт до ответа сервера.

---

## 4. Требования к запросу (Request Contract Requirements)

- `[FACT]` Обязательные существующие идентификаторы: `exerciseReferenceId` (path/body), `questionSnapshotId` (path/body), `idempotencyKey` (UUID, body).
- `[PART 1–5]` Для пошаговой проверки требуется упорядоченная последовательность выражений шагов; каждый шаг — выражение в поддерживаемом синтаксисе Java Math Core.
- `[TECH PROPOSAL]` Концептуальная step-форма запроса:

| Поле (концептуально) | Назначение и обоснование | Маркер |
|---|---|---|
| `exerciseReferenceId`, `questionSnapshotId`, `idempotencyKey` | Переиспользование существующего Snapshot-контракта: идентификация immutable задания и идемпотентность | `[FACT]` |
| `steps` (упорядоченный список выражений шагов) | Представление последовательности решения; источник — Frontend Step Sequence Collector | `[PART 1–5]` + `[TECH PROPOSAL]` |
| `answers` (существующая карта) | Сохранение одношагового пути и совместимости со старыми клиентами | `[FACT]` |

- `[TECH PROPOSAL]` `steps` и `answers` — взаимно исключающие варианты одной операции: `answers` для legacy одношагового ответа, `steps` для пошаговой проверки; точное имя поля и способ кодирования остаются техническим предложением.
- `[FACT]` / `[TECH PROPOSAL]` Добавление `steps` не меняет аннотации `answers` (`@NotNull/@NotEmpty/@Size` на `:19` отсутствуют), поэтому ослаблять их не нужно; необходима новая cross-field валидация «ровно одна из форм» и явная обработка `answers == null` в `SnapshotQuestionAttemptService`.
- `[PART 5]` Клиентский запрос не содержит идентификатор набора правил: `Rule Registry` не выбирает версию, а клиент не должен определять правила, по которым Backend проверяет решение.
- `[OPEN TECH QUESTION]` / `[OPEN PO QUESTION]` Источник выбора версии набора правил для конкретной проверки остаётся открытым; передача какого-либо ключа набора со стороны клиента потребовала бы отдельного обоснования назначения и доверительной модели.
- `[OPEN PO QUESTION]` Обработка пустой последовательности шагов и пустого шага не определена; контракт должен ссылаться на открытый вопрос, а не фиксировать `N/A` или ошибку ученика самостоятельно.
- `[PART 1–5]` `%` в выражениях шагов — процентная операция (`value% = value / 100`, `p % q = p * q / 100`), не остаток от деления; контракт не должен пользоваться терминами `mod` / `remainder`.
- `[TECH PROPOSAL]` Передача AST или вычисленных значений с Frontend на Backend запрещена: клиент отправляет только выражения шагов; AST и значения вычисляются авторитетно на Backend.
- `[OPEN TECH QUESTION]` Конкретный формат representation шага (чистая строка выражения vs объект с метаданными) зависит от открытых вопросов Part 4/5 и не фиксируется итоговой схемой.

---

## 5. Требования к ответу (Response Contract Requirements)

- `[STAGE 6.4]` Логический результат должен содержать: последовательность решения; результаты проверки отдельных шагов; позицию и категорию первой ошибки; вердикт; детализацию оценки; отображаемое объяснение; признаки дефекта задания и инфраструктурного сбоя; идентификатор и версию набора правил.
- `[TECH PROPOSAL]` Концептуальный результат пошаговой проверки (`StepVerificationResult`) описан ниже; он не содержит поля `correct`. Поле `correct` сохраняется исключительно в существующем контракте `SnapshotAttemptResult` для legacy-одношагового сценария.

| Элемент результата | Назначение и обоснование | Маркер |
|---|---|---|
| `verdict` | Один из `VERIFIED`, `PARTIAL_CORRECT`, `NOT_VERIFIED` или `N/A` (`null` в JSON) | `[STAGE 6.4]` |
| `steps[]` с результатами | Последовательность и результаты шагов: оценка, категория преобразования, NO-OP/FORM_CHANGE как отдельные категории | `[STAGE 6.4]` + `[PART 1–5]` |
| `firstError` (позиция + категория) | Первая ошибка и её место; техническая таксономия категорий остаётся открытой | `[STAGE 6.4]` + `[OPEN PO QUESTION]` |
| `assessment` | Детализация оценки | `[STAGE 6.4]` |
| `explanation` | Отображаемое объяснение от `Explanation Composer` | `[STAGE 6.4]` + `[PART 1–5]` |
| `infrastructureFailure` | Флаг технического сбоя: `{code: "COMPUTATION_BUDGET_EXHAUSTED", reason: string}`; присутствует только при техническом исходе | `[STAGE 6.4]` + `[TECH REQUIREMENT]` |
| `problemDefect` | Флаг дефекта задания: `{code: "REFERENCE_MISMATCH"|"INVALID_PROBLEM_EXPRESSION", reason: string}`; присутствует только при дефекте задания | `[STAGE 6.4]` + `[TECH REQUIREMENT]` |

> `[TECH REQUIREMENT]` Для технических исходов и дефектов задания в step-контракте `verdict=null` (`N/A`), `infrastructureFailure`/`problemDefect` заполнены, поле `correct` отсутствует. Legacy `SnapshotAttemptResult.correct` **не используется** для маскировки технического сбоя или дефекта задания (OQ-17).
| `problemDefect`, `infrastructureFailure` | Признаки дефекта задания и инфраструктурного сбоя; не штрафуют ученика | `[STAGE 6.4]` |
| `ruleSetId`, `ruleSetVersion` | Идентификатор и версия набора правил для воспроизводимости | `[STAGE 6.4]` + `[PART 5]` |
| `earnedPoints`, `maxPoints`, `xpAwarded`, `xpGainResult`, `answeredAt` | Сохранение существующих полей `SnapshotAttemptResult` | `[FACT]` |

- `[FACT]` Поле `correct` принадлежит только `SnapshotAttemptResult`: старый TS-тип (`SnapshotAttempt.ts:8`) требует `boolean`, а UI-тернарник показывает любое не-`true` значение как «Ответ принят (неверно)».
- `[TECH PROPOSAL]` Новый контракт пошаговой проверки опирается на `verdict` (`VERIFIED` / `PARTIAL_CORRECT` / `NOT_VERIFIED` / `N/A`) и состав результата по 2.7; `correct` в него не входит.
- `[TECH PROPOSAL]` Безопасная совместимость достигается не omission-поля, а отдельным согласованным контрактом/версией endpoint или иным механизмом, который исключает попадание `N/A` в legacy-булеву проекцию; новые клиенты читают `verdict` и флаги.
- `[OPEN TECH QUESTION]` / `[OPEN PO QUESTION]` Способ передачи `N/A` (отдельный endpoint/версия контракта или согласованный compatibility-механизм) и UX-отображение `N/A` старым клиентам требуют решения; простой `correct = false` и простой omit запрещены.
- `[OPEN PO QUESTION]` Точный маппинг в `PARTIAL_CORRECT` / `NOT_VERIFIED` и категории первой ошибки не утверждены — контракт может передавать технические категории, но не должен выдавать их за утверждённую продуктовую таксономию.
- `[PART 1–5]` Student-safe: ответ не содержит SPE, эталонного выражения, внутреннего AST и диагностики Math Engine.

---

## 6. Концептуальные структуры контрактов

### 6.1. Step Submission (концептуально)

```text
StepSubmissionCommand {
  exerciseReferenceId      // существующий идентификатор Snapshot
  questionSnapshotId       // существующий идентификатор вопроса в Snapshot
  idempotencyKey           // существующий UUID клиентской операции
  steps                    // упорядоченная последовательность выражений шагов
}
```

- `[TECH PROPOSAL]` Каждое поле обосновано в §4; синтаксис выражений шагов ограничен грамматикой Java Math Core, а не клиентским math-engine.
- `[FACT]` / `[TECH PROPOSAL]` Текущий DTO не накладывает на `answers` ограничений `@NotNull`/`@NotEmpty`/`@Size`, поэтому step-форма может прийти с `answers == null`; совместимость обеспечивается cross-field правилами, а не изменением существующих аннотаций.
- `[PART 1–5]` Frontend Collector передаёт выражения, но не передаёт вычисленные значения, AST или verdict.
- `[FACT]` Идемпотентность сохраняет текущую семантику: один ключ — одна намеренная отправка; повтор с тем же payload возвращает сохранённый результат, повтор с другим payload → 409.

### 6.2. Step Verification Result (концептуально)

```text
StepVerificationResult {
  exerciseReferenceId, questionSnapshotId, answeredAt
  verdict                 // VERIFIED | PARTIAL_CORRECT | NOT_VERIFIED | N/A
  steps[]                 // последовательность + результат каждого шага
  firstError              // позиция + техническая категория, если есть
  assessment              // детализация оценки
  explanation             // отображаемое объяснение
  problemDefect           // флаг дефекта задания
  infrastructureFailure   // флаг инфраструктурного сбоя
  ruleSetId, ruleSetVersion
  earnedPoints, maxPoints, xpAwarded, xpGainResult
}
```

- `[STAGE 6.4]` Состав покрывает все обязательные элементы результата проверки.
- `[PART 1–5]` Однонаправленный вывод: результат формируется `Verification Result Composer` и передаётся в `SnapshotQuestionAttemptService`; движок не получает результат обратно.
- `[TECH PROPOSAL]` Точные JSON-имена и вложенность — детальная схема, не фиксируемая этим документом как окончательная DTO-спецификация; здесь задан только логический состав.
- `[PART 1–5]` Каноническая форма рациональных значений требуется на границе контракта; клиенту не передаются внутренние несокращённые промежуточные дроби как эталон.

---

## 7. FE/BE Flow

- `[FACT]` Текущий FE-цикл: `StudentSnapshotQuestionCard` → `useSubmitSnapshotAnswer` → `studentSnapshotAnswerApi` → Snapshot endpoint; ключ идемпотентности ротируется после успеха.
- `[TECH PROPOSAL]` Новый пошаговый цикл сохраняет этот порядок и добавляет Step Sequence Collector перед отправкой.
- `[PART 1–5]` Frontend Math Engine может подсказывать шаги при вводе, но итоговый verdict приходит только с Backend.

```mermaid
sequenceDiagram
    participant UI as Student Step-by-step UI
    participant COL as Step Sequence Collector
    participant HOK as useSubmitSnapshotAnswer
    participant API as Step Submission API
    participant SNAP as SnapshotQuestionAttemptService
    participant ENG as Step-by-step Verification Engine
    participant EXPL as Explanation Composer
    participant COMP as Verification Result Composer
    participant STORE as Attempt Store

    UI->>COL: выражения шагов в порядке решения
    COL->>HOK: упорядоченная последовательность
    HOK->>API: POST с idempotencyKey
    API->>SNAP: команда проверки и сохранения попытки
    SNAP->>ENG: запуск пошаговой проверки
    ENG->>ENG: Core: значения и equivalent; Matcher: applicable
    ENG->>EXPL: независимые факты проверки
    EXPL->>COMP: объяснение
    ENG->>COMP: факты проверки и вердикт
    COMP->>SNAP: готовый логический результат
    SNAP->>STORE: сохранение попытки, XP, идемпотентность
    SNAP-->>API: расширенный результат
    API-->>HOK: StepVerificationResult
    HOK-->>UI: verdict, объяснение, оценка
```

- `[FACT]` При повторной отправке с тем же `idempotencyKey` и тем же payload сервер возвращает сохранённый результат без повторной проверки и без повторного XP.
- `[FACT]` При изменении payload клиент использует `freshKey` — CURRENT поведение `useSubmitSnapshotAnswer` и `lastFailedPayloadRef` в карточке.
- `[TECH PROPOSAL]` Для step-формы payload-снимок должен включать упорядоченные шаги; изменение порядка шагов считается изменением операции и требует нового ключа.
- `[OPEN TECH QUESTION]` Политика retry/fallback при сетевых ошибках и `COMPUTATION_BUDGET_EXHAUSTED` — Part 8.

---

## 8. Интеграция с SNAPSHOT flow

- `[FACT]` Существующий endpoint и сервис уже выполняют: загрузку `ExerciseReference`, чтение V1/V2 snapshot, проверку ответа, блокировку профиля, сохранение попытки и XP, идемпотентность.
- `[TECH PROPOSAL]` Точка расширения — внутри `SnapshotQuestionAttemptService`: при наличии step-формы запроса проверка ответа делегируется `Step-by-step Verification Engine`, а результат сохраняется через существующий путь попытки.
- `[FACT]` Идемпотентный fast path должен оставаться самым ранним шагом: повтор не должен зависеть от доступности snapshot или правил.
- `[PART 1–5]` SPE остаётся абстрактной архитектурной потребностью; источник, жизненный цикл и хранение — Part 7; контракт не должен требовать от клиента передавать SPE.
- `[FACT]` Обратная совместимость: старые клиенты отправляют `answers` и получают существующий контракт `SnapshotAttemptResult` с полем `correct`; они не обязаны знать о `verdict`.
- `[TECH PROPOSAL]` Существующий контракт response используется для одношаговых запросов; пошаговая форма требует отдельного согласованного контракта ответа на базе `verdict`, а не расширения `SnapshotAttemptResult` полем `correct`.
- `[OPEN TECH QUESTION]` Конкретный endpoint или способ версионирования для пошагового контракта остаётся открытым; Part 6 не фиксирует конкретный вариант.
- `[TECH PROPOSAL]` Для V1/V2 snapshot step-форма использует тот же `questionSnapshotId`; конкретное местоположение шагов в snapshot не фиксируется (Part 7).
- `[PART 1–5]` Начисление XP и дедупликация решаваются сервером по сохранённой попытке; Frontend не инициирует XP.
- `[OPEN TECH QUESTION]` Повторного запроса после `N/A` и его влияние на сохранённую попытку требуют согласования с моделью хранения попыток в **Part 7**; Part 6 не фиксирует, сохраняется ли такой исход как попытка.

---

## 9. Обработка ошибок и нефинальных исходов

| Класс | Пример | Контрактное поведение | Маркер |
|---|---|---|---|
| Ошибка входного контракта API | невалидный JSON, отсутствующий `idempotencyKey`, несовпадение path/body | Транспортная HTTP 400 `ErrorResponse` с `fieldErrors`; не является телом результата проверки | `[FACT]` |
| Идемпотентный конфликт | тот же ключ с другим exercise/question/answers | HTTP 409 `ConflictException`; клиент сохраняет ключ при сетевой ошибке и ротирует только при намеренном изменении | `[FACT]` |
| Дефект задания | `REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION` | `Verdict = N/A`, флаг `problemDefect`, без штрафа; сохранение/обработка по правилам попытки уточняются | `[STAGE 6.4]` + `[OPEN TECH QUESTION]` |
| Инфраструктурный сбой | `COMPUTATION_BUDGET_EXHAUSTED` | `Verdict = N/A`, флаг `infrastructureFailure`, без штрафа, допускается повторная проверка | `[STAGE 6.4]` |
| Некорректная структура входных данных | пустой шаг, пустая последовательность, некорректная структура шага, не являющаяся выражением ученика | Отдельный открытый сценарий; не относить автоматически к ошибке ученика и не смешивать с `N/A` | `[OPEN PO QUESTION]` |
| Математически недопустимые действия ученика | невычислимость или недопустимый переход после подтверждения, что ввод является выражением шага | Студенческий вердикт + позиция/категория первой ошибки; не смешивать с `N/A` | `[STAGE 6.4]` + `[PART 1–5]` |
| Техническая ошибка FE/BE | недоступность API, 5xx | typed error на FE (`ServerError`), без формирования вердикта | `[FACT]` |

- `[FACT]` CURRENT `ExpressionContractException` мапится в 500; для step-потока это расхождение с «дефект задания → N/A без штрафа».
- `[TECH PROPOSAL]` Транспортная/HTTP-ошибка и тело результата проверки разделены: HTTP 400/409/5xx несут сбой взаимодействия, а `Verdict = N/A` с флагами — не-студенческий исход внутри успешно доставленного результата.
- `[OPEN PO QUESTION]` Классификация синтаксически некорректного ввода и пустых входов не определена: граница между ошибкой контракта, некорректной структурой данных и выражением ученика требует решения PO.
- `[TECH PROPOSAL]` В step-потоке дефекты задания и сбои должны передаваться в теле результата с `Verdict = N/A` и флагами, а не как общий «incorrect answer»; legacy EXPRESSION-путь сохраняет текущую обработку `INVALID_CONTRACT`.
- `[OPEN PO QUESTION]` Итоговая классификация ошибок и пустых входов не утверждена; контракт не должен фиксировать её самостоятельно.
- `[OPEN PO QUESTION]` Маппинг в `PARTIAL_CORRECT` / `NOT_VERIFIED` требует подтверждения PO.

---

## 10. Совместимость и версионирование

- `[FACT]` Проект использует префикс `/api/v1/...`; `API_ENDPOINTS` — централизованный список путей FE; `endpoints.patch.ts` показывает патч-подход к добавлению endpoint.
- `[FACT]` Явного описанного механизма согласования версий DTO, кроме пути `/api/v1`, в исследованных файлах не найдено.
- `[TECH PROPOSAL]` Эволюция контракта: legacy-контракт `SnapshotAttemptResult` сохраняется для одношаговых запросов (`answers`), а пошаговая проверка (`steps`) требует отдельного согласованного контракта ответа `StepVerificationResult`; аддитивное расширение единого response-контракта для пошагового сценария не применяется.
- `[FACT]` / `[TECH PROPOSAL]` Добавление `steps` требует cross-field валидации и обработки `answers == null`; ошибочно считать это изменением без влияния на валидацию существующего DTO.
- `[TECH PROPOSAL]` Развёртывание: Backend первым вводит отдельный контракт пошаговой проверки, затем FE включает пошаговый сбор; legacy-клиенты продолжают использовать `SnapshotAttemptResult`, клиенты пошаговой проверки — отдельный согласованный контракт `StepVerificationResult`.
- `[TECH PROPOSAL]` Backend-first rollout сам по себе не доказывает обратную совместимость старых клиентов с новыми исходами: при `N/A` у старого клиента нет поля `verdict`, поэтому простой `correct = false` создаёт риск неверного UX и штрафа.
- `[FACT]` Существующий endpoint не является обратно совместимым для `N/A`: старый FE ожидает обязательный `boolean correct` и показывает не-`true` как неверный ответ ученика.
- `[OPEN TECH QUESTION]` / `[OPEN PO QUESTION]` Необходим отдельный контракт/версия endpoint или согласованный compatibility-механизм для `N/A`; UX-отображение `N/A` старым клиентам требует решения PO.
- `[OPEN TECH QUESTION]` Требуется ли явный контрактный номер версии DTO в запросе/ответе — не определено.
- `[OPEN TECH QUESTION]` Поведение старых клиентов при сосуществовании legacy-контракта и отдельного контракта пошаговой проверки уточняется при реализации.
- `[OPEN TECH QUESTION]` Конкретный endpoint, номер версии DTO и механизм маршрутизации между legacy- и step-контрактом остаются открытыми; Part 6 не выбирает конкретный вариант.
- `[PART 1–5]` OQ-16, SPE, sync/async и лимиты не влияют на обратную совместимость одношагового контракта и остаются открытыми.

---

## 11. Открытые вопросы

**[OPEN TECH QUESTION]:**

- Источник выбора версии набора правил на Backend; клиент не передаёт `ruleSetRef`. Передача идентификатора набора со стороны клиента потребовала бы отдельного обоснования.
- Точный формат representation шага и имя/структура поля `steps`.
- Локализация step-данных относительно `ExerciseSnapshot V1/V2` и источник SPE — Part 7.
- Допустимость переиспользования одного AST в Java Math Core и Rule Matcher.
- Политика разрешения `ambiguous` в `Rule Matcher` и таксономия категорий правил / `FORM_CHANGE`.
- Числовые лимиты, тарифы `ResourceGuard`, retry/fallback и sync/async — Part 8.
- Явный номер версии DTO и стратегия отключения legacy-проекции `correct`.
- Отдельный контракт/версия endpoint или иной механизм совместимой передачи `N/A` старым клиентам; простой omit/`correct = false` недопустим.

**[OPEN PO QUESTION]:**

- OQ-16: критерий выбора варианта первого шага не определён; эвристики, флаги и авто-распознавание запрещены.
- Критерий `NO-OP` при нормализации пробелов, скобок и формы записи.
- Маппинг в `PARTIAL_CORRECT` / `NOT_VERIFIED` и итоговая таксономия категорий первой ошибки.
- Семантика завершения последовательности после ошибки.
- Обработка пустой последовательности и пустого шага.
- Классификация превышения `maxSteps` / `maxTotalInputLength`.
- Authoritative-источник семантики `ChainNode` S1 / F-04.
- UX-отображение `N/A` и дефектов задания старым клиентам, которые понимают только `correct: boolean`.

---

## 12. Матрица трассируемости требований к источникам

| Требование / факт | Источник | Решение Part 6 | Зависимость |
|---|---|---|---|
| Три студенческих вердикта + `N/A` | `[STAGE 6.4]` 2.1 + `[FACT]` FE `correct: boolean` | `verdict` в расширенном результате; `N/A` несовместим со старым FE через текущий endpoint | `[OPEN TECH QUESTION]` / `[OPEN PO QUESTION]` контракт и UX |
| Termination Rule | `[STAGE 6.4]` 2.2 | Результат содержит только обработанный префикс; игнорируемые шаги не формируют ошибки | `[OPEN PO QUESTION]` представление суффикса |
| `NO-OP` / `FORM_CHANGE` | `[STAGE 6.4]` 2.3 | Отдельные категории в результатах шагов | `[OPEN PO QUESTION]` критерий NO-OP |
| Не-студенческие ошибки без штрафа | `[STAGE 6.4]` 2.4 | `problemDefect` / `infrastructureFailure` + `N/A` | Part 8 (retry) |
| Конфигурируемые лимиты | `[STAGE 6.4]` 2.5 | Контракт не хардкодит значения | Part 8 |
| OQ-16 открыт | `[STAGE 6.4]` 2.6 | Контракт не несёт флага варианта первого шага | PO |
| Состав результата | `[STAGE 6.4]` 2.7 | §5, §6 концептуальная структура | Part 6 детализация DTO |
| Существующий Snapshot endpoint и идемпотентность | `[FACT]`, `[PART 1]` | §7–§8 расширение существующего flow; `answers` без `@NotNull`/`@NotEmpty`, нужна cross-field валидация | Part 7 (хранение) |
| Student-safe DTO | `[FACT]`, `[PART 1–5]` | SPE/эталон не передаются клиенту | Part 7 |
| Однонаправленный Composer-поток | `[PART 1–5]` | §7 sequence-диаграмма, §5 результат от Composer | — |
| Rule Registry / Matcher контракт | `[PART 5]` | id/версия набора в результате, категории в шагах | `[OPEN TECH QUESTION]` ambiguous, taxonomy |
| Точная арифметика и `%` процентная | `[PART 1–5]` | §4 выражения шагов, без клиентских AST/значений | — |
| Ошибки API и typed errors | `[FACT]` | §9 таблица классов ошибок | `[OPEN PO QUESTION]` классификация |

---

**Конец Part 6.** Документ передан на ревью; переход к Part 7 не выполняется до явного принятия Part 6.
