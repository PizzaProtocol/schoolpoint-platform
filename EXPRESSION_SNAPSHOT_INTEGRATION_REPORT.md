# EXPRESSION в Snapshot V1/V2 — Отчёт об интеграции

**Дата:** 2025-11-23  
**Репозиторий:** SchoolPoint-Monorepo  
**Статус:** Реализовано (тесты и сборка не запускались)

---

## 1. Изменённые файлы

| Файл | Тип изменения |
|------|---------------|
| `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/snapshot/SnapshotQuestionAttemptService.java` | Основная интеграция — добавлена поддержка EXPRESSION для V1 и V2 |

---

## 2. Интеграция Snapshot V1

### Изменения в `SnapshotQuestionAttemptService`:

**Зависимости:**
- Добавлен `ExpressionValidator` в конструктор (line 79)
- Добавлены импорты: `ExpressionValidationRequest`, `ExpressionValidationResult`, `ExpressionValidationStatus`, `ExpressionValidator` (lines 17-20)

**Типы вопросов:**
- `QuestionType.EXPRESSION` добавлен в `SUPPORTED_TYPES` (line 107)
- `QuestionType.EXPRESSION` удалён из `UNSUPPORTED_TYPES` (line 112-117)

**Метод `checkAnswerV1` (lines 237-264):**
- Добавлена ветка для `QuestionType.EXPRESSION` → вызывает `checkExpressionV1()`

**Новый метод `checkExpressionV1` (lines 507-535):**
```java
private AnswerCheckResult checkExpressionV1(
        ExerciseSnapshotV1.QuestionSnapshot question,
        Map<String, String> answers,
        int maxPoints)
```

**Логика извлечения эталона:**
- Берёт `correctAnswer` из единственного правильного `OptionSnapshot` (`isCorrect=true`)
- Ключ ответа ученика: `"answer"`

**Делегирование в Backend Math Validator:**
```java
ExpressionValidationRequest request = new ExpressionValidationRequest(correctAnswer, studentAnswer);
ExpressionValidationResult validationResult = expressionValidator.validate(request);
```

**Маппинг результата:**
| `ExpressionValidationStatus` | `correct` | `earnedPoints` | `validationStatus` |
|------------------------------|-----------|----------------|---------------------|
| `VERIFIED` | `true` | `maxPoints` | `VERIFIED` |
| `NOT_VERIFIED` | `false` | `0` | `NOT_VERIFIED` |
| `INVALID_SYNTAX` | `false` | `0` | `INVALID_SYNTAX` |
| `NON_EVALUABLE` | `false` | `0` | `NON_EVALUABLE` |
| `INVALID_CONTRACT` | `false` | `0` | `INVALID_CONTRACT` |

**Обработка отсутствующего эталона в Snapshot:**
- Если в `OptionSnapshot` нет правильного ответа → возвращает `INVALID_CONTRACT`

---

## 3. Интеграция Snapshot V2

### Метод `checkAnswerV2` (lines 271-324):
- В цикле по `question.tasks()` добавлена ветка для `taskType == QuestionType.EXPRESSION` → вызывает `checkExpressionV2ForTask()`

### Новый метод `checkExpressionV2ForTask` (lines 543-569):
```java
private AnswerCheckResult checkExpressionV2ForTask(
        ExerciseSnapshotV2.TaskSnapshot task,
        Map<String, String> answers,
        int maxPoints)
```

**Логика извлечения эталона:**
- Берёт `correctAnswer` из правильного `OptionSnapshot` соответствующего **Task** (`task.options()`)
- **Не использует** `questions[].options[]` (V1-compat массив)
- Ключ ответа ученика: `"<taskId>:answer"`

**Делегирование и маппинг результата:** идентичны V1.

---

## 4. Точка вызова Backend Math Validator

**Единая точка входа:** `ExpressionValidator.validate(ExpressionValidationRequest)` — реализован в `ExpressionValidatorImpl`.

**Путь вызова:**
```
SnapshotQuestionAttemptService.checkExpressionV1/V2ForTask
    → ExpressionValidator.validate()
        → ExpressionValidatorImpl.validate()
            → InputContractValidator.validate()  // проверка эталона (whitelist, длина)
            → Lexer + Parser (L_v1 грамматика)
            → Evaluator (с S1 regroup семантикой)
            → Rational.valueEquals()  // перекрёстное умножение
```

**Не используется:**
- Строковое сравнение
- `float`/`double` арифметика
- Frontend Math Engine код
- Дублирование математической логики в Snapshot Service

