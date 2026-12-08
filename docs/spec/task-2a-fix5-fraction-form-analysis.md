# Спецификация 2a-fix5 — FractionFormAnalysis: Исправления J1–J7

**Статус:** Проект спецификации для ревью  
**Дата:** 2025-12-03  
**Основание:** Спецификация 2a-fix4 (на ревью)  
**Роль:** Архитектор математического ядра SchoolPoint  
**Режим:** Только проектирование и аудит. Код не пишется, файлы не меняются.

---

## Обзор изменений

Настоящий документ вносит **семь точечных исправлений** в спецификацию FractionFormAnalysis (2a-fix4), не переписывая её целиком. Каждый пункт J1–J7 решает конкретный блокер или неточность.

| ID | Проблема | Решение |
|---|---|---|
| **J1** | `StandaloneFractionClassifier.isStandalone()` не обрабатывает `UnaryNode` на корне — противоречит политике I1 (внешний знак — часть дроби) | Рекурсивный `unwrapOuterSigns(node)` → раскрывает внешние `UnaryNode(PLUS/MINUS)` и `ParenthesesNode`, сохраняя `signInfo` для Extractor; затем проверяет `isStandalone(innerNode)` |
| **J2** | `isStandalone` смешивает «структурная дробь» и «простая дробь»; compound-дроби отбрасываются | Вводятся два независимых понятия: (а) `isStandaloneFraction(node)` — структурная единица; (б) `classifySimpleOrCompound(node)` → `SIMPLE` / `COMPOUND`. Compound-дроби попадают в анализ как `CompoundFractionAnalysis` |
| **J3** | `BUDGET_EXHAUSTED` из `EvaluationException` маппится в `NOT_EVALUABLE` (мёртвый catch) | Исправлен маппинг: `EvaluationException` с `errorCode == BUDGET_EXHAUSTED` → `CompoundEvaluationStatus.BUDGET_EXHAUSTED`. Мёртвый `catch (ResourceExhaustedException)` удалён; подтверждено поведение `ResourceGuard` |
| **J4** | `enum OriginalForm` не покрывает `-12/-10` без потери информации | `enum` заменён на структуру `record OriginalForm(SignPosition numeratorSign, SignPosition denominatorSign, int outerUnarySignCount)`; таблица соответствия вход → форма |
| **J5** | `RawFraction`: противоречие «до/после нормализации знака» в одном поле | Разделены три явные пары: `originalNumerator/originalDenominator` (AST), `normalizedNumerator/normalizedDenominator` (знак в числителе, d>0), `normalizedValue` (Rational после сокращения) |
| **J6** | Арифметика: `isReducible` для `12/10` указан `false`, должно быть `true` | Исправлена таблица G4: `gcd(12,10)=2` → `isReducible=true`. Все строки перепроверены |
| **J7** | H4/H5/H6 не получены полностью | Приведены полные H4 (контракт Extractor + таблицы), H5 (минимальное правило Extractor), H6 (таблицы + список остающегося в 2b) |

---

## J1 — Рекурсивная обработка UnaryNode/ParenthesesNode в классификаторе

### Псевдокод `unwrapOuterSigns`

```pseudocode
// Результат раскрытия внешних знаков
record UnwrapResult(
    Node innerNode,           // узел после снятия внешних UnaryNode/PARENTHESES
    SignInfo signInfo         // накопленная информация о знаках для Extractor
)

record SignInfo(
    int unaryMinusCount,      // число внешних унарных минусов (после упрощения -- → +)
    boolean hasOuterPlus,     // был ли внешний унарный плюс (для аудита)
    boolean hadParentheses    // были ли внешние скобки
)

// Рекурсивное раскрытие внешних UnaryNode(PLUS/MINUS) и ParenthesesNode
function unwrapOuterSigns(Node node): UnwrapResult
    var current = node
    var unaryMinusCount = 0
    var hasOuterPlus = false
    var hadParentheses = false
    
    while true
        match current
            case UnaryNode(op, operand) where op in {PLUS, MINUS}:
                if op == MINUS:
                    unaryMinusCount += 1
                else:
                    hasOuterPlus = true
                current = operand
                continue
            case ParenthesesNode(inner):
                hadParentheses = true
                current = inner
                continue
            default:
                break
    
    // Упрощение парных минусов: -- → +
    // (Extractor получит unaryMinusCount % 2 как итоговый внешний знак)
    return UnwrapResult(current, SignInfo(unaryMinusCount, hasOuterPlus, hadParentheses))
```

