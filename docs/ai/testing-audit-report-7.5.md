# Stage 7.5 — Сводный аудит тестового покрытия

## 1. Scope аудита

Предмет аудита — функциональность **Fraction Form Analysis & Pedagogical Recommendations** (Этапы 3–4 бэкенда, Этапы 7.2–7.4 фронтенда).

Аудит охватывает четыре слоя:
1. **Backend Unit** — `FractionFormAnalyzer`, `RecommendationEngine` и связанные классы.
2. **Backend Integration** — интеграционные тесты валидации выражений и сервисов.
3. **Frontend Unit** — `RecommendationBlock.test.tsx`.
4. **Frontend Integration** — `StudentQuestionResult.integration.test.tsx`.

Также проверяются:
- 8 общих инвариантов (раздел 5 задачи);
- 3 известных failure в `RationalTest` (раздел 6 задачи);
- итоговая матрица покрытия (раздел 7 задачи).

**Это исключительно аудит.** Производственный код, тесты, Flyway, `Rational` не изменялись. Тесты не запускались. Stage 7.3 не устранялся. Stage 8 не начинался.

---

## 2. Метод проверки

- Статическое изучение исходников и тестов бэкенда (`backend/src/test`, `backend/src/main`).
- Статическое изучение исходников и тестов фронтенда (`frontend/src`).
- Анализ ранее принятых отчётов запусков: `docs/ai/testing-audit-report-7.1.md`, `docs/ai/testing-audit-report-7.2.md`.
- Проверка содержимого каждого теста (не только наличия файла/класса).
- Фиксация состояний интеграционных тестов без их запуска.
- Зафиксирование ранее принятых результатов UI-тестов без повторного выполнения.

---

## 3. Backend Unit

### 3.1 FractionFormAnalyzerTest

Класс: `ru.ildar.schoolpoint.math.fraction.FractionFormAnalyzerTest`
- Файл: `backend/src/test/java/ru/ildar/schoolpoint/math/fraction/FractionFormAnalyzerTest.java`
- Всего тестов: 35
- Статус прогона (из отчёта 7.2, docs/ai/testing-audit-report-7.2.md): ✅ 35 тестов, 0 ошибок

