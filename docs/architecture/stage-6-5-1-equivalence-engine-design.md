# Stage 6.5.1 — Спецификация: EquivalenceEngine (Student-time Solution Verification)

**Статус документа: На приёмке владельца задачи. Не принято.**

Документ является архитектурной спецификацией компонента `EquivalenceEngine` для проверки
математической эквивалентности двух выражений в Student-time Solution Verification (Stage 6.5).
Он проектируется строго от фактов: требований Stage 6.2, спецификации Stage 6.3, PDR Stage 6.4
и реального кода Math Core. Реализация, существующая в репозитории, рассматривается как материал
для анализа и источник расхождений, а не как установленный факт.

Состав Stage 6.5: Stage 6.5.1 — EquivalenceEngine (настоящий документ); Stage 6.5.2 —
TransitionValidator и StepNormalizer (не входят в данный документ).

---

## 1. Назначение и граница ответственности

`EquivalenceEngine` отвечает ровно на один вопрос:
**«равны ли математические значения двух выражений, и в каком классе выражений это сравнение корректно»**.

В его обязанности входит:

- получение точных рациональных значений двух выражений;
- сравнение точных рациональных значений (математическая эквивалентность соответствует семантике `Rational.valueEquals`: `a.n × b.d == b.n × a.d`);
- классификация исходов (эквивалентны / не эквивалентны / не вычислимо / технический исход бюджета);
- передача диагностических данных (значения, коды ошибок) вышестоящему компоненту.

В его обязанности **не входит**:

- педагогическая допустимость перехода (какое правило Registry разрешает переход) — это
  `TransitionValidator`;
- нормализация формы и классификация NO-OP/FORM_CHANGE/OTHER по нормализованным AST — это
  `StepNormalizer` и layer-1/layer-2 классификация (FR-INPUT-06);
- проверка канонической формы финального ответа (OQ-05) — отдельный stage 4b;
- выбор между pathами первого шага (OQ-16) — открытая неоднозначность PDR.

Граница распределения ответственности (одна модель для всего документа):

- **EquivalenceEngine** возвращает только математический исход
  (`EQUAL` / `NOT_EQUAL` / `NOT_EVALUABLE` / `BUDGET_EXHAUSTED` / `TECHNICAL_FAILURE`).
  Категорию ошибки **не** назначает.
- **TransitionValidator** принимает результат движка и назначает категорию перехода:
  `NOT_EQUAL` → `EQUIVALENCE_FAILURE`; допустимость по Rule Registry →
  `INVALID_TRANSFORMATION` и т. д. Это **единственное** место, где математический исход
  превращается в категорию FR-ERROR-01.
- **StudentVerificationOrchestrator** управляет последовательностью, first-error
  (FR-FIRST-05), ранней остановкой (OQ-02), формирует итоговый Verdict и пять полей
  результата. Категорий не назначает — принимает готовую категорию от
  TransitionValidator.

Движок не формирует Verdict; категории и вердикт — выше по цепочке.

---

## 2. Класс поддерживаемых выражений

Класс выражений, на котором корректна работа движка: **замкнутые числовые выражения над
рациональными числами Q, поддерживаемые расширенной грамматикой L_ext** (для шагов ученика)
и основной грамматикой L_v1 (для эталонных выражений — SPE и correctAnswer).

Источники:

- `docs/specifications/expression-v1.md` — исходное правило: L_v1 (Core grammar) для **обоих** операндов (эталон и ответ ученика), каноническая форма эталона.
- `docs/specifications/math-core-extension-v1.md` — **более позднее расширение**, изменяющее правило для ответа ученика: `studentAnswer` парсится по расширенной грамматике L_ext (степени, корни, проценты, модуль, `ChainNode`/S1, `ResourceGuard` — строки 425–428), тогда как эталон (`correctAnswer` и SPE) остаётся строго на L_v1 (строки 452–454).
- Ключевой инвариант: `correctAnswer` и SPE парсятся строго по L_v1; L_ext применяется **только** к `studentAnswer` (строка 454).

Вне класса:

- переменные и символьные выражения;
- уравнения и системы;
- неточные величины (вещественные приближения, интервальные);
- выражения, содержащие операции вне L_ext (для ученика) — они дают `UNSUPPORTED_OPERATION`
  на уровне вычисления, а не на уровне эквивалентности.

Обоснование: эквивалентность значений рациональных выражений определяется однозначно
через cross-multiplication (`a.n × b.d == b.n × a.d`); семантика соответствует
`Rational.valueEquals` (строки 545–550 `Rational.java`), но сам примитив
`Rational.valueEquals` в движке **не вызывается** из-за `null`-guard (он тарифицирует
через `ResourceGuard.payMul(null, ...)`); вместо него используется guard-aware
raw cross-multiplication над `BigInteger` (см. §5.2, §5.5). Для классов вне
рациональных замкнутых выражений математическая эквивалентность не определяется
(по [РЕШЕНИЕ PO: OQ-13] единственной является математическая эквивалентность
точных значений).

---

## 3. Контракт входа и выхода

### 3.1 Вход

Движок принимает **уже разобранные и вычисленные выражения** (объекты `ParsedStep` из
`verification/model/ParsedStep.java`), а не строки. Обоснование:

- **FR-INTEG-01** (строка 352 Requirements): повторное использование Math Core без
  реимплементации; парсинг и вычисление выполняются один раз на шаге;
- **FR-INPUT-04** (строка 309): каждый шаг валидируется (синтаксис + вычислимость) в момент
  проверки перехода, без пакетного предразбора. Это означает, что к моменту вызова движка
  разбор и вычисление уже выполнены и их ошибки (SYNTAX_ERROR / COMPUTATION_ERROR) уже
  отчитаны. Движок получает готовое значение или готовый код ошибки;
- **SV-R-08 / SV-R-09** (строки 252, 261 спецификации): отсутствие пакетного предразбора;
  повторное использование разобранных форм SPE без повторного разбора;
- **FR-FIRST-05** (first-error): движение через последовательность — линейное; повторный
  разбор в движке нарушил бы семантику «одна строка — один разбор».

Поэтому основной контракт — `EquivalenceResult check(ParsedStep a, ParsedStep b, ResourceGuard guard)` (подтверждён §5.2, §5.5, §6, §10).
`ResourceGuard` передаётся из оркестратора и обеспечивает единый бюджет на всю
последовательность (FR-INTEG-04, класс 3); см. §5.2. Строковый интерфейс
`checkEquivalence(String, String)` (присутствующий в существующей реализации) является
удобным фасадом для тестов, но не основным: он должен вызывать `StepNormalizer` для
получения `ParsedStep` и передавать их в основной контракт.

`ParsedStep` (фактический объект в репозитории, `verification/model/ParsedStep.java`) несёт:

- `normalizedExpression: String` — исходная строка после trim;
- `lexerMode: Lexer.Mode` — L_EXT или L_V1;
- `inputRole: VerificationInputRole` — STUDENT_ANSWER / CORRECT_ANSWER / PROBLEM_EXPRESSION;
- `state: State` — PARSED_EVALUATED / PARSED_NOT_EVALUABLE / PARSE_FAILED / TECHNICAL_FAILURE
  (фактические значения перечисления `ParsedStep.State`, строки 31–35);
- `ast: AstNode` — разборанный AST (или null);
- `value: Rational` — точное значение (или null);
- `studentErrorCode: ExpressionStudentErrorCode` — код ошибки ученика (или null);
- `referenceErrorCode: VerificationInputErrorCode` — код ошибки эталона (или null);
- `evaluationErrorCode: EvaluationErrorCode` — код ошибки вычисления (или null);
- `technicalFailureCode: TechnicalFailureCode` — код технической причины (или null);
  заполняется **только** в состоянии `TECHNICAL_FAILURE`, null в остальных (см. §3.6,
  §5.5);
- `diagnosticInfo: String` — человекочитаемая диагностика.

**Тип `TechnicalFailureCode` в `ParsedStep`:** в текущей реализации
`ParsedStep.java` технические сбои передаются через `EvaluationErrorCode` (при
`state = TECHNICAL_FAILURE`). Настоящая спецификация предлагает ввести отдельный
enum `TechnicalFailureCode` (не дублирующий `EvaluationErrorCode`) для чёткого
разделения категорий: `EvaluationErrorCode` — коды вычислительных ошибок (деление
на ноль, переполнение разрядности и т. д.); `TechnicalFailureCode` — коды
технических сбоев, не связанных с вычислением. Предлагаемые значения:
`MATH_CORE_UNEXPECTED_EXCEPTION`, `INTERNAL_ERROR`, `OTHER`. Реализация этого
enum — задача Stage 6.5.1/6.6.

**Обработка каждого состояния `ParsedStep.state` (без обобщения «любое state != PARSED_OK → NOT_EVALUABLE»):**

| `ParsedStep.state` | Результат движка | Обязательные поля | Передача дальше |
|---|---|---|---|
| `PARSED_EVALUATED` | участвует в сравнении значений | `value: Rational` | — |
| `PARSE_FAILED` | `NOT_EVALUABLE` | код ошибки парсинга (`studentErrorCode: ExpressionStudentErrorCode` для роли ученика; `referenceErrorCode: VerificationInputErrorCode` для роли эталона) | TransitionValidator → `SYNTAX_ERROR` (студент) / `PROBLEM_PARSE_ERROR` (эталон: `VerificationInputErrorCode.PROBLEM_PARSE_ERROR`) |
| `PARSED_NOT_EVALUABLE` | `NOT_EVALUABLE` | `evaluationErrorCode: EvaluationErrorCode` | TransitionValidator → `COMPUTATION_ERROR` (студент) / `REFERENCE_NOT_EVALUABLE` (эталон: `VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE`) |
| `TECHNICAL_FAILURE` | `TECHNICAL_FAILURE` (технический исход, отдельный код) | код технической причины (`evaluationErrorCode` в текущей реализации; предлагается отдельный `TechnicalFailureCode` — см. выше) | инфраструктурный исход, не категория ошибки ученика и не дефект задания |
| (исчерпание `ResourceGuard` в `PARSED_NOT_EVALUABLE`) | `BUDGET_EXHAUSTED` (технический исход) | нет значений | инфраструктурный исход (FR-ERROR-01, OQ-17) |

Отдельно: **ошибка эталона не является ошибкой ученика.** Для роли
`CORRECT_ANSWER` / `PROBLEM_EXPRESSION` ошибка парсинга или вычисления передаётся в
категорию дефекта задания: для `CORRECT_ANSWER` — `REFERENCE_NOT_EVALUABLE`
(`VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE`), для `PROBLEM_EXPRESSION` —
обработка аналогична (дефект задания). Движок передаёт исход `NOT_EVALUABLE` с кодом
через `ParsedStepDiagnostic` (source = REFERENCE_PARSE / EVALUATION); интерпретация
по роли и назначение категории — в TransitionValidator и оркестраторе.

### 3.2 Выход: модель `EquivalenceResult` (DTO/record)

Результат — **значение, а не boolean**. `EquivalenceResult` фиксируется как
неизменяемый DTO (Java record). Сигнатура:

```
record EquivalenceResult(
    EquivalenceOutcome outcome,
    Rational valueA,
    Rational valueB,
    ParsedStepDiagnostic errorA,
    ParsedStepDiagnostic errorB,
    TechnicalFailureCode technicalFailureCode,
    String diagnostics
) {}
```

Полный состав полей:

| Поле | Тип | Назначение |
|---|---|---|
| `outcome` | `EquivalenceOutcome` (enum, §3.3) | исход сравнения |
| `valueA` | `Rational` | точное значение первого выражения (или null) |
| `valueB` | `Rational` | точное значение второго выражения (или null) |
| `errorA` | `ParsedStepDiagnostic` (§3.5) | диагностика первого выражения (или null) |
| `errorB` | `ParsedStepDiagnostic` | диагностика второго выражения (или null) |
| `technicalFailureCode` | `TechnicalFailureCode` (§3.6) | код технической причины (или null) |
| `diagnostics` | `String` | человекочитаемая диагностика для TransitionValidator и FR-EXPLAIN-03 |

Поле `budgetExhausted: boolean` **не входит** в модель: исчерпание бюджета —
это значение outcome (`BUDGET_EXHAUSTED`), а не отдельный флаг.

Обоснование: FR-EXPLAIN-03 требует в объяснении `EQUIVALENCE_FAILURE` показать **оба
вычисленных рациональных значения** и то, каким должен был быть `step[k]`. Движок обязан
передавать оба значения, а не лишь флаг.

### 3.3 Исходы: enum `EquivalenceOutcome`

`EquivalenceOutcome` — enum с пятью значениями:

Математические исходы:

1. `EQUAL` — значения равны (математическая эквивалентность: `a.n × b.d == b.n × a.d`,
   семантика соответствует `Rational.valueEquals`, но примитив не вызывается — см. §5.2);
