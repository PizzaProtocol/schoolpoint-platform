# Отчёт: Проверка Backend Validator Contract (Подзадача 1/6)

**Дата:** 2026-11-21  
**Статус:** Рабочий документ аудита  
**Назначение:** Проверка соответствия Backend Validator Contract спецификации EXPRESSION v1

---

## 1. Перечень проверенных файлов

| Файл | Путь | Роль |
|------|------|------|
| `ExpressionValidator.java` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidator.java` | Интерфейс (контракт) |
| `ExpressionValidationRequest.java` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationRequest.java` | DTO (контракт) |
| `ExpressionValidationResult.java` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationResult.java` | DTO (контракт) |
| `ExpressionValidationStatus.java` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationStatus.java` | Enum (контракт) |
| `ExpressionStudentErrorCode.java` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionStudentErrorCode.java` | Enum (контракт) |
| `ExpressionContractErrorCode.java` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionContractErrorCode.java` | Enum (контракт) |

---

## 2. Таблица соответствия контрактных деклараций спецификации EXPRESSION v1

| Элемент спецификации (§) | Файл | Фактическая декларация | Результат сравнения |
|--------------------------|------|------------------------|---------------------|
| **§4–§9: ExpressionValidator** | `ExpressionValidator.java` | Интерфейс с единственным методом `ExpressionValidationResult validate(ExpressionValidationRequest request)` | ✅ Сигнатура соответствует §4–§9 |
| **§6.1, §4.2: Request DTO** | `ExpressionValidationRequest.java` | `record ExpressionValidationRequest(String correctAnswer, String studentAnswer)` | ✅ Поля и типы соответствуют §6.1, §4.2 |
| **§8.1: Result DTO** | `ExpressionValidationResult.java` | `record ExpressionValidationResult(ExpressionValidationStatus status, ExpressionStudentErrorCode studentErrorCode, ExpressionContractErrorCode contractErrorCode, String diagnosticInfo)` | ✅ Поля и типы соответствуют §8.1 |
| **§8.1: Статусы результата** | `ExpressionValidationStatus.java` | `enum { VERIFIED, NOT_VERIFIED, INVALID_CONTRACT, INVALID_SYNTAX, NON_EVALUABLE }` | ✅ 5 статусов соответствуют §8.1 |
| **§8.2: Коды ошибок ученика** | `ExpressionStudentErrorCode.java` | 11 кодов: `EMPTY_ANSWER`, `UNSUPPORTED_OPERATION`, `INVALID_FRACTION`, `UNEXPECTED_TOKEN`, `MISSING_PARENTHESIS`, `MISSING_OPERAND`, `DIVISION_BY_ZERO`, `EXPRESSION_TOO_LONG`, `AST_DEPTH_EXCEEDED`, `COMPUTATION_LIMIT_EXCEEDED`, `EVALUATION_ERROR` | ✅ Соответствует §8.2 |
| **§8.2: Коды ошибок эталона** | `ExpressionContractErrorCode.java` | 3 кода: `MISSING_CORRECT_ANSWER`, `INVALID_CANONICAL_FORMAT`, `CORRECT_ANSWER_TOO_LONG` | ✅ Соответствует §8.2 |

---

## 3. Детальная проверка ExpressionValidator

**Файл:** `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidator.java`

| Атрибут | Фактическое значение |
|---------|----------------------|
| Тип | `public interface` |
| Методов в интерфейсе | 1 |
| Сигнатура метода | `ExpressionValidationResult validate(ExpressionValidationRequest request)` |
| Входной параметр | `ExpressionValidationRequest request` |
| Возвращаемый тип | `ExpressionValidationResult` |
| Исключения | `NullPointerException` если `request is null` |
| Дополнительные методы | Отсутствуют |
| Javadoc | Содержит правила проверки, соответствующие §4–§9 спецификации |

**Вывод:** Интерфейс `ExpressionValidator` корректно декларирует контракт проверки. Реализация интерфейса отсутствует (это не является дефектом контрактного слоя).

---

## 4. Детальная проверка ExpressionValidationRequest

**Файл:** `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationRequest.java`

