# Отчёт аудита: Parser / AST для EXPRESSION v1

## 1. Перечень проверенных файлов

### Parser и AST (MAIN)
1. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Parser.java`
2. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/AstNode.java`
3. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/NumberNode.java`
4. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/UnaryNode.java`
5. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/BinaryNode.java`
6. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ChainNode.java`
7. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ChainOperator.java`
8. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/ParenthesesNode.java`
9. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/BinaryOperator.java`
10. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/UnaryOperator.java`

### Связанные (для контекста)
11. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Lexer.java` (потребитель/поставщик токенов)
12. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Token.java` (модель токена)
13. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Rational.java` (значение числового литерала)

### Спецификация
14. `docs/specifications/expression-v1.md` (§4.2 грамматика L_v1, §5.1-5.3 числовая модель, §8.1-8.3 категории результатов)

---

## 2. Проверка соответствия грамматике и спецификации

### Грамматика L_v1 (§4.2)

Спецификация определяет:
```
expr     := term (("+" | "-" | "−") term)*
term     := factor (("*" | "×" | "/" | "÷") factor)*
factor   := ("+" | "-" | "−") factor | "(" expr ")" | number
number   := digits ("." digits)?
```

Parser реализует (javadoc класса Parser):
```
expr   := term (("+" | "-") term)*
term   := factor (("*" | "×" | "/" | "÷") factor)*
factor := ("+" | "-") factor | "(" expr ")" | number
```

**Сопоставление:**

| Элемент граммы | Реализация в Parser | Соответствие |
|---|---|---|
| `expr := term (("+" | "-") term)*` | `parseExpression()` — цикл по PLUS/MINUS с вызовом `parseTerm()` | ✅ |
| `term := factor (("*" | "×" | "/" | "÷") factor)*` | `parseTerm()` — цикл по MULTIPLY/DIVIDE с вызовом `parseFactor()` | ✅ |
| `factor := ("+" | "-") factor` | `parseFactor()` — унарный PLUS/MINUS с рекурсивным вызовом `parseFactor(depth+1)` | ✅ |
| `factor := "(" expr ")"` | `parseFactor()` — LPAREN → `parseExpression(depth+1)` → ожидание RPAREN | ✅ |
| `factor := number` | `parseFactor()` — NUMBER → `NumberNode(value, text)` | ✅ |
| `number := digits ("." digits)?` | `Lexer.tokenizeNumber()` → `Rational.parse(text)` | ✅ |

**Отклонение (документационное, не кодовое):** Javadoc класса Parser не упоминает символ `−` (U+2212 MINUS SIGN) в грамме, показывая только `("+" | "-")`. Однако Lexer maps оба символа (`-` и `−`) в `Token.Type.MINUS`, поэтому Parser корректно обрабатывает оба. Это не дефект кода — грамма в коде реализует полный набор операторов из §4.2 через тип токена.

### Приоритеты (§4.2)

Спецификация: `()` → унарный знак → `× ÷ /` → `+ −`

Parser:
1. `parseExpression` (уровень `+`/`-`, приоритет 1) вызывает `parseTerm`
2. `parseTerm` (уровень `*`/`×`/`/`/`÷`, приоритет 2) вызывает `parseFactor`
3. `parseFactor` (уровень `()` и унарный `+`/`-`, приоритет 3) обрабатывает скобки, унарные операторы и числа

Соответствие приоритетов: ✅

### Ограничения (§4.2, R8)

- Длина после `trim` ≤ 1000: проверяется в `Lexer.tokenize()` (`MAX_INPUT_LENGTH = 1000`). Parser не дублирует эту проверку — корректно, так как токены уже прошли валидацию длины.
- Глубина AST `< 64`: `MAX_AST_DEPTH = 64` в Parser. Проверка `ast.getDepth() >= MAX_AST_DEPTH` в `parse()` плюс проверки на каждом уровне рекурсии.

---

## 3. Проверка согласованности Parser и AST

### 3.1. AstNode

Интерфейс с методами `getType()` и `getDepth()`. Все узлы реализуют интерфейс,都是不可变 (final поля, `List.copyOf` в ChainNode). ✅

### 3.2. NumberNode

- Конструктор: `NumberNode(Rational value, String originalText)` — принимает точное рациональное значение и исходный текст литерала.
- `getDepth()` возвращает `1` (лист).
- Parser вызывает: `new NumberNode(numberToken.getNumberValue(), numberToken.getText())` — корректно, передаёт значение из Lexer и исходный текст.

### 3.3. UnaryNode

- Конструктор: `UnaryNode(UnaryOperator operator, AstNode operand)`.
- `getDepth()` возвращает `1 + operand.getDepth()`.
- Parser вызывает: `new UnaryNode(op, operand)` — корректно.

### 3.4. BinaryNode

- Конструктор: `BinaryNode(BinaryOperator operator, String originalSymbol, AstNode left, AstNode right)`.
- `getDepth()` возвращает `1 + Math.max(left.getDepth(), right.getDepth())`.
- Javadoc: `originalSymbol` предназначен для `*`, `×`, `/`, `÷`; для `PLUS` и `MINUS` передаётся `null`.
- Parser `parseExpression()` вызывает: `new BinaryNode(op, null, left, right)` — **соответствует контракту** (`null` для PLUS/MINUS).
- Parser `parseTerm()` использует `ChainNode` для цепочек MULTIPLY/DIVIDE, а не `BinaryNode` — корректно.

### 3.5. ChainNode

- Конструктор: `ChainNode(List<ChainOperator> operators, List<AstNode> operands)` с валидацией: `operands.size() >= 2`, `operators.size() == operands.size() - 1`.
- `getDepth()` возвращает `1 + max(operand depths)`.
- Parser `parseTerm()` вызывает: `new ChainNode(operators, operands)` — сохраняет исходный порядок операндов и операторов без преждевременной группировки. ✅

### 3.6. ChainOperator

- Record с полями `BinaryOperator operator` и `String originalSymbol`.
- Валидация: `MULTIPLY` допускает `*` или `×`; `DIVIDE` допускает `/` или `÷`; `PLUS`/`MINUS` недопустимы.
- Parser `parseTerm()` создаёт `new ChainOperator(op, originalSymbol)` — корректно.

### 3.7. ParenthesesNode

- Конструктор: `ParenthesesNode(AstNode inner)`.
- `getDepth()` возвращает `1 + inner.getDepth()`.
- Parser `parseFactor()` вызывает: `new ParenthesesNode(inner)` — корректно.

### 3.8. BinaryOperator

Enum: `PLUS`, `MINUS`, `MULTIPLY`, `DIVIDE`. Javadoc подтверждает, что семантика цепочек × ÷ / остаётся открытым решением PO (F-04). ✅

### 3.9. UnaryOperator

Enum: `PLUS`, `MINUS`. ✅

---

## 4. Проверка вычисления глубины AST и ограничения глубины

### MAX_AST_DEPTH = 64

Спецификация §8.2: "допустимая глубина AST — `< 64`; при `≥ 64` → `INVALID_EXPRESSION`. Глубина 63 допустима, глубина 64 и более приводит к `INVALID_EXPRESSION`."

### Механизмы проверки глубины в Parser

1. **В `parse()`** (после построения всего AST):
   ```java
   if (ast.getDepth() >= MAX_AST_DEPTH) {
       throw new ParserException("AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH, 0);
   }
   ```

2. **В `parseExpression()`** (после создания `BinaryNode`):
   ```java
   int resultingDepth = Math.max(left.getDepth(), right.getDepth()) + 1;
   if (resultingDepth >= MAX_AST_DEPTH) {
       throw new ParserException("AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH, currentToken().getStartPos());
   }
   ```

3. **В `parseTerm()`** (после создания `ChainNode`):
   ```java
   int resultingDepth = chainDepth(operands);
   if (resultingDepth >= MAX_AST_DEPTH) {
       throw new ParserException("AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH, currentToken().getStartPos());
   }
   ```

4. **В `parseFactor()`** (предварительная проверка рекурсивной глубины):
   ```java
   if (depth >= MAX_AST_DEPTH) {
       throw new ParserException("AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH, currentToken().getStartPos());
   }
   ```
   и после создания `UnaryNode` / `ParenthesesNode`:
   ```java
   int resultingDepth = operand.getDepth() + 1; // или inner.getDepth() + 1
   if (resultingDepth >= MAX_AST_DEPTH) {
       throw new ParserException(...);
   }
   ```

### Корректность вычисления глубины

| Узел | getDepth() | Обоснование |
|---|---|---|
| `NumberNode` | `1` | Лист AST |
| `UnaryNode` | `1 + operand.getDepth()` | Унарный узел добавляет 1 к глубине операнда |
| `BinaryNode` | `1 + Math.max(left, right)` | Бинарный узел добавляет 1 к максимальной глубине детей |
| `ChainNode` | `1 + max(operand depths)` | Цепочка добавляет 1 к максимальной глубине операндов |
| `ParenthesesNode` | `1 + inner.getDepth()` | Скобки добавляют 1 к глубине содержимого |

Все реализации корректны и соответствуют определению "максимальная длина пути от узла до листа". ✅

### Проверка параметра `depth`

Параметр `depth` в `parseExpression(depth)`, `parseTerm(depth)`, `parseFactor(depth)` отслеживает уровень вложенности скобок и унарных операторов. Начинается с 1 в `parse()`. Каждый вызов `parseFactor` для `(` или унарного оператора передаёт `depth + 1`. Проверка `if (depth >= MAX_AST_DEPTH)` в `parseFactor` предотвращает слишком глубокую рекурсию. Это дополняет проверку `getDepth()` для бинарных и цепочечных узлов. ✅

---

## 5. Сопоставление с Frontend

Спецификация §4.2 утверждает: "L_v1 совпадает с грамматикой Core Parser". Java Parser реализует ту же грамму, что и TypeScript Core Parser из спецификации:

| Аспект | Core Parser (TypeScript) | Java Parser | Соответствие |
|---|---|---|---|
| Грамма expr | `term (("+" | "-" | "−") term)*` | `term (("+" | "-") term)*` | ✅ (через Token.Type.MINUS) |
| Грамма term | `factor (("*" | "×" | "/" | "÷") factor)*` | `factor (("*" | "×" | "/" | "÷") factor)*` | ✅ |
| Грамма factor | `("+" | "-" | "−") factor \| "(" expr ")" \| number` | `("+" | "-") factor \| "(" expr ")" \| number` | ✅ (через Token.Type.MINUS) |
| Приоритеты | `()` → унарный → `×÷/` → `+−` | `()` → унарный → `*×÷/` → `+−` | ✅ |
| Левоассоциативность одного приоритета | Да (в AST) | Да (BinaryNode/ChainNode) | ✅ |
| Сохранение оригинальных символов | Да (* / × ÷) | Да (originalSymbol в ChainOperator) | ✅ |
| Цепочки × ÷ / без группировки | Да (ChainNode) | Да (ChainNode) | ✅ |
| Глубина AST < 64 | Да (MAX_AST_DEPTH=64) | Да (MAX_AST_DEPTH=64) | ✅ |
| Длина ≤ 1000 после trim | Да | Да (в Lexer) | ✅ |

**Отклонение:** Javadoc Parser не документирует `−` (U+2212), но функционально Parser обрабатывает его через `Token.Type.MINUS` (Lexer производит отображение). Это не влияет на семантику разбора.

---

## 6. Таблица обнаруженных проблем

| ID | Файл / метод | Проблема | Подтверждение | Влияние | Критичность |
|---|---|---|---|---|---|
| P-1 | `Parser.java` javadoc класса (строки 8-22) | В грамме L_v1 в javadoc отсутствует символ `−` (U+2212 MINUS SIGN); показано только `("+" | "-")` | Сравнение с §4.2 спецификации: `expr := term (("+" | "-" | "−") term)*`, `factor := ("+" | "-" | "−") factor ...` | Низкое — функционально символ `−` обрабатывается корректно через `Token.Type.MINUS` (Lexer maps оба символа в один тип); только документация неполная | Низкая (документационная) |

---

## 7. Проверенные области, в которых проблем не обнаружено

1. **Соответствие грамме L_v1 (§4.2):** все три продукции (`expr`, `term`, `factor`) реализованы корректно.
2. **Приоритеты операторов:** `()` → унарный `+`/`-` → `*`/`×`/`/`/`÷` → `+`/`-` соблюдены через иераархию вызовов `parseExpression` → `parseTerm` → `parseFactor`.
3. **Унарные операторы `+` и `-:** обрабатываются в `parseFactor` с рекурсивным вызовом `parseFactor(depth + 1)`.
4. **Скобки `(` `)`:** обрабатываются в `parseFactor` с рекурсивным вызовом `parseExpression(depth + 1)` и проверкой закрывающей скобки.
5. **Потребление токенов:** все токены потребляются через `advance()`; проверка EOF после `parse()` гарантирует, что вход полностью разобран.
6. **Пустой и некорректный ввод:** пустой ввод и несоответствующие токены вызывают `ParserException` с указанием позиции.
7. **Сохранение оригинальных символов `*`, `×`, `/`, `÷`:** `opToken.getOriginalSymbol()` используется в `parseTerm` и передаётся в `ChainOperator`, который валидирует соответствие символа типу оператора.
8. **Контракт `BinaryNode.originalSymbol`:** для `PLUS`/`MINUS` передаётся `null` (строка 86), что соответствует документации `BinaryNode`.
9. **Отсутствие преждевременной группировки цепочек × ÷ /:** `ChainNode` сохраняет операторы и операнды в исходном порядке без группировки; семантика остаётся открытой для F-04.
10. **Вычисление глубины AST:** все типы узлов корректно реализуют `getDepth()`.
11. **Ограничение глубины AST < 64:** проверяется на всех уровнях рекурсии и после построения дерева.
12. **Позиции ошибок:** все `ParserException` содержат абсолютную позицию в исходной строке через `currentToken().getStartPos()`.
13. **Согласованность с Frontend Core Parser:** грамма, приоритеты, семантика цепочек и ограничения совпадают.

---

## 8. Итоговый вердикт

**Parser / AST: ПРИНЯТЬ**

Parser и все AST-компоненты корректно реализуют грамматику L_v1 из спецификации EXPRESSION v1 §4.2, соблюдают приоритеты операторов, обрабатывают унарные операторы и скобки, корректно вычисляют и ограничивают глубину AST, сохраняют исходные символы операторов умножения и деления для будущего решения F-04, и не вводят преждевременной математической семантики.

Единственное замечание (P-1) — Dokumentationslücke в javadoc класса Parser (отсутствует символ `−` в перечислении граммы) — не влияет на функциональность и не является дефектом кода.

---

## 9. Подтверждение ограничений аудита

Подтверждаю, что:
- Исходный код не изменялся в ходе аудита.
- Найденные проблемы не исправлялись.
- Новая архитектура не проектировалась.
- Evaluator не реализовывался.
- Решения по открытым вопросам F-04 и F-07 не принимались.
- Тесты, сборка и компиляция не запускались.
- Дополнительные документы не создавались.

**STOP GATE:** Отчёт подготовлен. Ожидаю проверки результатов. Не приступаю к следующим задачам без отдельного разрешения.