2. `NOT_EQUAL` — значения не равны (математическая неэквивалентность);
3. `NOT_EVALUABLE` — хотя бы одно выражение не вычислимо (код ошибки в `errorA`/`errorB`);
   исход `NOT_EVALUABLE` **не** означает `NOT_EQUAL` — это принципиально разные состояния.

Технические исходы (выделены как технические, не математические):

4. `BUDGET_EXHAUSTED` — бюджет `ResourceGuard` исчерпан; значения `valueA`/`valueB`
   не заполняются, Verdict не выдаётся (FR-ERROR-01, строки 61, 287 Requirements).
   `BUDGET_EXHAUSTED` — это значение outcome, а не отдельный флаг. Исход
   `NOT_EVALUABLE` **не** означает `NOT_EQUAL`: это принципиально разные состояния.
5. `TECHNICAL_FAILURE` — технический сбой, не связанный с исчерпанием бюджета
   (например, непредвиденный `RuntimeException` от Math Core, не относящийся к
   бюджету); код причины — в `technicalFailureCode`. Не является `NOT_EVALUABLE`.

Отображение в технический статус `COMPUTATION_BUDGET_EXHAUSTED` см. §5.4.

### 3.4 Инварианты `EquivalenceResult`

Таблица инвариантов: для каждого исхода — заполненные и пустые поля.

| Исход | Тип | `outcome` | `valueA` | `valueB` | `errorA` | `errorB` | `technicalFailureCode` | `diagnostics` |
|---|---|---|---|---|---|---|---|---|
| `EQUAL` | математический | `EQUAL` | заполнено (`Rational`) | заполнено (`Rational`) | null | null | null | заполнено |
| `NOT_EQUAL` | математический | `NOT_EQUAL` | заполнено (`Rational`) | заполнено (`Rational`) | null | null | null | заполнено |
| `NOT_EVALUABLE` (одна ошибочная сторона — A) | математический | `NOT_EVALUABLE` | null | заполнено (`Rational`) | заполнено | null | null | заполнено |
| `NOT_EVALUABLE` (одна ошибочная сторона — B) | математический | `NOT_EVALUABLE` | заполнено (`Rational`) | null | null | заполнено | null | заполнено |
| `NOT_EVALUABLE` (обе стороны ошибочны) | математический | `NOT_EVALUABLE` | null | null | заполнено | заполнено | null | заполнено |
| `BUDGET_EXHAUSTED` | технический | `BUDGET_EXHAUSTED` | null | null | null | null | null | заполнено (код `COMPUTATION_BUDGET_EXHAUSTED`) |
| `TECHNICAL_FAILURE` | технический | `TECHNICAL_FAILURE` | null | null | null | null | заполнено | заполнено |

**Единое правило заполнения `valueA` / `valueB`:**

| Исход | `valueA` | `valueB` |
|---|---|---|
| `EQUAL` | заполнено | заполнено |
| `NOT_EQUAL` | заполнено | заполнено |
| `NOT_EVALUABLE` | заполнено, если `ParsedStep A` в состоянии `PARSED_EVALUATED`; иначе null | заполнено, если `ParsedStep B` в состоянии `PARSED_EVALUATED`; иначе null |
| `BUDGET_EXHAUSTED` | null | null |
| `TECHNICAL_FAILURE` | null | null |

Правила:

- `errorA`/`errorB` заполняются **только** при `NOT_EVALUABLE`; при `EQUAL`, `NOT_EQUAL`,
  `BUDGET_EXHAUSTED` и `TECHNICAL_FAILURE` оба null.
- `technicalFailureCode` заполняется **только** при `TECHNICAL_FAILURE`; при всех
  остальных исходах — null.
- `diagnostics` заполняется при всех исходах (включая технические).
- Допустимо, что при `NOT_EVALUABLE` одна сторона заполнена, а другая null (когда
  одна из `ParsedStep` в состоянии `PARSED_EVALUATED`, а другая — в состоянии ошибки).
- Диагностика бюджета **не** передаётся через `errorA`/`errorB` (см. §5.4):
  `BUDGET_EXHAUSTED` имеет `errorA=null`, `errorB=null`; код `COMPUTATION_BUDGET_EXHAUSTED`
  передаётся в `diagnostics`.

### 3.5 `ParsedStepDiagnostic` (структура и источники)

`ParsedStepDiagnostic` — объединённый код с источником (DTO для передачи диагностики
выше). Структура:

| Поле | Тип | Назначение |
|---|---|---|
| `source` | `DiagnosticSource` (enum: `STUDENT_PARSE`, `REFERENCE_PARSE`, `EVALUATION`) | источник кода |
| `studentCode` | `ExpressionStudentErrorCode` (или null) | код ошибки парсинга ученика |
| `referenceCode` | `VerificationInputErrorCode` (или null) | код ошибки парсинга/вычисления эталона |
| `evaluationCode` | `EvaluationErrorCode` (или null) | код ошибки вычисления |

Источники диагностических кодов (из `ParsedStep`):

- `source = STUDENT_PARSE` → `studentCode` заполнен из `ParsedStep.studentErrorCode`
  (роль `STUDENT_ANSWER`, `state = PARSE_FAILED`);
- `source = REFERENCE_PARSE` → `referenceCode` заполнен из `ParsedStep.referenceErrorCode`
  (роль `CORRECT_ANSWER` / `PROBLEM_EXPRESSION`, `state = PARSE_FAILED` /
  `PARSED_NOT_EVALUABLE`);
- `source = EVALUATION` → `evaluationCode` заполнен из `ParsedStep.evaluationErrorCode`
  (`state = PARSED_NOT_EVALUABLE`, код **не** бюджетный; см. алгоритм §5.4).

`DiagnosticSource.BUDGET` **удалён из модели**: диагностика бюджета не передаётся
через `errorA`/`errorB` (по §3.4 `BUDGET_EXHAUSTED` имеет `errorA=null`, `errorB=null`).
Код `COMPUTATION_BUDGET_EXHAUSTED` передаётся в `diagnostics` результата (см. §5.4).

Вариант «оставить только `EvaluationErrorCode`» отклоняется: он терял бы
`studentErrorCode` (`ExpressionStudentErrorCode`) и `referenceErrorCode`
(`VerificationInputErrorCode`) из `ParsedStep`.

### 3.6 `TechnicalFailureCode`

`TechnicalFailureCode` — **предлагаемый** enum с кодами технических сбоев (не связанных
с бюджетом). В текущей реализации `ParsedStep.java` технические сбои передаются через
`EvaluationErrorCode` (при `state = TECHNICAL_FAILURE`); разделение — задача
Stage 6.5.1/6.6. Значения предложенного enum:

| Код | Назначение |
|---|---|
| `MATH_CORE_UNEXPECTED_EXCEPTION` | непредвиденный `RuntimeException` от Math Core, не относящийся к вычислению и бюджету |
| `INTERNAL_ERROR` | внутренний сбой (дефект компонента, не Math Core) |
| `OTHER` | любой другой технический сбой |

Обоснование: не дублирует `EvaluationErrorCode` (коды вычислительных ошибок).
`TechnicalFailureCode` — коды технических сбоев, не связанных с вычислением.

Заполняется в `ParsedStep.technicalFailureCode` (предлагаемое поле) только при
`state = TECHNICAL_FAILURE` (см. §3.1) и в `EquivalenceResult.technicalFailureCode`
только при `outcome = TECHNICAL_FAILURE`; при всех остальных исходах — null.
В текущей реализации код технической причины берётся из `ParsedStep.evaluationErrorCode`.

**Источник `TECHNICAL_FAILURE` в `EquivalenceResult`:** только из
`ParsedStep.technicalFailureCode` (предлагаемое) / `ParsedStep.evaluationErrorCode`
(текущее) при `ParsedStep.state = TECHNICAL_FAILURE` (см. §5.5, сценарий 1).
Движок **не** формирует `TECHNICAL_FAILURE` из `RuntimeException` во время
сравнения — такие исключения распространяются вверх (см. §5.5, сценарий 2).

Существующая в репозитории перечислительная модель `EquivalenceEngine.EquivalenceResult`
(`EQUIVALENT`, `NOT_EQUIVALENT`, `FIRST_INVALID`, `SECOND_INVALID`, `BOTH_INVALID`,
`RESOURCE_LIMIT_EXCEEDED`, `TECHNICAL_FAILURE`) покрывает эти исходы, но с нарушением
семантики FR-ERROR-01: `RESOURCE_LIMIT_EXCEEDED` и `TECHNICAL_FAILURE` смешиваются
в одном перечислении с математическими исходами, тогда как по Requirement технический
исход бюджета — это отдельный статус **вне** пяти полей результата (строки 61, 287).
Спецификация требует разделить: математические исходы (`EQUAL` / `NOT_EQUAL` /
`NOT_EVALUABLE`) и технические исходы (`BUDGET_EXHAUSTED` / `TECHNICAL_FAILURE`)
в одном enum `EquivalenceOutcome`.

---

## 4. Поток данных

Поток в Stage 6.5.1:

```
[строка шага]  ──(StepNormalizer, Stage 6.5.2)──►  ParsedStep{ast, value, state, ...}
                                                              │
                                                              ▼
                                                        EquivalenceEngine
                                                              │
                                                              ▼
                                                    ParsedStep{...}  (второе выражение)
                                                              │
                                                              ▼
                                              EquivalenceResult:
                                              outcome (EQUAL / NOT_EQUAL / NOT_EVALUABLE /
                                                       BUDGET_EXHAUSTED / TECHNICAL_FAILURE),
                                              valueA, valueB, errorA, errorB, diagnostics
                                                              │
                                                              ▼
                                    (TransitionValidator / StudentVerificationOrchestrator)
                                                              │
                                                              ▼
                                                Вердикт, категория, код, stepIndex
```

Однократность каждого шага:

- разбор (`Lexer` + `Parser`) — один раз на выражение, в `StepNormalizer` (FR-INTEG-01, SV-R-09);
- вычисление (`Evaluator.evaluate(AstNode, ResourceGuard)`) — один раз на выражение,
  в `StepNormalizer` (FR-INTEG-01);
- сравнение значений (raw cross-multiplication `BigInteger`) — один раз на пару,
  в `EquivalenceEngine` (FR-EQUIV-03, см. §5.2, §5.5), по единой последовательности из
  шести шагов, зафиксированной в §5.2 «Ресурсная стоимость `BigInteger.equals()`»:
  (1) списание стоимости первого умножения через `ResourceGuard.payMul`, затем
  `prod1 = a.n × b.d`; (2) списание стоимости второго умножения через
  `ResourceGuard.payMul`, затем `prod2 = b.n × a.d`; (3) получение консервативных
  верхних оценок битовой длины обоих произведений (`bitLength(a.n) + bitLength(b.d)`
  и `bitLength(b.n) + bitLength(a.d)`) без полного сравнения чисел;
  `maxBits = max(оценка1, оценка2)` — максимум берётся по малым целым битовым
  длинам, а не по `BigInteger`; (4) целочисленный расчёт стоимости сравнения
  `C_EQ_BIG = 1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L)`
  (тождественно `1 + ceil(maxBits/64)`); (5) списание `C_EQ_BIG` из общего
  бюджета (списание **до** `equals`); (6) только после успешного списания —
  `prod1.equals(prod2)`. `compareTo()` на `BigInteger` до списания бюджета не
  используется (BLOCKER-11).

Движок **не** вызывает `Lexer`, `Parser`, `Evaluator` повторно для выражений, уже
представленных как `ParsedStep` с `state == PARSED_EVALUATED` и заполненным `value`. Для
выражений, чьё состояние не допускает сравнения значений (`PARSE_FAILED`,
`PARSED_NOT_EVALUABLE`), движок не выполняет сравнения, а передаёт исход `NOT_EVALUABLE`
с кодом ошибки через `ParsedStepDiagnostic` (см. таблицу §3.1). Для `TECHNICAL_FAILURE`
— исход `TECHNICAL_FAILURE` с кодом причины. Для исчерпания бюджета — `BUDGET_EXHAUSTED`.

---

## 5. Обработка ошибок и ресурсов

### 5.1 Исходы, передаваемые движком

Движок не классифицирует ошибки по 8-канонической схеме (FR-ERROR-01) и **не** назначает
категории. Он передаёт `TransitionValidator`:

- исход `EQUAL` / `NOT_EQUAL` / `NOT_EVALUABLE` / `BUDGET_EXHAUSTED` / `TECHNICAL_FAILURE`;
- для `NOT_EVALUABLE` — код ошибки через `ParsedStepDiagnostic` (`errorA` / `errorB`),
  источник которого — `studentErrorCode` (`ExpressionStudentErrorCode`), `referenceErrorCode`
  (`VerificationInputErrorCode`) или `evaluationErrorCode` (`EvaluationErrorCode`) (см. §3.5);
- для `BUDGET_EXHAUSTED` — технический исход, значения `valueA`/`valueB` не заполняются.