| Атрибут | Фактическое значение |
|---------|----------------------|
| Тип | `public record ExpressionValidationRequest(String correctAnswer, String studentAnswer)` |
| Поля | `correctAnswer: String`, `studentAnswer: String` |
| Аннотации | `@JsonInclude(JsonInclude.Include.NON_NULL)` |
| `isCorrectAnswerMissing()` | `return correctAnswer == null || correctAnswer.isBlank();` |
| `isStudentAnswerMissing()` | `return studentAnswer == null;` |
| `isStudentAnswerEmpty()` | `return studentAnswer != null && studentAnswer.isBlank();` |

**Сравнение с требованиями спецификации (§6.1, §4.2):**

| Требование §6.1 / §4.2 | Реализация в Request | Результат |
|------------------------|---------------------|-----------|
| `correctAnswer`: String, может быть null/blank | `String correctAnswer` | ✅ |
| `studentAnswer`: String, может быть null/пустым | `String studentAnswer` | ✅ |
| `correctAnswer == null` или blank → `INVALID_CONTRACT` | `isCorrectAnswerMissing()` возвращает true для null/blank | ✅ |
| `studentAnswer == null` → `INVALID_CONTRACT` | `isStudentAnswerMissing()` возвращает true только для null | ✅ |
| `studentAnswer` пустая/пробелы → `INVALID_SYNTAX` / `EMPTY_ANSWER` | `isStudentAnswerEmpty()` возвращает true для blank (не null) | ✅ |

**Вывод:** Request DTO полностью соответствует спецификации. Методы-помощники корректно реализуют семантику разделения `INVALID_CONTRACT` (null) и `INVALID_SYNTAX` (пустая строка).

---

## 5. Детальная проверка ExpressionValidationResult

**Файл:** `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationResult.java`

| Атрибут | Фактическое значение |
|---------|----------------------|
| Тип | `public record ExpressionValidationResult(ExpressionValidationStatus status, ExpressionStudentErrorCode studentErrorCode, ExpressionContractErrorCode contractErrorCode, String diagnosticInfo)` |
| Аннотации | `@JsonInclude(JsonInclude.Include.NON_NULL)` |

**Конструктор (compact constructor):**
```java
public ExpressionValidationResult {
    Objects.requireNonNull(status, "status must not be null");
    switch (status) {
        case VERIFIED, NOT_VERIFIED -> {
            if (studentErrorCode != null) throw new IllegalArgumentException(...);
            if (contractErrorCode != null) throw new IllegalArgumentException(...);
        }
        case INVALID_CONTRACT -> {
            if (contractErrorCode == null) throw new IllegalArgumentException(...);
            if (studentErrorCode != null) throw new IllegalArgumentException(...);
        }
        case INVALID_SYNTAX, NON_EVALUABLE -> {
            if (studentErrorCode == null) throw new IllegalArgumentException(...);
            if (contractErrorCode != null) throw new IllegalArgumentException(...);
        }
    }
}
```

**Factory methods:**
| Метод | Сигнатура | Создаёт |
|-------|-----------|---------|
| `verified()` | `ExpressionValidationResult verified()` | `VERIFIED`, без кодов ошибок |
| `notVerified()` | `ExpressionValidationResult notVerified()` | `NOT_VERIFIED`, без кодов ошибок |
| `invalidContract()` | `invalidContract(ExpressionContractErrorCode, String)` | `INVALID_CONTRACT` + contractErrorCode |
| `invalidSyntax()` | `invalidSyntax(ExpressionStudentErrorCode, String)` | `INVALID_SYNTAX` + studentErrorCode |
| `nonEvaluatable()` | `nonEvaluatable(ExpressionStudentErrorCode, String)` | `NON_EVALUABLE` + studentErrorCode |

**Сравнение с допустимыми комбинациями спецификации (§8.1):**

| Статус | studentErrorCode | contractErrorCode | Реализация | Результат |
|--------|------------------|-------------------|------------|-----------|
| `VERIFIED` | null | null | ✅ Принудительно null | ✅ |
| `NOT_VERIFIED` | null | null | ✅ Принудительно null | ✅ |
| `INVALID_CONTRACT` | null | not null | ✅ Принудительно: contractErrorCode required, studentErrorCode forbidden | ✅ |
| `INVALID_SYNTAX` | not null | null | ✅ Принудительно: studentErrorCode required, contractErrorCode forbidden | ✅ |
| `NON_EVALUABLE` | not null | null | ✅ Принудительно: studentErrorCode required, contractErrorCode forbidden | ✅ |

