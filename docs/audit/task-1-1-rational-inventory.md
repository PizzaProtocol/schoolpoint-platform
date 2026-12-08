# Задача 1.1 — Инвентаризация Rational

Дата аудита: 2025-02-14  
Режим: только чтение. Код проекта не изменялся.

## 1. Сводка

- В Backend найдена основная реализация `Rational` на `java.math.BigInteger`: `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Rational.java`.
- В Frontend есть отдельное ядро точной арифметики на JavaScript `bigint`: `frontend/src/features/lesson-editor/model/math-engine/rational.ts`.
- Backend `Evaluator`, `StepNormalizer` и Backend expression validation используют Java `Rational`; Frontend `math-engine/evaluator.ts` и `steps.ts` используют TS-модуль `rational.ts`.
- Найдена Backend shadow-реализация: приватный `TransitionMatcher.Rational`, также на `BigInteger`, для структурного распознавания переходов.
- Найдена legacy-форма `Rational` на `number` во Frontend `model/math/evaluator.ts`; вычисления она делегирует bigint-ядру и преобразует результат в safe `number` на границе.
- Таким образом, в рантайме участвуют Backend и Frontend; единого общего runtime-объекта между ними нет.

## 2. Таблица реализаций

| Путь | Класс/модуль | Стек | Представление | Нормализация знака | НОД | Сокращение | Нулевой знаменатель | Нулевой числитель | Публичные методы |
|---|---|---|---|---|---|---|---|---|---|
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Rational.java` | `ru...math.Rational` (`public final`) | Java, Spring Backend domain/application math; `BigInteger`, `ResourceGuard` | `BigInteger numerator`, `BigInteger denominator`; immutable pair | `of(n,d)` переносит знак в числитель; знаменатель положителен; ноль становится `0/1`. `negate/reciprocal` также сохраняют инвариант | `n.abs().gcd(d)` — встроенный `BigInteger.gcd` в `of`; `exactIntRoot` использует отдельную арифметику корней | Да, автоматически при `of`; арифметические операции завершаются через `of`. Отдельного публичного `reduce/simplify/cancel` не найдено | `of` выбрасывает `ArithmeticException`; деление/`reciprocal` нулевого значения выбрасывают `RationalLimitException` с `DIVISION_BY_ZERO` | `of(0,d)` возвращает `0/1`; `isZero`; степени `0^k` обрабатываются отдельно | `of(BigInteger,BigInteger)`, `of(BigInteger)`, `of(long)`, `parse`; `add`, `subtract`, `multiply`, `divide` (с/без guard), `negate`, `abs`, `reciprocal`, `pow`, `requireResultWithinLimit`, `valueEquals`, `compareTo`, `isZero`, `isInteger`, `toBigInteger`, getters, `toString`, `equals`, `hashCode`; `exactIntRoot`, `boundedMultiplyCheck` |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/verification/TransitionMatcher.java` | приватный `TransitionMatcher.Rational` (nested class) | Java Backend verification/Step transition matching; `BigInteger` | Сырые `BigInteger numerator/denominator`, immutable pair внутри класса | Конструктор сохраняет переданный знак; до `reduce()` знаменатель может быть отрицательным. `reduce()` переносит знак в числитель и делает знаменатель положительным | `rawGcd()` — `numerator.gcd(denominator)`; `reduce()` — `n.gcd(d)` | Да, только явно через приватный `reduce()`, возвращает новый nested `Rational`; автоматического сокращения в конструкторе нет | Конструктор выбрасывает `ArithmeticException("Division by zero")`; `divide` отдельно проверяет нулевой делитель | `isZero`; `reduce()` приводит `0/d` к `0/1` через gcd | `of(backend Rational)`, accessors `numerator/denominator`, `isZero`, `multiply`, `divide`, `negate`, `rawGcd`, `reduce`, `valueEquals`; это private implementation, не внешний API |
| `frontend/src/features/lesson-editor/model/math-engine/rational.ts` | функциональный модуль exact Rational | TypeScript/Vitest frontend math-engine; JavaScript `bigint` | `Rational` из `types.ts`: `{ n: bigint, d: bigint }` | `makeRational` переносит знак в `n`, делает `d > 0`; операции, создающие пары напрямую (`add`, `subtract`, `multiply`, `pow`), предполагают валидные положительные знаменатели; `0/d` сам по себе не нормализуется до `0/1` при `makeRational` | Собственный цикл Евклида `gcd(bigint,bigint)`; используется также `lcm` и процентами | Нет автоматически в `makeRational` и базовых операциях; явный `reduce(r)` возвращает новый `{n,d}` в несократимом виде, включая `0/1`. `toMixedNumber` вызывает `reduce` | `makeRational` выбрасывает `RangeError`; `divide` возвращает `null`, если `b.n === 0n` | `reduce(0/d)` даёт `0/1`; `divide` проверяет нулевой числитель делителя; `pow` имеет отдельные правила `0^0`, `0^positive`, `0^negative` | `gcd`, `lcm`, `makeRational`, `add`, `subtract`, `multiply`, `divide`, `equals`, `valueEquals`, `compare`, `reduce`, `isInteger`, `toMixedNumber`, `toSafeNumbers`, `pow`, `percentOf`, `exactIntRoot`, `nthRoot`; `RationalPowError` |
| `frontend/src/features/lesson-editor/model/math-engine/types.ts` + `frontend/src/features/lesson-editor/model/math/evaluator.ts` | `interface Rational` в core и legacy facade | TypeScript frontend; core `bigint`, legacy boundary `number` | В `math-engine/types.ts`: `{n: bigint,d: bigint}`. В legacy `model/math/evaluator.ts`: `{n:number,d:number}` | Core invariant: `d > 0`, знак в `n`. Legacy facade получает только safe-number conversion из core; самостоятельной арифметики над `number` для rational path нет | В core `gcd` из `rational.ts`; legacy module напрямую НОД не вычисляет | Core сокращение только через `reduce`; legacy facade не сокращает результат и форматирует его как получен | Core: `makeRational`/`divide` согласно строке выше; legacy facade возвращает `division-by-zero` из результата core | Core поддерживает `0/d` и `reduce`; legacy только преобразует успешный core result | legacy `evaluate`, `formatRational`, `formatResult`; arithmetic owner — imported `evaluateNode`, `toSafeNumbers` |