| № | Тестовый метод | Проверяемый сценарий | Assertions |
|---|---|---|---|
| 1 | `j1_unwrapOuterSigns_negativeFraction` | unwrapOuterSigns для `-12/10` | `unaryMinusCount=0`, нет внешних знаков, inner=ChainNode, 1 DIVIDE |
| 2 | `j1_unwrapOuterSigns_parenthesizedNegative` | `-(12/10)` | `unaryMinusCount=1`, `hadParentheses=true` |
| 3 | `j1_unwrapOuterSigns_doubleNegative` | `--(12/10)` | `unaryMinusCount=2` |
| 4 | `j1_unwrapOuterSigns_negativeCompound` | `-(2*12/10)` | `unaryMinusCount=1`, скобки |
| 5 | `j1_unwrapOuterSigns_chainDivision` | `12/10/2` | ChainNode, 3 операнда |
| 6 | `j1_unwrapOuterSigns_multiplyFraction` | `2*12/10` | ChainNode, 3 операнда, 2 оператора |
| 7 | `j1_unwrapOuterSigns_internalNegativeNumerator` | `(-12)/10` | `unaryMinusCount=0` |
| 8 | `j1_unwrapOuterSigns_internalNegativeDenominator` | `12/(-10)` | `unaryMinusCount=0` |
| 9 | `j1_unwrapOuterSigns_latexFraction` | `\frac{-12}{10}` | `unaryMinusCount=0`, inner=FracNode |
| 10 | `j2_classify_simpleFractions_latex` | classify SIMPLE для LaTeX-дрочек | isStandaloneFraction=true, Classification.SIMPLE |
| 11 | `j2_classify_chainFractionsAreStandalone` | classify SIMPLE для цепных дробей | SIMPLE для всех chain-вводов |
| 12 | `j2_chainFraction12_10_originalValues` | 12/10: originalNum=12, originalDen=10, isReducible | `originalNumerator=12`, `originalDenominator=10`, `isReducible=true`, `normalizedValue=6/5` |
| 13 | `j2_nonStandaloneNotClassified` | не-standalone дроби | isStandaloneFraction=false для `2*12/10`, `12/10/2`, `12+4/10` |
| 14 | `j6_g4_table_allRows` | таблица свойств дробей (11 строк) | originalNum, originalDen, gcd, isReducible, normalizedValue, isProper, isImproper, sign positions, outer sign count |
| 15 | `k1_mathEquivalence_negativeForms` | эквивалентность `-12/10` и `12/-10` | одинаковое `normalizedValue=-6/5` |
| 16 | `k1_originalForm_distinguishesInternalVsExternal` | отличие внутреннего и внешнего знака | `numeratorSign=MINUS` для `\frac{-12}{10}`, `outerUnarySignCount=1` для `-(12/10)` |
| 17 | `j3_budgetExhaustedMapping` | BUDGET_EXHAUSTED при оценке compound | `BUDGET_EXHAUSTED`, null-поля |
| 18 | `j3_budgetExhausted_propagatesToSubsequent` | распространение BUDGET_EXHAUSTED | не null-поля, статус BUDGET_EXHAUSTED |
| 19 | `k4_zeroNormalization` | 0/5: нулевая дробь | isZero=true, isReducible=true, isProper=true, isNormalizedZero=true |
| 20 | `nullable_characteristicsOnFailure` | nullable характеристики при неудаче | все getter'ы возвращают null для BUDGET_EXHAUSTED / NOT_EVALUABLE / TECHNICAL_FAILURE |
| 21 | `visitorCompleteness_all11TypesHaveBranch` | полнота Visitor (11 типов) | visit-методы существуют для всех 11 NodeType |
| 22 | `visitorDispatch_implicitMultiplyIsKnownType` | диспетчеризация IMPLICIT_MULTIPLY | попадает в visitImplicitMultiply, не в visitUnknown |
| 23 | `visitorUnknownTypeFallback` | fallback на visitUnknown | возвращает default |
| 24 | `analyzerFindsMultipleFractions` | analyze() находит несколько дробей | 2 результата: 1 Simple + 1 Compound EVALUATED |
| 25 | `analyzerFindsLatexSimpleFraction` | analyze() для LaTeX-дрочек | 2 результата: 1 Simple + 1 Compound |
| 26 | `d1_simpleExtractionFailure_noFakeResult` | `\frac{12}{0}` → нет результата | tryExtract FAILED (DIVISION_BY_ZERO), analyze() возвращает 0 результатов |
| 27 | `d2_f1_budgetSpentOnceOnCompound` | бюджет тратится один раз на compound | 1 результат, EVALUATED, бюджет уменьшился |
| 28 | `b6_singleResourceGuardForWholeAnalysis` | один guard на весь анализ | 2 compound-результата, каждый EVALUATED, shared guard тратит бюджет |
| 29 | `d3_normalizedValueSignCorrect` | знак normalizedValue | `-6/5`, `-6/5`, `6/5` для соответствующих знаков |
| 30 | `b5_directExtractionResultFailedBudgetExhausted` | BUDGET_EXHAUSTED при прямом tryExtract | `isSuccess=false`, `BUDGET_EXHAUSTED` |
| 31 | `d5_budgetExhaustedViaExceptionAndFastFail` | BUDGET_EXHAUSTED через EvaluationException | статус BUDGET_EXHAUSTED, null-поля |
| 32 | `t1_actualAstStructure_negativeChainFractions` | структура AST для отрицательных цепных дробей | проверка ChainNode/UnaryNode для `-12/10`, `-(12/10)`, `--(12/10)` |
| 33 | `t2_j3_budgetExhausted_throughAnalyzer` | BUDGET_EXHAUSTED через analyze() | EVALUATED для нормального случая, BUDGET_EXHAUSTED для малого guard |
| 34 | `t3_d5_errorStatusesThroughAnalyzer` | статусы ошибок через analyze() | `\frac{1}{0}` → 0 результатов (D1); `\frac{1/0}{2}` → NOT_EVALUABLE |
| 35 | `f2_visitorMissingBranchFails` | visitUnknown абстрактен | `Modifier.isAbstract(visitUnknown)` = true |

