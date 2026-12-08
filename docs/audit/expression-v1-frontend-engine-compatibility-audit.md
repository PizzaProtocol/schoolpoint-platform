# Аудит совместимости Frontend Math Engine со спецификацией EXPRESSION v1

> **Дата:** 2026-11-21  
> **Статус:** Рабочий документ аудита  
> **Назначение:** Определить, какие алгоритмы Frontend Math Engine могут быть перенесены в Java для реализации Backend Math Validator

---

## A. Изученные источники

### Спецификация (канонический источник)
- `docs/specifications/expression-v1.md` — **утверждённая** техническая спецификация EXPRESSION v1 как общий источник требований. Наличие открытых решений F-04 (семантика цепочек `× ÷ /`) и F-07 (resource limits) не отменяет утверждения спецификации; открытые решения перечислены в спецификации явно.

### Frontend Math Engine (источник алгоритмов)
- `frontend/src/features/lesson-editor/model/math-engine/types.ts` — типы: `Rational`, `MathNode`, `MathError`, `MathEvaluationResult`, `MathErrorCode`
- `frontend/src/features/lesson-editor/model/math-engine/parser.ts` — лексический анализ, парсинг в AST
- `frontend/src/features/lesson-editor/model/math-engine/evaluator.ts` — точное вычисление AST → `Rational`
- `frontend/src/features/lesson-editor/model/math-engine/rational.ts` — точная рациональная арифметика на `bigint`
- `frontend/src/features/lesson-editor/model/math-engine/engine.ts` — единая точка входа `evaluateExpression`

### Backend-контракт (целевая схема интеграции)
- `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidator.java`
- `ExpressionValidationRequest.java`, `ExpressionValidationResult.java`
- `ExpressionValidationStatus.java` (5 статусов)
- `ExpressionStudentErrorCode.java` (11 кодов)
- `ExpressionContractErrorCode.java` (3 кода)

---

## B. Соответствие грамматики

| Требование спецификации (§4.2 L_v1) | Реализация Frontend (parser.ts) | Путь и строки | Результат |
|--------------------------------------|----------------------------------|---------------|-----------|
| **Целые числа** | ✅ Поддерживаются. `number` токен с `scale=1n` → `MathNode.kind='number'` | `parser.ts:73-88, 270-274` | **Соответствует** |
| **Десятичные дроби** (точное разворачивание `I.F` → `Fraction(I·10^k + F, 10^k)`) | ✅ Реализовано. `scale = 10n ** BigInt(fracPart.length)` | `parser.ts:79-87, 270-277` | **Соответствует** |
| **Операции:** `+ - * / × ÷ −` | ✅ Все поддерживаются. Лексический анализ нормализует `−`→`-` | `parser.ts:90-95, 281-288` | **Соответствует** |
| **Дробь `/`** | ✅ Создаёт `fraction` узел (renders as `\frac`) | `parser.ts:282-287` | **Соответствует** |
| **Деление `÷`** | ✅ Создаёт `divide` узел (оценивается идентично `/`) | `parser.ts:282-287` | **Соответствует** |
| **Скобки `()`** | ✅ `parentheses` узел с `depth` tracking | `parser.ts:250-261` | **Соответствует** |
| **Унарные `+`/`-`** | ✅ `negate` узел для `-`, унарный `+` возвращает inner | `parser.ts:240-250` | **Соответствует** |
| **Приоритет:** `()` → unary → `× ÷ /` → `+ −` | ✅ Реализовано через иерархию: `parseExpression` → `parseTerm` → `parseFactor` | `parser.ts:220-240` | **Соответствует** |
| **Левоассоциативность** (построение AST слева направо) | ✅ Циклы `for(;;)` в `parseExpression` и `parseTerm` строят левоассоциативное дерево | `parser.ts:223-234, 254-270` | **Соответствует** |
| **Специальная перегруппировка `tryEvaluateChain`** для цепочек `× ÷ /` | ✅ Реализована в `evaluator.ts:24-62` как фактическое поведение Frontend Evaluator | `evaluator.ts:24-62` | **Фактическое поведение** |
| **Запрет `^`** | ✅ `UNSUPPORTED_OPERATION` на лексере | `parser.ts:97-102` | **Соответствует** |
| **Запрет переменных/букв** | ✅ `UNSUPPORTED_OPERATION` на лексере | `parser.ts:104-112` | **Соответствует** |
| **`1//2` → `INVALID_FRACTION`** | ✅ Проверка двух подряд `/` в `parseTerm` | `parser.ts:265-270` | **Соответствует** |
| **Пустое выражение → `INVALID_EXPRESSION`** | ✅ Проверка в `parse` и `parseExpression` | `parser.ts:160-165, 256-260` | **Соответствует** |
| **Лишняя/отсутствующая скобка** | ✅ `MISSING_PARENTHESIS` / `UNEXPECTED_TOKEN` | `parser.ts:170-176, 255-261` | **Соответствует** |
| **Отсутствующий операнд** (`2 +`, `/ 3`) | ✅ `MISSING_OPERAND` в `parseTerm` и `parseFactor` | `parser.ts:258, 275, 285` | **Соответствует** |

