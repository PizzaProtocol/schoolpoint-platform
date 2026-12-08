# Stage 6.5.1 — Архитектура Mathematical Solution Verification

## Статус документа

**Статус документа: На проверке.** Вердикт выносит проверяющий, а не автор документа.

Архитектурное размещение проверки математического решения. Документ уточнён по фактическому состоянию кодовой базы на момент Stage 6.5.1.

Нормативные источники (не изменяются этим документом):

- `docs/specifications/mathematical-solution-verification.md` — предметная спецификация (Stage 6.3);
- `docs/requirements/mathematical-solution-verification-requirements.md` — FR/S-сценарии/OQ (Stage 6.2);
- `docs/decisions/mathematical-solution-verification-pdr.md` — решения OQ-01–OQ-17 (Stage 6.4);
- `docs/audit/target-architecture-mathematical-solution-verification.md` — целевая архитектура;
- `docs/specifications/expression-v1.md`, `docs/specifications/math-system-v1.md`, `docs/specifications/math-core-extension-v1.md` — каноническая семантика выражений.

Обозначения статуса компонентов:

| Маркер | Значение |
|---|---|
| `[ФАКТ]` | Компонент существует в исходном коде; подтверждён путь/строки |
| `[ЧАСТИЧНО]` | Компонент существует, но не интегрирован, не покрыт тестами или реализует только часть ответственности |
| `[ПЛАН]` | Компонент отсутствует; подлежит реализации в Stage 6.6 |
| `[ОТКРЫТО]` | Технический вопрос, решение не зафиксировано PO; в этой задаче не решается |

---

## 1. Фактическая готовность компонентов (аудит исходного кода)

### 1.1. Реализованные компоненты Math Core — `[ФАКТ]`

Пакет: `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/`

| Компонент | Подтверждение | Что делает |
|---|---|---|
| `Rational` | `Rational.java`: точные операции, `valueEquals` (строки 540–548 — перекрёстное умножение `n1*d2 == n2*d1`, без `float`/`double`) | Точная рациональная арифметика, степени, корни, проценты |
| `Lexer` | `Lexer.java`: `Mode.L_V1` / `Mode.L_EXT` (строки ~11–45), `tokenizeLatexCommand` (строки 246–300) | Двухрежимная лексика; L_EXT допускает ограниченный LaTeX-набор |
| `Parser` | `Parser.java`: грамматика L_v1/L_ext, разбор `\frac{...}{...}` в `FracNode` (строки ~451–483) | Строит AST существующего Math Core |
| `Evaluator` | `Evaluator.java`: `evaluate(AstNode, ResourceGuard)` (строка 27), S1 regroup для цепочек ×/÷ (строки 166–233) | Вычисление AST с бюджетом |
| AST- узлы | `AstNode.java`, `NumberNode`, `UnaryNode`, `BinaryNode`, `ChainNode`, `PowerNode`, `RootNode`, `AbsNode`, `PercentNode`, `FracNode`, `ParenthesesNode` | Единое дерево выражения; дублирование AST запрещено |
| `ResourceGuard` | **другое местоположение:** `assessment/application/validation/expression/ResourceGuard.java` (НЕ в `math/`) — константы `MAX_AST_BUDGET`, `MAX_RESULT_BITS`, `MAX_TEMP_BITS`, `MAX_EXPONENT`, `MAX_ROOT_INDEX` (строки 13–18) | Детерминированный учёт бюджета вычисления |
| `ExpressionValidator` / `ExpressionValidatorImpl` | `validation/expression/ExpressionValidator.java`, `ExpressionValidatorImpl.java` — `validate()` (~строки 66–140): contract → L_V1 эталон → L_EXT ответ → `Rational.valueEquals`; ошибки бюджета → `ExpressionTechnicalFailureException` (OQ-17) | Проверка **одного** ответа EXPRESSION |
| `InputContractValidator` | `InputContractValidator.java`: `validate(...)` (строка 65) | Проверка входного контракта `ExpressionValidationRequest` |
| Интеграции валидатора | `assessment/application/service/ExpressionQuestionAnswerService.java`; `education/application/service/snapshot/SnapshotQuestionAttemptService.java` (`checkExpressionV1` ~379, `checkExpressionV2ForTask` ~449, вызовы `expressionValidator.validate` ~414, ~484) | Единый путь проверки ответа в обычном и snapshot-потоках |

