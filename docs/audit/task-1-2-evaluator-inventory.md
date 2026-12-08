# Задача 1.2 — Инвентаризация Evaluator

Дата аудита: 2025-02-14  
Режим: только чтение. Код проекта не изменялся.

## 1. Сводка

- Backend Evaluator расположен в `validation/expression/math/Evaluator.java` и возвращает Backend `Rational` после вычисления AST.
- Frontend core Evaluator расположен в `model/math-engine/evaluator.ts`; он возвращает exact pair на `bigint`, а Step Engine вызывается внешним `engine.ts`.
- Frontend legacy `model/math/evaluator.ts` является фасадом: принимает legacy AST, делегирует core Evaluator и конвертирует результат в safe `number`.
- Backend expression validation использует цепочку Lexer → Parser → StepNormalizer → Backend Evaluator → ParsedStep/EquivalenceEngine.
- Frontend lesson-editor использует Parser → core Evaluator → Step Engine; Backend и Frontend имеют отдельные реализации и не вызывают Evaluator друг друга.
- TransitionMatcher не является самостоятельным expression Evaluator: он получает уже вычисленные `ParsedStep`, но имеет локальные операции для структурного matching переходов.

## 2. Таблица реализаций

| Путь | Класс/функция | Стек | Вход | Выход | Поддерживаемые операции | Использование Rational | Промежуточные значения | Ошибки | Guard |
|---|---|---|---|---|---|---|---|---|---|
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Evaluator.java` | `Evaluator.evaluate(AstNode, ResourceGuard)`; overload `evaluate(AstNode)` | Java, Backend math/validation | Уже построенный Backend `AstNode`; вызывающий код передаёт режим Lexer отдельно. Не принимает строку напрямую | `Rational`; ошибки — `EvaluationException` с `EvaluationErrorCode` | `NUMBER`; unary `+/-`; `+/-` через `BinaryNode`; `×/÷` через `ChainNode`; fractions; parentheses; power; exact roots; abs; postfix/binary percent. `IMPLICIT_MULTIPLY` явно не поддерживается | Числа уже приходят как Rational из `NumberNode`; арифметика вызывает `add`, `subtract`, `multiply`, `divide`, `negate`, `pow`, `exactIntRoot`, `of`; итоговые операции проходят через Backend Rational и его нормализацию | Наружу возвращается только финальный Rational. Внутри рекурсии есть значения подвыражений `left/right`, accumulator цепочки, S1 `a/b/c/d`, числитель/знаменатель root/percent; они не выдаются как DTO | null AST → `EVALUATION_ERROR`; unsupported node/operator → `UNSUPPORTED_OPERATION`; division zero; non-integer/out-of-range exponent; zero powers; root index/error/non-exact root; even root negative; Rational bit limits; budget exhaustion. Rational errors маппятся в EvaluationErrorCode | Опциональный `ResourceGuard`; при передаче guard списывается вход каждого AST-узла, стоимость операций, проверки сравнения/сдвига/сокращения. Лимиты: AST budget `5_250_000_000`, result `4096` bits, temp `8193` bits, exponent `4096`, root index `2..100`. Без guard есть backward-compatible overload |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/verification/StepNormalizer.java` | `StepNormalizer.normalize(...)`, `normalizeCorrectAnswer`, `normalizeStudentStep`, `normalizeProblemExpression` | Java/Spring verification layer | Строка выражения + `Lexer.Mode` и `VerificationInputRole`; correctAnswer/problem — L_v1, student — L_ext | `ParsedStep`: исходная/trimmed строка, mode/role, AST и финальный Backend `Rational`, либо state ошибки | Операции фактически задаются Backend Evaluator; сам StepNormalizer арифметику не реализует | Создаёт `Lexer`, затем `Parser`, затем вызывает `Evaluator.evaluate(ast, new ResourceGuard())`; сохраняет полученный Rational в `ParsedStep` | Возвращает один `ParsedStep` с финальным значением; промежуточные значения Evaluator не сохраняются в результате нормализации | Lexer/Parser failures; EvaluationException превращается в parsed-not-evaluable или technical failure; resource exhaustion — technical failure; пустой input классифицируется по роли | На каждый вызов создаётся новый `ResourceGuard`; отдельные бюджеты для reference/student. Глубина AST и длина строки проверяются до Evaluator Lexer/Parser слоями |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidatorImpl.java` | `ExpressionValidatorImpl.validate(ExpressionValidationRequest)` | Java/Spring application validation | `correctAnswer` и `studentAnswer` как строки в `ExpressionValidationRequest` | `ExpressionValidationResult` / validation status; Rational наружу не публикуется | Сам не вычисляет арифметику; делегирует поддерживаемые операции StepNormalizer/Evaluator | Получает `ParsedStep` от StepNormalizer; затем передаёт reference/student в `EquivalenceEngine` | Промежуточные ParsedStep сохраняются локально для сравнения и маппинга статуса, но API возвращает validation result | Contract errors; parse/not-evaluable; non-evaluable; budget/technical failure; equal/not equal маппятся в VERIFIED/NOT_VERIFIED и другие статусы | Три независимых бюджета по описанию класса: reference normalization, student normalization, comparison guard |
| `frontend/src/features/lesson-editor/model/math-engine/evaluator.ts` | `evaluateNode(node: MathNode): EvalResult` | TypeScript/Vitest, framework-agnostic Frontend core | Уже построенный core `MathNode`; строка обрабатывается вызывающим `engine.ts` | `{ok:true,value:Rational}` с `{n: bigint,d: bigint}` или `{ok:false,error:MathError}` | `number`, `negate`, parentheses; add/subtract/multiply; fraction/divide; power; exact rational root; postfix percent; binary percent/modulo; abs. S1 regroup для nested fraction/divide chains | Импортирует `add/subtract/multiply/divide/pow/nthRoot/percentOf/isInteger`; создаёт integer Rational `{n: value,d:1n}` для constants/percent operands; не вызывает `reduce` в evaluator | Возвращает только финальный `EvalResult`; рекурсивно вычисляет поддеревья, S1 создаёт `a,b,c,d`, но они локальны; Step Engine отдельно вычисляет `before/after` шагов | Structured `DIVISION_BY_ZERO`; unsupported/non-integer exponent; exponent >4096; zero power cases; root index, even-negative, no exact root; unexpected RangeError mapped to exponent error. Нет bigint overflow | Guard/resource budget не найдено. Есть логические лимиты exponent/root; размер/глубина AST ограничиваются Parser-модулем. Арифметика exact bigint |
| `frontend/src/features/lesson-editor/model/math-engine/engine.ts` | `evaluateExpression(input)`, `evaluateLegacyAst(node,input)`, internal `succeed` | TypeScript Frontend core entry point | Строка plain-text expression или уже разобранный legacy AST | `MathEvaluationResult`: input, normalizedExpression, AST, final Rational, structured steps либо error | Сам не реализует операции; Parser + `evaluateNode` поддерживают core набор | Вызывает `parseExpression`/`legacyToCore`, затем `evaluateNode`; после успеха вызывает `buildCalculationSteps` | Возвращает финальный result и отдельно список Steps; промежуточные значения находятся в step ASTs, не в Evaluator result | Parse error или EvalResult error передаются как `MathEvaluationResult` failure | Guard не найдено; `MAX_STEPS` ограничивает число выводимых шагов, не арифметический бюджет |
| `frontend/src/features/lesson-editor/model/math/evaluator.ts` | `evaluate(node: MathNode)`, `formatRational` | TypeScript Frontend legacy compatibility facade | Legacy `MathNode` из `model/math/mathAst.ts`; не строка | `EvalResult`: `{ok:true,rational:{n:number,d:number},value:number}` или legacy error | Сам операций не выполняет; поддерживаемый набор определяется core evaluator | `legacyToCore(node)` → core `evaluateNode`; `toSafeNumbers` конвертирует bigint pair. При выходе за safe integer возвращает `non-finite` | Только финальный safe-number result; промежуточные core values не выдаются | `division-by-zero` при core error; остальные core errors — `non-finite`; oversized bigint → `non-finite`; float legacy `value` существует только как compatibility projection | Собственного guard нет; core guard также не найден |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/verification/TransitionMatcher.java` | `TransitionMatcher.match(ParsedStep,ParsedStep)`; private nested `TransitionMatcher.Rational` helpers | Java/Spring verification | Два `ParsedStep` с уже имеющимися AST; не строка и не полный expression input | `MatchResult` (`active`, `limited`, `noMatch`), не expression value | Structural rules: distributive expand/factor, reorder; `REDUCE_FRACTION` limited; локальная arithmetic для multiply/divide/negate/reduce/value comparison при matching | Получает Backend Rational из NumberNode/ParsedStep, оборачивает в private nested Rational; вызывает локальные `multiply/divide/reduce`, а не Backend Evaluator | Сравнение создаёт локальные значения и canonical pairs; наружу отдаётся MatchResult, не промежуточный Rational | Missing AST → no match; zero divisor в локальном helper → arithmetic exception path; unsupported rules → no match/limited | Собственного ResourceGuard не найдено; это не Evaluator pipeline. Лимиты исходной нормализации уже применены StepNormalizer |

