# Спецификация 2a-fix6 — FractionFormAnalysis: Завершение K1–K6

**Статус:** Проект спецификации для ревью (последний раунд 2a)  
**Дата:** 2025-12-04  
**Основание:** 2a-fix5 (J1–J7 приняты, J4/J5 с замечаниями)  
**Результат:** После принятия 2a-fix6 — закрытие Этапа 2a, запуск Этапа 3. fix7 не создаётся.

---

## K1 — Семантика originalNumerator: ВЫБОР ВАРИАНТА A

**Решение:** **Вариант A** — `originalNumerator` / `originalDenominator` — значения **до применения внешнего знака** (как в AST после `unwrapOuterSigns`). Внешний знак **только** в `OriginalForm.outerUnarySignCount`.

### Обоснование

| Критерий | Почему A |
|---|---|
| **isReducible (gcd)** | `gcd(|originalNum|, |originalDen|)` должен быть инвариантом к внешнему знаку. `-12/10`, `-(12/10)`, `12/-10`, `-12/-10` все дают `gcd(12,10)=2` → `isReducible=true`. Вариант B ломал бы это для `-12/10` (num=-12) vs `12/-10` (num=12) — gcd по модулю спасает, но семантика «сырые значения AST» чище. |
| **OriginalForm (различение форм)** | `numeratorSign`/`denominatorSign` фиксируют **внутренние** знаки (UnaryNode внутри операндов). Внешний знак в `outerUnarySignCount`. Это позволяет Этапу 4 различать: «минус в числителе» (`(-12)/10` → `numeratorSign=MINUS`) vs «минус перед дробью» (`-12/10` → `outerUnarySignCount=1`). |
| **Этап 4 (рекомендации)** | Педагогическое правило «перенесите знак в числитель» или «вынесите знак за дробь» требует знания: где знак *сейчас* (внутренний/внешний) и куда *нужно*. Вариант A даёт точную исходную картину. |
| **-(12/10) ≡ -12/10** | Осознанно не различаются в `OriginalForm` (оба → `(NONE, NONE, 1)`). Это **математическая эквивалентность** внешнего знака. Синтаксическая форма (скобки) — в `SignInfo.hadParentheses` (аудит), не в контракте. |

### Согласованная таблица 9 входов (K1 + J5 normalized)

| # | Вход | originalNum | originalDen | numeratorSign | denominatorSign | outerUnarySignCount | normNum | normDen | normValue | isReducible | isProper | isImproper |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `12/10` | 12 | 10 | NONE | NONE | 0 | 12 | 10 | 6/5 | true | false | true |
| 2 | `-12/10` | 12 | 10 | NONE | NONE | 1 | -12 | 10 | -6/5 | true | false | true |
| 3 | `12/-10` | 12 | 10 | NONE | MINUS | 0 | -12 | 10 | -6/5 | true | false | true |
| 4 | `-12/-10` | 12 | 10 | MINUS | MINUS | 0 | 12 | 10 | 6/5 | true | false | true |
| 5 | `-(12/10)` | 12 | 10 | NONE | NONE | 1 | -12 | 10 | -6/5 | true | false | true |
| 6 | `--(12/10)` | 12 | 10 | NONE | NONE | 2 | 12 | 10 | 6/5 | true | false | true |
| 7 | `(-12)/10` | 12 | 10 | MINUS | NONE | 0 | -12 | 10 | -6/5 | true | false | true |
| 8 | `\frac{-12}{-10}` | 12 | 10 | MINUS | MINUS | 0 | 12 | 10 | 6/5 | true | false | true |
| 9 | `+12/10` | 12 | 10 | NONE | NONE | 0 | 12 | 10 | 6/5 | true | false | true |

> **Примечание:** `normNum`/`normDen`/`normValue` = J5 `normalizedNumerator`/`normalizedDenominator`/`normalizedValue` (знак перенесён в числитель, знаменатель > 0, сокращено). `isReducible` = `gcd(|originalNum|,|originalDen|) > 1`. `isProper`/`isImproper` от `normValue`.

**Ключевой инвариант:** Строки 2, 3, 5, 7 дают **одинаковые** `isReducible`, `isProper`, `isImproper`, `normValue` — математически эквивалентны. Различаются только `OriginalForm` (для Этапа 4).

---

## K2 — FracNode в J1/J2

### J1: дополнение к таблице `unwrapOuterSigns`