### 1.2. Существующий Verification Engine — `[ЧАСТИЧНО]`

| Компонент | Подтверждение | Статус |
|---|---|---|
| `EquivalenceEngine` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/verification/EquivalenceEngine.java` (11267 байт, `@Component`) | `[ЧАСТИЧНО]`: **реализован**, но не имеет вызывающих клиентов в `src/main` и не имеет тестов в `src/test` (проверено `grep -rn "EquivalenceEngine\|checkEquivalence"`) |

Фактический контракт `EquivalenceEngine`:

- `checkEquivalence(String, String)` — L_EXT по умолчанию;
- `checkEquivalenceLExt(String, String)`;
- `checkEquivalenceLV1(String, String)`;
- `checkEquivalenceWithMode(String, String, Lexer.Mode)`;
- результат `EquivalenceCheckResult(result, firstExpression, secondExpression, diagnosticInfo)`;
- `EquivalenceResult`: `EQUIVALENT`, `NOT_EQUIVALENT`, `FIRST_INVALID`, `SECOND_INVALID`, `BOTH_INVALID`, `RESOURCE_LIMIT_EXCEEDED`.

Внутри: `Lexer(mode).tokenize() → Parser(tokens).parse() → Evaluator.evaluate(ast, new ResourceGuard()) → Rational.valueEquals(...)`. Javadoc явно ограничивает ответственность: «only checks mathematical equivalence — it does NOT validate whether a specific mathematical transformation/transition is pedagogically allowed».

**Вывод:** Equivalence Check уже реализован и не должен создаваться заново. Verification Engine в целом **не существует**: нет ни одного другого класса в пакете `assessment/application/verification/`.

### 1.3. Отсутствующие компоненты — `[ПЛАН]`

Проверено: `find backend/src/main/java -path "*verification*" -name "*.java"` возвращает только `EquivalenceEngine.java`.

| Компонент | Статус |
|---|---|
| `TransitionValidator` | `[ПЛАН]` — отсутствует в backend |
| Transformation Rule Registry (реализация OQ-01/06/08/12/15) | `[ПЛАН]` — в backend отсутствует; 22 `CalculationRule` frontend catalog — справочник имён, не правила проверки (спецификация §1.2) |
| `StepNormalizer` / входные DTO шагов | `[ПЛАН]` |
| `VerdictEngine` (пять обязательных полей, OQ-03) | `[ПЛАН]` |
| `ScoringEngine` (частичные баллы, OQ-04) | `[ПЛАН]` |
| `VerificationEngine` / `VerificationService` (оркестрация и интеграция) | `[ПЛАН]` |
| Проверка входной структуры (OQ-14: `maxSteps` и `maxTotalInputLength`) | `[ПЛАН]`; `MAX_STEPS = 64` из `steps.ts` — лимит **авторинга**, использовать как ученический лимит запрещено OQ-14 |
| Хранение полного результата проверки (OQ-11) | `[ОТКРЫТО]` — состав данных зафиксирован PO, схема хранения этим этапом не определяется |

### 1.4. Фронтенд math-engine — `[ФАКТ]`, не авторитетный источник

Путь: `frontend/src/features/lesson-editor/model/math-engine/`

- `parser.ts`, `evaluator.ts`, `rational.ts`, `steps.ts`, `format.ts`, `latexAdapter.ts`, `engine.ts`;
- `steps.ts` генерирует `CalculationStep[]` (`rule`, `before`/`after` AST, `latex`, `explanation`) **для уже корректного выражения при авторстве задания**;
- `latexAdapter.ts` (`legacyToCore`) преобразует **legacy LaTeX-subset AST** (`num`/`neg`/`binary`) в AST движка; это адаптер authoring-time, а не серверный парсер student-шагов;
- согласно целевой архитектуре (§8, §10, R-02) frontend не имеет `ResourceGuard`, `InputContractValidator`, парсинга бинарного `%` и LaTeX-дробей; сервер не должен доверять клиентскому парсингу.

---

## 2. LaTeX/AST Adapter — как входное выражение попадает в Math Core

### 2.1. Формат входа — `[ФАКТ]`

Спецификация §1.3: Step — «одно выражение ученика в последовательности, **введённое как plain text**». Новый LaTeX-парсер не требуется и не проектируется.

### 2.2. Существующая адаптация в backend — `[ФАКТ]`

`Lexer` L_EXT уже понимает ограниченный LaTeX-набор (`Lexer.java`, строки 246–300):

`\sqrt` (включая `\sqrt[n]`), `\frac` / `\dfrac` / `\tfrac` / `\cfrac`, `\times`, `\cdot`, `\div`, `\left` / `\right`, `\abs`; фигурные `{ }` и квадратные `[ ]` скобки поддерживаются `Parser`.

`Parser` превращает `\frac{a}{b}` в `FracNode` (ATOMIC fraction, изолирован от S1 regroup) — `FracNode.java`, `Parser.java` строки ~451–483.

Следовательно, «LaTeX/AST Adapter» в backend — **не новый Parser/Lexer/AST**, а тонкая нормализация вызова существующего конвейера:

```text
 studentStep (String, plain text, L_EXT-подмножество)
        │  trim()
        ▼
 new Lexer(input, Lexer.Mode.L_EXT).tokenize()      [ФАКТ: Lexer]
        ▼
 new Parser(tokens).parse() → AstNode               [ФАКТ: Parser]
        ▼
 Evaluator.evaluate(ast, new ResourceGuard())       [ФАКТ: Evaluator]
        ▼
 Rational                                            [ФАКТ: Rational]