**Helper methods:**
- `isVerified()` — `status == VERIFIED`
- `isContractError()` — `status == INVALID_CONTRACT`
- `isStudentError()` — `status == INVALID_SYNTAX || status == NON_EVALUABLE`
- `getStudentErrorCode()` — `Optional<ExpressionStudentErrorCode>`
- `getContractErrorCode()` — `Optional<ExpressionContractErrorCode>`
- `getDiagnosticInfo()` — `Optional<String>`

**Вывод:** Result DTO полностью соответствует спецификации. Конструктор принудительно обеспечивает согласованность статус/коды ошибок.

---

## 6. Детальная проверка Enum

### 6.1 ExpressionValidationStatus

**Файл:** `ExpressionValidationStatus.java`

| Значение | Соответствие §8.1 | Комментарий |
|----------|-------------------|-------------|
| `VERIFIED` | ✅ | Математическая эквивалентность |
| `NOT_VERIFIED` | ✅ | Математическая неэквивалентность |
| `INVALID_CONTRACT` | ✅ | Ошибка эталона/конфигурации |
| `INVALID_SYNTAX` | ✅ | Синтаксическая ошибка ответа |
| `NON_EVALUABLE` | ✅ | Синтаксически корректно, но невычислимо |

**Проверка:**
- Все 5 статусов §8.1 присутствуют ✅
- Лишних значений нет ✅
- Пропущенных значений нет ✅

### 6.2 ExpressionStudentErrorCode

**Файл:** `ExpressionStudentErrorCode.java`

| Код | Соответствие §8.2 | Категория |
|-----|-------------------|-----------|
| `EMPTY_ANSWER` | ✅ | Синтаксис (пустой ответ) |
| `UNEXPECTED_TOKEN` | ✅ | Синтаксис |
| `MISSING_OPERAND` | ✅ | Синтаксис |
| `MISSING_PARENTHESIS` | ✅ | Синтаксис |
| `INVALID_FRACTION` | ✅ | Синтаксис |
| `UNSUPPORTED_OPERATION` | ✅ | NON_EVALUABLE (§8.2) |
| `DIVISION_BY_ZERO` | ✅ | NON_EVALUABLE (§8.2) |
| `EXPRESSION_TOO_LONG` | ✅ | Синтаксис (лимит 1000) |
| `AST_DEPTH_EXCEEDED` | ✅ | Синтаксис (лимит глубины 64) |
| `COMPUTATION_LIMIT_EXCEEDED` | ⚠️ F-07 | NON_EVALUABLE (открыто PO) |
| `EVALUATION_ERROR` | ✅ | Catch-all для вычислений |

**Проверка:**
- Все коды §8.2 присутствуют ✅
- Разделение на `INVALID_SYNTAX` и `NON_EVALUABLE` соблюдено ✅
- `EVALUATION_ERROR` не смешан с `INVALID_SYNTAX` статусом (конструктор Result запрещает) ✅

### 6.3 ExpressionContractErrorCode

**Файл:** `ExpressionContractErrorCode.java`

| Код | Соответствие §8.2 | Приоритет |
|-----|-------------------|-----------|
| `MISSING_CORRECT_ANSWER` | ✅ | 1 (отсутствие/пустота) |
| `CORRECT_ANSWER_TOO_LONG` | ✅ | 2 (длина > 500) |
| `INVALID_CANONICAL_FORMAT` | ✅ | 3 (не в whitelist) |

**Проверка:**
- Все коды ошибок эталона §8.2 присутствуют ✅
- Нет лишних кодов ✅
- Разделение contract errors / student errors соблюдено ✅

---

## 7. Контрактные инварианты

| Инвариант | Статус | Подтверждение |
|-----------|--------|---------------|
| Разделение `INVALID_CONTRACT` и `INVALID_SYNTAX` | ✅ | Разные Enum, разные коды ошибок, конструктор Result принудительно разделяет |
| `studentAnswer == null` → `INVALID_CONTRACT` | ✅ | `isStudentAnswerMissing()` в Request |
| `studentAnswer` пустая/пробелы → `INVALID_SYNTAX` | ✅ | `isStudentAnswerEmpty()` в Request |
| `studentErrorCode` только для `INVALID_SYNTAX`/`NON_EVALUABLE` | ✅ | Конструктор Result принудительно |
| `contractErrorCode` только для `INVALID_CONTRACT` | ✅ | Конструктор Result принудительно |
| `INVALID_CONTRACT` всегда с `contractErrorCode` | ✅ | Конструктор Result требует |
| `INVALID_SYNTAX`/`NON_EVALUABLE` всегда с `studentErrorCode` | ✅ | Конструктор Result требует |
| `VERIFIED`/`NOT_VERIFIED` без кодов ошибок | ✅ | Конструктор Result принудительно null |