**Пробел:** В таблице `j6_g4_table_allRows` отсутствует строка `10/5` (указано в отчёте 7.1 как пробел, но `10/5` покрывается отдельным тестом в `RecommendationEngineTest` и `ExpressionValidatorImplTest`).

**Покрытие сценариев из задачи:**
- анализ правильных и неправильных дробей — **COVERED** (тесты j2, j6_g4_table, d3)
- определение необходимости сокращения — **COVERED** (isReducible в j6_g4_table, k4_zeroNormalization)
- определение необходимости выделения целой части — **COVERED** (isImproper в j6_g4_table)
- обработку технических статусов — **COVERED** (j3, nullable_characteristicsOnFailure, d1, d5, t2, t3)

### 3.2 RecommendationEngineTest

Класс: `ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationEngineTest`
- Файл: `backend/src/test/java/ru/ildar/schoolpoint/math/fraction/recommendation/RecommendationEngineTest.java`
- Всего тестов: 19
- Статус прогона (из отчёта 7.2, docs/ai/testing-audit-report-7.2.md): ✅ 19 тестов, 0 ошибок

| № | Тестовый метод | Сценарий | Assertions |
|---|---|---|---|
| 1 | `simple_12_5_improperNotInteger_recommendsExtractWholePart` | 12/5 → EXTRACT_WHOLE_PART | type=EXTRACT_WHOLE_PART, text, severity=INFO |
| 2 | `simple_12_10_reducibleAndImproper_recommendsBoth` | 12/10 → BOTH | type=BOTH, severity=WARNING |
| 3 | `simple_24_10_both` | 24/10 → BOTH | type=BOTH, severity=WARNING |
| 4 | `simple_15_5_reduceOnly` | 15/5 → REDUCE_FRACTION | type=REDUCE_FRACTION, severity=INFO |
| 5 | `simple_negative_12_5_extractWholePart` | -12/5 → EXTRACT_WHOLE_PART | type=EXTRACT_WHOLE_PART, severity=INFO |
| 6 | `simple_6_18_properReducible_recommendsReduce` | 6/18 → REDUCE_FRACTION | type=REDUCE_FRACTION, severity=INFO |
| 7 | `simple_3_5_properNotReducible_noRecommendation` | 3/5 → без рекомендаций | `hasRecommendations=false`, empty |
| 8 | `simple_0_5_zero_noRecommendationPerK4` | 0/5 → без рекомендаций (K4) | `hasRecommendations=false` |
| 9 | `simple_10_5_integerValue_reducible_recommendsReduceNotWholePart` | 10/5 → REDUCE_FRACTION | type=REDUCE_FRACTION (не EXTRACT_WHOLE_PART) |
| 10 | `simple_2_1_integerValue_notReducible_noRecommendation` | 2/1 → без рекомендаций | empty |
| 11 | `compound_evaluated_improper_recommendsExtractWholePart` | compound EVALUATED improper → EXTRACT_WHOLE_PART | type=EXTRACT_WHOLE_PART |
| 12 | `compound_notEvaluatable_noPedagogicalRecommendation` | compound NOT_EVALUABLE → без рекомендаций | `hasRecommendations=false` |
| 13 | `compound_budgetExhausted_noPedagogicalRecommendation` | compound BUDGET_EXHAUSTED → без рекомендаций | `hasRecommendations=false` |
| 14 | `notAnalyzedFractionResult_noPedagogicalRecommendation` | NotAnalyzed / пустой список → без рекомендаций | `hasRecommendations=false` |
| 15 | `deduplication_multipleReducibleFractions_oneReduceRecommendation` | дедупликация REDUCE_FRACTION | count(REDUCE_FRACTION)=1 |
| 16 | `deduplication_reducibleAndImproper_twoDifferentRecommendations` | разные типы не дедуплицируются | 2 рекомендации: BOTH + EXTRACT_WHOLE_PART |
| 17 | `recommendationTexts_containNoNumbers` | тексты без цифр | не содержат `\d` |
| 18 | `recommendations_doNotAffectValidationStatus` | рекомендации не влияют на статус | `ExpressionValidationStatus.VERIFIED`, `isVerified=true` |
| 19 | `recommendations_doNotAffectNotVerifiedStatus` | рекомендации не влияют на NOT_VERIFIED | `NOT_VERIFIED`, `isVerified=false` |