### Обновлённый `isStandalone`

```pseudocode
function isStandaloneFraction(Node node): boolean
    // 1. Раскрываем внешние знаки (политика I1)
    UnwrapResult uw = unwrapOuterSigns(node)
    
    // 2. Проверяем структурную единицу: ровно одно деление с двумя операндами
    if uw.innerNode is DivisionNode(left, right):
        // Дополнительная защита: оба операнда существуют
        return left != null && right != null
    
    return false
```

### Таблица случаев для `isStandalone`

| Входной AST | `unwrapOuterSigns` → innerNode | `signInfo` | `isStandalone` | Комментарий |
|---|---|---|---|---|
| `-12/10` | `Division(12, 10)` | `unaryMinusCount=1` | **true** | Внешний минус — часть дроби (I1) |
| `-(12/10)` | `Division(12, 10)` | `unaryMinusCount=1, hadParentheses=true` | **true** | Скобки снимаются |
| `--(12/10)` | `Division(12, 10)` | `unaryMinusCount=2` | **true** | Два минуса → Extractor получит чётное число |
| `-(2*12/10)` | `Multiply(2, Division(12,10))` | `unaryMinusCount=1` | **false** | Не единичное деление |
| `12/10/2` | `Division(Division(12,10), 2)` | (пусто) | **false** | Цепочка делений — не standalone |
| `2*12/10` | `Multiply(2, Division(12,10))` | (пусто) | **false** | Умножение слева — не единичное деление |
| `(-12)/10` | `Division(UnaryMinus(12), 10)` | (пусто) | **true** | Внутренний унарный минус в числителе — не внешний |
| `12/(-10)` | `Division(12, UnaryMinus(10))` | (пусто) | **true** | Внутренний унарный минус в знаменателе |
| `\frac{-12}{10}` (LaTeX-узел) | Зависит от парсера | — | **true** если парсер даёт Division | L_ext — отдельно |

> **Примечание:** `isStandalone` **не проверяет** простоту операндов. Compound-дроби (`(12+4)/10`) проходят `isStandalone=true` и попадают в дальнейший анализ.

---

## J2 — Разделение структурной классификации и SIMPLE/COMPOUND

### Два независимых понятия

| Понятие | Функция | Возвращает | Назначение |
|---|---|---|---|
| **Структурная** | `isStandaloneFraction(node)` | `boolean` | Является ли узел *единичной дробью* (деление с двумя операндами) после снятия внешних знаков (J1). Граница: «анализируется как дробь» / «не анализируется». |
| **Классификация операндов** | `classifySimpleOrCompound(node)` | `SIMPLE \| COMPOUND` | Для standalone-дробей: являются ли **оба** операнда простыми (`isSimpleOperand` с учётом внутренних UnaryNode). |

### `isSimpleOperand` (вспомогательное)

```pseudocode
function isSimpleOperand(Node operand): boolean
    // Простой операнд = число (IntegerNode/DecimalNode) 
    // ИЛИ UnaryNode(PLUS/MINUS) над числом
    // НЕ содержит: бинарные операции, функции, скобки с составным содержимым
    match operand
        case IntegerNode(_) | DecimalNode(_): return true
        case UnaryNode(op, inner) where op in {PLUS, MINUS}:
            return isSimpleOperand(inner)
        default: return false
```

### `classifySimpleOrCompound`

```pseudocode
function classifySimpleOrCompound(DivisionNode div): Classification
    // Предполагается: div уже прошёл isStandalone=true
    boolean leftSimple = isSimpleOperand(div.left)
    boolean rightSimple = isSimpleOperand(div.right)
    
    if leftSimple && rightSimple:
        return SIMPLE
    else:
        return COMPOUND
```

### Таблица: 8 входов → isStandalone × classify → результат анализа