`TransitionValidator` назначает категорию (FR-ERROR-01):

- `NOT_EVALUABLE` на шаге ученика (`inputRole = STUDENT_ANSWER`) → `COMPUTATION_ERROR`;
- `NOT_EQUAL` на промежуточной паре → `EQUIVALENCE_FAILURE`;
- `NOT_EQUAL` на паре (step[0], SPE) → `PROBLEM_MISMATCH`;
- `NOT_EQUAL` на финальной паре (step[n], correctAnswer) → `INCORRECT_FINAL`;
- `BUDGET_EXHAUSTED` / `TECHNICAL_FAILURE` → инфраструктурный исход, не категория ошибки
  ученика и не дефект задания (FR-ERROR-01, OQ-17).

**Ошибки эталона (CORRECT_ANSWER / PROBLEM_EXPRESSION):**

- `ParsedStep` эталона (`inputRole = CORRECT_ANSWER`) в состоянии `PARSE_FAILED` /
  `PARSED_NOT_EVALUABLE` → движок возвращает `NOT_EVALUABLE` с кодом
  `referenceErrorCode = VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE`
  (или `PROBLEM_PARSE_ERROR` при ошибке парсинга); TransitionValidator назначает
  категорию дефекта задания.
- `ParsedStep` эталона (`inputRole = PROBLEM_EXPRESSION`) в аналогичном состоянии →
  движок возвращает `NOT_EVALUABLE` с кодом `referenceErrorCode =
  VerificationInputErrorCode.PROBLEM_PARSE_ERROR` (или `REFERENCE_NOT_EVALUABLE`
  при ошибке вычисления); TransitionValidator назначает категорию дефекта задания.
- Движок **не** назначает категории; он возвращает исход `NOT_EVALUABLE` с кодом
  через `ParsedStepDiagnostic` (source = REFERENCE_PARSE / EVALUATION) и не
  интерпретирует роль.

Оркестратор **не** назначает категории — он принимает готовую категорию от
TransitionValidator и формирует Verdict.

### 5.2 ResourceGuard: единый жизненный цикл и механизм учёта

**Жизненный цикл общего `ResourceGuard`:**

1. Оркестратор создаёт **один** `ResourceGuard` на всю последовательность проверки
   (FR-INTEG-04, класс 3). Этот guard существует на протяжении всего цикла по парам
   и передаётся во все компоненты, расходующие бюджет.
2. `StepNormalizer` **не** создаёт собственный `ResourceGuard` (текущая реализация
   `StepNormalizer.java`, строка 94 `new ResourceGuard()`, является расхождением — см. §10,
   пункт 3). Контракт `StepNormalizer` принимает `ResourceGuard` из оркестратора:
   `ParsedStep normalize(String expression, Lexer.Mode mode, VerificationInputRole role, ResourceGuard guard)`.
3. `EquivalenceEngine` принимает тот же `ResourceGuard` из оркестратора через сигнатуру:
   `EquivalenceResult check(ParsedStep a, ParsedStep b, ResourceGuard guard)`.
4. Guard не создаётся повторно ни в `StepNormalizer`, ни в `EquivalenceEngine`.

**Распределение расходов по участкам (каждый участок назван явно):**

| Участок | Расходует бюджет? | Механизм | Ссылка |
|---|---|---|---|
| Вход в узлы AST при вычислении каждого шага | да (уже сделано) | `guard.consume(1)` в `evaluateInternal`; `payAdd/payMul/payDiv` для бинарных операций | `Evaluator.java`, метод `evaluateInternal`, строка 49 (`guard.consume(1)`) |
| Сравнение двух значений `a` и `b` через cross-multiplication (raw `BigInteger`) | **да** — стоимость двух умножений `BigInteger × BigInteger` списывается через `ResourceGuard.payMul(guard, …)` **до** каждого умножения, стоимость сравнения `BigInteger.equals` — через `guard.consume(C_EQ_BIG)` **до** `prod1.equals(prod2)`, где `C_EQ_BIG` вычисляется целочисленно: `1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L)` = `1 + ceil(maxBits/64)` (зафиксированная единая последовательность шести шагов и обоснование тарифа — в §5.2 «Ресурсная стоимость `BigInteger.equals()`»; `compareTo()` на `BigInteger` до списания бюджета не используется) | Механизм: `EquivalenceEngine` **не** использует `Rational.multiply` (он нормализует результат через `Rational.of`, что делает сравнение числителей продуктов некорректным — см. ниже «Математическая корректность»). Вместо этого `EquivalenceEngine` выполняет **сырое** cross-multiplication над `BigInteger`-компонентами (точно тот же паттерн, что в `Rational.valueEquals`, `Rational.java`, строки 545–550): `prod1 = a.getNumerator().multiply(b.getDenominator())` и `prod2 = b.getNumerator().multiply(a.getDenominator())`. Бюджет **не** тратится внутри `BigInteger.multiply` (у `BigInteger` нет guard-aware API); тарификация выполняется явным вызовом `ResourceGuard.payMul(guard, …)` **до** каждого умножения и `guard.consume(C_EQ_BIG)` **до** сравнения `prod1.equals(prod2)`. `maxBits` — консервативная верхняя оценка битовой длины произведений (`bitLength(a.n) + bitLength(b.d)`, `bitLength(b.n) + bitLength(a.d)`) без полного сравнения чисел; `maxBits = max(оценка1, оценка2)` сравнивает малые целые битовые длины, а не `BigInteger`. Точка проверки бюджета — в `payMul` / `consume` → `guard.consume(…)` (бросает `ResourceExhaustedException` при исчерпании). | `Rational.java`: геттеры `getNumerator`/`getDenominator` (строки 50, 54), `valueEquals`-паттерн (строки 545–550); `ResourceGuard.java`: статический метод `payMul` (строка 113), `L(BigInteger)` (строка 64), `consume(long)` (строка 45), `ResourceExhaustedException` |
| Создание `ParsedStep` в `StepNormalizer` | да — через `Evaluator.evaluate(ast, guard)` | `StepNormalizer.normalize` принимает guard из оркестратора и передаёт в `Evaluator.evaluate`; `ResourceExhaustedException` перехватывается и маппится в `EvaluationErrorCode.BUDGET_EXHAUSTED` | `StepNormalizer.java`, строки 94, 97, 117 (текущая реализация создаёт собственный guard — расхождение §10, п. 3) |

**Механизм сравнения (guard-aware, математически корректный):** `EquivalenceEngine`
не вызывает `Rational.valueEquals` (который не тратит бюджет общего guard — см. §10,
п. 9) и **не** использует `Rational.multiply` (который нормализует результат — см.
«Математическая корректность» ниже). Вместо этого `EquivalenceEngine` выполняет **сырое**
cross-multiplication над `BigInteger`-компонентами — тот же алгоритм, что в
`Rational.valueEquals` (`Rational.java`, строки 545–550), но с тарификацией через
общий `guard`.

Конкретный псевдокод сравнения `a` и `b` (оба `Rational`, `state = PARSED_EVALUATED`),
единая последовательность шагов 1–6 (BLOCKER-11):

```
BigInteger aN = a.getNumerator();
BigInteger aD = a.getDenominator();
BigInteger bN = b.getNumerator();
BigInteger bD = b.getDenominator();

// ШАГ 1. Списание стоимости первого умножения (проверка бюджета ДО умножения):
ResourceGuard.payMul(guard, aN, bD);
BigInteger prod1 = aN.multiply(bD);

// ШАГ 2. Списание стоимости второго умножения:
ResourceGuard.payMul(guard, bN, aD);
BigInteger prod2 = bN.multiply(aD);

// ШАГ 3. Консервативные верхние оценки битовой длины обоих произведений
// БЕЗ полного сравнения чисел. В каждом произведении второй множитель —
// знаменатель нормализованного Rational (строго положителен, d > 0 —
// Rational.of, Rational.java, строки 90–107), поэтому для пары (n, d > 0)
// выполняется: bitLength(|n × d|) ≤ bitLength(n) + bitLength(d)
// (см. §5.2, подраздел 3 — доказательство).
// СЕМАНТИКА BigInteger.bitLength():
// - определён для всех BigInteger (включая отрицательные), без создания
//   нового объекта (abs().bitLength() ЗАПРЕЩЕНО — abs() может создать
//   новый объект BigInteger);
// - для x > 0: bitLength(x) = floor(log2(x)) + 1 = битовая длина модуля;
// - для x = 0: bitLength(x) = 0;
// - для x < 0: bitLength(x) = ceil(log2(-x)) (например, bitLength(-8) = 3,
//   тогда как bitLength(8) = 4; bitLength(-1) = 0, bitLength(1) = 1).
//   В общем случае bitLength(x) ≤ bitLength(|x|) — для отрицательных чисел
//   это НЕ длина модуля.
int est1 = aN.bitLength() + bD.bitLength();
int est2 = bN.bitLength() + aD.bitLength();
// maxBits — максимум двух МАЛЫХ ЦЕЛЫХ (битовых длин), а не полное сравнение BigInteger:
int maxBits = Math.max(est1, est2);

// ШАГ 4. Расчёт стоимости сравнения по зафиксированной целочисленной формуле.
// maxBits — Готовое значение битовой длины (int); тарифные единицы — по 64 бита,
// C_EQ_BIG = 1 + ceil(maxBits/64). Расчёт НЕ является вызовом ResourceGuard.L() над
// BigInteger.valueOf(maxBits): L() измеряет битовую длину переданного числа,
// тогда как maxBits уже является битовой длиной. Целочисленный расчёт не зависит
// от семантики L:
long C_EQ_BIG = 1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L);

// ШАГ 5. Списание бюджета (ДО equals):
guard.consume(C_EQ_BIG);

// ШАГ 6. Только после успешного списания — сравнение raw BigInteger-произведений
// (не числителей Rational!):
boolean equal = prod1.equals(prod2);
```

Ключевые свойства последовательности (BLOCKER-11):

- До ШАГА 5 (списания стоимости сравнения) **не выполняется** `compareTo()` или иное
  полное сравнение `BigInteger`: ШАГ 3 сравнивает только малые целые битовые длины
  (`int`), а не числа; `maxBits` — верхняя оценка, а не точная битовая длина.
- Получение `maxBits` **не требует** полного сравнения чисел и **не создаёт** новых
  больших чисел: `BigInteger.bitLength()` — константное обращение без аллокации
  (включая отрицательные числа).
- Списание выполняется **до** `equals()`: если `guard.consume(C_EQ_BIG)` бросает
  `ResourceExhaustedException`, сравнение не выполняется (исход `BUDGET_EXHAUSTED`,
  см. §5.4, §5.5).
- Для тарифа нужна максимальная битовая длина (`maxBits`), а не то, какое число
  численно больше; поэтому `maxBits` берётся как максимум верхних оценок, а не как
  `max(prod1, prod2)` по значению.

Все методы подтверждены исходниками:
- `Rational.getNumerator()` / `getDenominator()` — `Rational.java`, строки 50, 54;
- `BigInteger.multiply(BigInteger)` — стандартный JDK API;
- `BigInteger.equals(BigInteger)` — стандартный JDK API (сравнение по значению);
- `BigInteger.bitLength()` — стандартный JDK API: **без создания нового
  объекта**; определён для всех `BigInteger`, включая отрицательные.
  Семантика: для `x > 0` — `floor(log2(x)) + 1` (длина модуля); для `x = 0` —
  `0`; для `x < 0` — `ceil(log2(-x))` (например, `bitLength(-8) = 3`,
  `bitLength(8) = 4`; `bitLength(-1) = 0`, `bitLength(1) = 1`). В общем случае
  `bitLength(x) ≤ bitLength(|x|)` — для отрицательных чисел это **не** длина
  модуля (см. §5.2, подраздел 3 и пункт (b) «Ограничения и открытые вопросы
  по битовой длине»). Использование `abs().bitLength()` **запрещено**.
- `ResourceGuard.payMul(ResourceGuard, BigInteger, BigInteger)` — статическая функция,
  `ResourceGuard.java`, строка 113 (`if (g != null) g.consume(cMul(a, b));`);
- `ResourceGuard.consume(long)` — строка 45, бросает `ResourceExhaustedException` (unchecked / непроверяемое исключение, наследуется от `RuntimeException`)
  при исчерпании.

Существующий `ResourceGuard.payCmp(ResourceGuard)` (строка 110) списывает ровно
1 единицу (`C_CMP = 1`, строка 71): это тариф для сравнений знака/нулевости,
проверок бита показателя и аналогичных дешёвых операций (см. §5.2, подраздел 1).
Он **не применяется** к полному сравнению `prod1.equals(prod2)`: стоимость такого
сравнения — `C_EQ_BIG = 1 + L(maxBits)` (зафиксированная формула из §5.2, подраздел 2:
`L(maxBits) = ceil(maxBits/64)` — число 64-битных тарифных единиц в значении
`maxBits`; в реализации `EquivalenceEngine` расчёт выполняется **целочисленно** по
`maxBits` — `1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L)` — **без
вызова `ResourceGuard.L()`**),
и списание выполняется прямым вызовом `guard.consume(C_EQ_BIG)`. Метод
`ResourceGuard.payEq(…)` в существующей реализации **отсутствует** (подтверждено
поиском по исходникам); его добавление рассматривается в §10 как открытый вопрос,
а не как существующий API.

