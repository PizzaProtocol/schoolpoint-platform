# Задача 1.5 — Карта Frontend-интеграции

Дата аудита: 2025-02-14  
Режим: только чтение. Код проекта не изменялся.

## 1. Сводка

**Слои Frontend** (4 уровня):
1. **Core math-engine** — `model/math-engine/*`: parser, evaluator, rational, steps, engine, types, format, latexAdapter. Чистый TypeScript, без React/UI.
2. **Legacy facade** — `model/math/*`: evaluator.ts (фасад), mathAst.ts, latexParser.ts, mathEngine.ts, rationalLatex.ts, stepEvaluator.ts, equalsGate.ts, mathAnswerView.ts. Проводит конвертацию legacy AST → core AST, bigint → safe number.
3. **UI-слой** — `blocks/math/*`: MathBlock.tsx, MathResultPanel.tsx, MathConstructorToolbar.tsx, useMathStepEvaluation.ts, renderLatex.ts, mathCommands.ts (палитра команд).
4. **Детектор ввода** — `model/mathDetector.ts`: структурный анализ текста на математическое выражение, определение границ и `=`.

**Подтверждение «UI не считает»**: **ПОДТВЕРЖДЕНО**. Математическая логика (НОД, сокращение, арифметика, генерация шагов) находится только в core math-engine. UI-компоненты (MathResultPanel, useMathStepEvaluation) только отображают готовые CalculationStep; редактор вставляет LaTeX из SUPPORTED_MATH_COMMANDS без вычислений. Нарушений архитектурного принципа не найдено.

**Точки интеграции с Backend**: Backend НЕ отдаёт структурированные шаги. Frontend использует correctAnswer из Backend только как строку для сравнения в MathResultPanel. JSON-контракта CalculationStep между Frontend ↔ Backend нет. REST-клиенты вызывают только ExpressionValidator (validate studentAnswer) и Snapshot flow.

---

## 2. Карта слоёв

| Слой | Назначение | Ключевые модули | Зависимости |
|---|---|---|---|
| **Core math-engine** | Точная арифметика, парсинг, генерация учебных шагов. Framework-agnostic. | `parser.ts`, `evaluator.ts`, `rational.ts`, `steps.ts`, `engine.ts`, `types.ts`, `format.ts`, `latexAdapter.ts`, `fractionSolution.ts`, `index.ts` | Внутренние: rational → evaluator → steps/engine; latexAdapter импортирует legacy mathAst; parser используется engine; format используется steps/engine. Никаких React/UI зависимостей. |
| **Legacy facade (model/math)** | Совместимость со старым кодом: number-based Rational, legacy MathNode, LaTeX parsing. | `evaluator.ts`, `mathAst.ts`, `latexParser.ts`, `mathEngine.ts`, `rationalLatex.ts`, `stepEvaluator.ts`, `equalsGate.ts`, `mathAnswerView.ts`, `evaluationGate.ts`, `index.ts` | Core math-engine (evaluateNode, legacyToCore, buildCalculationSteps, toSafeNumbers, rationalToLatex); legacy не вызывает core parser/evaluator напрямую, а через адаптеры. |
| **UI-слой (blocks/math)** | Рендеринг формул, панель результата, палитра команд, жизненный цикл `=`. | `MathBlock.tsx`, `MathResultPanel.tsx`, `MathConstructorToolbar.tsx`, `useMathStepEvaluation.ts`, `renderLatex.ts`, `mathCommands.ts`, `SystemEquationsBuilder.tsx`, `MathAutocomplete.tsx`, `MathEqualsGate.tsx`, `MathCommandHelp.tsx` | React, MUI, KaTeX; legacy facade (analyzeLatex, advanceEvaluationStep, expressionBeforeEquals); core math-engine (evaluateExpression для QuestionComposer); mathDetector. |
| **Детектор (mathDetector.ts)** | Советует UI, является ли выделенный фрагмент математикой; определяет границы и `=`. | `mathDetector.ts` | Чистый TypeScript, без зависимостей от движка/рендерера. |

---

## 3. Карта модулей