```

Для эталонных выражений (SPE, `correctAnswer`) используется `Lexer.Mode.L_V1` — так же, как в `ExpressionValidatorImpl`. `[ФАКТ]`

### 2.3. Границы адаптации

- Произвольный LaTeX вне поддерживаемого подмножества не распознаётся: `Lexer` возвращает `UNSUPPORTED_OPERATION` для неизвестных команд и `INVALID_FRACTION` для некорректных дробей. Это существующая семантика EXPRESSION v1; новый парсер не создаётся. `[ФАКТ]`
- Backend не использует и не портирует `frontend/.../latexAdapter.ts` как серверный адаптер: тот преобразует legacy authoring AST, а не студенческий ввод. `[ФАКТ]`
- AST, оценка и сравнение не дублируются: переиспользуются `AstNode`, `Evaluator`, `Rational.valueEquals`, `ResourceGuard`. `[ФАКТ / архитектурное требование]`

---

## 3. Две независимые проверки

### 3.1. Проверка равенства значений замкнутых выражений — `[ЧАСТИЧНО]` (реализована, ждёт интеграции)

**Владелец:** существующий `EquivalenceEngine` (`assessment/application/verification/`).

**Вопрос, на который отвечает:** равны ли математические значения двух выражений (соседних шагов или шага и эталона)?

**Механизм:** L_EXT/L_V1 → existing Lexer/Parser → existing Evaluator + ResourceGuard → `Rational.valueEquals` (cross-multiplication).

**Ограничение ответственности:** не определяет, допустимо ли конкретное преобразование с точки зрения педагогики. Результат `EQUIVALENT` означает только «значения `Rational` равны» для выражений из §3.1.1; это **не** общая математическая эквивалентность и **не** `PERMISSIBLE` (OQ-01, OQ-06, OQ-15).

**План Stage 6.6:** подключить (`VerificationEngine` вызывает существующий компонент); при необходимости добавить тесты и тонкий adapter-вызов — **не новый engine**.


### 3.1.1. Контракт EquivalenceEngine

#### Класс выражений — `[ФАКТ]`

Публичные методы принимают `String`, а не `AstNode`: `checkEquivalence(String, String)` (`EquivalenceEngine.java:77`), `checkEquivalenceLExt(String, String)` (:98), `checkEquivalenceLV1(String, String)` (:109), `checkEquivalenceWithMode(String, String, Lexer.Mode)` (:121–124). Возвращаемый тип — `EquivalenceCheckResult` (:63), а не `boolean` и не исключение. Код результата `EquivalenceResult` перечисляет `EQUIVALENT`, `NOT_EQUIVALENT`, `FIRST_INVALID`, `SECOND_INVALID`, `BOTH_INVALID`, `RESOURCE_LIMIT_EXCEEDED` (:40–61).

Входит (класс входа задаётся реальными `Lexer`/`Parser`): замкнутые числовые выражения без переменных, над рациональными числами, с операциями:

- `+`, `-`, `*`, `/`, `×`, `÷` и LaTeX-аналоги `\times`, `\cdot`, `\div` — `Parser.java:18–19`, `Lexer.java:27–33`;
- унарные `+`/`-` — `UnaryNode.java:6`;
- скобки `()`, `[]`, `{}`, `\left...\right` — `Parser.java:22–25`;
- целые степени `^` — `PowerNode.java:9`, `Parser.java:20`;
- точные корни `\sqrt`, `\sqrt[n]` — `RootNode.java:11`, `Lexer.java:28`;
- модуль `|...|`, `abs(...)`, `\abs{...}` — `AbsNode.java:10`, `Lexer.java:29`;
- постфиксный и бинарный процент `%` — `PercentNode.java:8`, `Parser.java:27–28`;
- дроби `\frac`, `\dfrac`, `\tfrac`, `\cfrac` — `FracNode.java:12`, `Lexer.java:30`.

Не входит: переменные, уравнения, неточные корни, любая конструкция, отвергнутая `Lexer`/`Parser` на синтаксическом уровне. `IMPLICIT_MULTIPLY` не поддерживается: `NodeType.java:43`, `Evaluator.java:63–65` бросает `EvaluationException(UNSUPPORTED_OPERATION, "Implicit multiplication is not supported in L_ext")`; `UNSUPPORTED_OPERATION` объявлен в `ExpressionStudentErrorCode.java:27`, `EvaluationErrorCode.java:22`.

**Вывод:** для входящих выражений движок отвечает «равны по вычисленному значению», а не «эквивалентны математически в общем смысле». Термин «математическая эквивалентность» допустим только с этой оговоркой о классе.

#### Исходы для невычислимых выражений — `[ФАКТ]` + `[РАСХОЖДЕНИЕ]`

| Ситуация | Фактический результат движка | Что это не означает |
|---|---|---|
| Одно или оба выражения дают `EvaluationException` (`DIVISION_BY_ZERO`, `ZERO_POWER_ZERO`, `EVEN_ROOT_OF_NEGATIVE`, `EXACT_ROOT_NOT_EXISTS`, `UNSUPPORTED_OPERATION` и др. — `EvaluationErrorCode.java:17–74`) | `ParseEvalResult.error(EVALUATION_ERROR, ...)` (`EquivalenceEngine.java:268`) → `FIRST_INVALID` / `SECOND_INVALID` / `BOTH_INVALID` (:161–193); **не `false`** | Не `NOT_EQUIVALENT`; «не вычисляется» никогда не означает «не равно» |
| Превышение `ResourceGuard` (`ResourceGuard.java:45–50` → `Evaluator.java:70–72` → `BUDGET_EXHAUSTED`) | `ParseEvalResult.error(RESOURCE_LIMIT, ...)` (`EquivalenceEngine.java:265`) → `RESOURCE_LIMIT_EXCEEDED` | Не ошибка ученика и не дефект задания; по OQ-17 ожидается технический исход `COMPUTATION_BUDGET_EXHAUSTED` |
| Оба вычислены, значения различны | `NOT_EQUIVALENT` (`EquivalenceEngine.java:196–198`, `Rational.java:545–548`) | — |

`[ФАКТ]` В существующем штатном пути `Evaluator` преобразует `Rational.RationalLimitException` (`Rational.java:584–587`) в `EvaluationException` (`Evaluator.java:67–69`), а `ResourceGuard.ResourceExhaustedException` — в `EvaluationErrorCode.BUDGET_EXHAUSTED` (`Evaluator.java:70–72`). На этом основании нет фактов, подтверждающих проброс `RationalLimitException` из текущего конвейера `Evaluator` наружу.

`[ПОТЕНЦИАЛЬНЫЙ РИСК, НЕ ПОДТВЕРЖДЁННЫЙ КАК ТЕКУЩИЙ ДЕФЕКТ]` Комментарий `EquivalenceEngine.java:271` показывает, что движок не перехватывает generic-исключения; если бы `RationalLimitException` возник вне конвейера `Evaluator`, он не был бы превращён в код результата. Такой сценарий в доступном коде не подтверждён и не объявляется существующим дефектом.

`[РАСХОЖДЕНИЕ]` Подтверждённое расхождение — только отображение ресурсного лимита: `EquivalenceEngine.java:265` возвращает `RESOURCE_LIMIT_EXCEEDED`, а по OQ-17 ожидается технический исход `COMPUTATION_BUDGET_EXHAUSTED`. Корректное отображение технических ошибок в технические исходы обеспечивается в Stage 6.6; здесь код не меняется.

#### Область определения — `[ФАКТ]` + `[ПЛАН]`

Для замкнутых числовых выражений проверяется **вычислимость в рамках семантики Math Core**: `Lexer`/`Parser` строят AST, а `Evaluator` с `ResourceGuard` вычисляет `Rational` (`Lexer.java:66,89`, `Parser.java:80,104`, `Evaluator.java:27`). Если выражение не вычисляется — например, деление на ноль или недопустимый корень (`EvaluationErrorCode.java:17,49,54`) — возвращается соответствующий результат вычисления: `EvaluationException` превращается в `EVALUATION_ERROR` (`EquivalenceEngine.java:268`), а не в «не равно» и не в `false`.

Для перехода `A → B` учитываются вычислимость **обоих** выражений и равенство вычисленных значений, когда оба значения получены. Одного `valueEquals` (`EquivalenceEngine.java:196`, `Rational.java:545–548`) недостаточно: если `A` или `B` вычисляется с ошибкой, проверка равенства значений не проводится, а отображается исход вычисления. Пункт вычислимости перехода входит в контракт `TransitionValidator` (§3.2), а не в контракт `EquivalenceEngine`. Превышение лимитов (`Lexer.java:38–40`, `ResourceGuard.java:13–18`) является техническим исходом, а не неравенством.

Сохранение области определения **функций** не входит в текущий контракт: переменные и функциональные выражения не поддерживаются (`Parser.java:18–28`), поэтому речь идёт только о вычислимости конкретных замкнутых выражений.

#### Поток AST без повторного разбора — `[ФАКТ]` + `[РАСХОЖДЕНИЕ]` + `[ПЛАН]`

`[ПЛАН]` Требуемый контракт потока: каждая строка шага разбирается один раз через `new Lexer(input, L_EXT).tokenize()` (`Lexer.java:66,89`) и `new Parser(tokens).parse()` (`Parser.java:80,104`); результат сохраняется в носителе `ParsedStep` (условное имя; подходящего типа в `src/main/java` не найдено — `grep -rln "record ParsedStep\|class ParsedStep\|ParsedExpression\|ParsedAst"` не дал совпадений). Значение вычисляется один раз через `Evaluator.evaluate(ast, new ResourceGuard())` (`Evaluator.java:27`) и кешируется в том же носителе. `EquivalenceEngine` работает с `ParsedStep`/`AstNode` и значениями; строковый вход — только тонкая обёртка сверху, вызывающая разбор один раз. `TransitionValidator` получает уже разобранные `ParsedStep` предыдущего и следующего шагов и не вызывает `Lexer`/`Parser`. Значение SPE вычисляется один раз на стадии 0 и переиспользуется на стадии 2. Конкретную Java-структуру `ParsedStep` этот документ не проектирует: это задача Stage 6.6.

Обязательные состояния носителя `ParsedStep` `[ПЛАН]`:

| Состояние | AST | `Rational` | Смысл |
|---|---|---|---|
| `PARSED_EVALUATED` | есть | есть | Выражение разобрано и успешно вычислено |
| `PARSED_NOT_EVALUABLE` | есть | отсутствует | Выражение разобрано, вычисление завершилось математической ошибкой |
| `PARSE_FAILED` | отсутствует | отсутствует | Выражение не разобрано `Lexer`/`Parser` |
| `TECHNICAL_FAILURE` | по факту обработчика | по факту обработчика | Вычисление или обработка завершились техническим сбоем, например превышением ресурсного бюджета; математический вердикт не выносится |

Инварианты: AST существует только при успешном разборе; `Rational` существует только при успешном вычислении; отсутствие AST или `Rational` в соответствующем состоянии не является ошибкой реализации. При необходимости совместить эти состояния с существующей терминологией проекта сохраняется указанный смысл, а не конкретные имена.

`[РАСХОЖДЕНИЕ]`: текущий `EquivalenceEngine` принимает только `String` (:77, :98, :109, :121) и разбирает оба выражения внутри (:239–249) → при сквозном использовании возможен повторный разбор одних и тех же шагов. Приведение к `AstNode`-входу относится к Stage 6.6; изменение публичного API в этом документе не проектируется. Вызывающих классов в `src/main/java` и `src/test/java` нет: `grep -rn "EquivalenceEngine"` нашёл только объявление `:35`.

### 3.2. Transition Validation — `[ПЛАН]`

**Владелец:** новый `TransitionValidator` (в `assessment/application/verification/`).

**Вопрос, на который отвечает:** является ли переход `step[i-1] → step[i]` допустимым преобразованием согласно активному Transformation Rule Registry?

**Вход:** уже разобранные `ParsedStep` предыдущего и следующего шагов в одном из состояний `PARSED_EVALUATED`, `PARSED_NOT_EVALUABLE`, `PARSE_FAILED`, `TECHNICAL_FAILURE` (§3.1.1), результат проверки равенства значений, контекст правила (программа/класс/задание — OQ-12), версия набора правил (OQ-11). `TransitionValidator` не вызывает `Lexer`/`Parser` и не разбирает строки повторно; он учитывает вычислимость обоих шагов (§3.1.1, «Область определения»).

**Механизм:** сопоставление AST-шаблонов и значений с спецификациями Registry; обработка `NO-OP` до обращения к Registry (OQ-15); `FORM_CHANGE` ≠ `NO-OP`; составные переходы принимаются только если все компоненты допустимы (OQ-08); пропуски шагов — только если разрешены Registry (OQ-06).

**Независимость:** `TransitionValidator` не подменяет проверку равенства значений; он **потребляет** её результат как один из входов и может отклонить переход с равными значениями как педагогически недопустимый. Обратное также верно: переход с неравными значениями не может быть принят как допустимый, даже если формально совпадает с шаблоном правила.

### 3.3. Почему проверки нельзя объединять — `[ФАКТ / OQ-01, OQ-06, OQ-15]`

Пример из спецификации: `2/4 → 1/2` — значения равны, но это `FORM_CHANGE` и требуется правило (например, `REDUCE_FRACTION`); `5/6 → 5/6` — `NO-OP` без правила. Объединение проверок потеряло бы различие между VERIFIED и INVALID_TRANSFORMATION и нарушило бы OQ-03 (`PARTIAL_CORRECT` требует успешно проверенного перехода, а не просто равенства).

---

## 4. Границы интеграции с Math Validator

| Ответственность | Math Validator (`ExpressionValidator` + `InputContractValidator`) | Verification Engine (Stage 6.6) |
|---|---|---|
| Вход | `ExpressionValidationRequest(correctAnswer, studentAnswer)` — одна пара строк | упорядоченная последовательность шагов + SPE + `correctAnswer` + контекст правил |
| Эталон | L_V1, whitelist, `INVALID_CONTRACT` | переиспользует те же ограничения; SPE разбирается тем же L_V1 конвейером |
| Ответ ученика | L_EXT, один ответ | L_EXT, каждый шаг, через тот же конвейер Lexer/Parser/Evaluator |
| Сравнение | `Rational.valueEquals` | переиспользует `EquivalenceEngine` → `Rational.valueEquals`; не пишет свою арифметику |
| Коды ошибок | `ExpressionStudentErrorCode` / `ExpressionContractErrorCode` | переиспользует где применимо; новые коды — по тому же соглашению (FR-ERROR-03) |
| Технические сбои | `ExpressionTechnicalFailureException` (OQ-17) | тот же принцип: `COMPUTATION_BUDGET_EXHAUSTED` — технический статус, не ошибка ученика |
| Финальный ответ | авторитетная проверка одного ответа | делегирует финальную проверку значению `correctAnswer` валидатору/том же контракту; не дублирует contract validation |
| Изменение контрактов | — | **не изменяет** `ExpressionValidationRequest`, `ExpressionValidationResult`, `InputAnswerResult`, Snapshot V1/V2 без доказанной необходимости |

**Поток данных (исправленный):**

```text
Student submission (steps[], plain text)
  │
  ├─ Stage 0: SPE + correctAnswer pre-check      → existing Math Core / Validator semantics
  ├─ Stage 1: input structure (OQ-14, 2 limits)  → [ПЛАН]
  ├─ Stage 2..3 (цикл по шагам):
  │     ├─ normalize step → AST                  → existing Lexer(L_EXT)+Parser  [§2.2]
  │     ├─ Equivalence Check                     → existing EquivalenceEngine    [§3.1]
  │     ├─ Transition Validation                 → [ПЛАН] TransitionValidator + Registry [§3.2]
  │     └─ final-state check (значение + форма)  → existing contract / OQ-05
  ├─ Verdict + category/code/stepIndex (5 полей) → [ПЛАН] VerdictEngine, OQ-03
  ├─ Scoring (OQ-04)                             → [ПЛАН] ScoringEngine; веса [ОТКРЫТО]
  └─ Persist full verification context (OQ-11)   → [ОТКРЫТО] storage design