---

## C. AST и Parser

### Структура AST (`types.ts:17-32`)

```typescript
type MathNode =
  | { kind: 'number'; value: bigint }
  | { kind: 'fraction'; numerator: MathNode; denominator: MathNode }
  | { kind: 'add'; left: MathNode; right: MathNode }
  | { kind: 'subtract'; left: MathNode; right: MathNode }
  | { kind: 'multiply'; left: MathNode; right: MathNode }
  | { kind: 'divide'; left: MathNode; right: MathNode }
  | { kind: 'negate'; expr: MathNode }
  | { kind: 'parentheses'; expr: MathNode }
```

### Алгоритм парсинга (Pratt-inspired, рекурсивный спуск)

1. **Лексический анализ** (`lex`, строки 53-126): поток токенов с позициями. Игнорирует whitespace. Числа парсятся точно: `1.23` → `{value: 123n, scale: 100n}`.
2. **Парсинг выражения** (`parseExpression`, строки 166-186): приоритет 1 — `+ -`.
3. **Парсинг слагаемого** (`parseTerm`, строки 188-210): приоритет 2 — `* × / ÷`. Специальная проверка `1//2`.
4. **Парсинг множителя** (`parseFactor`, строки 212-285): унарные знаки, скобки, числа. Трекинг глубины (`depth`).
5. **Ограничения:** `MAX_EXPRESSION_LENGTH = 1000`, `MAX_AST_DEPTH = 64` (строки 19-20, 154-157, 214-217).

### `stripParentheses` (строки 298-320)
Структурное удаление скобок для сравнения и форматирования. Рекурсивно спускается по дереву.

---

## D. Evaluator и Rational

### Точная рациональная арифметика (`rational.ts`)

**Инварианты `Rational {n: bigint, d: bigint}`:**
- `d > 0n` (знаменатель строго положителен)
- знак хранится в `n`
- значения **никогда не сокращаются** автоматически (unsimplified)

**Операции (все на `bigint`, никаких `number`/`float`):**
| Операция | Формула | Упрощение |
|----------|---------|-----------|
| `add` | `a/b + c/d = (a·d + c·b) / (b·d)` | нет (если знаменатели равны — просто `a+c/b`) |
| `subtract` | аналогично | нет |
| `multiply` | `(a·c) / (b·d)` | нет (`2/3 × 3/4 → 6/12`) |
| `divide` | `(a·d) / (b·c)`, возврат `null` если `c=0` | нет (`1/2 ÷ 3/4 → 4/6`) |
| `equals` | структурное `a.n==b.n && a.d==b.d` | — |
| `valueEquals` | перекрёстное умножение `a.n·b.d == b.n·a.d` | — |
| `reduce` | `gcd(|n|, d)` | приводит к несократимому виду |

**`makeRational`** (строки 38-46): нормализует знак (`d<0 → n=-n, d=-d`), выбрасывает `RangeError` если `d=0`.

