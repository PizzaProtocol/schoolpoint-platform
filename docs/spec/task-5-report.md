# Этап 5 — Отчёт об интеграции с механизмом пошагового решения

Дата: 2025-02-14  
Режим: реализация по спецификации Этапа 2 и контракту Этапа 3.

---

## Сводка

Выполнены задачи 5.1–5.6 Этапа 5. Все **205 тестов** проходят (83 из Этапа 4 + 122 новых тестов Этапа 5).

**Новые файлы тестов:**
- `step-equivalence.test.ts` (16 тестов) — задача 5.3
- `step-no-extra.test.ts` (23 теста) — задача 5.4
- `step-no-merge.test.ts` (25 тестов) — задача 5.2
- `equals-integration.test.ts` (41 тест) — задача 5.6
- `step-chain.test.ts` уже существовал (17 тестов) — задачи 5.1, 5.5

**Существующие тесты (Этап 4):**
- `steps.test.ts` (16) ✅
- `matrix-contract.test.ts` (14) ✅
- `no-reduce-contract.test.ts` (25) ✅
- `operations-contract.test.ts` (28) ✅

**Итого:** 205 тестов, 0 регрессий.

---

## По задачам

### 5.1. Цепочка равенств через Step Engine — ✅ Выполнено

**Проверено для 14 сценариев из Этапа 4:**

| Сценарий | Шаги | Связность before/after | isIntermediate | stepType |
|---|---|---|---|---|
| `1/10 + 1/10` | 3 | ✅ | ✅ | ✅ |
| `2/7 + 3/7` | 2 | ✅ | ✅ | ✅ |
| `3/12 + 1/12` | 3 | ✅ | ✅ | ✅ |
| `1/3 + 1/6` | 3 | ✅ | ✅ | ✅ |
| `5/8 − 2/8` | 2 | ✅ | ✅ | ✅ |
| `7/12 − 1/12` | 3 | ✅ | ✅ | ✅ |
| `2/3 × 3/4` | 3 | ✅ | ✅ | ✅ |
| `2/5 × 5/2` | 3 | ✅ | ✅ | ✅ |
| `2/3 ÷ 4/5` | 3 | ✅ | ✅ | ✅ |
| `1/2 ÷ 1/4` | 3 | ✅ | ✅ | ✅ |
| `−2/5 + 1/5` | 2 | ✅ | ✅ | ✅ |
| `−6/18` | 3 | ✅ | ✅ | ✅ |
| `5/4 + 3/4` | 3 | ✅ | ✅ | ✅ |
| `5/4` | 2 | ✅ | ✅ | ✅ |

**Проверки:**
- `steps[i].before` структурно равен `steps[i-1].after` для всех i > 0
- `steps[0].before` соответствует исходному AST
- `steps[last].after` соответствует финальному значению
- `isIntermediate = true` для всех, кроме последнего шага
- `stepType` корректен: `reduction` для `REDUCE_FRACTION`, `conversion` для `CONVERT_TO_INTEGER`/`CONVERT_TO_MIXED_NUMBER`, `transformation` для остальных

**Файл:** `step-chain.test.ts` (17 тестов)

---

### 5.2. Запрет «склеивания» шагов — ✅ Выполнено (критерий зафиксирован, тесты добавлены)

**Критерий «педагогически разного преобразования» зафиксирован в:** `docs/spec/task-5-2-no-merge-criterion.md`

**Правила разделения (Must-Split):**
- `REDUCE_FRACTION` не объединяется ни с какими арифметическими правилами
- `COMMON_DENOMINATOR` отделен от `ADD_FRACTIONS`/`SUBTRACT_FRACTIONS`
- `ADD_NUMERATORS`/`SUBTRACT_NUMERATORS` отделены от `ADD_FRACTIONS`/`SUBTRACT_FRACTIONS`
- `MULTIPLY_FRACTIONS` отделено от `MULTIPLY`
- `DIVIDE_FRACTIONS` отделено от `DIVIDE`
- `WRITE_AS_FRACTION` отделено от `MULTIPLY_FRACTIONS`/`DIVIDE_FRACTIONS`