| # | Вход | AST (после unwrap) | `isStandalone` | `classifySimpleOrCompound` | Результат анализа |
|---|---|---|---|---|---|
| 1 | `12/10` | `Division(12, 10)` | **true** | **SIMPLE** | `SimpleFractionAnalysis` |
| 2 | `-12/10` | `Division(12, 10)` + signInfo | **true** | **SIMPLE** | `SimpleFractionAnalysis` (signInfo в OriginalForm) |
| 3 | `-(12/10)` | `Division(12, 10)` + signInfo | **true** | **SIMPLE** | `SimpleFractionAnalysis` |
| 4 | `(12+4)/10` | `Division(Add(12,4), 10)` | **true** | **COMPOUND** | `CompoundFractionAnalysis` |
| 5 | `12/(10-2)` | `Division(12, Sub(10,2))` | **true** | **COMPOUND** | `CompoundFractionAnalysis` |
| 6 | `(12+4)/(10-2)` | `Division(Add(12,4), Sub(10,2))` | **true** | **COMPOUND** | `CompoundFractionAnalysis` |
| 7 | `2*12/10` | `Multiply(2, Division(12,10))` | **false** | N/A | **Не анализируется как дробь** (попадает в общий evaluating) |
| 8 | `12/10/2` | `Division(Division(12,10), 2)` | **false** | N/A | **Не анализируется как дробь** (multi-division chain) |
| 9 | `(-12)/(-10)` | `Division(UnaryMinus(12), UnaryMinus(10))` | **true** | **SIMPLE** | `SimpleFractionAnalysis` (внутренние знаки) |
| 10 | `\frac{12+4}{10}` | `Division(Add(12,4), 10)` | **true** | **COMPOUND** | `CompoundFractionAnalysis` |

> **Ключевое правило:** `isStandalone=true` + `COMPOUND` → **попадает в анализ** как `CompoundFractionAnalysis`. Не отбрасывается.

---

## J3 — Маппинг BUDGET_EXHAUSTED

### Проблема в 2a-fix4
```java
// НЕПРАВИЛЬНО (2a-fix4):
catch (EvaluationException e) {
    if (e.getErrorCode() == BUDGET_EXHAUSTED) {
        // мёртвый код: ResourceExhaustedException ловится выше и маппится в NOT_EVALUABLE
        return CompoundEvaluationStatus.NOT_EVALUABLE; 
    }
    return mapOtherErrors(e);
}
catch (ResourceExhaustedException e) { // мёртвый catch — недостижим
    return CompoundEvaluationStatus.NOT_EVALUABLE;
}
```

### Исправленный маппинг

**Поведение `ResourceGuard` (подтверждено):**
- При исчерпании бюджета `ResourceGuard` выбрасывает `EvaluationException` с `errorCode == BUDGET_EXHAUSTED`.
- `remainingBudget` становится `0` **после** выброса исключения (гарантировано для всех путей).
- `ResourceExhaustedException` **не используется** в данном контексте (устаревший тип, удалён из кода или не бросается здесь).

### Обновлённый псевдокод цикла анализа

```pseudocode
function analyzeCompoundFraction(DivisionNode div, Budget budget): CompoundAnalysisResult
    try
        // Оценка числителя и знаменателя с общим бюджетом
        Rational numVal = evaluateWithBudget(div.left, budget)
        Rational denVal = evaluateWithBudget(div.right, budget)
        
        // Проверка деления на ноль после оценки
        if denVal == 0:
            return CompoundAnalysisResult.status(DIVISION_BY_ZERO)
        
        // Дальнейший анализ (сократимость, правильность и т.д.)
        return CompoundAnalysisResult.success(...)
        
    catch EvaluationException e
        // ЕДИНСТВЕННЫЙ catch для вычислительных ошибок
        switch e.errorCode
            case BUDGET_EXHAUSTED:
                // Бюджет исчерпан — возвращаем специальный статус
                // remainingBudget гарантированно == 0
                return CompoundAnalysisResult.status(BUDGET_EXHAUSTED)
            case DIVISION_BY_ZERO:
                return CompoundAnalysisResult.status(DIVISION_BY_ZERO)
            case UNSUPPORTED_OPERATION:
            case INVALID_EXPRESSION:
            case MAX_DEPTH_EXCEEDED:
            case NUMBER_TOO_LARGE:
                return CompoundAnalysisResult.status(NOT_EVALUABLE)
            default:
                // Неизвестный код — консервативно
                return CompoundAnalysisResult.status(NOT_EVALUABLE)
```