**Ответственность за проверку бюджета:** проверка и списание выполняются
`ResourceGuard.payMul(guard, …)` **до** каждого `BigInteger.multiply` (явный вызов
в `EquivalenceEngine`) и `guard.consume(C_EQ_BIG)` **до** `prod1.equals(prod2)`, где
`C_EQ_BIG = 1 + L(maxBits)` (зафиксированная формула из §5.2, подраздел 2:
`L(maxBits) = ceil(maxBits/64)`, в реализации `EquivalenceEngine` расчёт
выполняется целочисленно по `maxBits` без вызова `ResourceGuard.L()`;
последовательность — в «Ресурсная стоимость `BigInteger.equals()`» ниже). Движок не полагается на guard-aware API `Rational`
(который нормализует результат и не подходит для raw-сравнения) и не использует
`Rational.valueEquals` (который тарифицирует через `null`-guard). Общий guard,
созданный оркестратором, передаётся в оба вызова `payMul` и в `consume` — обход
исключён.

**Математическая корректность (почему НЕ `Rational.multiply`):** `Rational.multiply`
вызывает `Rational.of(n, d)`, который нормализует результат (знак в числитель,
`gcd(|n|, d) = 1`, `Rational.java`, строки 90–107). Поэтому сравнение **числителей**
рациональных продуктов `prod1.getNumerator().equals(prod2.getNumerator())` **не
эквивалентно** сравнению исходных произведений `a.n × b.d` и `b.n × a.d`.
Контрпример: `a = 2/3`, `b = 4/6` → `prod1 = 2/3 × 6 = 4`, `prod2 = 4/6 × 3 = 2` →
сравнение числителей `4 ≠ 2` → ложный `NOT_EQUAL` (фактически `a` и `b` равны,
поскольку `4/6 = 2/3`). Алгоритм raw-сравнения `aN.multiply(bD).equals(bN.multiply(aD))`
избегает этой проблемы: произведения не нормализуются, и сравнение эквивалентно
`a.n × b.d == b.n × a.d`.

**Формальное доказательство корректности алгоритма cross-multiplication (BLOCKER-12):**

Алгоритм сравнения двух `Rational` значений `a = a.n / a.d` и `b = b.n / b.d`
выполняет следующие шаги (единая последовательность из шести шагов — см. псевдокод в §5.2):

1. `ResourceGuard.payMul(guard, a.n, b.d); prod1 = a.n.multiply(b.d)`
2. `ResourceGuard.payMul(guard, b.n, a.d); prod2 = b.n.multiply(a.d)`
3. `est1 = bitLength(a.n) + bitLength(b.d); est2 = bitLength(b.n) + bitLength(a.d); maxBits = max(est1, est2)`
4. `C_EQ_BIG = 1 + ceil(maxBits/64)` (целочисленно)
5. `guard.consume(C_EQ_BIG)` (списание **до** `equals`)
6. `prod1.equals(prod2)`

Доказательство корректности по всем пांच пунктам:

**1. Знак и нормализация знаменателей.**
По `Rational.of` (`Rational.java`, строки 90–107) для любого корректного `Rational`:
- знаменатель строго положителен: `a.d > 0`, `b.d > 0` (если `d < 0` на входе, знак переносится в числитель: `n = n.negate(); d = d.negate()`);
- знак всегда хранится в числителе: `a.n`, `b.n` могут быть любого знака, `a.d`, `b.d > 0`.
Отсюда эквивалентность дробей без деления и без нормализации промежуточных произведений:
`a.n / a.d == b.n / b.d  ⇔  a.n × b.d == b.n × a.d`
(перекрёстное умножение по положительным знаменателям — эквивалентное преобразование).
В отличие от `Rational.multiply`, где `Rational.of` сокращает результат через `gcd`, здесь произведения `prod1` и `prod2` **не нормализуются**, поэтому множители не теряются и сравнение `prod1.equals(prod2)` математически эквивалентно исходному равенству дробей.

**2. Корректность сравнения отрицательных рациональных чисел.**
При `a.d > 0` и `b.d > 0`:
- знак левого произведения `a.n × b.d` совпадает со знаком `a.n` (так как `b.d > 0`);
- знак правого произведения `b.n × a.d` совпадает со знаком `b.n` (так как `a.d > 0`).
Случаи:
- Если `a` и `b` разных знаков (`signum(a.n) ≠ signum(b.n)`), то знаки `prod1` и `prod2` различны → `prod1.equals(prod2)` строго `false` (`NOT_EQUAL`).
- Если оба отрицательны (`a.n < 0`, `b.n < 0`), то `prod1 < 0` и `prod2 < 0`. `BigInteger.equals` сравнивает и `signum`, и модуль `mag`, поэтому:
  `(-|a.n| × b.d) == (-|b.n| × a.d)  ⇔  |a.n| × b.d == |b.n| × a.d`.
  Отрицательные произведения сравниваются корректно без специальной обработки знака.

**3. Поведение при нулевом числителе.**
По `Rational.of` (`Rational.java`, строки 95–98) ноль представляется как `0/1` (`n = 0`, `d = 1`):
- Если `a = 0` (`a.n = 0`) и `b = 0` (`b.n = 0`): `prod1 = 0 × b.d = 0`, `prod2 = 0 × a.d = 0` → `0.equals(0)` → `EQUAL`.
- Если `a = 0` (`a.n = 0`) и `b ≠ 0` (`b.n ≠ 0`): `prod1 = 0`, а `prod2 = b.n × a.d ≠ 0` (так как `b.n ≠ 0` и `a.d > 0`) → `NOT_EQUAL`.
- Симметрично для `b = 0`, `a ≠ 0`.
Нулевые случаи обрабатываются корректно без специальных веток.

**4. Отсутствие переполнения и соблюдение ограничений битности.**
- `BigInteger` имеет произвольную точность: целочисленное переполнение при умножении `a.n × b.d` и `b.n × a.d` невозможно (в отличие от `int`/`long`).
- По `Rational.java` (строки 29, 562–565) и `ResourceGuard.java` (строка 14) каждый `Rational` ограничен `MAX_RESULT_BITS = 4096`:
  `a.n.abs().bitLength() ≤ 4096`, `a.d.bitLength() ≤ 4096`, аналогично для `b`.
  Следовательно, каждое произведение строго меньше `2^8192`:
  `bitLength(|a.n × b.d|) ≤ bitLength(a.n) + bitLength(b.d) ≤ 4096 + 4096 = 8192`
  (доказано в §5.2 подразделе 3 для пары `(n, d>0)`).
  Это строго укладывается в `MAX_TEMP_BITS = 8193` (`ResourceGuard.java`, строка 15) с запасом 1 бит.
- Целочисленный расчёт `maxBits = max(est1, est2)` использует `int`:
  `est1, est2 ≤ 8192`, `maxBits ≤ 8192` — переполнение `int` невозможно.
- `C_EQ_BIG = 1L + ceil(maxBits/64) ≤ 1 + ceil(8192/64) = 129` — значение помещается в `long` с огромным запасом.

**5. Списание бюджета до выполнения потенциально дорогих операций.**
Порядок в алгоритме (псевдокод §5.2) гарантирует:
1) `ResourceGuard.payMul(guard, aN, bD)` вызывается строго ДО `aN.multiply(bD)`;
2) `ResourceGuard.payMul(guard, bN, aD)` вызывается строго ДО `bN.multiply(aD)`;
3) оценка `maxBits` использует только `bitLength()` (без `abs()`, без аллокации больших чисел, без `compareTo()` на `BigInteger`);
4) `guard.consume(C_EQ_BIG)` вызывается строго ДО `prod1.equals(prod2)`.
При исчерпании бюджета на любом из шагов 1, 2 или 5 `ResourceExhaustedException` прерывает выполнение **ДО** соответствующей дорогой операции и переводит исход в `BUDGET_EXHAUSTED` (см. §5.4, §5.5). Никакое сравнение `BigInteger` (ни `compareTo`, ни `equals`) не выполняется до успешного списания стоимости.

**Ресурсная стоимость `BigInteger.equals()` (BLOCKER-11):**

Сравнение `prod1.equals(prod2)` — самостоятельный участок, требующий явной
тарификации. Ниже — формальное обоснование выбранной модели.

**1. Абстрактная модель стоимости.**

Одна единица бюджета `ResourceGuard` (cost-unit) — это **абстрактная тарифная
единица, равная стоимости обработки 64-битной группы слов магнитуды
`BigInteger`** (сравнение или арифметика этой группы с учётом переноса/знака),
плюс отдельная контрольная надбавка в 1 единицу за операцию. Это согласовано
с существующими тарифами:
- `L(x) = ceil(bits(x)/64)` (`ResourceGuard.java`, строки 61–68) — количество
  64-битных тарифных единиц в `x`;
- `cAdd(a,b) = 1 + max(L(a), L(b))` (строка 77) — стоимость сложения: одна
  единица за контрольную операцию + по одной за каждую 64-битную тарифную
  единицу в длиннейшем операнде;
- `cMul(a,b) = 1 + L(a) × L(b)` (строка 82) — стоимость умножения: квадратичная
  в L;
- `cCmp() = 1` (строка 71) — константа **дешёвых** сравнений (знак/нулевость,
  проверка бита показателя), используемая в `Rational.compareTo`, `Rational.pow`
  и др. (строки 274, 279, 286, 304, 321, 385, 392, 398, 432). `cCmp() = 1`
  **не применяется** к полному сравнению двух больших `BigInteger`.

Важно: `cCmp() = 1` в существующей модели `ResourceGuard` применяется **только к
сравнению знака/нулевости и к проверке бита показателя** (например,
`k.abs().compareTo(MAX_EXPONENT_BI) > 0`, `k.signum() == 0`, `e & 1`). Это
**не** та же операция, что полное сравнение двух больших `BigInteger`
магнитудами. Полное сравнение двух произвольных больших чисел **не имеет**
фиксированной стоимости 1: его стоимость растёт с битовой длиной операндов и
определяется формулой `C_EQ_BIG = 1 + L(maxBits)` (подраздел 2).

**2. Зафиксированная формула стоимости сравнения.**

Для сравнения `prod1.equals(prod2)` единственной формулой стоимости является:

```text
L(x)   = ceil(bits(x) / 64)      — тарифные единицы по 64 бита (определение
                                    тарифной модели ResourceGuard)
C_EQ_BIG  = 1 + L(maxBits)          — где L(maxBits) = ceil(maxBits / 64):
                                   C_EQ_BIG вычисляется от ЗНАЧЕНИЯ maxBits
                                   (готовой битовой длины) **целочисленно**:
                                   C_EQ_BIG = 1L + (maxBits / 64L) +
                                          (maxBits % 64L == 0 ? 0L : 1L)
                                   Алгоритм НЕ вызывает ResourceGuard.L() —
                                   см. «Неоднозначность, устранённая в настоящей
                                   версии» и §10, пп. 10–11.
```

**Неоднозначность, устранённая в настоящей версии:** `ResourceGuard.L(BigInteger)`
измеряет битовую длину **переданного числа** (`L(x) = ceil(bitLength(x)/64)`).
Аргумент `maxBits` — это **уже готовое значение битовой длины** (например, 8192),
а не число, битовую длину которого нужно измерить. Вызов
`L(BigInteger.valueOf(8192))` дал бы `ceil(14/64) = 1` (битовая длина числа
`8192` равна 14), что дало бы `C_EQ_BIG = 2` вместо `129`. Поэтому в реализации
`EquivalenceEngine` расчёт выполняется **целочисленно, без обращения к
`BigInteger` и без вызова `L`**:

```text
C_EQ_BIG = 1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L)
```

Эта формула тождественна `1 + ceil(maxBits/64)` для целых `maxBits ≥ 0` и
используется во всех псевдокодах и последовательностях настоящего документа.

`maxBits` — консервативная верхняя оценка битовой длины обоих произведений,
получаемая **без полного сравнения чисел** (подраздел 3):

```text
est1   = bitLength(a.n) + bitLength(b.d)
est2   = bitLength(b.n) + bitLength(a.d)
maxBits = max(est1, est2)
```

Здесь `max(est1, est2)` — сравнение **малых целых** (битовых длин, тип `int`),
а не `BigInteger`: оно не является полным сравнением больших чисел и допустимо
до списания бюджета.

**Контрольная таблица (арифметически проверена):**

| `bits` | `L(x) = ceil(bits/64)` | `C_EQ_BIG = 1 + L(x)` |
|---|---|---|
| 4096 | 64 | 65 |
| 8192 | 128 | 129 |
| 8193 | 129 | 130 |