Отдельных классов `Fraction` или `BigFraction` в исходных `backend/src` и `frontend/src` не найдено. `TransitionMatcher.Rational` — не отдельный top-level класс, но является дублирующей rational-логикой.

## 3. Владелец логики

### Backend

- Основной владелец точного значения и арифметики: `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Rational.java`.
- `backend/.../math/Evaluator.java` возвращает `Rational`, создаёт его через `Rational.of`, вызывает `add/subtract/multiply/divide/pow`, а для корней — `Rational.exactIntRoot`.
- `backend/.../verification/StepNormalizer.java` вызывает `Evaluator.evaluate(ast, guard)` при нормализации `correctAnswer`.
- `backend/.../verification/TransitionMatcher.java` использует основной `Rational` для извлечения значений, затем создаёт свою private nested `TransitionMatcher.Rational` для структурного matching/reduce. Это отдельная локальная копия представления и части арифметики.

### Frontend

- Core runtime-владелец: `frontend/src/features/lesson-editor/model/math-engine/rational.ts` вместе с `math-engine/evaluator.ts`.
- `frontend/.../math-engine/engine.ts` вызывает `evaluateNode`, затем `buildCalculationSteps` из `steps.ts`.
- `frontend/.../math-engine/steps.ts` импортирует `reduce`, `equals`, `lcm` и применяет явные правила `REDUCE_FRACTION`/`CONVERT_TO_INTEGER`; сам evaluator сокращение не применяет.
- `frontend/src/features/lesson-editor/model/math/evaluator.ts` — legacy facade: преобразует legacy AST в core AST, вызывает core evaluator и конвертирует bigint-пару в safe `number`.

### Фактический runtime-владелец

- Для Backend expression evaluation и Backend Step Normalizer — Java `math.Rational`.
- Для Frontend lesson-editor math engine и Frontend Step Engine — TypeScript `math-engine/rational.ts` плюс `steps.ts`.
- В репозитории присутствуют обе реализации и обе подключены к своим runtime-контурам. Frontend не является только display-клиентом Backend evaluator в найденных путях.

## 4. Расхождения между реализациями

- Backend `Rational.of` всегда канонизирует и сокращает; Frontend core evaluator намеренно сохраняет несократимую промежуточную пару, а сокращение выполняется отдельным `reduce` в step flow.
- Backend `Rational` использует `BigInteger.gcd`; Frontend core — собственный bigint-цикл Евклида.
- Backend zero denominator — исключение `ArithmeticException`; Frontend `makeRational` — `RangeError`, а `divide` — `null`.
- Backend zero numerator при конструировании всегда `0/1`; Frontend `makeRational(0n, 5n)` может сохранить `0/5`, пока не вызван `reduce`.
- Backend `TransitionMatcher.Rational` допускает отрицательный знаменатель до явного `reduce`; основной Backend `Rational` такого состояния наружу не отдаёт.
- Frontend legacy `Rational` имеет `number`-поля и safe-number boundary, тогда как core и Backend используют произвольную точность (`bigint`/`BigInteger`).
- В Backend основной `Rational.equals` сравнивает нормализованные пары структурно; mathematical comparison предоставлен `valueEquals`. В Frontend явно разделены `equals` (структурное) и `valueEquals`.
- В Backend divide/reciprocal zero используют `RationalLimitException`, несмотря на то, что базовый constructor zero denominator использует `ArithmeticException`.

## 5. Покрытие тестами