## 3. Владелец логики вычисления выражений

### Backend expression validation

Владелец: `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Evaluator.java`.

Путь вызова:

```text
ExpressionValidatorImpl.validate
  -> StepNormalizer.normalizeCorrectAnswer / normalizeStudentStep
  -> Lexer.tokenize
  -> Parser.parse
  -> Evaluator.evaluate(ast, ResourceGuard)
  -> ParsedStep
  -> EquivalenceEngine.check
```

Для `correctAnswer` используется `Lexer.Mode.L_V1`, для ответа ученика — `Lexer.Mode.L_EXT`. `ExpressionValidatorImpl` сам арифметику не выполняет.

### Frontend lesson-editor

Владелец: `frontend/src/features/lesson-editor/model/math-engine/evaluator.ts`.

Путь вызова:

```text
engine.evaluateExpression
  -> parser.parseExpression
  -> evaluateNode
  -> buildCalculationSteps (steps.ts)
  -> MathEvaluationResult
```

`model/math/evaluator.ts` не является вторым вычислительным ядром: это legacy facade над core `evaluateNode`. Отдельный Step Engine Frontend находится в `math-engine/steps.ts`; он использует core evaluator для проверки значений и отдельно вызывает `reduce` для педагогических шагов.

### StepNormalizer

`StepNormalizer` напрямую вызывает Backend `Evaluator.evaluate(ast, guard)` и сохраняет финальный Rational в `ParsedStep`. Другого Evaluator в этом пути не найдено.

