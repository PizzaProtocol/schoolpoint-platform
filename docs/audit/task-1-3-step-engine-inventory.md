# Задача 1.3 — Инвентаризация Step Engine и формата шагов

## 1. Сводка

- Генерация учебной последовательности шагов находится во Frontend: `frontend/src/features/lesson-editor/model/math-engine/steps.ts`, вызывается через `engine.ts`.
- Frontend Step Engine — владелец генерации структурированных шагов; UI-хук `useMathStepEvaluation` только выбирает отображаемый шаг по повторным `=`.
- Backend `StepNormalizer` не генерирует учебные шаги: он создаёт нормализованный носитель одного входного выражения (`ParsedStep`) с AST и точным значением.
- Backend `TransitionMatcher` не строит последовательность и не генерирует DTO шагов; он проверяет переход между двумя уже переданными `ParsedStep` и классифицирует правило.
- Дублирования генерации одного и того же Step Engine между Backend и Frontend не найдено. Есть отдельная Backend-проверка переходов и отдельный Frontend-генератор объяснительной последовательности.
- JSON-контракт структурированного Frontend `CalculationStep` с Backend не найден; Backend-пошаговая форма `List<String> steps` существует как входной контракт, но отклоняется валидацией и не обрабатывается.

## 2. Таблица реализаций