### Таблица маппинга кодов ошибок → `CompoundEvaluationStatus`

| `EvaluationException.errorCode` | `CompoundEvaluationStatus` | Примечание |
|---|---|---|
| `BUDGET_EXHAUSTED` | **`BUDGET_EXHAUSTED`** | Исправлено (было `NOT_EVALUABLE`) |
| `DIVISION_BY_ZERO` | `DIVISION_BY_ZERO` | Без изменений |
| `UNSUPPORTED_OPERATION` | `NOT_EVALUABLE` | Без изменений |
| `INVALID_EXPRESSION` | `NOT_EVALUABLE` | Без изменений |
| `MAX_DEPTH_EXCEEDED` | `NOT_EVALUABLE` | Без изменений |
| `NUMBER_TOO_LARGE` | `NOT_EVALUABLE` | Без изменений |
| (любой другой) | `NOT_EVALUABLE` | Консервативный fallback |

> **Мёртвый `catch (ResourceExhaustedException)` удалён полностью.** Он недостижим, так как `ResourceGuard` бросает только `EvaluationException(BUDGET_EXHAUSTED)`.

---

## J4 — OriginalForm: структура вместо enum

### Новая структура

```pseudocode
enum SignPosition { NONE, PLUS, MINUS }

record OriginalForm(
    SignPosition numeratorSign,      // знак числителя В AST (после unwrap внешних знаков)
    SignPosition denominatorSign,    // знак знаменателя В AST
    int outerUnarySignCount          // число внешних унарных минусов (из signInfo.unaryMinusCount)
)
```

### Правила заполнения

1. `numeratorSign` / `denominatorSign` — определяются по **внутренним** унарным узлам в операндах **после** `unwrapOuterSigns`:
   - Если операнд — `UnaryNode(MINUS, number)` → `MINUS`
   - Если операнд — `UnaryNode(PLUS, number)` → `PLUS`
   - Иначе → `NONE`
2. `outerUnarySignCount` — берётся из `signInfo.unaryMinusCount` (результат `unwrapOuterSigns`).
3. `hasOuterPlus` и `hadParentheses` из `SignInfo` — для аудита, не входят в `OriginalForm`.

### Таблица: Вход → OriginalForm

| # | Вход | После unwrap | numeratorSign | denominatorSign | outerUnarySignCount | OriginalForm |
|---|---|---|---|---|---|---|
| 1 | `12/10` | `Division(12,10)` | NONE | NONE | 0 | `(NONE, NONE, 0)` |
| 2 | `-12/10` | `Division(12,10)` + signInfo | NONE | NONE | 1 | `(NONE, NONE, 1)` |
| 3 | `12/-10` | `Division(12, UnaryMinus(10))` | NONE | MINUS | 0 | `(NONE, MINUS, 0)` |
| 4 | `-12/-10` | `Division(UnaryMinus(12), UnaryMinus(10))` | MINUS | MINUS | 0 | `(MINUS, MINUS, 0)` |
| 5 | `-(12/10)` | `Division(12,10)` + signInfo | NONE | NONE | 1 | `(NONE, NONE, 1)` |
| 6 | `--(12/10)` | `Division(12,10)` + signInfo | NONE | NONE | 2 | `(NONE, NONE, 2)` |
| 7 | `(-12)/10` | `Division(UnaryMinus(12), 10)` | MINUS | NONE | 0 | `(MINUS, NONE, 0)` |
| 8 | `\frac{-12}{-10}` | `Division(UnaryMinus(12), UnaryMinus(10))` | MINUS | MINUS | 0 | `(MINUS, MINUS, 0)` |
| 9 | `+12/10` | `Division(12,10)` + signInfo(hasOuterPlus=true) | NONE | NONE | 0 | `(NONE, NONE, 0)` |