### TransitionMatcher

`TransitionMatcher` не вызывает `Evaluator.evaluate`. Он работает после StepNormalizer над `ParsedStep` и AST, а для структурного распознавания имеет private nested `Rational` и локальную arithmetic/reduce-логику. Поэтому его нельзя считать владельцем полного вычисления выражений.

## 4. Связь с EXPRESSION v1

### Где парсится EXPRESSION v1

- Backend: `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Lexer.java` и `Parser.java`.
- `Lexer.Mode.L_V1` используется для `correctAnswer` и `problemExpression`; `Lexer.Mode.L_EXT` — для student answer.
- Frontend: `frontend/src/features/lesson-editor/model/math-engine/parser.ts` для plain-text core expression; `latexAdapter.ts` преобразует legacy LaTeX AST в core `MathNode`.

### Набор Backend AST и Evaluator

`NodeType` содержит:

- `NUMBER` — принимается;
- `UNARY` — принимается (`+/-`);
- `BINARY` — принимается для `+/-`; `MULTIPLY/DIVIDE` в этом типе намеренно отвергаются, так как они должны быть в `CHAIN`;
- `CHAIN` — принимается для `×/÷`;
- `PARENTHESES` — принимается;
- `POWER`, `ROOT`, `ABS`, `PERCENT`, `FRACTION` — принимаются расширенным Evaluator;
- `IMPLICIT_MULTIPLY` — Parser/AST тип существует, но Evaluator явно возвращает `UNSUPPORTED_OPERATION`.

Документация `Parser.java` описывает L_v1 как `+ - * / × ÷`, скобки и числа, а L_ext расширяет его степенями, корнями, процентами, abs и LaTeX-дробями. По исходному коду Parser → Evaluator узлы L_ext имеют соответствующие ветки обработки.

### Набор Frontend AST и Evaluator

`MathNode` содержит `number`, `fraction`, `add`, `subtract`, `multiply`, `divide`, `power`, `root`, `percent`, `modulo`, `abs`, `negate`, `parentheses`. `evaluateNode` имеет явную ветку для каждого перечисленного вида; fallback `UNSUPPORTED_OPERATION` является exhaustiveness-защитой, а не известным Parser-узлом.

### Расхождения

- Backend имеет отдельный `IMPLICIT_MULTIPLY` enum-node, который Evaluator не поддерживает; во Frontend в публичном `MathNode` такого узла не найдено.
- Backend разделяет `BINARY` для `+/-` и `CHAIN` для `×/÷`; Frontend представляет эти операции отдельными `add/subtract/multiply/divide` node kinds.
- Backend использует режимы L_v1/L_ext по роли входа. Frontend core parser описывает расширенный набор; отдельного Frontend режима `L_v1` в найденных evaluator API не найдено.
- Backend Evaluator получает уже AST и требует `ResourceGuard` для production validation; Frontend Evaluator получает AST и guard-механизма не имеет.
- В L_v1 сам Evaluator содержит ветки расширенных узлов, но фактическая доступность этих узлов зависит от режима Lexer/Parser. То есть наличие ветки в Evaluator не означает, что узел разрешён для `correctAnswer`.

## 5. Покрытие тестами