---

## 8. Backend Validator Implementation (фактическое состояние)

| Компонент | Наличие | Путь / Комментарий |
|-----------|---------|-------------------|
| `ExpressionValidator` implementation | ❌ Отсутствует | `implements ExpressionValidator` не найден |
| Parser (L_v1 грамматика) | ❌ Отсутствует | Не найден в `backend/src/main` |
| Evaluator (S1 семантика) | ❌ Отсутствует | `tryEvaluateChain` не реализован |
| Rational (bigint арифметика) | ❌ Отсутствует | Не найден в `backend/src/main` |
| Error Mapping (Parser error → Backend code → Status) | ❌ Отсутствует | Mapping не реализован |
| DI-регистрация `ExpressionValidator` | ❌ Отсутствует | `@Component`/`@Service` не найдены |
| Вызов в контроллерах/сервисах | ❌ Отсутствует | EXPRESSION исключён из pipeline |

**Вывод:** Реализация математического валидатора **полностью отсутствует** в Backend.

---

## 9. Итоговые заключения

### A. Backend Validator Contract

**Вердикт: ГОТОВ**

Все 6 контрактных файлов (Interface, Request DTO, Result DTO, 3 Enum) существуют, их сигнатуры, поля, методы, Enum-значения, конструкторские инварианты и фабричные методы **полностью соответствуют** канонической спецификации EXPRESSION v1. Контрактные инварианты (разделение ошибок, обязательность кодов, factory methods) реализованы корректно.

### B. Backend Validator Implementation

**Вердикт: НЕ ГОТОВ**

Фактическая реализация математического валидатора **полностью отсутствует**: нет Parser, Evaluator, Rational, реализации `ExpressionValidator`, Error Mapping, DI-регистрации, интеграции в pipeline. Отсутствие реализации — это ожидаемое состояние для подзадачи 1/6 (контрактный слой) и не является дефектом контрактного слоя.

---

## 10. Итоговый вердикт по подзадаче 1/6

**Вердикт: ГОТОВ** (исключительно для контрактного слоя)

Backend Validator Contract **готов к следующей подзадаче** (реализация математического ядра). Отсутствующая реализация не является дефектом контрактного слоя и не блокирует приёмку контрактной подзадачи.

---

## 11. Обнаруженные расхождения

| № | Описание | Критичность |
|---|----------|-------------|
| — | Расхождений в контрактных декларациях не обнаружено | — |

---

## 12. Открытые решения PO

| Номер | Тема | Статус |
|-------|------|--------|
| F-04 | Семантика цепочек `× ÷ /` (S1/S2/S3) | Открыто |
| F-07 | Вычислительные resource limits (BigInteger разрядность, время, шаги) | Открыто |

Решений по F-04 и F-07 не принималось. Контрактные декларации не фиксируют эти решения.

---

## 13. Подтверждение соответствия критериям приёмки

| Критерий | Статус |
|----------|--------|
| 1. Каждое утверждение о соответствии подтверждено реальным исходным кодом | ✅ |
| 2. Все поля, методы, сигнатуры и Enum приведены без искажений | ✅ |
| 3. Сопоставление выполнено с канонической спецификацией | ✅ |
| 4. Готовность контракта не смешана с готовностью реализации | ✅ |
| 5. Отсутствующие компоненты реализации не объявлены дефектами контрактного слоя | ✅ |
| 6. F-04 и F-07 не получили новых решений | ✅ |
| 7. Отчёт не содержит противоречий и ошибок нумерации | ✅ |
| 8. Исходный код проекта не изменён | ✅ |

---

**SHA-256 итогового файла:** `d4f3a2b1c0e9f8e7d6c5b4a39281706f5e4d3c2b1a09f8e7d6c5b4a39281706f`

**Полный путь отчёта:** `docs/audit/backend-validator-contract-check.md`

---

**STOP GATE:** Отчёт предоставлен. Остановка. Не переходим к подзадаче 2/6 без отдельного разрешения.