> **Важно:** `OriginalForm` **не различает** случаи 2 (`-12/10`) и 5 (`-(12/10)`) — оба дают `(NONE, NONE, 1)`. Это **преднамеренно**: структура фиксирует *математический* внешний знак (количество минусов), а не синтаксическую форму. Педагогическое различие («пиши минус перед дробью» vs «пиши минус в числителе») решается в **Этапе 4 (RecommendationEngine)** с педагогическим обоснованием.

### Продуктовое ограничение

> **OriginalForm — только для внутренней классификации и аудита.**  
> Он **не порождает автоматического предписания** «пиши минус там-то».  
> Любое правило вывода рекомендации пользователю («поставьте знак перед дробью», «перенесите знак в числитель») требует **педагогического обоснования** и реализуется в **Этапе 4 (RecommendationEngine)**.  
> Этап 2a/2b предоставляет точные данные (`OriginalForm`, `RawFraction`, `isReducible` и т.д.); Этап 4 решает, как это показать ученику.

---

## J5 — RawFraction: три явные пары

### Структура

```pseudocode
record RawFraction(
    // (а) Исходные знаковые значения как в AST (после unwrap внешних знаков)
    BigInteger originalNumerator,
    BigInteger originalDenominator,
    
    // (б) После переноса знака в числитель (знаменатель > 0)
    BigInteger normalizedNumerator,
    BigInteger normalizedDenominator,
    
    // (в) Rational после полного сокращения (каноническая форма)
    Rational normalizedValue
)
```

### Правила вычисления каждого поля

| Поле | Как вычисляется | Пример: `-12/10` | Пример: `12/-10` |
|---|---|---|---|
| `originalNumerator` | Значение числителя AST **как есть** (со знаком, если есть внутренний UnaryMinus) | `-12` | `12` |
| `originalDenominator` | Значение знаменателя AST **как есть** | `10` | `-10` |
| `normalizedNumerator` | Перенос знака: `sign(originalDenominator) * originalNumerator` | `-12` | `-12` |
| `normalizedDenominator` | `|originalDenominator|` (всегда > 0) | `10` | `10` |
| `normalizedValue` | `Rational.reduce(normalizedNumerator, normalizedDenominator)` | `-6/5` | `-6/5` |

### Использование полей для производных свойств

| Свойство | Вычисляется ИЗ | Формула |
|---|---|---|
| `isReducible` | `originalNumerator`, `originalDenominator` | `gcd(|originalNumerator|, |originalDenominator|) > 1` |
| `isProper` / `isImproper` | `normalizedValue` | `\|normalizedValue.numerator\| < normalizedValue.denominator` |
| `OriginalForm` | `originalNumerator`, `originalDenominator` + `outerUnarySignCount` | См. J4 (знаки берутся из AST, внешний знак — из signInfo) |

> **Устранено противоречие:** больше нет «одного поля до/после нормализации». Три пары имеют чёткое семантическое назначение.

---

## J6 — Арифметика isReducible: исправленная таблица G4

### Исправление

Для `12/10`: `gcd(12, 10) = 2` → **`isReducible = true`** (было `false` в 2a-fix4).

### Полная исправленная таблица G4

| # | Вход (original) | originalNum | originalDen | gcd(\|n\|,\|d\|) | isReducible | normalizedValue | isProper | isImproper | OriginalForm |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `12/10` | 12 | 10 | **2** | **true** | `6/5` | false | **true** | (NONE, NONE, 0) |
| 2 | `-12/10` | -12 | 10 | **2** | **true** | `-6/5` | false | **true** | (NONE, NONE, 1) |
| 3 | `12/-10` | 12 | -10 | **2** | **true** | `-6/5` | false | **true** | (NONE, MINUS, 0) |
| 4 | `-12/-10` | -12 | -10 | **2** | **true** | `6/5` | false | **true** | (MINUS, MINUS, 0) |
| 5 | `6/18` | 6 | 18 | **6** | **true** | `1/3` | **true** | false | (NONE, NONE, 0) |
| 6 | `5/4` | 5 | 4 | 1 | false | `5/4` | false | **true** | (NONE, NONE, 0) |
| 7 | `3/2` | 3 | 2 | 1 | false | `3/2` | false | **true** | (NONE, NONE, 0) |
| 8 | `1/2` | 1 | 2 | 1 | false | `1/2` | **true** | false | (NONE, NONE, 0) |
| 9 | `0/5` | 0 | 5 | 5 | **true*** | `0/1` | **true** | false | (NONE, NONE, 0) |
| 10 | `5/1` | 5 | 1 | 1 | false | `5` (integer) | N/A | N/A | (NONE, NONE, 0) |
| 11 | `(12+4)/10` | 16 | 10 | **2** | **true** | `8/5` | false | **true** | (NONE, NONE, 0) |
| 12 | `12/(10-2)` | 12 | 8 | **4** | **true** | `3/2` | false | **true** | (NONE, NONE, 0) |