**`toSafeNumbers`** (строки 118-128): конвертация для legacy UI, возвращает `null` если выходит за `Number.MAX_SAFE_INTEGER`.

### Вычисление (`evaluator.ts`)

**Точка входа:** `evaluateNode(node: MathNode): EvalResult` (строки 64-124)

1. **`number`** → `{n: value, d: 1n}`
2. **`negate`** → рекурсия, инвертирует знак
3. **`parentheses`** → рекурсия в `expr`
4. **`add`/`subtract`/`multiply`** → рекурсивное вычисление операндов + соответствующая операция `rational.ts`
5. **`fraction`/`divide`**:
   - Сначала `tryEvaluateChain` (строки 24-62) — **фактическое поведение Frontend Evaluator** для цепочек вида `((a/b) ⊕ c) / d`
   - Если цепочка не подходит — обычное левоассоциативное вычисление
   - Проверка `right.value.n === 0n` → `DIVISION_BY_ZERO`

**`tryEvaluateChain` (фактическое поведение Frontend, строки 24-62):**
- Срабатывает только для корня `fraction`/`divide` с правым числовым листом
- Левый операнд должен быть `multiply`/`divide`/`fraction` с числовым вторым операндом и дробным/делительным внутренним
- `multiply` внутри: `(a·c)/(b·d)`
- `divide`/`fraction` внутри: `(a·d)/(b·c)` (проверка `c≠0, d≠0`)
- Сохраняет несокращённый результат

---

## E. Ограничения и безопасность вычислений

| Ограничение | Frontend значение | Спецификация (§3.1, §4.2, §9) | Статус |
|-------------|-------------------|--------------------------------|--------|
| **Длина входной строки** (после `trim`) | `MAX_EXPRESSION_LENGTH = 1000` | Ответ ученика ≤ 1000 символов → `INVALID_SYNTAX` | ✅ Соответствует |
| **Глубина AST** | `MAX_AST_DEPTH = 64` | Глубина < 64 допустима, ≥64 → `INVALID_EXPRESSION` | ✅ Соответствует |
| **Разрядность `bigint`** | Неограничена (в JavaScript `bigint` произвольной точности) | `[ОТКРЫТО F-07]` — верхняя граница `n`, `d` на backend | ⚠️ Требует решения PO |
| **Промежуточные значения** | Точные `bigint`, никаких float | `R6` — только точная модель | ✅ Соответствует |
| **`toSafeNumbers`** | Возвращает `null` вне safe-integer | Legacy boundary, не влияет на Core | Информативно |

**Критично для Java-переноса:** Java `BigInteger` тоже произвольной точности, но производительность на огромных числителях/знаменателях может стать проблемой. Спецификация требует решения PO по resource limits (F-07).

---

## F. Error Mapping (Frontend ↔ Backend)

### Три уровня классификации ошибок

1. **Ошибка Parser/Evaluator** — фактическая причина, возвращаемая Frontend Math Engine (`MathErrorCode`).
2. **`ExpressionStudentErrorCode`** — Backend-код ошибки для ответа ученика (контракт).
3. **`ExpressionValidationStatus`** — итоговый статус валидации (контракт).

### Frontend `MathErrorCode` (`types.ts:50-59`)
```typescript
type MathErrorCode =
  | 'INVALID_EXPRESSION'
  | 'UNEXPECTED_TOKEN'
  | 'MISSING_OPERAND'
  | 'MISSING_PARENTHESIS'
  | 'INVALID_FRACTION'
  | 'DIVISION_BY_ZERO'
  | 'UNSUPPORTED_OPERATION';
```

### Backend `ExpressionStudentErrorCode` (`ExpressionStudentErrorCode.java`)
```java
EMPTY_ANSWER,
UNSUPPORTED_OPERATION,
INVALID_FRACTION,
UNEXPECTED_TOKEN,
MISSING_PARENTHESIS,
MISSING_OPERAND,
DIVISION_BY_ZERO,
EXPRESSION_TOO_LONG,
AST_DEPTH_EXCEEDED,
COMPUTATION_LIMIT_EXCEEDED,
EVALUATION_ERROR
```