Контрольная таблица фиксирует формулу `C_EQ_BIG = 1 + L(maxBits)` для **произвольного**
`maxBits` (любого значения битовой длины); фактическая верхняя граница `maxBits`
в настоящем механизме — `maxBits ≤ 8192` (см. подраздел 5 и п. (c)), так что в
рамках допустимых `Rational` реализуется строка `8192 → 129`; строка `8193 → 130`
сохраняется как проверка формулы на значении выше фактической границы.

**3. Консервативность оценки битовой длины (почему тариф не занижается).**

Доказательство строится для пары `(n, d)`, где `d > 0` — инвариант
нормализованного `Rational`: в обоих произведениях `prod1 = a.n × b.d` и
`prod2 = b.n × a.d` второй множитель — знаменатель нормализованного `Rational`
(`Rational.of`, `Rational.java`, строки 90–107), поэтому он **строго
положителен**.

Семантика `BigInteger.bitLength()` (см. ШАГ 3 псевдокода и пункт (b)):
для `x > 0` — `floor(log2(x)) + 1`; для `x = 0` — `0`; для `x < 0` —
`ceil(log2(-x))`. Из определения следует:
- для любого `n` (включая отрицательные, в том числе `n = -1` и `n = -2^k`):
  `|n| ≤ 2^bitLength(n)`;
- для `d > 0`: `0 < d < 2^bitLength(d)` (строгое, так как `d` положителен).

**Утверждение:** для любого `n ∈ ℤ` и `d > 0` выполняется
`bitLength(|n × d|) ≤ bitLength(n) + bitLength(d)`.

Доказательство:
- Если `n = 0`: `n × d = 0`, `bitLength(|0|) = 0 ≤ 0 + bitLength(d)` —
  тривиально.
- Если `n ≠ 0`:
  - `|n| ≤ 2^bitLength(n)` (из определения `bitLength`, верно для отрицательных
    `n`, в том числе `n = -1` и `n = -2^k`);
  - `d > 0`, поэтому `d < 2^bitLength(d)` (строгое);
  - перемножая: `|n × d| = |n| · d < 2^bitLength(n) · 2^bitLength(d) =
    2^(bitLength(n) + bitLength(d))`;
  - `|n × d|` — положительное целое, строго меньшее `2^est`, где
    `est = bitLength(n) + bitLength(d)`;
  - для положительного целого `m < 2^est` выполняется `floor(log2(m)) < est`,
    а значит `floor(log2(m)) + 1 ≤ est`, т. е. `bitLength(m) ≤ est`;
  - поэтому `bitLength(|n × d|) ≤ est = bitLength(n) + bitLength(d)`.

Проверка граничных отрицательных случаев:
- `n = -1, d = 1`: `bitLength(-1) = 0`, `bitLength(1) = 1`, `est = 1`,
  `|-1 × 1| = 1`, `bitLength(1) = 1 ≤ 1` ✓
- `n = -8, d = 1`: `bitLength(-8) = 3`, `bitLength(1) = 1`, `est = 4`,
  `|-8 × 1| = 8`, `bitLength(8) = 4 ≤ 4` ✓

Связь с `BigInteger.equals()`: `BigInteger.equals()` сравнивает знак
(`signum`) и внутренний массив слов модуля `mag`, разрядность которого
определяется битовой длиной **модуля** `bitLength(|prod|)` (а не знаковым
`bitLength(prod)` — что особенно важно, например, для `-2^k`, где
`bitLength(-2^k) = k`, а модуль `2^k` занимает `k + 1` бит). Поскольку
доказано `bitLength(|prod1|) ≤ est1` и `bitLength(|prod2|) ≤ est2`, то
`max(bitLength(|prod1|), bitLength(|prod2|)) ≤ maxBits = max(est1, est2)`.
Следовательно, целочисленный тариф `C_EQ_BIG = 1 + ceil(maxBits / 64)`
(при 64-битных тарифных единицах) покрывает стоимость сравнения знака и
полного массива слов модуля обоих произведений и **не занижает** тариф ни
для положительных, ни для отрицательных числителей.

Оценка использует только `bitLength()` сомножителей (константное обращение,
без аллокации) и не выполняет полного сравнения `BigInteger`; числа между
собой не сравниваются полностью. Для тарифа нужна максимальная битовая
длина, а не то, какое число численно больше: никакого `compareTo()` на
`BigInteger` до списания бюджета не выполняется.

**4. Момент списания и поведение при исчерпании.**

- `ResourceGuard` **не** имеет существующей функции `payEq(g, a, b)` (поиск по
  исходникам подтверждает отсутствие); сигнатура такого метода в настоящем
  документе **не утверждается** и его добавление — открытый вопрос (см. §10,
  пункт 10 и §5.2, подраздел «Ограничения и открытые вопросы по битовой длине»,
  пункт (a)). Списание выполняется прямым вызовом существующего публичного API:
  `guard.consume(C_EQ_BIG)`; `C_EQ_BIG` вычисляется **целочисленно** по значению
  `maxBits` (формула из подраздела 2: `1L + (maxBits / 64L) +
  (maxBits % 64L == 0 ? 0L : 1L)`), без обращения к `BigInteger` и без вызова
  `ResourceGuard.L(…)`. Это не новый метод `ResourceGuard`.
- Если `consume` бросает `ResourceExhaustedException` (unchecked / непроверяемое исключение, наследуется от `RuntimeException`, строки 51–54), сравнение
  не выполняется — исход `BUDGET_EXHAUSTED` (§5.4, §5.5): `valueA=null`,
  `valueB=null`, `errorA=null`, `errorB=null`, `diagnostics` содержит
  `COMPUTATION_BUDGET_EXHAUSTED`.
- Порядок (единственная последовательность, шаги 1–6):
  `payMul(a.n, b.d)` → `prod1 = a.n × b.d` → `payMul(b.n, a.d)` →
  `prod2 = b.n × a.d` → оценка `maxBits` → `C_EQ_BIG = 1 + L(maxBits)` →
  `guard.consume(C_EQ_BIG)` → `prod1.equals(prod2)`.

**5. Максимальная стоимость одного сравнения.**

Граница `maxBits ≤ 8192` выводится явно из инвариантов `Rational`, подтверждённых
исходниками (подраздел «Ограничения и открытые вопросы по битовой длине», пункт
(c)): нормализованное `Rational` имеет знаменатель строго положителен (знак
перенесён в числитель — `Rational.of`, `Rational.java`, строки 90–107), и
`checkNormalizedResult` (`Rational.java`, строки 562–565) проверяет
`result.numerator.abs().bitLength() > MAX_RESULT_BITS ||
result.denominator.bitLength() > MAX_RESULT_BITS`, где
`MAX_RESULT_BITS = 4096` (`Rational.java`, строка 29; `ResourceGuard.java`,
строка 14). Так как `bitLength(n) ≤ bitLength(|n|) = n.abs().bitLength() ≤ 4096`
(для `n` любого знака, в том числе отрицательного) и `bitLength(d) ≤ 4096`
(для `d > 0`), то
`est = bitLength(n) + bitLength(d) ≤ 4096 + 4096 = 8192`,
и `maxBits ≤ 8192`.

Поэтому `C_EQ_BIG ≤ 1 + ceil(8192/64) = 129` cost-units. Это **конечная,
предсказуемая** верхняя граница, не зависящая от размера исходных выражений.
Связь с внешним лимитом: `maxBits ≤ 8192` удовлетворяет временному лимиту
`MAX_TEMP_BITS = 8193` (`ResourceGuard.java`, строка 15) с запасом 1 бит —
каждое произведение `a.n × b.d` и `b.n × a.d` является временным значением, и
превышение 8193 бит классифицировалось бы как `TEMP_BITS_EXCEEDED` →
`BUDGET_EXHAUSTED` (§5.4), чего по инвариантам `Rational` не происходит.

**6. Согласованность с общей моделью.**

- Одна единица бюджета — та же для всех операций: 64-битная тарифная единица +
  контрольная надбавка (см. `cAdd`, `cShift`, `L(x)`).
- Общая `ResourceGuard` (созданная оркестратором, §5.2) передаётся в
  `EquivalenceEngine.check(a, b, guard)`. Никакого обхода нет: `consume`
  вызывается на этом же guard.
- Многократные сравнения в рамках одного `ResourceGuard`: каждое сравнение
  списывает ≤ 129 единиц. При `MAX_AST_BUDGET = 5_250_000_000`
  (`ResourceGuard.java`, строка 13) бюджет покрывает ≥ `5_250_000_000 / 129 ≈
  40_700_000` сравнений — более чем достаточно для любой последовательности
  шагов (FR-INTEG-04, класс 3).

**7. Обоснование отказа от фиксированной `C_EQ_BIG = 1` для полного сравнения.**

`C_CMP = 1` (константа `cCmp()` в `ResourceGuard.java`, строка 71)
**подтверждено исходниками** только для сравнений знака/нулевости и проверки
бита (`Rational.compareTo`, `Rational.pow`, `boundedMultiplyCheck`).
Утверждение о фиксированной стоимости `C_EQ_BIG = 1` для полного сравнения
произвольных больших чисел **неверно**: худший случай полного сравнения двух
8193-битных чисел требует порядка 129 сравнений 64-битных тарифных единиц, что
на порядки превышает 1 единицу. Поэтому для `prod1.equals(prod2)` используется
целочисленный расчёт `C_EQ_BIG = 1L + (maxBits / 64L) +
(maxBits % 64L == 0 ? 0L : 1L)` (тождественно `1 + ceil(maxBits/64)`) — тот же
паттерн, что в `cAdd` / `cShift`, и единственная формула, зафиксированная
настоящей спецификацией (см. подраздел 2).

**Ограничения и открытые вопросы по битовой длине:**

- **(a) Реализация `ResourceGuard` в части `L` и тарифных единиц — разделение на категории открытых пунктов:**
  1. **Архитектурное решение (опционально):** добавление `ResourceGuard.payEq(g, a, b)` — в существующем коде отсутствует и **не является дефектом**, так как `guard.consume(C_EQ_BIG)` полностью обеспечивает требуемый контракт тарификации.
  2. **Проектное решение:** введение/размещение `ParsedStep.TechnicalFailureCode` (см. §3.1, §3.6).
  3. **Решение о приёмке после технической проверки:** закрытие `BLOCKER-11` (статус: обоснован технически в спецификации (§5.2), **техническая проверка (статическая сверка с `Rational.java` / `ResourceGuard.java`) выполнена**, решение владельца о закрытии ожидается).
  4. **Техническая проверка и при необходимости решение владельца:** согласование тарифной модели `C_EQ_BIG = 1 + ceil(maxBits / 64)` по реальному коду `ResourceGuard.java` (**техническая проверка выполнена**: статическая сверка с `ResourceGuard.java` подтвердила согласованность модели — 64-битные единицы, паттерн `1 + ceil(bits/64)`, тариф `C_EQ_BIG`). Решение владельца при необходимости.

  Алгоритм сравнения в `EquivalenceEngine` **не вызывает** `ResourceGuard.L(…)` — он использует `ResourceGuard.payMul(guard, …)`, целочисленный расчёт `C_EQ_BIG = 1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L)` и `guard.consume(C_EQ_BIG)` (`ResourceGuard.L` фигурирует только как определение 64-битных тарифных единиц в модели стоимости `ResourceGuard`, см. подраздел 2). Существующие публичные методы `ResourceGuard` (`consume(long)`, `payMul`) — подтверждены исходниками (`ResourceGuard.java`, строки 45, 113). Сигнатура нового вспомогательного метода `payEq(g, a, b)` **не утверждается**: в существующей реализации такого метода нет (подтверждено поиском по исходникам); добавление `payEq` — опциональный вопрос для владельца задачи, а не существующий API. Формула `L(x) = ceil(x/64)` и целочисленный расчёт `C_EQ_BIG = 1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L)` являются требованиями к реализации `EquivalenceEngine`; их согласованность с тарифной моделью `ResourceGuard` подтверждена проведённой статической сверкой с `ResourceGuard.java` (формальное решение о закрытии BLOCKER-11 остаётся за владельцем задачи).
- **(b) Битовая длина отрицательных `BigInteger`.** Использовать `bitLength()`
  **напрямую**: JDK определяет `bitLength()` для **всех** `BigInteger`,
  включая отрицательные, **без создания нового объекта** (в отличие от
  `abs().bitLength()`, которое **запрещено** — `abs()` может создать новый
  объект `BigInteger`; критерий закрытия BLOCKER-11). Семантика: для `x > 0`
  — `floor(log2(x)) + 1` (длина модуля); для `x = 0` — `0`; для `x < 0` —
  `ceil(log2(-x))` (например, `bitLength(-8) = 3`, `bitLength(8) = 4`;
  `bitLength(-1) = 0`, `bitLength(1) = 1`). В общем случае
  `bitLength(x) ≤ bitLength(|x|)` — для отрицательных чисел это **не** длина
  модуля. Доказательство консервативности оценки в подразделе 3 строится
  именно для пары `(n, d > 0)` (второй множитель — знаменатель нормализованного
  `Rational`, строго положителен по `Rational.of`, строки 90–107) и именно для
  величины модуля `|n × d|`: `bitLength(|n × d|) ≤ bitLength(n) + bitLength(d)`.