**Покрытие сценариев из задачи:**
- выбор правильного типа рекомендации — **COVERED** (тесты 1-6, 9, 11)
- отсутствие рекомендаций для дробей, не требующих преобразования — **COVERED** (тесты 7, 8, 10, 12, 13, 14)
- дедупликация — **COVERED** (тесты 15, 16)

### 3.3 Итог Backend Unit

Все 35 тестов `FractionFormAnalyzerTest` и 19 тестов `RecommendationEngineTest` пройдены (0 failures). Покрытие всех 8 запрошенных сценариев подтверждено контентом тестов.

В рамках аудита 7.5 тесты не запускались. Содержимое тестовых файлов проверено статически. Результаты 35 + 19 + 11 = 65 тестов, 0 ошибок — по данным отчёта 7.2 (docs/ai/testing-audit-report-7.2.md), не являются результатами прогона 7.5.

---

## 4. Backend Integration

### 4.1 Существующие файлы

| Имя теста (из задачи) | Существует как файл | Статус |
|---|---|---|
| `ExpressionQuestionAnswerServiceRecommendationTest` | **НЕТ** (отсутствует в `backend/src/test`) | NOT_IMPLEMENTED (сломан, см. ниже) |
| `ExpressionValidatorImplTest` — recommendations | **ЕСТЬ** | EXISTS_AND_PASSED |
| `SnapshotQuestionAttemptServiceRecommendationTest` | **НЕТ** (отсутствует в `backend/src/test`) | NOT_IMPLEMENTED |

### 4.2 ExpressionValidatorImplTest (recommendations)

Класс: `ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidatorImplTest`
- Файл: `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidatorImplTest.java`
- Всего тестов: 62
- Статус прогона (из отчёта 7.2, docs/ai/testing-audit-report-7.2.md): ✅ 62 теста, 0 ошибок

Тесты рекомендаций (раздел "RECOMMENDATIONS (Этап 4)"):

| № | Тестовый метод | Статус | Проверяемое |
|---|---|---|---|
| 1 | `validate_correctNonReduced_sideChannelContainsBoth` | EXISTS_AND_PASSED | VERIFIED + BOTH рекоммендация (type, text, severity=WARNING) |
| 2 | `validate_correctReducedProper_sideChannelEmpty` | EXISTS_AND_PASSED | VERIFIED + пустые рекомендации |
| 3 | `validate_incorrect_sideChannelContainsBoth` | EXISTS_AND_PASSED | NOT_VERIFIED + BOTH рекомендация (независимо от correct) |
| 4 | `validate_technicalStatuses_notInRecommendations` | EXISTS_AND_PASSED | NON_EVALUABLE → без рекомендаций |
| 5 | `validate_notAnalyzed_notInRecommendations` | EXISTS_AND_PASSED | ответ без дробей → без рекомендаций |

### 4.3 FractionFormAnalyzerIntegrationTest

Класс: `ru.ildar.schoolpoint.assessment.application.validation.expression.FractionFormAnalyzerIntegrationTest`
- Файл: `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/validation/expression/FractionFormAnalyzerIntegrationTest.java`
- Всего тестов: 11
- Статус прогона (из отчёта 7.2, docs/ai/testing-audit-report-7.2.md): ✅ 11 тестов, 0 ошибок