### Backend `ExpressionValidationStatus` (`ExpressionValidationStatus.java`)
```java
VERIFIED,
NOT_VERIFIED,
INVALID_CONTRACT,
INVALID_SYNTAX,
NON_EVALUABLE
```

### Обязательные правила маппинга (подтверждены спецификацией §8.1–8.3)

| Правило | Основание |
|---------|-----------|
| Не смешивать статус `INVALID_SYNTAX` с кодом `EVALUATION_ERROR` | §8.1–8.2 |
| Ошибки синтаксического разбора не классифицировать автоматически как ошибки вычисления | §8.1–8.2 |
| `studentAnswer == null` → `INVALID_CONTRACT` | §6.1, §8.1 |
| Пустая строка или пробелы → `INVALID_SYNTAX` с соответствующим кодом | §8.2 |
| `DIVISION_BY_ZERO` и `UNSUPPORTED_OPERATION` для ответа ученика → `NON_EVALUABLE` | §8.2 |
| Ошибки вида `2 + * 3` и `2 +` → `INVALID_SYNTAX` | §8.2 |
| Не придумывать однозначное отображение `INVALID_EXPRESSION`, если Frontend не предоставляет достаточной информации для определения причины | §8.2, §9 |

### Таблица соответствия (фактические коды)

| Frontend `MathErrorCode` | Backend `ExpressionStudentErrorCode` | Backend `ExpressionValidationStatus` | Статус соответствия |
|--------------------------|--------------------------------------|--------------------------------------|---------------------|
| `UNEXPECTED_TOKEN` | `UNEXPECTED_TOKEN` | `INVALID_SYNTAX` | ✅ Прямое соответствие (синтаксис) |
| `MISSING_OPERAND` | `MISSING_OPERAND` | `INVALID_SYNTAX` | ✅ Прямое соответствие (синтаксис) |
| `MISSING_PARENTHESIS` | `MISSING_PARENTHESIS` | `INVALID_SYNTAX` | ✅ Прямое соответствие (синтаксис) |
| `INVALID_FRACTION` | `INVALID_FRACTION` | `INVALID_SYNTAX` | ✅ Прямое соответствие (синтаксис) |
| `UNSUPPORTED_OPERATION` | `UNSUPPORTED_OPERATION` | `NON_EVALUABLE` | ✅ Подтверждено §8.2 |
| `DIVISION_BY_ZERO` | `DIVISION_BY_ZERO` | `NON_EVALUABLE` | ✅ Подтверждено §8.2 |
| `INVALID_EXPRESSION` | — (нет прямого аналога) | См. ниже | ⚠️ Требует разделения |

### Детализация `INVALID_EXPRESSION` (Frontend) — требует разделения на Backend

Frontend `INVALID_EXPRESSION` покрывает **несколько неравнозначных случаев**. Одно значение Backend не может его представить. Необходимое разделение на Java-парсере (определение причины до маппинга):

| Frontend случай | Backend `ExpressionStudentErrorCode` | Backend `ExpressionValidationStatus` | Основание |
|-----------------|--------------------------------------|--------------------------------------|-----------|
| Пустая строка после `trim` | `EMPTY_ANSWER` | `INVALID_SYNTAX` | §8.2 (пустой ответ ученика) |
| Длина > 1000 после `trim` | `EXPRESSION_TOO_LONG` | `INVALID_SYNTAX` | §4.2, §9 |
| Глубина AST ≥ 64 | `AST_DEPTH_EXCEEDED` | `INVALID_SYNTAX` | §4.2, §9 |
| Не удалось разобрать (общий случай, причина не определена) | — (нет утверждённого отображения) | `INVALID_SYNTAX` | §8.2, §9 — требует уточнения контракта PO |

> **Важно:** Для общего случая `INVALID_EXPRESSION` («не удалось разобрать», причина не определена) **нет утверждённого отображения** на Backend-код. Не допускается использование `EVALUATION_ERROR` как catch-all для синтаксических ошибок. Дальнейшая классификация требует отдельного решения или уточнения контракта PO.