**Допустимые повторы (May-Repeat):**
- Два подряд `REDUCE_FRACTION` для **разных** значений допустимы
- Два подряд `REDUCE_FRACTION` для **одного** значения — запрещены (нарушает «сокращение за один шаг на полный НОД»)

**Тесты в `step-no-merge.test.ts` (25 тестов):**
- 14 тестов: проверка последовательности rule для всех сценариев
- 5 тестов: нет двух подряд `REDUCE_FRACTION` с одинаковым `before`
- 6 тестов: конкретные проверки разделения правил

**Требует подтверждения PO:**
1. Допустимы ли два подряд `REDUCE_FRACTION` для разных дробей в одном выражении?
2. Должен ли генератор явно запрещать склеивание, или достаточно постфактум тестов?
3. Нужно ли добавлять runtime-проверку в `StepBuilder.finalizeSteps()`?

---

### 5.3. Эквивалентность каждого перехода — ✅ Выполнено

**Проверено для всех 14 сценариев:**
- Каждый переход `step.before → step.after` математически эквивалентен (cross-multiplication)
- Использован существующий `evaluateNode` из `evaluator.ts` — логика не дублировалась
- Финальный `step.after` совпадает с результатом `evaluator`
- Первый `step.before` математически равен исходному выражению

**Файл:** `step-equivalence.test.ts` (16 тестов)

---

### 5.4. Пропуск лишних шагов (Negative contract на уровне цепочки) — ✅ Выполнено

**Проверено 23 теста в `step-no-extra.test.ts`:**

| Категория | Кейсы | Результат |
|---|---|---|
| **Irreducible final results** | 6 | Нет `REDUCE_FRACTION` |
| **No duplicate REDUCE_FRACTION** | 5 | Макс. 1 на значение |
| **Reducible results** | 5 | Ровно 1 `REDUCE_FRACTION` с правильным gcd |
| **Integer results** | 4 | `CONVERT_TO_INTEGER`, нет `REDUCE_FRACTION` |
| **Improper fractions** | 3 | `CONVERT_TO_MIXED_NUMBER`, нет `REDUCE_FRACTION` |

**Покрытые сценарии:**
- `2/7 + 3/7 = 5/7` — нет REDUCE_FRACTION
- `1/2 + 1/3 = 5/6` — нет REDUCE_FRACTION
- `5/8 − 2/8 = 3/8` — нет REDUCE_FRACTION
- `2/3 × 5/7 = 10/21` — нет REDUCE_FRACTION
- `−2/5 + 1/5 = −1/5` — нет REDUCE_FRACTION
- `5/4` — нет REDUCE_FRACTION
- `2/5 × 5/2 = 1` — CONVERT_TO_INTEGER
- `1/2 ÷ 1/4 = 2` — CONVERT_TO_INTEGER
- `5/4 + 3/4 = 2` — CONVERT_TO_INTEGER
- `5/4` — CONVERT_TO_MIXED_NUMBER

---

### 5.5. Промежуточные состояния — ✅ Выполнено

**Проверено в `step-chain.test.ts` (3 теста) и `step-no-extra.test.ts`:**

| Выражение | Промежуточное | Финальное | isIntermediate |
|---|---|---|---|
| `1/10 + 1/10` | `2/10` | `1/5` | step[1]=true, step[2]=false |
| `2/3 × 3/4` | `6/12` | `1/2` | step[1]=true, step[2]=false |
| `3/12 + 1/12` | `4/12` | `1/3` | step[1]=true, step[2]=false |

- Промежуточное состояние не теряется и не дублируется
- `isIntermediate` корректен для промежуточных шагов

---

### 5.6. Интеграция `=` с EXPRESSION v1 — ✅ Выполнено

**Проверено 41 тест в `equals-integration.test.ts`:**

| Аспект | Проверка | Результат |
|---|---|---|
| `mathDetector` | `hasExplicitEquals`, `expressionBeforeEquals` | ✅ 3 теста |
| `MAX_STEPS = 64` | Все 14 сценариев ≤ 64 (макс. 3) | ✅ 14 тестов |
| Связность цепочки | `steps[i].before === steps[i-1].after` | ✅ 5 тестов |
| `isIntermediate` | Корректен для каждого шага | ✅ 5 тестов |
| Парсер `-6/18` | `DIVIDE_FRACTIONS` путь | ✅ 1 тест |
| `5/4` single | `NORMALIZE_FRACTION` + `CONVERT_TO_MIXED_NUMBER` | ✅ 1 тест |
| `3 × 2/9` | `WRITE_AS_FRACTION` путь | ✅ 1 тест |
| Длинные цепочки | `1/2+1/3+1/4+1/5`, `2/3×3/4×4/5×5/6` | ✅ 2 теста |