| Входной AST | `unwrapOuterSigns` → innerNode | `signInfo` | `isStandalone` | Комментарий |
|---|---|---|---|---|
| `FracNode(12, 10)` | `FracNode(12, 10)` | пусто | **true** | Атомарный узел, не раскрывается |
| `UnaryNode(MINUS, FracNode(12,10))` | `FracNode(12, 10)` | `unaryMinusCount=1` | **true** | Внешний минус снимается |
| `FracNode(UnaryMinus(12), 10)` | `FracNode(UnaryMinus(12), 10)` | пусто | **true** | Внутренний минус в числителе — не внешний |

> **Правило:** `unwrapOuterSigns` **не заходит внутрь** `FracNode`. Останавливается на нём как на атоме.

### J2: правила для FracNode

```pseudocode
function isSimpleOperand(Node operand): boolean
    // ... (как в J2) + FracNode НЕ является простым операндом
    match operand
        case FracNode(_, _): return false  // составная форма
        // остальные кейсы без изменений
```

```pseudocode
function isSimpleFraction(FracNode f): boolean
    return isSimpleOperand(f.numerator) && isSimpleOperand(f.denominator)

function isStandaloneFraction(Node node): boolean
    match node
        case DivisionNode(_, _):  // существующая логика J1
            ...
        case FracNode(_, _):
            return true  // FracNode всегда standalone-дробь
        default:
            return false

function classifySimpleOrCompound(Node node): Classification
    match node
        case DivisionNode(left, right):
            return (isSimpleOperand(left) && isSimpleOperand(right)) ? SIMPLE : COMPOUND
        case FracNode(num, den):
            return isSimpleFraction(this) ? SIMPLE : COMPOUND
        default:
            throw IllegalArgumentException("Not a standalone fraction")
```

### J2 таблица: добавленные строки для FracNode

| # | Вход | AST | `isStandalone` | `classifySimpleOrCompound` | Результат анализа |
|---|---|---|---|---|---|
| 11 | `\frac{12}{10}` | `FracNode(12, 10)` | **true** | **SIMPLE** | `SimpleFractionAnalysis` |
| 12 | `\frac{-12}{10}` | `FracNode(UnaryMinus(12), 10)` | **true** | **SIMPLE** | `SimpleFractionAnalysis` |
| 13 | `\frac{12+4}{10}` | `FracNode(Add(12,4), 10)` | **true** | **COMPOUND** | `CompoundFractionAnalysis` |

---

## K3 — Статус ResourceExhaustedException

**Однозначный статус:**

> **`ResourceGuard.ResourceExhaustedException` СУЩЕСТВУЕТ** (nested static class в `ResourceGuard.java:231–234`).  
> **БРАСЫВАЕТСЯ** в `ResourceGuard.consume()` (`ResourceGuard.java:50`) при `remainingBudget < cost`.  
> **ПЕРЕХВАЧИВАЕТСЯ И ОБЁРТЫВАЕТСЯ** в `Evaluator.evaluateInternal()` (`Evaluator.java:70–72`) → `throw new EvaluationException(EvaluationErrorCode.BUDGET_EXHAUSTED, ...)`.  
> **В КОНТЕКСТЕ COMPOUND-АНАЛИЗА** (вызов `evaluateWithBudget` → `Evaluator.evaluate`) **ResourceExhaustedException НИКОГДА НЕ ВЫЛЕТАЕТ НАРУЖУ** — он всегда конвертируется в `EvaluationException(BUDGET_EXHAUSTED)` внутри `Evaluator`.  
> **МЁРТВЫЙ `catch (ResourceExhaustedException)` В J3 УДАЛЁН** как недостижимый. Catch только `EvaluationException` с проверкой `errorCode == BUDGET_EXHAUSTED`.

**Ссылки на код:**
- `backend/src/main/java/.../validation/expression/ResourceGuard.java:50` (throw)
- `backend/src/main/java/.../validation/expression/ResourceGuard.java:231` (class definition)
- `backend/src/main/java/.../validation/expression/math/Evaluator.java:70–72` (catch & wrap)

---

## K4 — 0/5: правило нормализации нуля

**Решение: (а) Добавить в 2a явное правило.**

### Правило (одна строка)