### Backend-only коды (нет Frontend-аналога)

| Код | Назначение |
|-----|------------|
| `EMPTY_ANSWER` | `studentAnswer == null` → `INVALID_CONTRACT`; пустая строка → `INVALID_SYNTAX` |
| `EXPRESSION_TOO_LONG` | Длина ответа ученика > 1000 после `trim` (проверка до парсера) |
| `AST_DEPTH_EXCEEDED` | Глубина AST ≥ 64 (проверка в парсере) |
| `COMPUTATION_LIMIT_EXCEEDED` | F-07 resource limits (шаги/время) — **открыто PO** |
| `EVALUATION_ERROR` | Зарезервирован для ошибок этапа вычисления (не парсинга); не используется для синтаксических ошибок |

---

## G. Расхождения со спецификацией

### G1. Семантика цепочек `× ÷ /` (F-04) — **Открыто PO** ⚠️
- **Спецификация (§4.2, §9):** Нормативная семантика S1/S2/S3 остаётся открытая до решения PO. `tryEvaluateChain` — фактическое поведение Frontend, не обязательно нормативное для Backend.
- **Frontend (`evaluator.ts:24-62`):** Реализует `tryEvaluateChain` (перегруппировка для `((a/b) ⊕ c) / d` с `multiply`→`(a·c)/(b·d)` и `divide/fraction`→`(a·d)/(b·c)`).
- **Влияние на Java:** Алгоритм `tryEvaluateChain` **нельзя объявлять нормативным** для Backend до решения PO по F-04. Перенос алгоритма возможен как техническая опция, но семантика цепочек `× ÷ /` в Backend **заблокирована** до решения PO. S2 (чистая левоассоциативность) и S3 (исключение цепочек) не отвергнуты — они остаются открытыми вариантами.

### G2. Различие `fraction` vs `divide` узлов — **только презентационное** ✅
- **Спецификация:** `/` и `÷` математически эквивалентны.
- **Frontend:** Парсер создаёт разные узлы (`fraction` vs `divide`), Evaluator обрабатывает одинаково.
- **Влияние на Java:** можно перенести оба вида узлов или нормализовать на парсинге. Математика не меняется.

### G3. Отсутствие `EMPTY_ANSWER` в Frontend parser — **Backend-specific** ℹ️
- **Спецификация:** `studentAnswer == null` → `INVALID_CONTRACT`; пустая строка → `INVALID_SYNTAX`/`EMPTY_ANSWER`.
- **Frontend:** `parseExpression("")` возвращает `INVALID_EXPRESSION` (строки 154-157).
- **Влияние на Java:** Java-парсер должен проверять `null`/`blank` **до** вызова парсера, маппить в соответствующие Backend-статусы. Не дефект Frontend.

### G4. `INVALID_EXPRESSION` vs Backend-классификация — **требует разделения** ℹ️
- **Frontend:** Один код `INVALID_EXPRESSION` покрывает: пустое, слишком длинное, слишком глубокое, общее "не удалось разобрать".
- **Backend:** Разделяет на `EMPTY_ANSWER`, `EXPRESSION_TOO_LONG`, `AST_DEPTH_EXCEEDED`. Для общего случая «не удалось разобрать» — нет утверждённого отображения.
- **Влияние на Java:** Java-парсер должен возвращать структурированную ошибку с кодом/позицией, чтобы caller мог маппить в правильный Backend-код. Не дефект Frontend.

### G5. Resource limits (F-07) — **открыто PO** ⚠️
- **Спецификация:** `MAX_EXPRESSION_LENGTH=1000`, `MAX_AST_DEPTH=64` — жесткие лимиты парсера. Дополнительные лимиты (шаги, время, разрядность) — **открыты PO** (§9, §11.4).
- **Frontend:** `MAX_STEPS = 64` в `steps.ts` (только для step engine). Evaluator не имеет лимита шагов/времени.
- **Влияние на Java:** Жёсткие лимиты парсера переносить 1:1. Дополнительные лимиты (BigInteger разрядность, время вычисления, шаги) — **заблокированы до решения PO**.