| Путь | Роль | Входящие зависимости | Исходящие зависимости | Тип | Есть ли своя математика |
|---|---|---|---|---|---|
| `frontend/src/features/lesson-editor/model/math-engine/rational.ts` | rational / exact arithmetic | `types.ts` (Rational) | `evaluator.ts`, `steps.ts`, `engine.ts`, `format.ts`, `latexAdapter.ts`, тесты | core | **ДА** — полная точная арифметика на bigint: gcd, lcm, makeRational, add, subtract, multiply, divide, pow, nthRoot, percentOf, reduce, equals, valueEquals, compare, toMixedNumber, exactIntRoot. Это core-владелец математики. |
| `frontend/src/features/lesson-editor/model/math-engine/evaluator.ts` | evaluator | `rational.ts`, `parser.ts` (stripParentheses), `types.ts` | `engine.ts`, `steps.ts`, `latexAdapter.ts`, тесты | core | **ДА** — рекурсивный обход AST, вызов rational-операций, S1 regroup для цепочек деления. Не вызывает reduce. |
| `frontend/src/features/lesson-editor/model/math-engine/steps.ts` | steps / pedagogy | `evaluator.ts`, `format.ts`, `parser.ts`, `rational.ts` (equals, lcm, reduce), `types.ts` | `engine.ts`, `stepEvaluator.ts` (legacy), тесты | core | **ДА** — педагогическая логика: COMMON_DENOMINATOR, ADD_NUMERATORS, REDUCE_FRACTION, CONVERT_TO_INTEGER/MIXED_NUMBER. Явно вызывает `reduce` из rational.ts для хвоста шагов. Не дублирует арифметику. |
| `frontend/src/features/lesson-editor/model/math-engine/engine.ts` | engine / entry point | `parser.ts`, `evaluator.ts`, `steps.ts`, `format.ts`, `latexAdapter.ts`, `types.ts` | `useMathStepEvaluation.ts` (через legacy facade), QuestionComposer, тесты | core | **НЕТ** — только оркестрация: parse → evaluateNode → buildCalculationSteps. Математики нет. |
| `frontend/src/features/lesson-editor/model/math-engine/parser.ts` | parser | `types.ts` (MathError, MathNode) | `engine.ts`, `latexAdapter.ts`, тесты | core | **НЕТ** — только парсинг в AST. Арифметики нет. |
| `frontend/src/features/lesson-editor/model/math-engine/format.ts` | display / utility | `types.ts` (MathNode, Rational) | `steps.ts`, `engine.ts`, `rationalLatex.ts` (legacy), тесты | core | **НЕТ** — форматирование AST/LaTeX (formatNodeLatex, rationalToLatex, mixedNumberToLatex, formatCanonical). Арифметики нет. |
| `frontend/src/features/lesson-editor/model/math-engine/latexAdapter.ts` | parser / adapter | `parser.ts`, `types.ts` (LegacyMathNode), `mathAst.ts` (legacy) | `engine.ts` (evaluateLegacyAst) | core | **НЕТ** — конвертация legacy LaTeX AST → core MathNode. Арифметики нет. |
| `frontend/src/features/lesson-editor/model/math-engine/types.ts` | types / contracts | — | Все core-модули, legacy facade, UI | core | **НЕТ** — только определения типов. |
| `frontend/src/features/lesson-editor/model/math-engine/fractionSolution.ts` | utility / pedagogy | `rational.ts`, `types.ts` | `mathAnswerView.ts` (legacy) | core | **НЕТ** — описание микро-шагов для объяснений (describeFractionAddSub). Арифметики нет. |
| `frontend/src/features/lesson-editor/model/math/evaluator.ts` | legacy facade / evaluator | `math-engine/evaluator.ts` (evaluateNode, legacyToCore), `math-engine/rational.ts` (toSafeNumbers) | `mathEngine.ts`, `stepEvaluator.ts`, тесты | legacy | **НЕТ** — только конвертация bigint→number, делегирует core evaluateNode. |
| `frontend/src/features/lesson-editor/model/math/mathAst.ts` | legacy AST | — | `latexParser.ts`, `mathEngine.ts`, `latexAdapter.ts`, `mathDetector.ts` (опционально) | legacy | **НЕТ** — только типы legacy AST. |
| `frontend/src/features/lesson-editor/model/math/latexParser.ts` | legacy parser | `mathAst.ts` | `mathEngine.ts` (analyzeLatex) | legacy | **НЕТ** — парсинг LaTeX в legacy AST. Арифметики нет. |
| `frontend/src/features/lesson-editor/model/math/mathEngine.ts` | legacy facade / display | `latexParser.ts`, `evaluator.ts` (legacy), `equalsGate.ts`, `stepEvaluator.ts`, `rationalLatex.ts` | `useMathStepEvaluation.ts`, `MathBlock.tsx`, `MathResultPanel.tsx`, `mathAnswerView.ts` | legacy | **НЕТ** — фасад: analyzeLatex → parseLatex → legacy evaluate → stepEvaluator.createEvaluationState. Математики нет. |
| `frontend/src/features/lesson-editor/model/math/rationalLatex.ts` | display / utility | `evaluator.ts` (legacy Rational), `math-engine/types.ts` (EngineRational) | `mathAnswerView.ts`, `MathResultPanel.tsx`, `mathCommands.ts` | legacy | **НЕТ** — rationalToLatex, canonicalAnswerToLatex. Арифметики нет. |
| `frontend/src/features/lesson-editor/model/math/stepEvaluator.ts` | legacy steps / UI-state | `math-engine` (buildCalculationSteps, evaluateNode, legacyToCore, toSafeNumbers, describeFractionAddSub, CalculationRule, CalculationStep) | `mathEngine.ts`, `useMathStepEvaluation.ts` | legacy | **НЕТ** — маппинг core CalculationStep → legacy StepRepresentation (фазы, safe numbers). Арифметики нет. |
| `frontend/src/features/lesson-editor/model/math/equalsGate.ts` | detector / utility | — | `mathEngine.ts`, `useMathStepEvaluation.ts`, `evaluationGate.ts` | legacy | **НЕТ** — hasExplicitEquals, expressionBeforeEquals. |
| `frontend/src/features/lesson-editor/model/math/evaluationGate.ts` | detector / utility | `mathEngine.ts` (createInitialEvaluationState) | `mathEngine.ts` (re-export), `useMathStepEvaluation.ts` | legacy | **НЕТ** — classifyLive, startEvaluationState, advanceEvaluationStep. |
| `frontend/src/features/lesson-editor/model/math/mathAnswerView.ts` | display / utility | `evaluator.ts` (formatRational), `mathEngine.ts` (StepRepresentation, FractionAddSubDetail), `rationalLatex.ts`, `stepEvaluator.ts` | `MathResultPanel.tsx`, `MathBlock.tsx` (через mathEngine), QuestionComposer | legacy | **НЕТ** — селекторы для UI: getMathSteps, getMathFinalLatex, getMathFinalPayload, buildStepsExplanationText, annotatedFractionLatex. Арифметики нет. |
| `frontend/src/features/lesson-editor/blocks/math/MathResultPanel.tsx` | UI / display | `mathEngine.ts` (MathAnalysis), `rationalLatex.ts`, `renderLatex.ts` | `MathBlock.tsx`, QuestionComposer | UI | **НЕТ** — только рендеринг KaTeX из готового analysis.currentStep.latex или rationalToLatex. Не вычисляет. |
| `frontend/src/features/lesson-editor/blocks/math/useMathStepEvaluation.ts` | UI / state | `mathEngine.ts` (analyzeLatex, advanceEvaluationStep, expressionBeforeEquals, hasExplicitEquals, startEvaluationState, classifyLive, EvaluationState, MathAnalysis) | `MathBlock.tsx`, QuestionComposer | UI | **НЕТ** — управляет UI-состоянием (= гейт, текущий шаг). Математику не вычисляет. |
| `frontend/src/features/lesson-editor/blocks/math/mathCommands.ts` | UI / palette / input | — | `MathConstructorToolbar.tsx`, `MathAutocomplete.tsx`, `MathBlock.tsx` | UI | **НЕТ** — реестр LaTeX-команд (SUPPORTED_MATH_COMMANDS), вставка в курсор, autocomplete. Только строки. |
| `frontend/src/features/lesson-editor/blocks/math/renderLatex.ts` | UI / display | KaTeX | `MathResultPanel.tsx`, `mathCommands.ts` (тесты) | UI | **НЕТ** — обёртка над KaTeX renderToString. |
| `frontend/src/features/lesson-editor/model/mathDetector.ts` | detector / input | — | `MathBlock.tsx` (совет конвертации) | utility | **НЕТ** — токенизация, структурный анализ, false-positive guards. Арифметики нет. |