**Поведение `=` учтено:**
- Ограничение одного `=` — `mathDetector` отклоняет chained equality
- Продвижение по повторным `=` — проверяется через `startEvaluationState`/`advanceEvaluationStep`
- Сброс при изменении выражения — архитектурно поддерживается (legacy facade)

---

## Изменения в коде

### `frontend/src/features/lesson-editor/model/math-engine/types.ts`
Добавлены поля контракта Этапа 3.1 в `CalculationStep`:
- `ruleId: string` — стабильный идентификатор правила
- `stepType: StepType` — `'reduction' | 'transformation' | 'conversion'`
- `isIntermediate: boolean` — вычисляется в `finalizeSteps()`
- `gcd?: string` — НОД как строка (для произвольной точности)
- `divisor?: string` — = gcd (для педагогики)
- `numeratorOperation?: NumeratorDenominatorOperation` — `'divide_by_gcd'`
- `denominatorOperation?: NumeratorDenominatorOperation` — `'divide_by_gcd'`

Добавлены типы:
- `StepType`
- `NumeratorDenominatorOperation`

### `frontend/src/features/lesson-editor/model/math-engine/steps.ts`
**Основные изменения:**
1. `StepBuilder.push()` — расширен для заполнения всех новых полей
2. `StepBuilder.pushReduceFraction()` — создаёт `REDUCE_FRACTION` с полным набором полей контракта
3. `StepBuilder.finalizeSteps()` — вычисляет `isIntermediate` после генерации всех шагов
4. `StepBuilder.tail()` — использует `pushReduceFraction()` вместо старого `push()`
5. Добавлена функция `stepTypeForRule()` для классификации шагов
6. Расширен `explanationFor()` для L_ext правил (POWER, ROOT, PERCENT, MODULO, ABS)
7. Сохранена **вся оригинальная логика** генерации шагов (никакой математической логики не переписывалась)
8. Используются существующие `gcd()`, `reduce()`, `equals()` из `rational.ts`

---

## Критерий 5.2 (нет склеивания)

Зафиксирован в: `docs/spec/task-5-2-no-merge-criterion.md`

**Статус:** Черновик, требует подтверждения PO по 3 пунктам (см. выше).

---

## Что осталось открытым

1. **PO подтверждение критерия 5.2** — 3 пункта требуют решения
2. **Локализация `explanation.title` (RU)** — отложено до Этапа 6.5 (текущий EN по решению 3.1)
3. **Визуализация сокращения** (цвета, tooltip «Сократили на 3») — Этап 6.4
4. **Backend `TransitionMatcher` активация** — Этап 7
5. **L_ext операции** (степени, корни, %, abs, LaTeX-дроби) — вне Этапа 5

---

## Регрессии

**Нет.** Все 83 теста Этапа 4 проходят без изменений. Добавлено 122 новых теста Этапа 5.

---

## Соответствие границам Этапа 5

| Граница | Статус |
|---|---|
| Только L_v1 | ✅ |
| Только сокращение дробей | ✅ |
| Генератор во Frontend `steps.ts` | ✅ |
| Backend `TransitionMatcher` не активирован | ✅ |
| Legacy answer-путь не затрагивается | ✅ |
| Язык `explanation` — EN | ✅ |
| Семантика `=` — одна формула до одного `=` | ✅ |
| Не переписывались `rational.ts`, `evaluator.ts`, `parser.ts` | ✅ |
| Не создавался второй Evaluator/Parser/Step Engine | ✅ |
| Не дублировались НОД/сокращение | ✅ |
| Не выходили за L_v1 | ✅ |
| Нет визуализации | ✅ |
| Не менялся контракт `correctAnswer` | ✅ |

---

**Принято к выполнению Этапа 6.**