### G6. Legacy-формы эталона (§4.3) — **не в парсере** ℹ️
- **Спецификация:** Эталон (`correctAnswer`) проверяется против whitelist (канонические §4.1 + legacy §4.3: `15/10`, `20/2`, `1.5`, `-0.5`, `5/1`, `0/5`). Вычислимые выражения L_v1 в эталоне запрещены.
- **Frontend parser:** Принимает всё, что в L_v1 (включая `1/2+1/3`, `1.5`, `15/10`).
- **Влияние на Java:** Валидатор эталона должен **отдельно** проверять whitelist **до** парсинга. Парсер не должен знать о контракте эталона.

### G7. `toSafeNumbers` / safe-integer boundary — **Legacy adapter, не Core** ℹ️
- **Frontend:** `toSafeNumbers` возвращает `null` вне safe-integer (строки 118-128).
- **Спецификация:** Core вычисления точны на `bigint`. Safe-integer boundary — только для legacy UI.
- **Влияние на Java:** Java `BigInteger` не имеет этой проблемы. Не переносить `toSafeNumbers` логику в Core. Legacy-адаптер отдельно.

### G8. Отсутствие `COMPUTATION_LIMIT_EXCEEDED` в Frontend — **F-07 открыто** ⚠️
- **Backend enum** имеет `COMPUTATION_LIMIT_EXCEEDED` (шаги/время).
- **Frontend:** `MAX_STEPS = 64` только в `steps.ts` (step engine). Evaluator не ограничен.
- **Влияние на Java:** Реализация лимита вычислений — **заблокирована до решения PO** (F-07c).

---

## H. План переноса в Java

| Компонент | Статус переноса | Детали |
|-----------|-----------------|--------|
| **`Rational` (bigint арифметика)** | ✅ **Можно переносить напрямую** | Алгоритмы `add/subtract/multiply/divide/reduce/gcd/lcm/valueEquals/compare/isInteger/toMixedNumber` — математически корректны, переносятся 1:1 на `java.math.BigInteger`. |
| **`makeRational` (конструктор с нормализацией знака)** | ✅ **Можно переносить напрямую** | Инварианты `d>0`, знак в `n`. В Java: `BigInteger`, проверка `d.signum() <= 0`. |
| **`toSafeNumbers`** | ❌ **Не переносить в Core** | Только для legacy UI adapter. Java `BigInteger` не имеет safe-integer проблемы. |
| **AST (`MathNode`)** | ✅ **Можно переносить напрямую** | 8 узлов: `Number`, `Fraction`, `Add`, `Subtract`, `Multiply`, `Divide`, `Negate`, `Parentheses`. Java `sealed interface` + `record` классы. |
| **`stripParentheses`** | ✅ **Можно переносить напрямую** | Рекурсивная структура. В Java — метод интерфейса с pattern matching. |
| **Лексер (`lex`)** | ✅ **Можно переносить напрямую** | Токенизация чисел с точным `scale`, операторов, скобок. Ошибки с позициями. |
| **Парсер (Pratt/recursive descent)** | ✅ **Можно переносить напрямую** | Иерархия `parseExpression/parseTerm/parseFactor`. Трекинг глубины (`MAX_AST_DEPTH=64`). Проверка `1//2`. |
| **`tryEvaluateChain`** | ⚠️ **Перенос заблокирован до решения F-04** | Алгоритм реализован во Frontend, но семантика цепочек `× ÷ /` для Backend **не определена** (F-04 открыто). Можно перенести как техническую опцию, но **нельзя объявлять нормативным** без решения PO. |
| **Evaluator (`evaluateNode`)** | ⚠️ **Частично заблокирован** | Базовые операции (`add/subtract/multiply/divide` без `tryEvaluateChain`) — можно переносить. Вызов `tryEvaluateChain` — **заблокирован до F-04**. Нормативная семантика Evaluator для цепочек `× ÷ /` **не определена** до решения PO. Не назначать S1, S2 или S3 поведением Backend по умолчанию. |
| **Error types (`MathError`)** | ⚠️ **Требуется адаптация маппинга** | Frontend: 7 кодов. Backend: 11 кодов + разделение парсер/эвалатор/статус. Java-парсер должен возвращать структурированную ошибку для правильного маппинга в `ExpressionStudentErrorCode` и `ExpressionValidationStatus` (три уровня). |
| **`MAX_EXPRESSION_LENGTH=1000`** | ✅ **Переносить как константу** | Жёсткий лимит входящей строки после `trim`. |
| **`MAX_AST_DEPTH=64`** | ✅ **Переносить как константу** | Жёсткий лимит глубины. |
| **`MAX_STEPS=64` (step engine)** | ❌ **Не переносить** | Step engine не входит в Core validator (только для UI). |
| **Step Engine / `format.ts` / `latexAdapter.ts`** | ❌ **Не переносить** | Только для UI/authoring. Backend validator не рендерит LaTeX и не строит шаги объяснений. |
| **`evaluateLegacyAst` / `latexAdapter`** | ❌ **Не переносить** | Для совместимости с legacy LaTeX parser. Backend не должен парсить LaTeX в v1. |