| Сценарий | Есть тест | Путь к тесту |
|---|---|---|
| Положительные значения и базовые операции | Да | `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/RationalTest.java`; `frontend/src/features/lesson-editor/model/math-engine/rational.test.ts` |
| Отрицательные значения и знак в числителе | Да | `RationalTest.java` (`create_*normalizeSign`, `parse_negative*`, arithmetic); `frontend/.../rational.test.ts` (`negative values`) |
| Нулевой числитель | Да | `RationalTest.java` (`create_withZeroNumerator_normalizesToZero`, `invariant_zeroNormalized`); `RationalVariantBTest.java`; `frontend/.../rational.test.ts` (`zero`); `engine.test.ts` (`0/5`) |
| Нулевой знаменатель | Да | `RationalTest.java` (`create_withZeroDenominator_throwsException`, parse invalid); `frontend/.../rational.test.ts` (`zero denominator throws`) |
| Несократимые дроби | Да | `RationalTest.java` (`parse_fraction`, arithmetic/comparison); `frontend/.../rational.test.ts`, `engine.test.ts` |
| Сократимые дроби | Да | `RationalTest.java` (`create_reducesFraction`, `toString`); `RationalVariantBTest.java`; `frontend/.../rational.test.ts` (`reduce`), `steps.test.ts` |
| Явное сокращение как отдельный шаг | Да, Frontend; Backend matching — да | `frontend/src/features/lesson-editor/model/math-engine/steps.test.ts`; `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/verification/TransitionMatcherTest.java` |
| `6/18` | Нет отдельного буквального теста | Поиск по `backend/src/test` и `frontend/src` не нашёл literal `6/18`; есть эквивалентные сократимые кейсы `15/10`, `6/8`, `6/12` |
| `−2/5` / `-2/5` | Нет отдельного буквального теста | Поиск буквального `-2/5`/`−2/5` не дал отдельного matrix case; есть другие отрицательные дроби (`-3/4`, `-1/2`, `-15/10`) |
| `5/4` | Нет отдельного буквального теста | Поиск по тестам не нашёл literal `5/4`; есть improper fraction `21/2`, `10/2 + 11/2` и `toMixedNumber` |
| `0/n` | Да | `RationalTest.java` (`0/5`, `0/999`), `RationalVariantBTest.java`, `RationalRootTest.java` (`0/7`), Frontend `rational.test.ts` (`0/5`) и `engine.test.ts` |

Дополнительно: Backend `RationalTest.create_withZeroDenominator_throwsException` ожидает `IllegalArgumentException`, тогда как текущая реализация `Rational.of` выбрасывает `ArithmeticException`; это зафиксировано как фактическое расхождение тестового ожидания и кода. Аналогичная информация присутствует в сохранённых regression logs; тестовый код не изменялся.

## 6. Влияние на `correctAnswer`

- Backend `correctAnswer` остаётся строкой: `ExpressionValidationRequest.correctAnswer`, `ExpressionValidatorImpl` получает `request.correctAnswer().trim()`, а `StepNormalizer.normalizeCorrectAnswer` вычисляет отдельное внутреннее значение через Backend `Evaluator`.
- `ExpressionQuestionAnswerService` извлекает строковый `correctAnswer`, передаёт его в `ExpressionValidationRequest` и сохраняет строку в snapshot (`"correctAnswer", correctAnswer`).
- Найденные вызовы Rational не меняют строковый payload `correctAnswer`; они используются для парсинга/вычисления/сопоставления значения.
- Frontend `math-engine/engine.ts` документирует display/result string как формат payload `correctAnswer`, но в просмотренных путях Rational не мутирует исходное поле ответа. `MathResultPanel.tsx` сравнивает `calculatedResult` и `correctAnswer` как строки.
- Подтверждение по найденным местам: контракт `correctAnswer` как строки не заменён на `BigInteger`, `bigint` или объект Rational. При этом отдельного end-to-end теста именно на сохранение исходной формы дроби `correctAnswer` при прохождении через Rational не найдено.

## 7. Открытые вопросы / требует решения

- Требует решения: какой из двух runtime-контуров считать нормативным владельцем для следующего этапа — Backend `BigInteger` или Frontend `bigint` — при сохранении текущего факта, что оба реально используются.
- Требует решения: допустимо ли расхождение между канонической арифметикой Backend и намеренно несокращаемой арифметикой Frontend до шага `reduce`.
- Требует решения: должна ли private `TransitionMatcher.Rational` оставаться самостоятельной shadow-реализацией или её поведение должно быть отдельно признано частью текущего контракта verification.
- Требует решения: какое исключение является контрактным для zero denominator (`ArithmeticException`, `RationalLimitException`, `RangeError` или `null` на API-границе); текущие реализации используют разные формы.
- Требует решения: нужна ли отдельная фиксация matrix cases `6/18`, `-2/5`, `5/4` и `0/n` на уровне обязательного тестового набора; `0/n` уже покрыт, три literal cases отдельно не найдены.
- Требует решения: требуется ли отдельный контрактный тест, подтверждающий сохранение исходной строковой формы `correctAnswer` при вычислении через Rational; текущий аудит подтверждает это по коду, но не отдельным dedicated test.