---

## 4. Подтверждение «UI не считает в обход core evaluator»

**Вывод: ПОДТВЕРЖДЕНО.** Никакого модуля UI-слоя или legacy facade не содержит собственной математической логики (НОД, сокращение, арифметика, генерация шагов).

**Проверенные места:**

| Модуль | Роль | Проверка |
|---|---|---|
| `MathResultPanel.tsx` | UI / display | Только читает `analysis.currentStep.latex` и `analysis.rational` → `rationalToLatex`. Не вызывает evaluateNode, reduce, gcd. |
| `useMathStepEvaluation.ts` | UI / state | Только управляет `evaluationState.currentStep`, вызывает `advanceEvaluationStep` (legacy stepEvaluator, который только инкрементирует индекс), `analyzeLatex` (legacy facade → core). Математики нет. |
| `mathCommands.ts` / `MathConstructorToolbar.tsx` | UI / palette | Только строковые шаблоны LaTeX (`command`, `insertion`, `preview`). Никаких вычислений. Автозаполнение работает по префиксу `\command`. |
| `mathEngine.ts` (legacy facade) | legacy facade | `analyzeLatex` → `parseLatex` → `evaluate` (legacy) → `stepEvaluator.createEvaluationState`. Legacy `evaluate` делегирует `math-engine.evaluateNode`. Никакой своей арифметики. |
| `stepEvaluator.ts` | legacy steps | `createEvaluationState` вызывает `buildCalculationSteps` (core) и мапит `CalculationStep` → `StepRepresentation`. `advanceStep` только `currentStep++`. Математики нет. |
| `rationalLatex.ts` | display | `rationalToLatex`, `canonicalAnswerToLatex` — только форматирование строк. |
| `mathDetector.ts` | detector | Только токенизация и структура. Арифметики нет. |