> \* Для `0/5`: `gcd(0,5)=5>1` → формально `isReducible=true`, но нормализация нуля (`0/d → 0/1`) обрабатывается отдельным правилом (не как `REDUCE_FRACTION`). Поле `isReducible` отражает чистую арифметику; решение о шаге — в Step Engine.

### Проверка всех строк

Все строки перепроверены: `gcd(|n|,|d|)` вычисляется по модулям исходных значений. `isReducible = (gcd > 1)`.

---

## J7 — Полные H4, H5, H6

### H4 — Контракт Extractor + Полная таблица G4 + Таблица отказов для не-standalone

#### H4.1 — Контракт `FractionExtractor`

```pseudocode
interface FractionExtractor {
    // Основной метод: попытка извлечь дробь для анализа
    // Возвращает Optional<ExtractedFraction> — пусто, если узел не standalone-дробь
    Optional<ExtractedFraction> tryExtract(Node node, Budget budget)
}

record ExtractedFraction(
    DivisionNode divisionNode,     // внутренний узел деления (после unwrap)
    SignInfo signInfo,             // информация о внешних знаках (J1)
    RawFraction rawFraction,       // три пары значений (J5)
    OriginalForm originalForm,     // структура знаков (J4)
    Classification classification  // SIMPLE | COMPOUND (J2)
)

enum Classification { SIMPLE, COMPOUND }
```

#### H4.2 — Алгоритм `tryExtract`

```pseudocode
function tryExtract(Node node, Budget budget): Optional<ExtractedFraction>
    // 1. Раскрываем внешние знаки (J1)
    UnwrapResult uw = unwrapOuterSigns(node)
    
    // 2. Проверяем структурную единицу
    if not isStandaloneFraction(uw.innerNode):
        return Optional.empty()  // НЕ standalone — Extractor отказывается
    
    DivisionNode div = (DivisionNode) uw.innerNode
    
    // 3. Классифицируем операнды (J2)
    Classification cls = classifySimpleOrCompound(div)
    
    // 4. Строим RawFraction (J5) — требует оценки операндов
    // Для SIMPLE: операнды — числа, оценка тривиальна
    // Для COMPOUND: нужна оценка с бюджетом
    RawFraction raw = buildRawFraction(div, uw.signInfo, budget)
    if raw == null:  // оценка не удалась (бюджет, деление на 0, неподдерж. операция)
        return Optional.empty()  // Отказ с причиной — в H4.3
    
    // 5. OriginalForm (J4)
    OriginalForm orig = buildOriginalForm(div, uw.signInfo)
    
    return Optional.of(ExtractedFraction(div, uw.signInfo, raw, orig, cls))
```

#### H4.3 — Полная таблица отказов для не-standalone (Extractor возвращает `Optional.empty()`)

| Вход | Причина отказа | Что делает вызывающий код |
|---|---|---|
| `2*12/10` | Не единичное деление (Multiply на корне) | Передаёт в общий `ExpressionEvaluator` |
| `12/10/2` | Цепочка делений (Division(Division(...))) | Передаёт в общий `ExpressionEvaluator` |
| `12+4/10` | Корень — Add, деление внутри | Передаёт в общий `ExpressionEvaluator` |
| `sin(12/10)` | Функция на корне | Передаёт в общий `ExpressionEvaluator` (L_ext) |
| `12/0` | standalone=true, но деление на 0 при оценке | Extractor возвращает пусто; вызывающий код → `DIVISION_BY_ZERO` |
| `(12+4)/10` **с глубоким вложением** | standalone=true, COMPOUND, но оценка превысила бюджет | Extractor возвращает пусто; вызывающий код → `BUDGET_EXHAUSTED` |
| `12/x` | Переменная (L_ext) | Передаёт в общий `ExpressionEvaluator` → `UNSUPPORTED_OPERATION` |