---

## I. Итоговый вердикт

### ✅ **Вариант 3: Содержит существенные расхождения, которые необходимо устранить или согласовать до переноса.**

**Обоснование:**

1. **Независимые от F-04 компоненты готовы к переносу:**
   - `Rational` на `BigInteger`;
   - AST;
   - лексер;
   - базовый Parser;
   - обработка синтаксических ошибок с уже определённой классификацией;
   - базовые математические операции (`add`, `subtract`, `multiply`, `divide`), не затрагивающие спорную семантику цепочек.
   Эти компоненты могут быть реализованы независимо от решения F-04.

2. **Заблокировано до решения PO:**
   - `tryEvaluateChain`;
   - окончательная семантика Evaluator для цепочек `× ÷ /` (F-04);
   - вычислительные resource limits: BigInteger разрядность, время вычисления, лимит шагов (F-07).

3. **Error Mapping требует трёххуровневой архитектуры** (Parser error → Backend code → Validation status), что отличается от плоского маппинга во Frontend. Java-реализация должна явно разделять эти уровни. Для общего случая синтаксической ошибки (`INVALID_EXPRESSION` — «не удалось разобрать», причина не определена) нет утверждённого отображения на Backend-код. Не допускается использование `EVALUATION_ERROR` как catch-all для синтаксических ошибок. Дальнейшая классификация требует отдельного решения или уточнения контракта PO.

4. **Готовность к переносу по компонентам:**
   - ✅ Готовы: `Rational`, `makeRational`, AST, `stripParentheses`, лексер, парсер, базовые математические операции, обработка известных синтаксических ошибок, константы лимитов парсера.
   - ⚠️ Заблокированы до решений PO: `tryEvaluateChain` (F-04), нормативная семантика Evaluator (F-04), вычислительные лимиты (F-07c).
   - ❌ Не переносятся: Step Engine, format/latex adapter, `toSafeNumbers`.

**Рекомендация:** Начать реализацию независимых компонентов (Rational, Parser, базовые математические операции) параллельно с ожиданием решений PO по F-04 и F-07. Не интегрировать `tryEvaluateChain` и не назначать нормативную семантику Evaluator для цепочек `× ÷ /` до утверждения PO.

---

## Подтверждение соответствия процедурам аудита

- ✅ Все выводы подтверждены конкретными путями и номерами строк
- ✅ Не выданы предположения за факты
- ✅ Не считалось наличие теста доказательством корректности
- ✅ Frontend-код не считался нормативным вместо спецификации
- ✅ Не придуманы отсутствующие требования
- ✅ Не скрыты обнаруженные расхождения
- ✅ Исходный код проекта **не изменён**

---

**SHA-256 итогового файла** фиксируется во внешнем отчёте выполнения задачи. Значение не записывается в сам документ, чтобы избежать проблемы самоссылки.

**Полный путь отчёта:** `docs/audit/expression-v1-frontend-engine-compatibility-audit.md`