| Путь | Класс/функция | Стек | Что считается шагом | Поля шага | Кто генерирует | Правила | before/after | Цепочка равенств | Промежуточное сокращение | Несократимая дробь | Отрицательные дроби |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `frontend/src/features/lesson-editor/model/math-engine/steps.ts` | `buildCalculationSteps(ast)`; внутренний `StepBuilder.push()` и `StepBuilder.tail()` | TypeScript, Frontend math-engine | Один объект `CalculationStep`: одно педагогическое преобразование AST, с результатом отображения и объяснением | Обязательные: `id`, `rule`, `before`, `after`, `latex`, `explanation`. `explanation.title` обязателен по фактическому созданию; `description` опционален в типе. Поля `gcd`, `divisor`, `ruleId`, `stepType`, `isIntermediate` не найдены | `StepBuilder` внутри `steps.ts`; вычислитель только предоставляет точные значения через `evaluateNode`, сам последовательность не строит | `ADD`, `SUBTRACT`, `MULTIPLY`, `DIVIDE`, `POWER`, `ROOT`, `PERCENT`, `MODULO`, `ABS`; дробные/учебные: `ADD_FRACTIONS`, `SUBTRACT_FRACTIONS`, `MULTIPLY_FRACTIONS`, `DIVIDE_FRACTIONS`, `COMMON_DENOMINATOR`, `ADD_NUMERATORS`, `SUBTRACT_NUMERATORS`, `REDUCE_FRACTION`, `CONVERT_TO_INTEGER`, `CONVERT_TO_MIXED_NUMBER`, `WRITE_AS_FRACTION`, `NORMALIZE_FRACTION` | AST `MathNode` до и после; `latex` — строка LaTeX для отображения `after`. Значение шага вычисляется как AST/Rational, отдельного поля Rational в `CalculationStep` нет | Не равенства в AST; последовательность хранится как массив `CalculationStep`. Последующий `before` обычно является тем же объектом AST, что предыдущий `after`; это прямо проверяется тестом. | Evaluator сохраняет несокращённую промежуточную пару; `tail()` добавляет отдельный `REDUCE_FRACTION`, если `reduce(value)` изменил значение. Для целого результата добавляется `CONVERT_TO_INTEGER`; для неправильной дроби дополнительно возможен `CONVERT_TO_MIXED_NUMBER` | Отдельный шаг не создаётся, если `reduce(value)` равен исходному значению и знаменатель не равен 1. Явного теста с формулировкой «нет шага для несократимой дроби» не найдено; косвенно это следует из теста `1/2 + 1/3`, где после `ADD_FRACTIONS` нет `REDUCE_FRACTION` | Знак хранится в `MathNode.number.value` и/или в вычисленном `Rational.n`; `rationalToLatex` выводит отрицательную дробь. Отдельного `sign` поля нет. Отдельный matrix-тест отрицательной дроби на уровне шагов не найден |
| `frontend/src/features/lesson-editor/model/math-engine/engine.ts` | `evaluateExpression(input)`, `evaluateLegacyAst(node, input)`, внутренние `succeed()`/`fail()` | TypeScript, Frontend math-engine | Возвращает `MathEvaluationResult`; шаги — `steps?: CalculationStep[]`, сформированные для всего AST | `MathEvaluationResult`: обязательны по типу `ok`, `input`; `normalizedExpression`, `ast`, `result`, `steps`, `error` опциональны. `steps` присутствует в успешном результате, но опционален в интерфейсе из-за общего success/failure-типа | `succeed()` вызывает `buildCalculationSteps`; Parser и Evaluator генерируют AST/значение, но не учебные шаги | Те же правила, что в `steps.ts`; `engine.ts` правил не добавляет | `ast` — `MathNode`; `result` — `Rational {n,d}`; `steps[].before/after` — AST; LaTeX находится внутри каждого шага в `steps[].latex` | Не парсит `=` как часть `math-engine` выражения. Вызывается для выражения, выделенного внешним слоем; ограничения и lifecycle `=` находятся вне этого файла | Делегирует `tail()` из `steps.ts` | Делегирует решение `steps.ts`; отдельной логики нет | Делегирует представление знака AST/форматтеру; отдельное поле для отрицательной дроби отсутствует |
| `frontend/src/features/lesson-editor/blocks/math/useMathStepEvaluation.ts` | `useMathStepEvaluation(live)`; `startEvaluationState`, `advanceEvaluationStep` импортированы из `model/math` | React/TypeScript UI-слой | Не генерирует шаг; состояние текущего индекса/этапа последовательности и факт привязки к выражению | `MathStepEvaluation`: `analysis`, `anchored`, `evaluationState`, `pressEquals`; это UI-состояние, не DTO шага | Не генерирует. `analysis` получает готовые шаги от math engine; hook выбирает шаг и сбрасывает состояние при изменении выражения | Не добавляет правил | Отображение использует готовый `analysis` и шаг; AST/LaTeX приходят из engine | При первом `=` запускает состояние с шага 0; повторный `=` вызывает `advanceEvaluationStep`; редактирование выражения после `=` сбрасывает состояние; удаление `=` скрывает результат | Не меняет семантику сокращения; только показывает уже сгенерированный `REDUCE_FRACTION` или итоговую конверсию | Не добавляет шагов | Не добавляет шагов |
| `frontend/src/features/lesson-editor/model/math-engine/types.ts` | `MathNode`, `CalculationStep`, `CalculationRule`, `StepExplanation`, `MathEvaluationResult` | TypeScript type definitions | Каноническое определение Frontend-формата | `CalculationStep` требует `id`, `rule`, `before`, `after`, `latex`, `explanation`; `StepExplanation.description` опционален. `CalculationRule` — union строковых кодов | Не генерирует | Полный union перечислен выше; версии в типе не указано | `before/after: MathNode` — рекурсивное AST, не строка и не JSON DTO Backend | Формат массива `steps`; порядок массива является порядком показа | Семантика задана генератором, не типом | Тип не содержит флага отсутствия/наличия сокращения | Знак — часть числового узла/значения |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/verification/StepNormalizer.java` | `StepNormalizer.normalizeStudentStep`, `normalizeCorrectAnswer`, `normalizeProblemExpression`, `normalize` | Java/Spring Backend verification | Один разобранный вход: объект `ParsedStep`, а не педагогический переход | `ParsedStep`: `sourceExpression`, `normalizedExpression`, `lexerMode`, `inputRole`, `state`, `ast`, `value`, коды ошибок (`studentErrorCode`, `referenceErrorCode`, `evaluationErrorCode`), `diagnosticInfo`. Поля `before`, `after`, `rule`, `gcd`, `divisor`, `isIntermediate` отсутствуют | Lexer + Parser + `Evaluator.evaluate(ast, guard)`; `StepNormalizer` нормализует вход и создаёт `ParsedStep`, но не строит список шагов | Правил Step Engine нет. `TransitionRule` здесь не используется | AST `AstNode` и значение Backend `Rational`; исходная/нормализованная строки также сохраняются | Не собирает цепочку равенств и не связывает несколько `ParsedStep` | Не создаёт промежуточное сокращение | Не имеет отдельного решения «создавать/не создавать учебный шаг» | Отрицательные значения входят в Backend AST/`Rational`; отдельного поля знака в `ParsedStep` нет |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/verification/TransitionMatcher.java` | `TransitionMatcher.match(ParsedStep fromStep, ParsedStep toStep)`; приватные `matchesReduceFraction`, `collectChainFraction`; `MatchResult` | Java/Spring Backend verification | Пара входных `ParsedStep` и результат классификации их перехода: `MatchResult` с `TransitionRule` и `MatchType` (`ACTIVE`, `LIMITED`, `NO_MATCH`) | `MatchResult`: правило опционально, тип обязателен. `ParsedStep` хранится ссылками на входы в `StepTransition`; `gcd`/raw numerator/raw denominator — внутренняя логика распознавания, не поля результата | Не генерирует шаги; структурно проверяет уже существующий переход | Активно: `DISTRIBUTIVE_EXPAND`, `DISTRIBUTIVE_FACTOR`, `REORDER_TERMS`; ограниченно: `REDUCE_FRACTION`. В enum `TransitionRule` также есть `ADD_SUBTRACT_SAME_EXPRESSION`, `MULTIPLY_DIVIDE_SAME_EXPRESSION`, `TRANSPOSE_TERM`, `COMBINE_LIKE_TERMS`, `MULTIPLY_DIVIDE_FRACTION`, `POWER_ROOT`, `LOG_EXP`, `TRIG_IDENTITY`, `SUBSTITUTION`, `OTHER`; в текущем числовом AST они не распознаются или зарезервированы | Сравнивает Backend `AstNode`; строковый LaTeX/Frontend AST не принимает. Для `REDUCE_FRACTION` собирает внутреннюю пару `private Rational(numerator, denominator)` | Работает на двух соседних `ParsedStep`; цепочку сам не собирает | Проверяет, что исходная raw-дробь действительно имеет общий делитель, а целевая дробь несократима; это проверка перехода, не генерация `REDUCE_FRACTION` | При `gcd == 1` исходного выражения сокращение не распознаётся; цель также должна быть несократимой. Явный тест отсутствия шага как такового не применим: matcher возвращает `NO_MATCH`, а не пустой Frontend-step | Поддерживает унарные знаки и отрицательные числовые значения в распознавании; отдельный `sign` в `MatchResult` отсутствует |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/verification/model/StepTransition.java` + `TransitionValidator.java` | `TransitionValidator.validate`; фабрики `StepTransition.valid/invalid/unsupported/...` | Java/Spring Backend verification | Результат проверки перехода между двумя `ParsedStep`: ссылки `fromStep`, `toStep`, `TransitionResult`, `appliedRule`, `diagnostic`, `equivalenceResult` | `appliedRule` опционален в ошибочных/неподдержанных результатах; `diagnostic` и `equivalenceResult` обязательны; шаги — обязательные ссылки. Это verification-модель, не Frontend DTO | Validator координирует `EquivalenceEngine` и `TransitionMatcher`; не генерирует выражения или учебные шаги | Использует `TransitionRule` и статусы registry; валидирует только допустимость/эквивалентность перехода | Backend AST/Rational через `ParsedStep`; строковые выражения остаются в `ParsedStep` | Валидирует одну пару за вызов; агрегатора цепочки не найдено | Только классифицирует переход; не создаёт сокращения | `UNSUPPORTED`/`NO_MATCH`/diagnostic, но не «шаг отсутствует» в Frontend-смысле | Следует данным `ParsedStep`/matcher |
| `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/snapshot/SnapshotAttemptRequest.java` | record `SnapshotAttemptRequest`, поле `List<String> steps` | Java/Jackson/Bean Validation Backend API | Один элемент — текстовое выражение шага; список задаёт порядок шагов | `steps` опционально по Java record (`null` означает отсутствие); элементы — `String`; AST, rule, before/after и значение отсутствуют | Клиент мог бы передать строки, но endpoint фактически не принимает пошаговую форму: `isStepSequenceAbsent()` требует `steps == null` | Правила не передаются | Строка выражения, не AST/LaTeX DTO с типизированными полями | Порядок списка — единственный носитель позиции; обработчик последовательности не найден | Не описано и не обрабатывается | Не описано и не обрабатывается | Строка может содержать знак, но отдельной семантики нет |

## 3. Владелец логики шагов

### Frontend Step Engine

- Фактический владелец генерации — `frontend/src/features/lesson-editor/model/math-engine/steps.ts`, функция `buildCalculationSteps` и внутренний `StepBuilder`.
- `frontend/src/features/lesson-editor/model/math-engine/engine.ts` — фасад/entry point: парсит вход, вычисляет AST, вызывает генератор и возвращает `MathEvaluationResult`.
- `frontend/src/features/lesson-editor/blocks/math/useMathStepEvaluation.ts` — владелец UI-жизненного цикла (`=`-gate) и выбора текущего шага, но не математической генерации.
- Отображение конкретного `latex` выполняет UI, в частности `MathResultPanel.tsx`; сам генератор поставляет данные и строку LaTeX для результата шага.

### Backend StepNormalizer

- `StepNormalizer` — только нормализация/разбор/вычисление одного выражения с сохранением `ParsedStep`.
- Нормализация применяется к student step, `correctAnswer` и problem expression; это не построение педагогической последовательности.
- Backend builder учебных шагов, аналогичный Frontend `StepBuilder`, не найдено.

### TransitionMatcher

- `TransitionMatcher` — проверка/структурное распознавание перехода между двумя уже нормализованными выражениями.
- Приватный `TransitionMatcher.Rational` является промежуточным представлением для проверки сокращения, не DTO шага.
- `TransitionMatcher` возвращает `MatchResult`, но не создаёт `fromStep`, `toStep`, новый AST или последовательность.

### Дубли генерации

- Дублирование генерации учебных шагов между Backend и Frontend не найдено.
- Есть функциональное пересечение на уровне правила сокращения: Frontend генерирует `REDUCE_FRACTION`, Backend умеет распознать такой переход. Это разные операции: генерация последовательности против проверки пары входов.
- Backend `SnapshotAttemptRequest.steps` не образует второго Step Engine: это не реализованный текстовый вход, который отклоняется до обработки.

## 4. Формат before / after / rule

### Frontend

Источник формата: `frontend/src/features/lesson-editor/model/math-engine/types.ts`.

```ts
interface CalculationStep {
  id: string;
  rule: CalculationRule;
  before: MathNode;
  after: MathNode;
  latex: string;
  explanation: StepExplanation;
}
```

- Обязательные поля: `id`, `rule`, `before`, `after`, `latex`, `explanation`.
- `StepExplanation.title` обязателен; `description` опционален.
- `MathNode` — рекурсивный discriminated union с `kind`: `number`, `fraction`, `add`, `subtract`, `multiply`, `divide`, `power`, `root`, `percent`, `modulo`, `abs`, `negate`, `parentheses`.
- Число хранится как `bigint`; дробь — как два `MathNode`, а не как объект `{n,d}` внутри шага.
- `latex` — дополнительное строковое представление для отображения; источником структурной истины остаются AST `before/after`.
- `rule` — строковый union `CalculationRule`; `ruleId` отдельно не существует.
- `isIntermediate`, `gcd`, `divisor`, операции над числителем/знаменателем отдельными полями не существуют; такие операции кодируются AST и значением `rule`.

### Backend

Backend не имеет DTO, совместимого с `CalculationStep`:

- `ParsedStep` содержит один `AstNode`, одну Backend `Rational`, исходную и нормализованную строки и диагностические поля.
- `StepTransition` содержит ссылки на два `ParsedStep`, `appliedRule`, результат проверки, диагностику и `equivalenceResult`.
- `TransitionMatcher.MatchResult` содержит только найденное правило и тип совпадения.
- `SnapshotAttemptRequest.steps` — `List<String>`, то есть последовательность текстовых выражений без `before`, `after`, `rule`, AST и значения; она отклоняется при `steps != null`.

### Совместимость Backend ↔ Frontend

- Совместимый JSON-обмен структурированными `CalculationStep` между этими контурами не найден.
- Frontend `MathNode` и Backend `AstNode` — разные типы и разные внутренние модели; прямой DTO-конвертер не найден.
- `CalculationRule` и Backend `TransitionRule` не совпадают по набору и смыслу кодов: например, Frontend имеет `COMMON_DENOMINATOR`, `ADD_NUMERATORS`, `CONVERT_TO_INTEGER`, а Backend registry ориентирован на `DISTRIBUTIVE_*`, `REORDER_TERMS`, `REDUCE_FRACTION` и каталог переходов.
- Совместимость возможна только на уровне текстовых математических выражений/семантического значения, но не на уровне формата шага.

### Версионирование

- Поле версии формата шага, `schemaVersion`, `engineVersion` или versioned DTO не найдено.
- В комментариях присутствуют обозначения областей грамматики/спецификаций (`L_v1`, `L_ext`), но это не версия JSON-формата `CalculationStep`.

## 5. Обработка `=` и цепочек равенств

- В UI-контексте наличие `=` и левую часть обрабатывают `frontend/src/features/lesson-editor/model/mathDetector.ts` и функции из `frontend/src/features/lesson-editor/model/math/mathExpression`/`model/math`; `mathDetector` явно ограничивает число `=` максимум одним и отклоняет цепочки вида `4 = 5 = 6`.
- `useMathStepEvaluation` использует выражение до первого `=` как anchor. Первый `=` запускает последовательность на шаге 0, повторный `=` advances к следующему шагу, изменение левой части сбрасывает старую последовательность.
- `math-engine/parser.ts`/`engine.ts` работают с математическим выражением, переданным им как expression; отдельный парсинг цепочки равенств в `CalculationStep` не найден.
- Backend Lexer/Parser разбирают математические операторы и AST выражения; обработчик цепочки равенств для Step Engine не найден. Backend verifier получает отдельные выражения/`ParsedStep` и сравнивает пару.
- Связывание Frontend-шагов выполняет массив `steps` и `StepBuilder.lastAfter`: следующий `before` связывается с предыдущим `after`; UI хранит индекс/состояние показа.
- Отображение последовательности выполняет UI (`useMathStepEvaluation` + `MathResultPanel`/потребители `analysis`), а не Backend.
- Ограничения: Frontend `MAX_STEPS = 64`; комментарий указывает, что реальные последовательности обычно короче. Backend Parser ограничивает длину входа 1000 символами и глубину AST 64, но ограничения длины списка verification-шагов не найдено. Для `SnapshotAttemptRequest.steps` пошаговая обработка не поддерживается вообще.

## 6. Покрытие тестами

| Сценарий/правило | Есть тест | Путь |
|---|---:|---|
| `ADD_NUMERATORS → ADD_FRACTIONS → CONVERT_TO_INTEGER` | Да | `frontend/src/features/lesson-editor/model/math-engine/steps.test.ts` |
| `COMMON_DENOMINATOR → ADD_FRACTIONS`, уже несократимый результат `5/6` | Да | `frontend/.../math-engine/steps.test.ts` |
| `SUBTRACT_NUMERATORS` / сложение-вычитание дробей | Частично/да | `frontend/.../steps.test.ts`; `fractionSolution.test.ts` покрывает вычисление common denominator для subtraction |
| `MULTIPLY_FRACTIONS → MULTIPLY → REDUCE_FRACTION` | Да | `frontend/.../steps.test.ts` |
| `DIVIDE_FRACTIONS → DIVIDE → REDUCE_FRACTION` | Да | `frontend/.../steps.test.ts`, `engine.test.ts` |
| `WRITE_AS_FRACTION` для integer × fraction и симметрии порядка | Да | `frontend/.../steps.test.ts`, `engine.test.ts` |
| `CONVERT_TO_MIXED_NUMBER` | Да | `frontend/.../steps.test.ts` |
| `NORMALIZE_FRACTION` для одиночной дроби/общего пути | Отдельное покрытие в найденном наборе не подтверждено | `frontend/.../steps.test.ts` содержит косвенное использование; отдельный assert rule для одиночной дроби не найден |
| Значения `POWER`, `ROOT`, `PERCENT`, `MODULO`, `ABS` в Step Engine | Частично | `engine.ext.test.ts` покрывает evaluation; отдельное полное покрытие последовательности шагов для каждого правила не найдено |
| Связь `steps[i].before === steps[i-1].after` | Да | `frontend/.../steps.test.ts`, тест `step befores chain into afters` |
| `MAX_STEPS`/ограничение 64 | Не найдено | Реализация в `frontend/.../steps.ts`; отдельный тест ограничения не найден |
| Frontend `=`-gate, старт с первого `=`, повторные `=` и reset | Да | `frontend/src/features/lesson-editor/blocks/math/useMathStepEvaluation.test.ts` |
| Цепочка равенств `4 = 5 = 6` запрещена | Да | Проверка в `frontend/src/features/lesson-editor/model/mathDetector.ts`; отдельный путь теста именно с этим литералом не найден в просмотренных тестах |
| Backend `StepNormalizer` parse/evaluate states | Да, по использованию в verification/validation тестах | `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/verification/TransitionMatcherTest.java`, `TransitionValidatorTest.java`, `TransitionDiagnosticTest.java`, а также validation expression tests |
| Backend `DISTRIBUTIVE_EXPAND` | Да | `backend/src/test/.../verification/TransitionMatcherTest.java` |
| Backend `DISTRIBUTIVE_FACTOR` | Да | `backend/src/test/.../verification/TransitionMatcherTest.java` |
| Backend `REORDER_TERMS` | Да | `backend/src/test/.../verification/TransitionMatcherTest.java` |
| Backend `REDUCE_FRACTION`: общий делитель, цель несократима, mixed multiply/divide, знаки | Да | `backend/src/test/.../verification/TransitionMatcherTest.java`, cases `reduceFractionValidCases`, `reduceFractionInvalidCases`, `reduceFractionNumericGcdCases`, `reduceFractionMixedMulDivCases` |
| Backend no AST/technical failure/identical AST → no match | Да | `backend/src/test/.../verification/TransitionMatcherTest.java` |
| Backend неподдержанные/зарезервированные правила | Да | `backend/src/test/.../verification/TransitionMatcherTest.java` |
| Matrix `10/2 + 10/2` на уровне шагов | Да | `frontend/.../steps.test.ts`, `engine.test.ts` |
| Matrix `1/2 + 1/3` с отсутствием сокращения результата | Да косвенно | `frontend/.../steps.test.ts`: ожидается `COMMON_DENOMINATOR → ADD_FRACTIONS`, без `REDUCE_FRACTION` |
| Matrix `2/3 × 3/4` с промежуточным `6/12` и итоговым `1/2` | Да | `frontend/.../steps.test.ts` |
| Matrix `1/2 ÷ 3/4` | Да | `frontend/.../steps.test.ts`, `engine.test.ts` |
| Matrix `0/n` | Результат покрыт; шаговой negative assertion не найден | `frontend/.../engine.test.ts` (`0/5`), отдельного теста отсутствия шага нет |
| Matrix `6/18` | Не найден отдельный step test | Прямой отдельный case `6/18` в найденных Step Engine тестах не найден |
| Matrix `-2/5` | Не найден отдельный step test | Прямой отдельный case `-2/5` в найденных Step Engine тестах не найден |
| Matrix `5/4` / mixed-number tail | Частично | `frontend/.../steps.test.ts` покрывает `4 × 3/8 → 3/2 → 1 1/2`, но отдельный вход `5/4` не найден |
| «Нет шага для несократимой дроби» | Нет явного теста | Поиск по Frontend Step Engine и Backend verification tests: отдельный negative assertion не найден; есть только ожидаемый список без `REDUCE_FRACTION` для `1/2 + 1/3` |
| «Нет склеивания шагов» | Нет явного теста с таким названием/инвариантом | Есть тест последовательной ссылочности `before/after`; отдельной проверки, что два логически разных шага не объединяются в один, не найдено |
| Backend JSON-контракт структурированного шага | Нет | DTO `CalculationStep` Backend не найден; `SnapshotAttemptRequest.steps` тестируется только как отклоняемый `List<String>` |

### Отдельно о тестах «нет шага» и «нет склеивания»

- **Нет шага для несократимой дроби:** явный тест отсутствует. Реализация содержит ветку `if (!equals(reduced, value))`, поэтому поведение видно из кода, а тестом косвенно подтверждено на результате `5/6` после сложения.
- **Нет склеивания шагов:** явный тест отсутствует. Есть положительная проверка связности (`steps[1].before` является `steps[0].after` и т.д.), но нет отдельного теста, который проверяет сохранение двух соседних педагогически разных переходов как двух объектов.

## 7. Открытые вопросы / требует решения

- Требуется определить, является ли Frontend `CalculationStep` внутренним UI/engine-форматом или планируется внешний контракт: текущий Backend DTO этого формата не имеет.
- Требуется определить, должна ли Backend-полевая форма `SnapshotAttemptRequest.steps: List<String>` считаться частью будущего Step Engine или оставаться отдельным неактивным API-контрактом; сейчас она отклоняется.
- Требуется определить, нужна ли формальная версия формата шага: в текущих типах и DTO поле версии не найдено.
- Требуется определить, должны ли Frontend `CalculationRule` и Backend `TransitionRule` иметь общий идентификатор/словарь; сейчас их наборы различаются.
- Требуется определить обязательный matrix-набор именно для шагов, включая отдельные случаи `6/18`, `-2/5`, `5/4` и `0/n`.
- Требуется определить, считается ли отсутствие отдельного `REDUCE_FRACTION` для несократимого результата самостоятельным тестируемым контрактом; отдельный тест не найден.
- Требуется определить, является ли связность `before/after` достаточным критерием отсутствия склеивания или нужен отдельный контракт на количество/границы шагов; отдельный тест не найден.
- Требуется определить ожидаемую семантику цепочек равенств: текущий UI ограничивает ввод одним `=`, а Backend aggregator цепочки не найден.
- Требуется определить, должен ли Backend verification принимать Frontend AST/шаги или продолжать проверять текстовые выражения попарно; текущий JSON-обмен не найден.