> **Нормализация нуля:** для любого `originalDenominator > 0` при `originalNumerator == 0` каноническая форма — `0/1`. `isReducible` вычисляется по gcd (`gcd(0, d) = d > 1` → `true`), но **шаг `REDUCE_FRACTION` не создаётся** — нормализация нуля не является сокращением (соответствует Stage 2 §2.5, §2.6 negative contract). Решение о рекомендации пользователю — Этап 4.

### Обоснование

- Правило требуется для полноты 2a (Extractor строит `normalizedValue` для 0/d).
- Не требует 2b: математика фиксирована, педагогика — в Этапе 4.
- Таблица K1 строка `0/5` (добавлена для полноты):

| # | Вход | originalNum | originalDen | ... | isReducible | normValue | Примечание |
|---|---|---|---|---|---|---|---|
| 10 | `0/5` | 0 | 5 | NONE, NONE, 0 | 0 | 5 | **true** | `0/1` | Нормализация нуля, не REDUCE_FRACTION |

---

## K5 — hasOuterPlus: судьба

**Решение: (б) Оставить в `SignInfo`, зафиксировать неучастие в контракте.**

### Правило

> `SignInfo.hasOuterPlus` **остаётся** в `SignInfo` (J1) для полноты аудита (фиксирует факт наличия явного унарного плюса: `+12/10`).  
> Он **НЕ входит** в `OriginalForm` (J4), **НЕ влияет** на `isReducible`/`isProper`/`isImproper`, **НЕ передаётся** в Этап 4.  
> Назначение: внутренний аудит / дебаггинг парсера (например, обнаружение избыточного `+`).

---

## K6 — Мелкие расхождения

| # | Исправление | Статус |
|---|---|---|
| 1 | `pédagogie` → `педагогика` в H6.3 (2a-fix5) | ✅ Исправлено |
| 2 | Таблицы J4/J5 согласованы с K1 (таблица 9 входов выше) | ✅ Согласовано |
| 3 | `SignInfo` (J1) = `{unaryMinusCount, hasOuterPlus, hadParentheses}`; `OriginalForm` (J4) = `{numeratorSign, denominatorSign, outerUnarySignCount}`. Поля **разные по дизайну**: `outerUnarySignCount` ≡ `unaryMinusCount`; `numeratorSign`/`denominatorSign` — внутренние знаки (отдельно). Зафиксировано явно. | ✅ Зафиксировано |

---

## Обновлённый список «что остаётся в 2b»

(Из 2a-fix5 H6.3 + K4 если отложено — но K4=(а) включено в 2a)

| Категория | Конкретные случаи | Этап-закрыватель |
|---|---|---|
| Полная политика `isStandaloneFraction` | Мульти-дроби (`12/10/2`, `a/b/c`), вложенные дроби (`(1/2)/(3/4)`), смешанные формы (`2*(12/10)`) | **2b** |
| Полная политика compound-дробей | Глубина вложенности, ограничения операндов, взаимодействие с S1 regroup | **2b** |
| Политика пользовательских сообщений | Тексты для `NOT_EVALUABLE`, `BUDGET_EXHAUSTED`, `DIVISION_BY_ZERO`, `INVALID_SYNTAX` | **Этап 4** |
| LaTeX-дробь `\frac{a}{b}` как узел парсера | Парсинг, семантика, интеграция с L_ext | **Этапы 3/4** |
| Смешанные числа и целые как результат анализа | `CONVERT_TO_MIXED_NUMBER`, `CONVERT_TO_INTEGER` | **2b / Этап 3** |
| Визуализация и педагогика | Подсветка gcd, пошаговое сокращение, tooltip | **Этап 6.4** |

> **Нет новых открытых вопросов.** OQ-1…OQ-6 из 2a-fix5 остаются без изменений.

---

## Критерий завершённости 2a-fix6

| K1 | Решение A + таблица 9 входов + обоснование + согласованность с J5 | ✅ |
| K2 | FracNode в J1/J2 + правила `isStandalone`/`classify` для FracNode | ✅ |
| K3 | Однозначный статус ResourceExhaustedException + 3 ссылки на код | ✅ |
| K4 | Решение (а) + правило нормализации нуля + строка в таблице | ✅ |
| K5 | Решение (б) + обоснование | ✅ |
| K6 | 3 правки выполнены | ✅ |

**Блокеров в контракте FractionFormAnalysis не осталось.**  
**2a закрыт.** После принятия — запуск Этапа 3. fix7 не создаётся.