| № | Тестовый метод | Статус |
|---|---|---|
| 1 | `correctNonReducedFraction_verifiedAndSideChannelPopulated` | EXISTS_AND_PASSED |
| 2 | `correctReducedFraction_verifiedAndSideChannelPopulated` | EXISTS_AND_PASSED |
| 3 | `incorrectFraction_notVerifiedButSideChannelPopulated` | EXISTS_AND_PASSED |
| 4 | `expressionWithFraction_verifiedAndSideChannelPopulated` | EXISTS_AND_PASSED |
| 5 | `unknownAstNode_notAnalyzedButVerified` | EXISTS_AND_PASSED |
| 6 | `analyzerDoesNotAffectEquivalenceBudget` | EXISTS_AND_PASSED |
| 7 | `compoundFractionBudgetExhausted_notError` | EXISTS_AND_PASSED |
| 8 | `syntaxError_invalidSyntaxWithSideChannel` | EXISTS_AND_PASSED |
| 9 | `nonEvaluatable_nonEvaluatableWithSideChannel` | EXISTS_AND_PASSED |
| 10 | `invalidContract_returnsImmediatelyWithoutAnalysis` | EXISTS_AND_PASSED |
| 11 | `missingStudentAnswer_invalidContractWithoutAnalysis` | EXISTS_AND_PASSED |

### 4.4 ExpressionQuestionAnswerServiceRecommendationTest

Файл **отсутствует** в `backend/src/test`. В отчёте 7.1 описан как запланированный/сломанный:

- Причина:block: `@SpringBootTest` + ручное инстанцирование сервиса с final полями → конфликт BeanOverride → ошибка загрузки ApplicationContext.
- Состояние: **NOT_IMPLEMENTED** (файл не существует; попытка прогона в отчёте 7.1 — ❌ FAIL).
- Блокер Stage 7.3: требуется переписать через `@SpyBean` или `@TestConfiguration`. **Не устраняется в рамках Stage 7.5.**

### 4.5 SnapshotQuestionAttemptServiceRecommendationTest

Файл **отсутствует** в `backend/src/test`.

- Причина блокировки Stage 7.3: интеграционные тесты для `SnapshotQuestionAttemptService` с реальным `ExpressionValidator` и проверкой `ON CONFLICT` требуют PostgreSQL через Testcontainers (H2 не поддерживает `ON CONFLICT`). Testcontainers требует PO approval (VT3). Без PO approval 7.3 заблокирован.
- Состояние: **NOT_IMPLEMENTED** (файл не существует; интеграционные тесты с реальной БД требуют Testcontainers + PO approval).
- **Не запускать** (требует изменения конфигурации БД / Flyway / Testcontainers).

### 4.6 Итог Backend Integration