**Нарушений не найдено.** Все математические операции (включая НОД в `rational.ts`, сокращение в `steps.ts.tail()`, S1 regroup в `evaluator.ts.tryS1Regroup`, генерацию шагов в `steps.ts`) находятся в **core math-engine**. UI и legacy facade только потребляют готовые результаты.

---

## 5. Карта отображения шагов

| Аспект | Реализация |
|---|---|
| **Компонент, рендерящий CalculationStep** | `MathResultPanel.tsx` — основной потребитель. Читает `analysis.currentStep` (тип `StepRepresentation` из legacy `stepEvaluator`), который мапится из core `CalculationStep`. Для QuestionComposer используется `mathAnswerView.getMathSteps` / `getMathFinalStep`. |
| **Как latex попадает в KaTeX** | `CalculationStep.latex` (core) → `StepRepresentation.latex` (legacy, копия) → `MathResultPanel.ResultFormula` → `renderLatex(latex, false)` → `dangerouslySetInnerHTML` с KaTeX HTML. Единый путь через `renderLatex.ts`. |
| **Отображение explanation (title, description)** | `MathResultPanel` показывает `step.description` (из `StepRepresentation.description`, маппится из `CalculationStep.explanation.title`) курсивом серым цветом под формулой. `StepIndicator` показывает фазу (`first_step`, `reduced_fraction`, `mixed_number`, `integer`, `final`) с подписями на русском. |
| **Визуальное выделение сокращения** | Акцентный цвет `#4ADE80` (`EXPLANATION_ACCENT_COLOR` в `mathAnswerView.ts`) используется в `annotatedFractionLatex` для `\overset{\color{...}\overset{mult}{\backslash}}{num}` — пометки дополнительных множителей над числителями при приведении к общему знаменателе. В `mathCommands.ts` шаблон «Дополнительные множители» использует тот же цвет. Само правило `REDUCE_FRACTION` в UI не имеет особого выделения, кроме фазы `reduced_fraction`. |
| **Отображение делителя (gcd)** | В `CalculationStep` поля `gcd`/`divisor` **нет**. В `stepEvaluator.ts` поле `FractionAddSubDetail` содержит `leftMult`, `rightMult`, `common` (НОЗ), но не gcd сокращения. `mathAnswerView.buildFractionSolutionLines` показывает «Находим наименьший общий знаменатель: НОЗ(...) = ...» и «Дополнительные множители» с визуальными метками. Для `REDUCE_FRACTION` делитель не отображается явно. |
| **Прокрутка длинных решений (MAX_STEPS = 64)** | `MAX_STEPS = 64` в `steps.ts` ограничивает возвращаемый массив. В `MathResultPanel` нет собственной прокрутки — длинные последовательности отображаются пошагово через `=` (пользователь нажимает `=` для перехода к следующему шагу). `useMathStepEvaluation` хранит `currentStep` индекс. Прокрутка контента внутри панели — стандартная браузерная (flex-колонка с `overflowX: auto` на формуле). |
| **Связь before / after / latex в UI** | `CalculationStep` хранит `before: MathNode`, `after: MathNode`, `latex: string` (рендер `after`). `StepRepresentation` хранит только `latex`, `phase`, `rational?`, `description?`, `rule?`. UI показывает только `latex` текущего шага. Связность последовательности проверяется в тестах (`step[i].before === step[i-1].after`), в UI не отображается. |