| Сценарий | Есть тест | Путь к тесту |
|---|---|---|
| Backend Evaluator: сложение | Да | `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/EvaluatorTest.java` — `1/2 + 1/3` |
| Backend Evaluator: вычитание | Да | `.../math/EvaluatorTest.java` — `1/2 - 1/3` |
| Backend Evaluator: умножение | Да | `.../math/EvaluatorTest.java` — `2/3 × 3/4`; `RationalVariantBTest.java` |
| Backend Evaluator: деление | Да | `.../math/EvaluatorTest.java` — `1/2 / 3/4`, `1/2 ÷ 3/4`; division-by-zero cases |
| Backend Evaluator: цепочки и S1 regroup | Да | `.../math/EvaluatorTest.java`; `backend/src/test/.../T5ReviewFixesTest.java` |
| Backend Evaluator: степени и zero-power errors | Да | `backend/src/test/.../math/ParserExtendedTest.java`; `T5ReviewFixesTest.java`; `RationalVariantBTest.java` |
| Backend Evaluator: корни | Да | `backend/src/test/.../math/RationalRootTest.java` |
| Backend Evaluator: abs и проценты | Да | `backend/src/test/.../math/ParserExtendedTest.java`; `RationalVariantBTest.java` |
| Backend Evaluator: null AST/unsupported/error mapping | Да | `.../math/EvaluatorTest.java`; `T5ReviewFixesTest.java` |
| Backend Evaluator: ResourceGuard/budget/bit limits | Да | `backend/src/test/.../ResourceGuardCostTest.java`; `T5ReviewFixesTest.java`; `EvaluatorTest.java` |
| Frontend core: add/subtract/multiply/divide | Да | `frontend/src/features/lesson-editor/model/math-engine/rational.test.ts`; `engine.test.ts` |
| Frontend core: division by zero | Да | `frontend/.../model/math-engine/rational.test.ts`; `engine.test.ts` |
| Frontend core: power/zero power | Да | `frontend/.../model/math-engine/rational.ext.test.ts`; `engine.ext.test.ts` |
| Frontend core: roots | Да | `frontend/.../model/math-engine/rational.ext.test.ts`; `engine.ext.test.ts` |
| Frontend core: percent/modulo | Да | `frontend/.../model/math-engine/rational.ext.test.ts`; `engine.ext.test.ts` |
| Frontend core: abs | Да | `frontend/.../model/math-engine/engine.ext.test.ts`; `math/evaluationGate` related tests |
| Frontend Step Engine integration | Да | `frontend/src/features/lesson-editor/model/math-engine/steps.test.ts`; `fractionSolution.test.ts` |
| `1/10 + 1/10` на уровне Evaluator | Нет, literal case не найден | Поиск literal `1/10` в Evaluator/core evaluator test set не дал отдельного matrix case; есть близкие `10/2 + 10/2`, `1/2 + 1/3` |
| `2/3 × 3/4` на уровне Evaluator | Да | Backend `.../math/EvaluatorTest.java`; Frontend `.../math-engine/engine.test.ts` и `rational.test.ts` |
| `2/3 ÷ 4/5` на уровне Evaluator | Нет, literal case не найден | Найдены division cases `1/2 ÷ 3/4`; отдельный `2/3 ÷ 4/5` в просмотренных тестах не найден |
| `−2/5 + 1/5` / `-2/5 + 1/5` | Нет, literal case не найден | Поиск по Backend/Frontend evaluator tests не нашёл этого matrix expression; есть другие отрицательные операции (`-1/2`, `-1/3`) |
| `5/4 + 3/4` | Нет, literal case не найден | Поиск по Backend/Frontend evaluator tests не нашёл literal case; есть improper/mixed-number cases `10/2 + 11/2`, `21/2` |
| `1/3 + 1/6` | Нет, literal case не найден | Найдены `1/2 + 1/3`, `1/2 - 1/3`; отдельный `1/3 + 1/6` не найден |

Итог по matrix: явно покрыт только `2/3 × 3/4`; остальные пять перечисленных выражений как отдельные literal Evaluator cases не найдены. Это не означает отсутствия эквивалентного покрытия общих арифметических правил.

## 6. Открытые вопросы / требует решения

- Требует решения: какой набор операций считать официальным для Backend `L_v1`, учитывая, что Evaluator содержит ветки L_ext, а доступность узлов ограничивается Lexer mode.
- Требует решения: требуется ли отдельный контрактный статус для Backend `IMPLICIT_MULTIPLY`, который представлен в AST, но явно не вычисляется.
- Требует решения: является ли отсутствие единого Frontend ResourceGuard принятой границей безопасности или отдельным незакрытым вопросом; в текущем коде такой guard не найден.
- Требует решения: должен ли `TransitionMatcher` рассматриваться только как structural matcher, несмотря на локальные операции над nested Rational.
- Требует решения: обязательны ли все шесть matrix cases как отдельные тестовые примеры Evaluator; на момент аудита отдельные literal-тесты найдены только для `2/3 × 3/4`.
- Требует решения: требуется ли отдельное подтверждение parity Backend/Frontend для S1 regroup, процентов, корней и ошибок лимитов; в коде имеются зеркальные участки и отдельные тесты, но единый cross-runtime Evaluator contract не найден.