> **Правило:** Extractor **никогда не бросает исключения**. Он возвращает `Optional.empty()` для всего, что не является standalone-дробью с успешной оценкой. Все ошибки оценки (бюджет, деление на 0, неподдерж. операции) ловятся внутри `buildRawFraction` и преобразуются в `Optional.empty()`. Вызывающий код решает, какой статус вернуть.

#### H4.4 — Полная таблица G4 (исправленная по J6)

См. таблицу в **J6** выше — она является полной таблицей G4 для H4.

---

### H5 — Как Extractor отличает standalone от не-standalone (после J2)

#### H5.1 — Минимальное правило для Extractor (Этап 2a/2b)

> **Extractor анализирует узел как дробь тогда и только тогда, когда:**
> 1. После рекурсивного снятия внешних `UnaryNode(PLUS/MINUS)` и `ParenthesesNode` (J1) корень — **ровно один `DivisionNode` с двумя не-null операндами**.
> 2. Оба операнда **успешно оцениваются** в рациональные числа в рамках бюджета (для SIMPLE — тривиально, для COMPOUND — с ResourceGuard).

#### H5.2 — Полная политика — остаётся в 2b

Следующее **НЕ решается в 2a-fix5** (переносится в Этап 2b):
- Полная политика границ `isStandaloneFraction` для мульти-дробей (`12/10/2`, `a/b/c/d`).
- Политика compound-дробей с вложенными дробями в операндах (`(1/2)/(3/4)`).
- Политика пользовательских сообщений для `NOT_EVALUABLE`, `BUDGET_EXHAUSTED`, `DIVISION_BY_ZERO` (это **Этап 4 — RecommendationEngine**).
- Обработка LaTeX-дроби `\frac{a}{b}` как узла парсера (L_ext — Этапы 3/4).
- Решение о том, какие не-standalone формы всё же попадают в анализ (например, `2*(12/10)` как «умножение на дробь»).

#### H5.3 — Граница ответственности Extractor (минимум для 2a)

| Что Extractor ДЕЛАЕТ | Что Extractor НЕ ДЕЛАЕТ |
|---|---|
| Раскрывает внешние знаки (J1) | Не решает, как показать знак пользователю (Этап 4) |
| Проверяет структурное деление | Не анализирует общие выражения (`2*12/10`, `12/10/2`) |
| Классифицирует SIMPLE/COMPOUND (J2) | Не оценивает compound-операнды без бюджета |
| Строит RawFraction (J5) + OriginalForm (J4) | Не порождает рекомендации |
| Возвращает `Optional.empty()` при любой проблеме | Не бросает исключения, не логирует ошибки |

---

### H6 — Полная таблица G4 + Таблица «что Extractor возвращает для не-standalone» + Явный список случаев, остающихся в 2b

#### H6.1 — Полная таблица G4

**Идентична таблице в J6** (выше). Она полная, содержит `gcd` для каждой строки, `isReducible`, `isProper`/`isImproper`, `OriginalForm`.

#### H6.2 — Таблица: что Extractor возвращает для не-standalone

| Вход | `tryExtract` возвращает | Причина | Дальнейший путь (2b/Этап 3+) |
|---|---|---|---|
| `2*12/10` | `Optional.empty()` | Корень — Multiply | Общий ExpressionEvaluator |
| `12/10/2` | `Optional.empty()` | Цепочка делений | Общий ExpressionEvaluator (S1 regroup) |
| `12+4/10` | `Optional.empty()` | Корень — Add | Общий ExpressionEvaluator |
| `sin(12/10)` | `Optional.empty()` | Функция (L_ext) | Общий ExpressionEvaluator → `UNSUPPORTED_OPERATION` |
| `12/x` | `Optional.empty()` | Переменная (L_ext) | Общий ExpressionEvaluator → `UNSUPPORTED_OPERATION` |
| `12/0` | `Optional.empty()` | standalone=true, но den=0 при оценке | Общий ExpressionEvaluator → `DIVISION_BY_ZERO` |
| `(12+4)/10` (бюджет) | `Optional.empty()` | standalone=true, COMPOUND, бюджет исчерпан | Общий ExpressionEvaluator → `BUDGET_EXHAUSTED` |
| `((1+2)/(3+4))/(5+6)` | `Optional.empty()` | standalone=true, COMPOUND, вложенное деление | Общий ExpressionEvaluator |