- **(c) Верхняя граница размера произведения.** Граница выводится явно из
  инвариантов `Rational`, подтверждённых исходниками:
  - (а) инвариант нормализации `Rational.of`: знаменатель строго положителен,
    знак перенесён в числитель (`Rational.java`, строки 90–107 — `if (d.signum()
    < 0) { n = n.negate(); d = d.negate(); }`);
  - (б) числитель и знаменатель нормализованного `Rational` ограничены
    `MAX_RESULT_BITS = 4096`: константа `Rational.MAX_RESULT_BITS`
    (`Rational.java`, строка 29, равна `ResourceGuard.MAX_RESULT_BITS`,
    `ResourceGuard.java`, строка 14), проверка нормализованного результата —
    `checkNormalizedResult` (`Rational.java`, строки 562–565:
    `result.numerator.abs().bitLength() > MAX_RESULT_BITS ||
    result.denominator.bitLength() > MAX_RESULT_BITS` →
    `RationalLimitException(RESULT_BITS_EXCEEDED)`).
  Тогда для любого допустимого `Rational`:
  `bitLength(n) ≤ bitLength(|n|) = n.abs().bitLength() ≤ 4096`
  (неравенство `bitLength(n) ≤ bitLength(|n|)` — семантика `bitLength`, см.
  пункт (b); верно для `n` любого знака, в том числе отрицательного), и
  `bitLength(d) ≤ 4096` (для `d > 0` — длина модуля), поэтому
  `est = bitLength(n) + bitLength(d) ≤ 4096 + 4096 = 8192`,
  и `maxBits ≤ 8192`. Граница `maxBits ≤ 8192` уже строго меньше внешнего
  временного лимита `MAX_TEMP_BITS = 8193` (`ResourceGuard.java`, строка 15):
  каждое произведение `a.n × b.d` и `b.n × a.d` является временным значением, и
  превышение 8193 бит классифицировалось бы как `TEMP_BITS_EXCEEDED` →
  `BUDGET_EXHAUSTED` (§5.4), чего по инвариантам `Rational` не происходит —
  граница удовлетворяет лимиту с запасом. Сопоставление с `MAX_TEMP_BITS = 8193`
  остаётся внешним контекстом (класс 3 лимитов `ResourceGuard`), а фактическая
  верхняя граница `maxBits` в настоящем механизме — `maxBits ≤ 8192`. Если в
  дальнейшем лимиты `ResourceGuard` или инварианты `Rational` изменятся,
  граница `maxBits` и контрольная таблица (§5.2, подраздел 2) должны быть
  пересогласованы.

Изменение `Rational.valueEquals` в Stage 6.5.1 **не требуется**: механизм
использует стандартный `BigInteger.multiply`, `BigInteger.equals`,
`BigInteger.bitLength` и существующие публичные методы `ResourceGuard`
(`payMul`, `consume`); `ResourceGuard.L` **не вызывается** алгоритмом
сравнения (см. подраздел 2 — `L` фигурирует только как определение 64-битных
тарифных единиц в модели стоимости `ResourceGuard`). Метод `payEq` **не**
утверждается как существующий API (см. подраздел «Ограничения и открытые
вопросы по битовой длине», пункт (a)).

**Контрольные примеры (BLOCKER-16):**

| № | `a` | `b` | `aN × bD` | `bN × aD` | Ожидаемый исход | Результат |
|---|---|---|---|---|---|---|
| 1 | `2/3` | `4/6` (= `2/3`) | `2 × 6 = 12` | `4 × 3 = 12` | `EQUAL` | `12 == 12` → `EQUAL` ✓ |
| 2 | `1/2` | `1/3` | `1 × 3 = 3` | `1 × 2 = 2` | `NOT_EQUAL` | `3 ≠ 2` → `NOT_EQUAL` ✓ |
| 3 | `−2/3` | `−4/6` (= `−2/3`) | `−2 × 6 = −12` | `−4 × 3 = −12` | `EQUAL` | `−12 == −12` → `EQUAL` ✓ |
| 4 | `−1/2` | `1/3` | `−1 × 3 = −3` | `1 × 2 = 2` | `NOT_EQUAL` | `−3 ≠ 2` → `NOT_EQUAL` ✓ |

Пример 1 подтверждает, что алгоритм корректен при неравных знаменателях
(контрпример из описания BLOCKER-12: наивное сравнение числителей
`Rational`-продуктов дало бы `4 ≠ 2` → ложный `NOT_EQUAL`). Примеры 3–4
подтверждают корректность обработки отрицательных значений: знак переносится в
числитель (нормализация `Rational.of`), cross-multiplication с отрицательными
`BigInteger` корректен; оценка `maxBits` через `bitLength()` работает для
отрицательных чисел без `abs()` (подраздел «Ограничения и открытые вопросы по
битовой длине», пункт (b)).

Лимиты по выражению (FR-INTEG-04, класс 1): `MAX_AST_DEPTH = 64`,
`MAX_EXPRESSION_LENGTH = 1000` (Requirements, строка 377). Бюджет вычисления
(FR-INTEG-04, класс 3) управляется `ResourceGuard`.

Фактические методы `ResourceGuard` (строки 45, 64, 71, 82, 110–117, 231):
`consume(long)` (строка 45), `L(BigInteger)` (строка 64), `cCmp() = 1` (строка 71),
`cMul(a,b) = 1 + L(a) × L(b)` (строка 82),
`payCmp/payGuard/payAdd/payMul/payDiv/payGcd/payReduce/payShift` (строки 110–117),
`ResourceExhaustedException`.

**Схема передачи общего ResourceGuard:**

```
StudentVerificationOrchestrator
    │
    ├── создает ResourceGuard guard (один на всю последовательность)
    │
    ├── StepNormalizer.normalize(step[i], mode, role, guard)  → ParsedStep
    │       └── Evaluator.evaluate(ast, guard)  → Rational (бюджет расходуется)
    │
    ├── StepNormalizer.normalize(step[i+1], mode, role, guard)  → ParsedStep
    │       └── Evaluator.evaluate(ast, guard)  → Rational (бюджет расходуется)
    │
    └── EquivalenceEngine.check(parsedA, parsedB, guard)  → EquivalenceResult
             │   (единая последовательность из шести шагов — см. §5.2, BLOCKER-11)
             ├── 1) payMul(guard, a.n, b.d); prod1 = a.n.multiply(b.d)   (списание до умножения)
             ├── 2) payMul(guard, b.n, a.d); prod2 = b.n.multiply(a.d)   (списание до умножения)
             ├── 3) est1 = a.n.bitLength() + b.d.bitLength();
             │       est2 = b.n.bitLength() + a.d.bitLength();
             │       maxBits = Math.max(est1, est2)  (сравнение малых целых, без compareTo на BigInteger)
             ├── 4) C_EQ_BIG = 1 + (maxBits+63)/64   (целочисленный ceil(maxBits/64); maxBits ≤ 8192 → C_EQ_BIG ≤ 129)
             ├── 5) guard.consume(C_EQ_BIG)            (списание ДО equals; при исчерпании → BUDGET_EXHAUSTED)
             └── 6) prod1.equals(prod2)             (выполняется только после успешного списания)
```

Единый guard передаётся последовательно; ни `StepNormalizer`, ни `EquivalenceEngine`
не создают собственный guard.

### 5.3 Обработка исключений (вычисление)

- `EvaluationException` с кодом `BUDGET_EXHAUSTED` / `RESULT_BITS_EXCEEDED` /
  `TEMP_BITS_EXCEEDED` → технический исход `BUDGET_EXHAUSTED` (см. §5.4);
- `EvaluationException` с любым другим кодом → `NOT_EVALUABLE` с этим кодом
  через `ParsedStepDiagnostic` (`source = EVALUATION`);
- неожиданное `RuntimeException` от Math Core — **не** перехватывается движком, а
  распространяется вверх (сигнал о дефекте Math Core, не об ошибке ввода).

### 5.4 Механизм отображения бюджетных исключений в `BUDGET_EXHAUSTED`

`EquivalenceOutcome.BUDGET_EXHAUSTED` — единственное внутреннее имя исхода,
связанного с исчерпанием бюджета `ResourceGuard`. Отображение:

| Исключение / код | Источник | Внутренний исход `EquivalenceOutcome` | Технический статус (вне пяти полей) |
|---|---|---|---|
| `ResourceGuard.ResourceExhaustedException` (unchecked) | `Evaluator` → `StepNormalizer` | `BUDGET_EXHAUSTED` | `COMPUTATION_BUDGET_EXHAUSTED` |
| `EvaluationErrorCode.BUDGET_EXHAUSTED` | `Evaluator` (маппинг `ResourceExhaustedException`) | `BUDGET_EXHAUSTED` | `COMPUTATION_BUDGET_EXHAUSTED` |
| `EvaluationErrorCode.RESULT_BITS_EXCEEDED` | `Evaluator` (превышение разрядности результата) | `BUDGET_EXHAUSTED` | `COMPUTATION_BUDGET_EXHAUSTED` |
| `EvaluationErrorCode.TEMP_BITS_EXCEEDED` | `Evaluator` (превышение разрядности промежуточных значений) | `BUDGET_EXHAUSTED` | `COMPUTATION_BUDGET_EXHAUSTED` |

Правила:

- `BUDGET_EXHAUSTED` (внутренний исход) **не** смешивается с `COMPUTATION_BUDGET_EXHAUSTED`
  (технический статус): первый — значение `EquivalenceOutcome`, второе — технический
  статус вне пяти полей результата (FR-ERROR-01, строки 61, 287 Requirements).
- При `BUDGET_EXHAUSTED` в `EquivalenceResult`: `valueA=null`, `valueB=null`,
  `errorA=null`, `errorB=null`, `technicalFailureCode=null`, `diagnostics` содержит
  код `COMPUTATION_BUDGET_EXHAUSTED` и сообщение `ResourceExhaustedException`.
- При `TECHNICAL_FAILURE` (не бюджет) в `EquivalenceResult`: `valueA=null`,
  `valueB=null`, `errorA=null`, `errorB=null`, `technicalFailureCode` заполнен
  (код технической причины), `diagnostics` содержит описание.
- `BUDGET_EXHAUSTED` и `TECHNICAL_FAILURE` — разные исходы: первый связан с
  исчерпанием бюджета, второй — с непредвиденным техническим сбоем (не бюджет).
  Неоднозначность между ними исключена: `BUDGET_EXHAUSTED` всегда маппится из
  `ResourceExhaustedException` / `BUDGET_EXHAUSTED` / `RESULT_BITS_EXCEEDED` /
  `TEMP_BITS_EXCEEDED`; `TECHNICAL_FAILURE` — только из `ParsedStep.technicalFailureCode`
  при `ParsedStep.state = TECHNICAL_FAILURE` (см. §5.5).

### 5.5 Алгоритм определения исхода `TECHNICAL_FAILURE` и `BUDGET_EXHAUSTED`

**Сравнение значений (единая последовательность из шести шагов — см. §5.2, BLOCKER-11):**

1. Списание стоимости первого умножения через `ResourceGuard.payMul(guard, a.n, b.d)`
   (проверка бюджета **до** умножения); затем `prod1 = a.n.multiply(b.d)`.
2. Списание стоимости второго умножения через `ResourceGuard.payMul(guard, b.n, a.d)`;
   затем `prod2 = b.n.multiply(a.d)`.
3. Консервативные верхние оценки битовой длины обоих произведений **без полного
   сравнения чисел**: `est1 = bitLength(a.n) + bitLength(b.d)`,
   `est2 = bitLength(b.n) + bitLength(a.d)`; `maxBits = max(est1, est2)` —
   максимум **малых целых** битовых длин (сравнение `int`, а не `BigInteger`;
   `compareTo()` на `BigInteger` до списания бюджета не выполняется).
4. Целочисленный расчёт стоимости сравнения:
   `C_EQ_BIG = 1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L)`
   (тождественно `1 + ceil(maxBits/64)`; единицы тарификации — по 64 бита).
5. Списание бюджета: `guard.consume(C_EQ_BIG)` — **до** `prod1.equals(prod2)`.
6. Только после успешного списания: `prod1.equals(prod2)`.

Если на любом из шагов 1, 2 или 5 `ResourceGuard` бросает
`ResourceExhaustedException` — сравнение не завершается, исход `BUDGET_EXHAUSTED`
(см. §5.4); `valueA=null`, `valueB=null`, `errorA=null`, `errorB=null`,
`diagnostics` содержит `COMPUTATION_BUDGET_EXHAUSTED`.

