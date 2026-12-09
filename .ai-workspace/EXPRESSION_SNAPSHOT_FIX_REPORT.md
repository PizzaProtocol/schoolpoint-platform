# Исправление интеграции EXPRESSION в SnapshotQuestionAttemptService

**Дата:** 2025-11-23  
**Репозиторий:** SchoolPoint-Monorepo  
**Файл:** `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/snapshot/SnapshotQuestionAttemptService.java`

---

## 1. Краткое описание исправлений

| # | Проблема | Решение |
|---|----------|---------|
| 1 | **INVALID_CONTRACT сохранялся как обычная попытка** (`correct=false`, `earnedPoints=0`) | Теперь выбрасывается `ExpressionContractException` — транзакция откатывается, попытка не сохраняется, XP не начисляется |
| 2 | **Потеря статуса валидации в V2** — при неверном ответе Task возвращался `new AnswerCheckResult(false, 0)` | Теперь возвращается исходный `taskResult` с сохранённым `ExpressionValidationStatus` (INVALID_SYNTAX, NON_EVALUABLE, NOT_VERIFIED) |
| 3 | **Нарушение инварианта единственного правильного варианта** не проверялось | Добавлена проверка: `correctOptions.size() == 1`, иначе `ExpressionContractException(MISSING_CORRECT_ANSWER)` |
| 4 | **Дублирующиеся импорты** `CurrentUserProvider` и `StudentProfileRepository` | Устранены — оставлен единственный импорт каждого |

---

## 2. Изменённый файл

```
backend/src/main/java/ru/ildar/schoolpoint/education/application/service/snapshot/SnapshotQuestionAttemptService.java
```

---

## 3. Детали изменений

### 3.1 Метод `checkExpressionV1` (V1 Snapshot)

**Было:**
- `findFirst().orElse(null)` — выбирает первый `isCorrect=true`
- При отсутствии возвращает `AnswerCheckResult(false, 0, INVALID_CONTRACT)`
- При валидаторе INVALID_CONTRACT — маппит в `AnswerCheckResult`

**Стало:**
- Собирает все `isCorrect=true` в список
- Проверяет `correctOptions.size() == 1` — иначе `ExpressionContractException(MISSING_CORRECT_ANSWER)`
- Проверяет `text != null && !isBlank()` — иначе то же исключение
- При валидаторе INVALID_CONTRACT — выбрасывает `ExpressionContractException` с кодом ошибки
- Для остальных статусов (VERIFIED, NOT_VERIFIED, INVALID_SYNTAX, NON_EVALUABLE) — возвращает `AnswerCheckResult` с сохранённым статусом

### 3.2 Метод `checkExpressionV2ForTask` (V2 Snapshot)

Аналогичные изменения для Task-based структуры:
- Проверка инварианта на уровне Task (`task.options()`)
- Бросает `ExpressionContractException` при нарушении инварианта или INVALID_CONTRACT от валидатора
- Сохраняет статус для VERIFIED, NOT_VERIFIED, INVALID_SYNTAX, NON_EVALUABLE

### 3.3 Метод `checkAnswerV2` (V2 общий проход по Task'ам)

**Было:**
```java
if (!taskResult.correct()) {
    return new AnswerCheckResult(false, 0);  // теряет validationStatus
}
```

**Стало:**
```java
if (!taskResult.correct()) {
    return taskResult;  // сохраняет INVALID_SYNTAX, NON_EVALUABLE, NOT_VERIFIED
}
```

Теперь при ошибке в любом Task (включая EXPRESSION) возвращается исходный `taskResult` с полным `validationStatus`.

### 3.4 Обработка `ExpressionContractException`

- Метод `submitSnapshotAttempt` **не перехватывает** исключение
- `@Transactional` вызывает rollback — попытка не сохраняется, XP не начисляется
- Глобальный обработчик исключений (`GlobalExceptionHandler`) преобразует в HTTP 500 с кодом ошибки
- Идемпотентность: ключ **не потребляется** (INSERT не произошёл), повторный запрос с тем же ключом повторит проверку

### 3.5 Импорты

**Удалены дубликаты:**
- `CurrentUserProvider` — был в строке 25 и 44, оставлен один
- `StudentProfileRepository` — был в строке 40 и 42, оставлен один

**Добавлены:**
- `ExpressionContractException`
- `ExpressionContractErrorCode`

---

## 4. Гарантия единственного правильного OptionSnapshot

### Источник гарантии

Доменная валидация в `QuestionVersionEntity.validateSimpleValueTask()` (строки 576-596):

```java
private void validateSimpleValueTask(QuestionType type, List<QuestionOptionEntity> options, String contentJson) {
    if (options.size() != 1) {
        throw new IllegalStateException(type + " task must have exactly 1 option, but has " + options.size());
    }
    QuestionOptionEntity option = options.get(0);
    if (!option.isCorrect()) {
        throw new IllegalStateException(type + " task must have a correct option (isCorrect=true)");
    }
    // ...
}
```

Эта валидация вызывается при **публикации** версии вопроса (`validateBeforePublish()` → `validateTaskForPublish()` → `validateSimpleValueTask()`).

### Как это работает в Snapshot

1. `ExerciseSnapshotFactory` копирует опции напрямую из `TaskEntity.getOptions()` / `QuestionVersionEntity.getOptions()`
2. Для **опубликованных** версий инвариант гарантирован доменной валидацией
3. Для **DRAFT** версий инвариант может быть нарушен (черновик в процессе редактирования)

### Обработка нарушения в Snapshot Flow

Так как Snapshot может быть создан из DRAFT (см. `ProgramDraftFactory.copyQuestions()` — берётся последняя DRAFT если нет PUBLISHED), в коде добавлена **защитная проверка**:

```java
var correctOptions = question.options().stream()
        .filter(OptionSnapshot::isCorrect)
        .toList();

if (correctOptions.size() != 1) {
    throw new ExpressionContractException(
            ExpressionContractErrorCode.MISSING_CORRECT_ANSWER,
            "Expression question configuration is invalid",
            "QuestionSnapshot has " + correctOptions.size() + " correct options, expected exactly 1"
    );
}
```

Это обеспечивает:
- Для опубликованных версий: проверка проходит всегда (гарантия домена)
- Для DRAFT в Snapshot: нарушение фиксируется как `INVALID_CONTRACT`, попытка не сохраняется
- Не используется `findFirst().orElse(null)` который молча брал бы первый вариант при нарушении

---

## 5. Подтверждения

- ✅ `INVALID_CONTRACT` не приводит к сохранению попытки и начислению XP
- ✅ `INVALID_SYNTAX`, `NON_EVALUABLE`, `NOT_VERIFIED`, `VERIFIED` не теряются в V1/V2
- ✅ Нарушение инварианта единственного правильного варианта обрабатывается как `INVALID_CONTRACT`
- ✅ Дублирующиеся импорты устранены
- ✅ Поведение остальных типов вопросов, Legacy Flow, идемпотентность и XP не изменено
- ✅ Изменён только необходимый код в `SnapshotQuestionAttemptService.java`
- ❌ Тесты, сборка и компиляция **не запускались** (требует отдельного разрешения)

---

**Подготовлено:** AI Agent  
**Метод:** Редактирование `SnapshotQuestionAttemptService.java` на основе анализа доменной модели и спецификаций