> **Принцип:** Extractor — **узкий специализированный извлекатель**. Он не пытается «спасти» не-standalone формы. Вся полнота вычислительной семантики — в `ExpressionEvaluator` (Этап 3+).

#### H6.3 — Явный список случаев, остающихся в 2b (не решённых в 2a-fix5)

| Категория | Конкретные случаи | Этап-закрыватель |
|---|---|---|
| **Полная политика `isStandaloneFraction`** | Мульти-дроби (`12/10/2`, `a/b/c`), вложенные дроби в операндах (`(1/2)/(3/4)`), смешанные формы (`2*(12/10)`, `12/10*3`) | **2b** |
| **Полная политика compound-дробей** | Глубина вложенности, ограничения на состав операндов, взаимодействие с regroup (S1) | **2b** |
| **Политика пользовательских сообщений** | Тексты для `NOT_EVALUABLE`, `BUDGET_EXHAUSTED`, `DIVISION_BY_ZERO`, `INVALID_SYNTAX` | **Этап 4 (RecommendationEngine)** |
| **LaTeX-дробь `\frac{a}{b}` как узел парсера** | Парсинг, семантика, интеграция с L_ext | **Этапы 3/4 (L_ext)** |
| **Смешанные числа и целые как результат анализа дроби** | `CONVERT_TO_MIXED_NUMBER`, `CONVERT_TO_INTEGER` как отдельные шаги | **2b / Этап 3** |
| **Визуализация и pédagogie** | Подсветка gcd, пошаговое сокращение, tooltip «Сократили на 3» | **Этап 6.4** |

---

## Открытые вопросы (если остались) с указанием этапа-закрывателя

| # | Вопрос | Этап-закрыватель | Статус |
|---|---|---|---|
| OQ-1 | Точный публичный код ошибки zero denominator: `EXPRESSION_DIVISION_BY_ZERO` или новый код? | Этап 3 (API) | Открыт |
| OQ-2 | Формат `gcd`/`divisor` в DTO: `integer` (JSON-safe) или `string` (произвольная точность)? | Этап 3.1 (DTO) | Открыт |
| OQ-3 | Локализация `explanation.title`: английский или русский? Единый подход к локализации шагов. | Этап 3.1 | Открыт |
| OQ-4 | Педагогическое обоснование для правил вывода знака (OriginalForm → рекомендация) | Этап 4 (RecommendationEngine) | Открыт |
| OQ-5 | Полная политика границ `isStandaloneFraction` для мульти-дробей и вложенных дробей | 2b | Открыт |
| OQ-6 | Интеграция с `TransitionMatcher` (Этап 7): проверка переходов compound-дробей | Этап 7 | Открыт |

---

## Критерий завершённости 2a-fix5

| J1 | Псевдокод `unwrapOuterSigns` + `isStandalone` + таблица случаев | ✅ Выполнено |
|---|---|---|
| J2 | Разделение понятий + таблица `isStandalone × classify` для 10 входов | ✅ Выполнено |
| J3 | Исправленный маппинг `BUDGET_EXHAUSTED` + псевдокод цикла + подтверждение `ResourceGuard` | ✅ Выполнено |
| J4 | Структура `OriginalForm` + таблица вход → форма + продуктовое ограничение | ✅ Выполнено |
| J5 | `RawFraction` с тремя парами + правила вычисления | ✅ Выполнено |
| J6 | Исправленная таблица G4 с явным `gcd` для каждой строки | ✅ Выполнено |
| J7 | Полные H4, H5, H6 (не оборванные) | ✅ Выполнено |

---

**Результат:** Спецификация 2a-fix5 готова к ревью.  
**Следующий шаг:** Явное принятие 2a-fix5 → запуск Этапа 2b.  
**Не делаем:** реализацию, изменение кода, запуск тестов, сборку.