**Сценарий 1: Техническая ошибка уже в `ParsedStep`.**

- `ParsedStep.state = TECHNICAL_FAILURE` → `EquivalenceResult.outcome = TECHNICAL_FAILURE`;
  `technicalFailureCode` берётся из `ParsedStep.technicalFailureCode`; `valueA=null`,
  `valueB=null`, `errorA=null`, `errorB=null`.
- Этот сценарий **единственный**, из которого `TECHNICAL_FAILURE` возникает как исход
  движка.

**Сценарий 2: Исключение во время сравнения.**

- Движок **не** перехватывает `RuntimeException` во время сравнения и **не** формирует
  `TECHNICAL_FAILURE`. Исключение распространяется вверх (см. §5.3). Оркестратор
  обрабатывает его как инфраструктурный сбой.
- `TECHNICAL_FAILURE` как исход движка **не** возникает из сценария 2.

**Алгоритм для `ParsedStep` в состоянии `PARSED_NOT_EVALUABLE` (определение
`BUDGET_EXHAUSTED` vs `NOT_EVALUABLE`):**

1. Проверить `ParsedStep.state`.
2. Если `PARSED_NOT_EVALUABLE`, взять `evaluationErrorCode` из `ParsedStep`.
3. Если `evaluationErrorCode` относится к набору бюджетных кодов
   (`BUDGET_EXHAUSTED`, `RESULT_BITS_EXCEEDED`, `TEMP_BITS_EXCEEDED`) → вернуть исход
   `BUDGET_EXHAUSTED` для всего результата (не `NOT_EVALUABLE`).
4. Иначе → вернуть `NOT_EVALUABLE` с заполнением по правилу §3.4.

**Где хранится признак бюджетного исчерпания:** в `evaluationErrorCode` состояния
`PARSED_NOT_EVALUABLE` (код из набора `BUDGET_EXHAUSTED` / `RESULT_BITS_EXCEEDED` /
`TEMP_BITS_EXCEEDED`). Отдельный код не вводится.

**Как передаётся диагностика бюджета:** `BUDGET_EXHAUSTED` не имеет `errorA`/`errorB`
(по §3.4). Код `COMPUTATION_BUDGET_EXHAUSTED` передаётся в `diagnostics` результата.
`DiagnosticSource.BUDGET` удалён из `ParsedStepDiagnostic` (см. §3.5).

---

## 6. Трассировка к требованиям Stage 6

| Требование | Формулировка (кратко) | Как выполняет спроектированный компонент | Где в спецификации |
|---|---|---|---|
| FR-EQUIV-01 (стр. 243) | Парсить каждый шаг по L_ext, повторить существующий Parser | Движок не парсит сам; разбор — в `StepNormalizer` (Stage 6.5.2) с тем же `Parser.java` | §3.1, §4 |
| FR-EQUIV-02 (стр. 244) | Вычислить каждый разобранный шаг в точный `Rational` через существующий Evaluator | Движок не вычисляет сам; вычисление — в `StepNormalizer` с `Evaluator.java` | §3.1, §4 |
| FR-EQUIV-03 (стр. 245) | Определить эквивалентность пар через сравнение точных рациональных значений (`A.n × B.d == B.n × A.d`), повторить существующий raw cross-multiplication-паттерн `Rational.valueEquals` | Основной метод `check(ParsedStep a, ParsedStep b, ResourceGuard guard)` выполняет raw cross-multiplication по единой последовательности из шести шагов (BLOCKER-11, §5.2, §5.5): `payMul(guard, a.n, b.d); prod1 = a.n.multiply(b.d)` → `payMul(guard, b.n, a.d); prod2 = b.n.multiply(a.d)` → `est1 = bitLength(a.n) + bitLength(b.d)`, `est2 = bitLength(b.n) + bitLength(a.d)`, `maxBits = max(est1, est2)` (сравнение малых целых, без `compareTo()` на `BigInteger`) → `C_EQ_BIG = 1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L)` (целочисленный расчёт, тождественно `1 + ceil(maxBits/64)`) → `guard.consume(C_EQ_BIG)` (списание **до** сравнения) → `prod1.equals(prod2)`. Алгоритм эквивалентен `Rational.valueEquals` (строки 545–550), но с тарификацией через общий `guard` вместо `null` (включая стоимость сравнения). Не использует `Rational.multiply` (нормализация делает сравнение числителей некорректным). Исход: `EQUAL` / `NOT_EQUAL` / `NOT_EVALUABLE` / `BUDGET_EXHAUSTED` / `TECHNICAL_FAILURE` (§3.3). Изменение `Rational.valueEquals` не требуется. | §3.1, §3.2, §3.4, §4, §5.2, §5.5 |
| FR-EQUIV-04 (стр. 246) | Проверять эквивалентность для каждой соседней пары `(step[i], step[i+1])` | Движок принимает на вход две `ParsedStep`; итерация по парам — в оркестраторе | §3.1, §4 |
| FR-EQUIV-05 (стр. 247) | При неэквивалентности пары — `EQUIVALENCE_FAILURE`, остановка на первой ошибке | Движок возвращает исход `NOT_EQUAL` + `valueA` + `valueB`; TransitionValidator назначает `EQUIVALENCE_FAILURE`; оркестратор останавливает цикл (FR-FIRST-05) | §5.1, §7.2 |
| FR-EQUIV-06 (стр. 248) | Финальный шаг — сравнение значения с `correctAnswer`; проверка формы не входит в эквивалентность | Движок сравнивает значения `step[n]` и `correctAnswer` через raw cross-multiplication (см. FR-EQUIV-03); проверка формы (OQ-05) — отдельный stage 4b, не входит в движок | §5.1 |
| FR-EQUIV-07 (стр. 249) | Первый элемент: по режиму (OQ-07) и SPE; step-by-step с пересказом — сопоставление со SPE (OQ-13); без пересказа — переход как обычный (OQ-16) | Движок не различает «первый шаг» и «промежуточный»: он принимает любые две `ParsedStep`. Выбор path — в оркестраторе (OQ-16 — открытая неоднозначность PDR) | §5.1, §7 |
| FR-INTEG-01 (стр. 352) | Повторное использование Math Core без реимплементации | Движок использует существующие `BigInteger.multiply`, `Rational.getNumerator/getDenominator` и `ResourceGuard.payMul`; не создаёт собственный AST, парсер, арифметику | §3.1, §4, §5.2 |
| FR-INTEG-02 (стр. 353) | `ExpressionValidator` не применяется к промежуточным шагам ученика | Движок не вызывает `ExpressionValidator`; он принимает уже нормализованные `ParsedStep` | §3.1, §5 |
| FR-INPUT-04 (стр. 309) | Каждый шаг валидируется в момент проверки перехода, без пакетного предразбора | Движок вызывается оркестратором для каждой пары в момент её проверки; `ParsedStep` создаётся однократно | §3.1, §4 |
| FR-ERROR-01 (стр. 278, 287) | Категории; `COMPUTATION_BUDGET_EXHAUSTED` — технический исход вне пяти полей | Движок передаёт исход `BUDGET_EXHAUSTED` (значение outcome, а не флаг); не заполняет `valueA`/`valueB`; отображение в `COMPUTATION_BUDGET_EXHAUSTED` см. §5.4 | §3.3, §5.1, §5.4 |

---

## 7. Взаимодействие с TransitionValidator и StepNormalizer (граница)

### 7.1 StepNormalizer

Граница: `StepNormalizer` принимает строку выражения, режим `Lexer.Mode`, роль
`VerificationInputRole` и общий `ResourceGuard` (из оркестратора, см. §5.2), возвращает
`ParsedStep`. Контракт:
`ParsedStep normalize(String expression, Lexer.Mode mode, VerificationInputRole role, ResourceGuard guard)`.
Движок **не** вызывает `StepNormalizer` для выражений, уже представленных как `ParsedStep`
с `state == PARSED_EVALUATED`. Движок **не** реализует логику `StepNormalizer`;
их контракт — тип `ParsedStep` и общий `ResourceGuard`.

### 7.2 TransitionValidator

Граница: `TransitionValidator` принимает пару `(ParsedStep a, ParsedStep b)` и результат
движка (`EquivalenceResult`), решает педагогическую допустимость перехода
(NO-OP / FORM_CHANGE / OTHER, FR-INPUT-06; Registry match, FR-TRANS-01). **Это
единственное место, где математический исход превращается в категорию FR-ERROR-01:**
для `NOT_EQUAL` — `EQUIVALENCE_FAILURE` (FR-TRANS-02, SV-R-17); для допустимости по
Rule Registry — `INVALID_TRANSFORMATION`; для `NOT_EVALUABLE` на шаге ученика —
`COMPUTATION_ERROR`. Движок **не** принимает решений по Registry; он передаёт только
математический исход и коды диагностики.

### 7.3 Оркестратор Student Verification

Граница: оркестратор управляет циклом по парам, применяет first-error (FR-FIRST-05),
раннюю остановку (OQ-02), **не** назначает категории — принимает готовую категорию от
TransitionValidator, формирует Verdict и пять полей результата (FR-FIRST-02, OQ-03),
создаёт общий `ResourceGuard` и передаёт его в `StepNormalizer` и в `EquivalenceEngine`.

---

## 8. Решения PO и открытые вопросы

### 8.1 Принятые решения (PO, Stage 6.4)

Решения, принятые Product Owner и зафиксированные в PDR
(`docs/decisions/mathematical-solution-verification-pdr.md`) и Approval Record
(`docs/specifications/mathematical-solution-verification-approval.md`):

| OQ | Вариант | Решение (принято PO) | Источник |
|---|---|---|---|
| OQ-05 | C | Финальная форма (каноническая дробь, десятичная запись, форма уравнения) — отдельный stage 4b, gated настройкой задания; если форма не задана — достаточно математической эквивалентности. Математическая правильность и соответствие требуемой форме — отдельные критерии. | PDR строка 30; Approval строка 33 |
| OQ-07 | C | Answer-only — режим, задаётся учителем для каждого задания. Если разрешён: проверяется математическая правильность и требуемая форма (если задана), промежуточные преобразования не требуются. Если запрещён: одиночный ответ → `INCOMPLETE_SOLUTION`. Answer-only и step-by-step с пересказом — взаимоисключающие режимы. | PDR строка 32; Approval строка 35 |
| OQ-13 | B | Первый шаг — только математическая эквивалентность (равное точное рациональное значение) как единственный критерий соответствия SPE. Идентичность нормализованной формы не является критерием и не является альтернативой. Parse-before-match priority. | PDR строка 38; Approval строка 41 |

### 8.2 Открытые вопросы

Вопросы, которые нельзя решить архитектурно без владельца задачи. Для каждого:
идентификатор OQ, что не решено, вариант по умолчанию.

#### OQ-16 (First-step restatement — C): принято — оба пути, открыто — критерий различения

- **Принято (PO, вариант C):** разрешены оба варианта первого шага — пересказ условия
  и сразу первое преобразование. PDR строка 41; Approval строка 44.
- **Открыто:** журнал PO не задаёт критерий, по которому система должна различить
  намерение ученика — пересказ или первое преобразование. Математическая эквивалентность
  `step[0]` SPE не позволяет провести это различение: корректное первое преобразование
  тоже эквивалентно SPE. Эвристика «если эквивалентен — пересказ, иначе — преобразование»
  удалена из PDR как не вытекающая из решения PO.
- **Движок не реализует эвристику**; он возвращает исход `EQUAL` / `NOT_EQUAL` для пары
  (SPE, step[0]). Выбор path и интерпретация исхода — в оркестраторе, по критерию,
  который будет определён PO.

#### OQ-17 (Task defect / infrastructure attempt policy — C): принято — направление, открыто — техническая реализация retry

- **Принято (PO, вариант C):** разделение дефектов задания и инфраструктурных ошибок.
  Дефекты задания (`REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`) → попытка не
  оценивается, баллы не начисляются и не списываются, требуется исправить задание.
  Инфраструктурный сбой (`COMPUTATION_BUDGET_EXHAUSTED`) → попытка не оценивается,
  баллы не начисляются и не списываются, допускается повторная проверка. PDR строка 42;
  Approval строка 45.
- **Открыто (техническая реализация):** конкретный механизм retry при
  `COMPUTATION_BUDGET_EXHAUSTED` не зафиксирован PDR. Движок возвращает исход
  `BUDGET_EXHAUSTED` (значение outcome, а не флаг) и не выполняет retry; retry — в
  инфраструктуре оркестратора.

---

## 9. Что не входит в Stage 6.5.1 и переносится в Stage 6.6