---

## 6. Карта ввода выражений

| Этап | Реализация |
|---|---|
| **Где пользователь вводит выражение** | `MathBlock.tsx` — редактируемое поле (contenteditable или textarea), хранит LaTeX-строку. `QuestionComposer` использует аналогичный ввод. |
| **Как mathDetector определяет границы и `=`** | `detectMathExpression(text)` токенизирует, проверяет false-positive guards (телефоны, даты, C++, email, multi-letter words), затем `hasValidMathShape` валидирует структуру операнд/оператор/операнд с поддержкой implicit multiplication (2x), скобок, `=`, сравнений, степеней. `hasExplicitEquals` (equalsGate) просто проверяет наличие `=`. `expressionBeforeEquals` возвращает часть до первого `=`. |
| **Как SUPPORTED_MATH_COMMANDS связан с редактором** | `mathCommands.ts` экспортирует `SUPPORTED_MATH_COMMANDS` (категории → items с `command`, `insertion`, `insertionPlaceholders`). `MathConstructorToolbar.tsx` рендерит палитру по категориям/секциям. `MathAutocomplete.tsx` использует `autocompleteMathCommands(query)` (фильтр по `\command` префиксу) и `replaceCommandToken` для вставки с Tab-плейсхолдерами. `insertCommandAtCursor` вставляет `command` в позицию курсора. |
| **Как ввод попадает в engine.ts** | Два пути:<br>1. **Plain-text** (QuestionComposer): `evaluateExpression(input: string)` → `parseExpression` → `evaluateNode` → `buildCalculationSteps`.<br>2. **LaTeX** (Lesson editor MathBlock): `analyzeLatex(latex)` (legacy facade) → `parseLatex` → `legacyToCore` → `evaluateNode` (core) → `buildCalculationSteps` → маппинг в `EvaluationState` (legacy). В обоих случаях конечный вычислитель — `math-engine/evaluator.ts::evaluateNode`. |

---

## 7. Точки интеграции Frontend ↔ Backend

| Направление | Реализация | Статус |
|---|---|---|
| **Frontend → Backend: отправка studentAnswer / correctAnswer** | `ExpressionQuestionAnswerService` (через REST клиент) вызывает `validateExpression` с `correctAnswer` и `studentAnswer`. `SnapshotAttemptRequest` содержит `correctAnswer` (строка) и `studentAnswer`. Поле `steps: List<String>` в `SnapshotAttemptRequest` **неактивно** — отклоняется валидацией (`isStepSequenceAbsent()` требует `steps == null`). | **Есть** (только строковые ответы) |
| **Backend → Frontend: получение шагов** | **НЕТ**. Backend не отдаёт структурированные шаги (`CalculationStep`, `before/after`, `ruleId`, `stepType`). DTO `ParsedStep`, `StepTransition`, `MatchResult` — verification-модели, не передаются наружу. `SnapshotAttemptResult` не содержит шагов. | **Отсутствует** |
| **Frontend использует correctAnswer из Backend** | `MathResultPanel` принимает `storedAnswer` (строка `correctAnswer` из Backend) и сравнивает с `analysis.display` (unsimplified display, e.g. `20/2`). Показывает «Ответ: Y» или «✓ Ответ назначен: X». Не парсит и не вычисляет `correctAnswer`. | **Есть** (только строковое сравнение) |
| **JSON-контракт CalculationStep** | **НЕТ**. Совместимого DTO между Frontend `CalculationStep` и Backend нет. Backend `ParsedStep` содержит один AST + Rational, не список шагов. `SnapshotAttemptRequest.steps` — только `List<String>`, отклоняется. | **Отсутствует** |

---

## 8. Guard и лимиты Frontend