---

## 5. Преобразование пяти категорий результата

Все пять категорий из `ExpressionValidationStatus` корректно маппятся в `AnswerCheckResult`:

| Категория спецификации | `correct` | `earnedPoints` | Сохраняется в `validationStatus` |
|------------------------|-----------|----------------|----------------------------------|
| `VERIFIED` | `true` | `maxPoints` | `VERIFIED` |
| `NOT_VERIFIED` | `false` | `0` | `NOT_VERIFIED` |
| `INVALID_SYNTAX` | `false` | `0` | `INVALID_SYNTAX` |
| `NON_EVALUABLE` | `false` | `0` | `NON_EVALUABLE` |
| `INVALID_CONTRACT` | `false` | `0` | `INVALID_CONTRACT` |

**Примечание:** Публичный API `SnapshotAttemptResult` возвращает только `correct`, `earnedPoints`, `maxPoints`. Детальный `validationStatus` сохраняется внутри `AnswerCheckResult` для возможного будущего использования (например, сохранение в attempt record). Существующий контракт ответа не изменён.

---

## 6. Сохранение идемпотентности и XP

**Идемпотентность (не изменена):**
- Fast path проверка по `idempotency_key` **до** загрузки Snapshot (lines 127-149)
- При конфликте возвращается кэшированный результат без повторной проверки
- Atomic INSERT с `ON CONFLICT DO NOTHING` (line 779-795)

**XP начисление (не изменено):**
- Проверка `alreadySolved` по `existsByStudentProfileIdAndExerciseReferenceIdAndQuestionSnapshotIdAndAttemptSourceAndCorrectTrue` (line 738-740)
- XP начисляется **только** при `correct && !alreadySolved && earnedPoints > 0` (line 747)
- Повторная отправка правильного ответа → `earnedPointsFinal = 0`, XP не начисляется
- Блокировка `StudentProfile` через `PESSIMISTIC_WRITE` (line 714-717)

**Сохранение попытки:**
- Все поля `StudentQuestionAttemptEntity` заполняются как раньше
- `answer_payload` содержит JSON с ответами (`"answer"` для V1, `"<taskId>:answer"` для V2)
- `max_points` сохраняется из Snapshot

---

## 7. Оставшиеся ограничения и вопросы

| Ограничение / Вопрос | Статус | Комментарий |
|----------------------|--------|-------------|
| **Resource Guard параметры** | Открыто | Категория результата при превышении лимитов — `NON_EVALUABLE` (как `DIVISION_BY_ZERO`). Числовые параметры требуют PO решения (F-07). |
| **Historical Replay API** | Out of scope | Не реализовано. Данные для replay доступны: `ExerciseReference.snapshot` + `answer_payload`. |
| **`evaluation_verdict` колонка** | Не добавлена | Требует отдельной миграции и обоснования. Сейчас `validationStatus` не сохраняется в БД. |
| **DRAFT QuestionVersion в Snapshot** | Не решено | Оставлено как есть (ProgramDraftFactory может положить DRAFT в Snapshot). Требует PO решения (OD1). |
| **QuestionVersion ID в Snapshot** | Не добавлено | Не требуется для проверки (используется `contentJson`). Для аудита — отдельное решение. |
| **Legacy Flow интеграция** | Out of scope | Legacy `SimpleValueQuestionAnswerService` не изменён. Unified Evaluator — отдельная задача (OD4). |
| **Тесты и компиляция** | Не запускались | Требуется отдельное разрешение. |

---

## 8. Подтверждения

- ✅ Интеграция V1 реализована
- ✅ Интеграция V2 реализована (Task-based, использует `TaskSnapshot.options[]`, не `questions[].options[]`)
- ✅ Удалена ошибочная обработка EXPRESSION как `UNSUPPORTED_TYPES`
- ✅ Нет дублирования математической логики — используется существующий `ExpressionValidator`
- ✅ Все пять категорий результата обрабатываются согласно контракту
- ✅ Остальные типы заданий работают по прежней логике
- ✅ Идемпотентность и начисление XP не нарушены
- ✅ Legacy Flow не изменён
- ✅ Не изменены: публичный API, Student DTO, Snapshot V1/V2 JSON-схемы, структура CoW, БД схема
- ✅ Тесты, сборки и компиляция не запускались

---

**Подготовлено:** AI Agent  
**Метод:** Редактирование `SnapshotQuestionAttemptService.java` на основе анализа существующего кода и спецификаций