- Реализация `StepNormalizer` и `TransitionValidator` (Stage 6.5.2).
- Оркестратор Student Verification: цикл по парам, first-error, Verdict, категории FR-ERROR-01.
- Проверка канонической формы (stage 4b, OQ-05).
- Выбор path первого шага (OQ-16) — требует уточнения PO.
- Retry при `COMPUTATION_BUDGET_EXHAUSTED` (OQ-17) — инфраструктурный вопрос.
- Расширение `ExpressionValidationStatus` / `ExpressionStudentErrorCode` под новые коды —
  Stage 6.6.

---

## 10. Расхождения существующей реализации (материал для анализа, не установленные дефекты)

В репозитории уже присутствует `EquivalenceEngine.java`
(`assessment/application/verification/EquivalenceEngine.java`). Ниже — расхождения
между существующей реализацией и настоящей спецификацией. Они являются материалом для
решения владельца задачи, а не установленными дефектами.

1. **Основной контракт — строки, а не `ParsedStep` с `ResourceGuard`.**
   Существующий `checkEquivalence(String, String)` (строка ~75) принимает строки и
   вызывает `parseAndEvaluate` для каждой из них. Это нарушает однократность разбора
   (FR-INTEG-01, FR-INPUT-04, SV-R-09). Спецификация требует основной контракт
   `check(ParsedStep a, ParsedStep b, ResourceGuard guard)` (§3.1, §5.2, §5.5, §6).

2. **Парсер и вычислитель дублируются.**
   Внутренний метод `parseAndEvaluate` (строки ~150–220) создаёт `new ResourceGuard()`
   для каждого выражения, вызывает `Lexer`/`Parser`/`Evaluator` заново. Это
   «реимплементация» работы `StepNormalizer` и нарушение FR-INTEG-01. Спецификация
   требует, чтобы движок не вызывал парсер и вычислитель для выражений, уже представленных
   как `ParsedStep`.

3. **`ResourceGuard` создаётся внутри движка.**
   `new ResourceGuard()` в `parseAndEvaluate` изолирует бюджет каждого выражения.
   Спецификация требует общий `ResourceGuard` на всю последовательность, создаваемый
   в оркестраторе и передаваемый в `StepNormalizer` и в движок (FR-INTEG-04, класс 3).

4. **Смешение технических исходов в одном перечислении.**
   `EquivalenceResult.RESOURCE_LIMIT_EXCEEDED` и `EquivalenceResult.TECHNICAL_FAILURE`
   находятся в одном перечислении с математическими исходами. По FR-ERROR-01 (строки 61, 287)
   `COMPUTATION_BUDGET_EXHAUSTED` — это технический исход **вне** пяти полей результата,
   не категория ошибки. Спецификация требует разделить: математические исходы
   (`EQUAL` / `NOT_EQUAL` / `NOT_EVALUABLE`) и технические исходы
   (`BUDGET_EXHAUSTED` / `TECHNICAL_FAILURE`) в одном перечислении `EquivalenceOutcome`.

5. **`EquivalenceCheckResult` не несёт обоих значений.**
   Существующий record `EquivalenceCheckResult(result, firstExpression, secondExpression,
   diagnosticInfo)` (строки ~60–64) не передаёт `valueA` и `valueB` как `Rational`.
   FR-EXPLAIN-03 требует в объяснении `EQUIVALENCE_FAILURE` показать оба вычисленных
   рациональных значения. Спецификация требует поля `valueA`, `valueB` в выходном объекте.

6. **Не различаются роли выражений.**
   Существующий метод `check(ParsedStep a, ParsedStep b, boolean strictMode)` (строка ~85)
   принимает `boolean strictMode` без объяснения. Спецификация требует различать
   `VerificationInputRole` (STUDENT_ANSWER / CORRECT_ANSWER / PROBLEM_EXPRESSION),
   поскольку L_ext применяется только к student answer, а L_v1 — к эталону
   (`math-core-extension-v1.md`, строка 454; `expression-v1.md`, §4.3).

7. **Отсутствует явная граница с TransitionValidator.**
   Комментарий в существующем `EquivalenceEngine.java` (строки ~25–30) говорит, что
   «проверка допустимости перехода — ответственность TransitionValidator», но не
   фиксирует контракт. Спецификация требует явного раздела: движок — только
   `EQUAL` / `NOT_EQUAL` / `NOT_EVALUABLE` / `BUDGET_EXHAUSTED` / `TECHNICAL_FAILURE`;
   TransitionValidator — назначение категорий FR-ERROR-01, педагогическая допустимость
   и Registry.

8. **`StepNormalizer` создаёт собственный `ResourceGuard`.**
   Текущая реализация `StepNormalizer.java` (строка 94) создаёт `new ResourceGuard()`
   для каждого выражения. Спецификация требует, чтобы `StepNormalizer` принимал
   `ResourceGuard` из оркестратора (см. §5.2, §7.1). Расхождение устраняется
   изменением контракта `StepNormalizer` (Stage 6.5.2).

9. **`Rational.valueEquals` использует `payMul(null, ...)`.**
   Текущая реализация `Rational.java` (строки 547–548) вызывает
   `ResourceGuard.payMul(null, ...)` — бюджет общего guard не тратится. Спецификация
   не использует `valueEquals`: `EquivalenceEngine` выполняет raw cross-multiplication
   (`BigInteger.multiply`) с явной тарификацией `ResourceGuard.payMul(guard, …)` (см. §5.2,
   §5.5). Расхождение устраняется в реализации `EquivalenceEngine` (Stage 6.5.1);
   изменение `Rational` не требуется.

10. **Стоимость сравнения `prod1.equals(prod2)` (BLOCKER-11): расхождение
    устранено в спецификации, открытые вопросы остаются.**
    В версии спецификации до настоящего исправления существовали два расхождения по
    BLOCKER-11: (а) определение “большого” произведения через
    `prod1.abs().compareTo(prod2.abs())` выполнялось **до** списания бюджета
    (`compareTo()` — полное сравнение `BigInteger`, не тарифицируемое);
    (б) формула тарифа допускала трактовку `C_cmp = 1 + L(8193) = 129` при
    `bits = 8193`, тогда как `ceil(8193/64) = 129` и `C_EQ_BIG = 1 + L(maxBits) = 130`.
    Оба расхождения устранены настоящей спецификацией: стоимость сравнения
    тарифицируется как `C_EQ_BIG = 1 + L(maxBits)`, где `maxBits` — консервативная
    верхняя оценка битовой длины произведений (`bitLength(n) + bitLength(d)`),
    получаемая без полного сравнения чисел и без создания новых больших чисел;
    списание `guard.consume(C_EQ_BIG)` выполняется **до** `prod1.equals(prod2)`
    (см. §5.2, §5.5, §4). **Историческая контрольная таблица (по старому обозначению `C_cmp`):** `bits = 4096 → C_cmp = 65`, `bits = 8192 → C_cmp = 129`, `bits = 8193 → C_cmp = 130`. Верхняя граница
    `maxBits ≤ 8192` выводится из инвариантов `Rational` (нормализация
    `Rational.of`, `Rational.java`, строки 90–107) и лимитом
    `MAX_RESULT_BITS = 4096` для компонентов `Rational`
    (`Rational.java`, строки 29, 562–565; `ResourceGuard.java`, строка 14)
    (§5.2, подраздел «Ограничения и открытые вопросы по битовой длине», пункт
    (c)); внешнему лимиту `MAX_TEMP_BITS = 8193` (`ResourceGuard.java`, строка
    15) граница удовлетворяет с запасом.
    **Историческая запись (предыдущая редакция до введения `C_EQ_BIG`):**
    1. **Архитектурное решение (опционально):** добавление `ResourceGuard.payEq(g, a, b)` — в существующей реализации отсутствует и **не является дефектом**, так как `guard.consume(C_EQ_BIG)` полностью обеспечивает требуемый контракт тарификации (решение об изменении API `ResourceGuard` — за владельцем задачи).
    2. **Проектное решение:** введение/размещение `ParsedStep.TechnicalFailureCode` (см. §3.1, §3.6).
    3. **Техническая проверка и, при необходимости, решение владельца:** сверка согласованности тарифной модели (`L(x) = ceil(bits/64)`, паттерн `1 + ceil(bits/64)`) и выбранного тарифа `C_EQ_BIG = 1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L)` с фактической реализацией `ResourceGuard.java` (**выполнена**; без проверки вызова `L()` в алгоритме сравнения, т. к. `L()` не вызывается).
    4. **Решение о приёмке после технической проверки:** закрытие `BLOCKER-11` выносится владельцем задачи (статическая сверка с `Rational.java` / `ResourceGuard.java` выполнена).

    **Статус BLOCKER-11:** *«обоснован технически в спецификации (§5.2), техническая проверка (статическая сверка с `Rational.java` / `ResourceGuard.java`) выполнена, решение владельца о закрытии ожидается»* — спецификация не закрывает блокер самостоятельно (см. §10, пункт 10).

**BLOCKER-15:** Точный поиск по репозиторию (`grep -r "BLOCKER-15"` по `docs/`, `backend/`, `frontend/`, `.md`, `.java`) — **результатов нет**. Оригинальная формулировка `BLOCKER-15` в репозитории **не найдена**.

**Сверка ссылок на грамматики L_v1 / L_ext (актуальные файлы):**

| Ссылка в спецификации (§2) | Актуальный источник | Статус |
|---|---|---|
| `expression-v1.md` строки 451, 515 | Файл `docs/specifications/expression-v1.md`: строка 451 — «L_v1 = Core grammar для обоих операндов»; строка 515 — таблица «Язык ответа: L_v1 (Core grammar, без LaTeX)» | **Ссылка верна**: `expression-v1.md` задаёт **исходное правило** — `L_v1` (Core grammar) для **обоих** операндов (эталон и ответ ученика). |
| `math-core-extension-v1.md` строки 425–428, 452–454 | Файл `docs/specifications/math-core-extension-v1.md`: строки 425–428 — `L_ext` для `studentAnswer` (корни, степени, проценты, модуль); строки 452–454 — таблица потоков, ключевой инвариант: `correctAnswer` **всегда** парсится строго по `L_v1`, `L_ext` **никогда** не применяется к эталону | **Ссылка верна**: `math-core-extension-v1.md` как **более позднее расширение** переопределяет правило для `studentAnswer` на `L_ext`, сохраняя эталон (`correctAnswer` / `SPE`) строго на `L_v1`. |

**Приоритет правил:** `expression-v1.md` задаёт исходное правило `L_v1` для обоих операндов; `math-core-extension-v1.md` как более позднее расширение переопределяет правило для `studentAnswer` на `L_ext`, оставляя эталон (`correctAnswer` / `SPE`) строго на `L_v1`. Актуальная формулировка в §2 отражает этот приоритет.

**Статус BLOCKER-15:** Определение `BLOCKER-15` в репозитории не найдено (`grep -r "BLOCKER-15"` — результатов нет). Статус не может быть верифицирован без исходной формулировки от владельца задачи. Правка ссылок на грамматики в §2 выполнена как сопутствующая правка текста, **не** как закрытие `BLOCKER-15`.

11. **Ошибка спецификации в расчёте `C_cmp` (M1): устранена.**
    В предыдущей версии псевдокода (ШАГ 4) содержался вызов
    `ResourceGuard.L(BigInteger.valueOf(maxBits))` — это была **ошибка
    спецификации**: `L(x) = ceil(bitLength(x)/64)` измеряет битовую длину
    переданного числа, тогда как `maxBits` (например, 8192) — уже готовое
    значение битовой длины. `L(BigInteger.valueOf(8192))` дала бы
    `ceil(14/64) = 1` (длина числа 8192 равна 14 битов), а не 128, и
    `C_cmp = 2` вместо `129`. Ошибка устранена целочисленным расчётом
    `C_EQ_BIG = 1L + (maxBits / 64L) + (maxBits % 64L == 0 ? 0L : 1L)`, не
    зависящим от семантики `ResourceGuard.L` (см. §5.2, подраздел 2).

---

## 11. Обоснование выбора: строка vs AstNode vs ParsedStep

- **Строка** — нарушает однократность разбора (FR-INTEG-01, FR-INPUT-04, SV-R-09). Отклоняется.
- **AstNode** — не несёт вычисленного значения и кода ошибки; требует повторного вызова
  Evaluator. Отклоняется.
- **ParsedStep** — несёт AST, значение, state, коды ошибок, роль. Один объект на одно
  выражение. Соответствует FR-INTEG-01, FR-INPUT-04, SV-R-09. **Выбирается.**

---

## 12. Обоснование выбора: boolean vs EquivalenceOutcome

- **boolean** — теряет причину (не вычислимо vs не эквивалентно vs бюджет исчерпан).
  Нарушает FR-ERROR-01 (технический исход вне пяти полей). Отклоняется.
- **EquivalenceResult** — передаёт исход (`EquivalenceOutcome`) и технические коды;
  позволяет TransitionValidator назначить категорию FR-ERROR-01 и сформировать
  FR-EXPLAIN-03 (оба значения). **Выбирается.**

---

## 13. Статус

На приёмке владельца задачи. Не принято.