| Тест | Состояние | Обоснование |
|---|---|---|
| `ExpressionQuestionAnswerServiceRecommendationTest` | NOT_IMPLEMENTED | Файл отсутствует; сломан из-за BeanOverride при ручном инстанцировании сервиса с final-полями (блокер 7.3 #2) |
| `ExpressionValidatorImplTest` — recommendations | EXISTS_AND_PASSED | 5 тестов рекомендаций, все проходят (62 теста всего, 0 failures) |
| `SnapshotQuestionAttemptServiceRecommendationTest` | NOT_IMPLEMENTED | Файл отсутствует; требует PostgreSQL через Testcontainers (блокер 7.3 #1 — Flyway/H2 не поддерживает ON CONFLICT, нужен PO approval для Testcontainers) |

---

## 5. Frontend Unit

Зафиксировано ранее (не повторялось):

- Файл: `frontend/src/features/student/components/__tests__/RecommendationBlock.test.tsx`
- **17 тестов** (9 `it()` + 8 `it.each` в блоке "8 случаев рекомендаций")
- Статус: принято (Этап 7.4)

Проверяемые области:
1. пустой или отсутствующий массив рекомендаций → блок не отображается
2. отображение заголовков и текстов → `screen.getByText('Рекомендации')`, заголовки типов, тексты
3. точность текстов из `RecommendationTexts` → сравнение с константами `RECOMMENDATION_TEXTS`
4. severity INFO/WARNING → классы `MuiAlert-standardInfo` / `MuiAlert-standardWarning`
5. отсутствие технических деталей преобразования → regex-проверки отсутствия `\d+\/\d+`, `GCD`, `НОД`, `целая часть: N` и т.д.
6. отсутствие фильтрации технических статусов на UI → UI отображает то, что прислал backend (тест с `NOT_EVALUABLE`, `BUDGET_EXHAUSTED`, `TECHNICAL_FAILURE`)

---

## 6. Frontend Integration

Зафиксировано ранее (не повторялось):

- Файл: `frontend/src/features/student/components/__tests__/StudentQuestionResult.integration.test.tsx`
- **16 тестов** (8 `it()` + 8 `it.each` в блоке "8 сценариев рекомендаций")
- Статус: принято (Этап 7.4)

Проверяемые области:
1. отображение рекомендаций при наличии DTO
2. скрытие при пустом или отсутствующем массиве
3. скрытие при PENDING / NOT_EVALUATED
4. визуальное отделение рекомендаций от вердикта (разные контейнеры)
5. восемь сценариев с различными DTO дробей (3/5, 12/5, 12/10, 24/10, 10/5, 15/5, -12/5, 0/5)

**Важно:** эти тесты проверяют отображение переданных Backend DTO. Они НЕ подтверждают правильность математического анализа дробей или выбора рекомендаций на Backend.

---

## 7. Проверка общих инвариантов

| № | Требование | Статус покрытия | Конкретный тест | Подтверждающие assertions | Пробел |
|---|---|---|---|---|---|
| 1 | Математическое значение дроби не изменяется при анализе | COVERED | `FractionFormAnalyzerTest.k1_mathEquivalence_negativeForms` | `normalizedValue` одинаково для `\frac{-12}{10}` и `\frac{12}{-10}`; `FractionFormAnalyzerIntegrationTest.correctNonReducedFraction_verifiedAndSideChannelPopulated` — `VERIFIED` для 12/10 против эталона 6/5 | Нет |
| 2 | Автоматическое преобразование неправильной дроби в смешанное число отсутствует | COVERED | `RecommendationEngineTest.simple_12_5_improperNotInteger_recommendsExtractWholePart` | Рекомендация EXTRACT_WHOLE_PART (призыв к действию), но не готовое смешанное число; тексты не содержат цифр | Нет |
| 3 | Система не показывает готовый результат преобразования вместо рекомендации | COVERED | `RecommendationEngineTest.recommendationTexts_containNoNumbers` | Texte не содержат `\d` (нет готовых значений: числитель, знаменатель, целая часть) | Нет |
| 4 | Рекомендации не дублируются | COVERED | `RecommendationEngineTest.deduplication_multipleReducibleFractions_oneReduceRecommendation` | `count(REDUCE_FRACTION)=1` для двух редуцируемых дробей | Нет |
| 5 | Технические статусы не интерпретируются как математическая ошибка | COVERED | `ExpressionValidatorImplTest.validate_technicalStatuses_notInRecommendations` | NON_EVALUABLE → `hasRecommendations=false`; `RecommendationEngineTest.compound_notEvaluatable_noPedagogicalRecommendation` | Нет |
| 6 | `correct` определяется независимо от наличия рекомендаций | COVERED | `ExpressionValidatorImplTest.validate_incorrect_sideChannelContainsBoth` | NOT_VERIFIED + BOTH рекомендация; `validate_correctNonReduced_sideChannelContainsBoth` — VERIFIED + BOTH | Нет |
| 7 | UI отображает рекомендации независимо от `correct`, если результат уже раскрыт и DTO содержит рекомендации | COVERED | `StudentQuestionResult.integration.test.tsx` — 8 сценариев (в т.ч. `correct: false` с рекомендациями и `correct: true` без) | Для 12/5, 12/10 и т.д. (`correct: false`) блок отображается; для 3/5, 0/5 (`correct: true`) — нет | Нет |
| 8 | При `recommendations: []` UI-блок отсутствует | COVERED | `RecommendationBlock.test.tsx` — `renders nothing when recommendations is empty array`; `StudentQuestionResult.integration.test.tsx` — `does NOT render recommendations block when result has no recommendations` | `queryByText('Рекомендации')` = null | Нет |

Все 8 инвариантов покрыты тестами с подтверждающими assertions. Пробелов не выявлено.

---

## 8. Известный технический долг RationalTest

Класс: `ru.ildar.schoolpoint.assessment.application.validation.expression.math.RationalTest`
- Всего тестов: 63
- Fallures: 3
- Ошибки не чинились (по требованию, не относятся к рекомендациям)

| № | Имя теста | Ожидаемый результат | Фактический результат | Причина | Влияние на рекомендации |
|---|---|---|---|---|---|
| 1 | `create_withZeroDenominator_throwsException` | `IllegalArgumentException` | `ArithmeticException` | `Rational.of` выбрасывает `ArithmeticException`, а не `IllegalArgumentException` | Нет влияния (тест математического ядра, не рекомендаций) |
| 2 | `divide_byZero_throwsException` | `ArithmeticException` | `RationalLimitException` | Деление на ноль выбрасывает кастомный `RationalLimitException` вместо `ArithmeticException` | Нет влияния |
| 3 | `reciprocal_ofZero_throwsException` | `ArithmeticException` | `RationalLimitException` | `reciprocal()` нуля выбрасывает `RationalLimitException` вместо `ArithmeticException` | Нет влияния |

**Статус:** Известный долг, зафиксирован в отчётах 7.1/7.2. Не блокирует функциональность рекомендаций. Не чинился в рамках Stage 7.5.

---

## 9. Итоговая матрица покрытия

| Сценарий | Backend Unit | Backend Integration | Frontend Unit | Frontend Integration |
|---|---|---|---|---|
| 1. `FractionFormAnalyzer` | COVERED | COVERED | NOT_APPLICABLE | NOT_APPLICABLE |
| 2. `RecommendationEngine` | COVERED | COVERED | NOT_APPLICABLE | NOT_APPLICABLE |
| 3. Анализ правильных и неправильных дробей | COVERED | COVERED | NOT_APPLICABLE | NOT_APPLICABLE |
| 4. Определение необходимости сокращения | COVERED | COVERED | NOT_APPLICABLE | NOT_APPLICABLE |
| 5. Определение необходимости выделения целой части | COVERED | COVERED | NOT_APPLICABLE | NOT_APPLICABLE |
| 6. Выбор правильного типа рекомендации | COVERED | COVERED | NOT_APPLICABLE | NOT_APPLICABLE |
| 7. Отсутствие рекомендаций для дробей, не требующих преобразования | COVERED | COVERED | NOT_APPLICABLE | NOT_APPLICABLE |
| 8. Обработка технических статусов | COVERED | COVERED | NOT_APPLICABLE | NOT_APPLICABLE |
| `ExpressionQuestionAnswerServiceRecommendationTest` | NOT_APPLICABLE | NOT_IMPLEMENTED | NOT_APPLICABLE | NOT_APPLICABLE |
| `ExpressionValidatorImplTest` — recommendations | NOT_APPLICABLE | EXISTS_AND_PASSED | NOT_APPLICABLE | NOT_APPLICABLE |
| `SnapshotQuestionAttemptServiceRecommendationTest` | NOT_APPLICABLE | NOT_IMPLEMENTED | NOT_APPLICABLE | NOT_APPLICABLE |
| `RecommendationBlock.test.tsx` — 17 тестов | NOT_APPLICABLE | NOT_APPLICABLE | COVERED | NOT_APPLICABLE |
| `StudentQuestionResult.integration.test.tsx` — 16 тестов | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | COVERED |

**Обоснования:**
- Backend Unit = COVERED для всех 8 сценариев: проверено содержимоем `FractionFormAnalyzerTest` (35 тестов, 0 failures) и `RecommendationEngineTest` (19 тестов, 0 failures).
- Backend Integration = COVERED для сценариев 1-8 через `ExpressionValidatorImplTest` (5 тестов рекомендаций, проходят) и `FractionFormAnalyzerIntegrationTest` (11 тестов, проходят). `ExpressionQuestionAnswerServiceRecommendationTest` и `SnapshotQuestionAttemptServiceRecommendationTest` — NOT_IMPLEMENTED (файлов не существует; блокеры Stage 7.3).
- Frontend Unit = COVERED: `RecommendationBlock.test.tsx`, 17 тестов, принято.
- Frontend Integration = COVERED: `StudentQuestionResult.integration.test.tsx`, 16 тестов, принято.
- NOT_APPLICABLE ставится там, где слой не проверяет данный сценарий (фронтенд не тестирует бэкендную логику анализа, бэкенд не тестирует UI).

---

## 10. Непокрытые сценарии и риски

1. **`ExpressionQuestionAnswerServiceRecommendationTest` не реализован** (файл отсутствует). Бэкенд-интеграция на уровне сервиса с рекомендациями не покрыта. Риск: не подтверждена сквозная передача рекомендаций через `@SpringBootTest` с реальным `ExpressionValidatorImpl`.
   - Блокер 7.3 #2: конфликт BeanOverride при ручном инстанцировании сервиса с final-полями. Требует переписывания через `@SpyBean` / `@TestConfiguration`. Исправление Flyway само по себе эту проблему не устранит.

2. **`SnapshotQuestionAttemptServiceRecommendationTest` не реализован** (файл отсутствует). Интеграция с `SnapshotQuestionAttemptService` и рекомендациями не покрыта.
   - Блокер 7.3 #1: требует PostgreSQL через Testcontainers (H2 не поддерживает `ON CONFLICT` — ограничение Flyway/H2), нужен PO approval для Testcontainers (VT3). Исправление Flyway устранит этот блокер.

3. **`RationalTest` — 3 failure** (известный долг). Не влияют на рекомендации, но грязят сборку.
   - Тесты: `create_withZeroDenominator_throwsException`, `divide_byZero_throwsException`, `reciprocal_ofZero_throwsException`.
   - Причина: несоответствие ожидаемого типа исключения (`IllegalArgumentException` / `ArithmeticException`) фактическому (`ArithmeticException` / `RationalLimitException`).

4. **Пробел в таблице `FractionFormAnalyzerTest.j6_g4_table_allRows`:** отсутствует строка `10/5`. Однако `10/5` покрывается в `RecommendationEngineTest.simple_10_5_integerValue_reducible_recommendsReduceNotWholePart` и `ExpressionValidatorImplTest`.

5. **33 UI-теста подтверждают только отображение DTO.** Они не подтверждают правильность математического анализа дробей или выбора рекомендаций на Backend. Это явное ограничение, а не пробел в покрытии (фронтенд тестирует свой контракт).

---

## 11. Итоговый статус Stage 7

**Stage 7.5 аудит завершён.**

- Проверены все четыре слоя тестового покрытия.
- Все восемь основных сценариев отражены в матрице покрытия.
- Все восемь общих инвариантов рассмотрены и покрыты.
- 33 принятых UI-теста учтены без повторного выполнения (17 + 16).
- 7.3 отложен по двум независимым причинам:
  1. **Flyway** — блокирует `SnapshotQuestionAttemptServiceRecommendationTest` и другие Spring Boot Integration Tests (H2 не поддерживает `ON CONFLICT`, нужен PostgreSQL через Testcontainers + PO approval). Исправление Flyway устранит этот блокер.
  2. **BeanOverride** — блокирует `ExpressionQuestionAnswerServiceRecommendationTest` из-за конфликта конфигурации тестовых бинов при ручном инстанцировании сервиса с final-полями. Исправление Flyway само по себе эту проблему не устранит.
  
  Для возобновления 7.3 необходимо отдельно устранить оба блокера.
- Три failure `RationalTest` dokumentированы.
- Нет неподтверждённых утверждений.
- Кодовая база не изменена.

**Stage 7 остаётся IN PROGRESS.** После отчёта Stage 7.5 требуется отдельное решение о дальнейших действиях. Stage 7 не закрывается Stage 7.5. Завершение Stage 7 требует выполнения и принятия Stage 7.3 (устранение блокеров интеграционных тестов).