```

Переходы между стадиями соответствуют фиксированному порядку §3.1 спецификации; дефекты задания и технические сбои обрабатываются по OQ-17 и не смешиваются с ошибками ученика.

---

## 5. Что исправлено в этой версии документа

| # | Было (неверно) | Стало |
|---|---|---|
| 1 | Утверждение о полностью готовом Verification Engine | Engine частично существует: только `EquivalenceEngine`; остальные компоненты отсутствуют. Классы разделены на `[ФАКТ]/[ЧАСТИЧНО]/[ПЛАН]/[ОТКРЫТО]` |
| 2 | `EquivalenceEngine` описан как `NEW` | Показан как существующий компонент с реальным путём и контрактом; требуется только интеграция |
| 3 | `TransitionValidator` «ports steps.ts rules» | Допустимость перехода определяется через Transformation Rule Registry (OQ-01/06/08/12/15); `steps.ts` — справочник имён authoring-time, не правила проверки |
| 4 | «Student Steps (LaTeX strings)» | Вход — plain text по спецификации §1.3; backend L_EXT поддерживает лишь ограниченный LaTeX-набор; нового LaTeX-парсера нет |
| 5 | `ResourceGuard` указан в `math/` | Указан корректный путь `validation/expression/ResourceGuard.java` |
| 6 | «Recommended: extend `StudentQuestionAttemptEntity`», storage как решение архитектуры | Хранение помечено `[ОТКРЫТО]`: OQ-11 фиксирует состав, но не схему; выбор не подменяет PO |
| 7 | Отсутствовал перечень открытых блокеров | Блокеры перечислены в §9: Rule Registry в Java, веса OQ-04, лимиты OQ-14, storage OQ-11, интеграция без изменения контрактов, приведение `EquivalenceEngine` к AST-входу |
| 8 | Дублирование `ExpressionValidator` / `ExpressionValidatorImpl` в дереве пакетов | Устранено |
| 9 | Нумерация planned order повторяла «5» | Исправлена |

---

## 6. Ограничения и соответствие принятым решениям

- OQ-01–OQ-17 не изменены; документ лишь ссылается на них.
- Stage 0–5 и Stage 6.1–6.4 не пересматриваются.
- Stage 6.6 не начинается: здесь нет реализационного кода и нет миграций.
- Новый математический движок не создаётся; Parser/Lexer/AST/Evaluator/Rational не дублируются.
- Публичные контракты EXPRESSION v1 и существующие интеграции не изменяются.
- Backend-исходники в этой задаче не изменялись; изменён только этот файл.
- Тесты и сборка не запускались; Git-команды не использовались.

## 7. Итоговая схема ответственности

| Слой | Компонент | Статус | Ответственность |
|---|---|---|---|
| Math Core | `Rational`, `Lexer`, `Parser`, `Evaluator`, AST, `ResourceGuard` | `[ФАКТ]` | Точная арифметика, разбор, вычисление, бюджет |
| Validator | `ExpressionValidatorImpl`, `InputContractValidator` | `[ФАКТ]` | Один ответ, контракт, OQ-17 |
| Verification | `EquivalenceEngine` | `[ЧАСТИЧНО]` | Равенство вычисленных рациональных значений двух замкнутых выражений |
| Verification | `TransitionValidator` + Rule Registry | `[ПЛАН]` |Педагогическая допустимость перехода |
| Verification | `StepNormalizer`, `VerdictEngine`, `ScoringEngine`, `VerificationEngine`, `VerificationService` | `[ПЛАН]` | Нормализация входа, результат, баллы, оркестрация, интеграция |
| Frontend | `math-engine/*` (`steps.ts`, `latexAdapter.ts`) | `[ФАКТ]` | Authoring-time генерация шагов и UX; не авторитетный валидатор |

---

## 8. Критерии приёмки Stage 6.5.1

| Критерий | Состояние описания | Подтверждение |
|---|---|---|
| Фактическая готовность Verification Engine документально подтверждена | описано | §1.1–1.3 с путями и строками исходников |
| Реализованные и планируемые компоненты разделены | описано | Маркеры `[ФАКТ]/[ЧАСТИЧНО]/[ПЛАН]/[ОТКРЫТО]` |
| Определён способ адаптации выражений к AST Math Core | описано | §2: L_EXT Lexer+Parser existing, без нового парсера |
| Equivalence Check и Transition Validation независимы | описано | §3.1/§3.2; `EquivalenceEngine` javadoc; OQ-01/06/15 |
| Определены границы интеграции с Math Validator | описано | §4 таблица ответственности и поток данных |
| Исключено дублирование математического ядра | описано | §2.3, §6, §7 |
| Документация соответствует исходному коду | описано | Все утверждения сверены с `src/main/java` |
| Не изменены исходники Backend и принятые контракты | описано | Изменён только `STAGE_6_5_1_ARCHITECTURE_REPORT.md` |

## 9. Открытые блокеры и замечания

### Обязательные задачи Stage 6.6

1. `[РАСХОЖДЕНИЕ]` Перевести `EquivalenceEngine` со строкового входа (`EquivalenceEngine.java:77,98,109,121,239–249`) на вход на основе `AstNode`/`ParsedStep` без повторного разбора; состояния и инварианты носителя определены в §3.1.1.
2. `[РАСХОЖДЕНИЕ]` Обеспечить отображение `RESOURCE_LIMIT_EXCEEDED` (`EquivalenceEngine.java:265`) в технический исход `COMPUTATION_BUDGET_EXHAUSTED` по OQ-17.
3. `[ПЛАН]` Реализовать Transformation Rule Registry и `TransitionValidator`; содержание и конфигурация правил — по OQ-01/06/08/12.
4. `[ПЛАН]` Интегрировать проверку в `ExpressionQuestionAnswerService` / `SnapshotQuestionAttemptService`, не меняя их публичные контракты.
5. `[ПЛАН]` Добавить вызывающие компоненты и тесты для `EquivalenceEngine`: вызывающих классов в `src/main/java` и `src/test/java` нет (`grep -rn "EquivalenceEngine"` нашёл только объявление `:35`).

### Открытые технические параметры

1. `[ОТКРЫТО]` OQ-04 — конкретные веса partial credit.
2. `[ОТКРЫТО]` OQ-14 — конкретные значения `maxSteps` и `maxTotalInputLength`.
3. `[ОТКРЫТО]` OQ-11 — схема хранения полного результата проверки; PO зафиксировал состав данных, но не схему хранения.

### Потенциальные риски, не подтверждённые как текущие дефекты

1. `[ПОТЕНЦИАЛЬНЫЙ РИСК]` Проброс `Rational.RationalLimitException` вне штатного конвейера `Evaluator`: в текущем пути он маппится в `EvaluationException` (`Evaluator.java:67–69`), поэтому существующим дефектом не объявляется.
2. `[ПОТЕНЦИАЛЬНЫЙ РИСК]` Возникновение ошибок формы записи или лимитов после преобразования `A → B`: учитывается как исход проверки перехода, а не как неравенство значений; как текущий дефект не квалифицируется.

Статус: **На проверке.** Автор документа вердикт не выносит; Stage 6.6 не начинается до решения проверяющего.