| Лимит / Guard | Значение | Где задано | Примечание |
|---|---|---|---|
| **MAX_STEPS** | 64 | `math-engine/steps.ts` | Жёсткий кап на длину массива шагов. Реальные последовательности ≤ 4 шага. |
| **MAX_EXPRESSION_LENGTH** | 1000 символов | `math-engine/parser.ts` | Жёсткий лимит на вход парсера. |
| **MAX_AST_DEPTH** | 64 | `math-engine/parser.ts` | Глубина рекурсии парсера (скобки + унарные цепочки). |
| **Exponent limit** | \|k\| ≤ 4096 | `math-engine/evaluator.ts` (evalPow) | Проверка до вызова `rational.pow`. |
| **Root index range** | 2 ≤ n ≤ 100 | `math-engine/evaluator.ts` (evalRoot) | Проверка до вызова `rational.nthRoot`. |
| **BigInt overflow guard** | Нет явного | — | JavaScript `bigint` не переполняется; нет budget/bit-limit как в Backend `ResourceGuard`. |
| **Frontend ResourceGuard** | **Не найден** | — | Подтверждает аудит 1.2: Frontend guard отсутствует. Лимиты только структурные (длина ввода, глубина AST, показатель/корень). Защиты от «взрыва» вычислений (по времени/памяти) на уровне Frontend нет. |
| **Safe-integer boundary** | `toSafeNumbers` (legacy) | `math-engine/rational.ts` | Конвертация bigint → number для legacy facade; oversized → `non-finite`. Core math-engine работает на bigint без потери точности. |

---

## 9. Открытые вопросы / требует решения

1. **Нет JSON-контракта CalculationStep для Frontend ↔ Backend** — Backend не может принимать/возвращать структурированные шаги. Требуется решение на Этапе 3 (нейтральный DTO, версия схемы).

2. **Frontend ResourceGuard отсутствует** — нет защиты от вычислительных DoS (глубокие степени, большие числа). Backend имеет `ResourceGuard` с бюджетом узлов/битов. Frontend полагается только на структурные лимиты парсера.

3. **Расхождение арифметики Backend/Frontend** — Backend `Rational.of` сразу канонизирует/сокращает; Frontend core намеренно сохраняет несокращённый результат до `REDUCE_FRACTION` шага. Спецификация сокращения на Этапе 2 должна урегулировать это.

4. **SUPPORTED_MATH_COMMANDS не покрывает все 15 разделов палитры по задаче расширения** — текущая палитра содержит категории: «Степени и индексы», «Пометки над и под», «Дроби», «Сложение и вычитание дробей», «Корни», «Дробные степени», «Скобки», «Операторы», «Греческие буквы», «Математические символы», «Сумма и произведение», «Логические символы», «Геометрические символы», «Функции», «Модуль», «Конструкторы», «Примеры формул». Требуется расширение до 15 разделов по ФГОС (Арифметика, Дроби, Степени и корни, Алгебра, Уравнения, Неравенства, Функции и графики, Геометрия, Тригонометрия, Последовательности и прогрессии, Комбинаторика, Вероятность и статистика, Математический анализ, Множества и математическая логика, Специальные математические символы).

5. **Legacy facade (model/math) дублирует типы и логику маппинга** — два параллельных AST (`MathNode` core vs `MathNode` legacy), два `Rational` (bigint vs number). Усложняет поддержку. Требуется план миграции.

6. **Нет версионирования формата шага** — ни в `CalculationStep` (core), ни в `StepRepresentation` (legacy), ни в Backend DTO нет `schemaVersion` / `engineVersion`. Для внешнего контракта обязательно.

7. **mathDetector не интегрирован с парсером** — детектор имеет свой токенизатор и правила, парсер — свой. Могут расходиться в граничных случаях (implicit multiplication, unary minus, pipes).

---

## 10. Статус критериев приёмки задачи 1.5

| Критерий | Статус |
|---|---|
| Карта слоёв и модулей построена | ✅ Выполнено |
| Явно подтверждено «UI не считает в обход core evaluator» | ✅ Подтверждено, нарушений нет |
| Карта отображения шагов зафиксирована | ✅ Выполнено |
| Карта ввода выражений зафиксирована | ✅ Выполнено |
| Точки интеграции Frontend ↔ Backend зафиксированы | ✅ Выполнено (Backend не отдаёт шаги, правильно зафиксировано) |
| Guard и лимиты Frontend описаны | ✅ Выполнено |
| В документе нет изменений кода; предложения только в разделе 9 | ✅ Соблюдено |

---

**Примечание:** Тесты, сборки, CI и запуск приложения не выполнялись. Аудит выполнен в режиме «только чтение» по статическим исходникам.
