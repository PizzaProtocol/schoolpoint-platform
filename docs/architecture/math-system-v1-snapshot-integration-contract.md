# Math System v1 — Snapshot Integration Contract

**Статус:** Интеграция реализована, runtime-проверена и принята  
**Дата:** 2026-11-23  
**Контекст:** Gap Analysis между `expression-v1.md`, реализованным Backend Math Validator и Snapshot V1/V2 Flow

> **Статус реализации (2026-11-23):** контракт ниже описывал исходное расхождение и проектные решения. Интеграция EXPRESSION в Snapshot Submit Flow V1/V2 **реализована и принята**. Фактическое поведение зафиксировано в `EXPRESSION_SNAPSHOT_RUNTIME_VERIFICATION_REPORT_CORRECTED.md` (корневая директория репозитория). Разделы 3–9 сохраняют исторический контекст Gap Analysis и открытые решения; разделы 4–6 реализованы со следующими фактическими деталями:
>
> - V1: ключ ответа `answer`, эталон из `QuestionSnapshot.options[].text` (`isCorrect=true`).
> - V2: ключ ответа `<taskId>:answer`, эталон из `TaskSnapshot.options[].text` (`isCorrect=true`), не из V1-совместимого `questions[].options[]`.
> - Оба потока делегируют в `ExpressionValidator.validate(...)` через `ExpressionValidationRequest`; второй evaluator не создан.
> - Пять статусов `ExpressionValidationStatus` обрабатываются по канонической спецификации: `VERIFIED` → success, `NOT_VERIFIED`/`INVALID_SYNTAX`/`NON_EVALUABLE` → `correct=false, earnedPoints=0`, `INVALID_CONTRACT` → `ExpressionContractException` (HTTP 500) с полным rollback (попытка не сохраняется, XP не начисляется, idempotency key не потребляется).
> - Требуется ровно один `OptionSnapshot` с `isCorrect=true` для EXPRESSION; нарушение инварианта → `INVALID_CONTRACT`.
> - В V2 после первого отрицательного результата проверяются только последующие EXPRESSION Task; их `INVALID_CONTRACT` не маскируется предыдущим отказом; не-EXPRESSION Task пропускаются.
> - Идемпотентность и XP работают по ранее существующей семантике (duplicate не создаётся, повторный XP не начисляется).
>
> Каноническая математическая семантика `docs/specifications/expression-v1.md` и продуктовые решения не изменены.

---

## 1. Purpose and Scope

Данный документ описывает Gap Analysis и проектирует Integration Contract для интеграции математической проверки EXPRESSION v1 (согласно `docs/specifications/expression-v1.md`) в существующий Snapshot Flow (`SnapshotQuestionAttemptService`, `ExerciseSnapshotV1/V2`, `StudentExerciseSnapshotService`).

**В Scope:**
- Gap Analysis требований EXPRESSION v1 vs текущая реализация Snapshot Flow
- Контракт интеграции для Snapshot V1 и V2 (отдельно)
- Способ использования существующего Backend Math Validator
- Требования к сохранению результата проверки в `student_question_attempts`
- Обратная совместимость с историческими Snapshot и Attempts
- Legacy / Snapshot Consistency

**Out of Scope:**
- Реализация Backend Math Validator (отдельный Tech Spec после Approval Gate)
- Изменение Frontend Math Engine
- Изменение Snapshot V1/V2 схем
- Миграции БД
- Historical Replay API (отдельный документ)
- Исправление остальных неподдерживаемых типов (INTERACTIVE_*, MATCHING, ORDERING)

---

## 2. Existing Architecture

### 2.1 Snapshot Flow Overview

```
Student → POST /exercise-references/{id}/questions/{questionSnapshotId}/attempts
    → SnapshotQuestionAttemptService.submitSnapshotAttempt()
        → Load ExerciseReference (active only)
        → Read Snapshot (V1 or V2) via StudentExerciseSnapshotService.getRawSnapshot()
        → Find QuestionSnapshot by questionSnapshotId
        → checkAnswerV1() / checkAnswerV2() based on schemaVersion
        → Lock StudentProfile (PESSIMISTIC_WRITE)
        → Atomic INSERT with idempotency_key (ON CONFLICT DO NOTHING)
        → On conflict: return cached result
        → On success: check previous attempts, save attempt, award XP
        → Return SnapshotAttemptResult
```

### 2.2 Current Supported Types in Snapshot Flow

| Category | Types | V1 Handler | V2 Handler |
|----------|-------|------------|------------|
| **CHOICE_TYPES** | SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE | `checkChoiceV1()` | `checkChoiceV2ForTask()` |
| **SIMPLE_VALUE_TYPES** | SHORT_TEXT, NUMBER | `checkSimpleValueV1()` | `checkSimpleValueV2ForTask()` |
| **STRUCTURED_TYPES** | INPUT, FILL_GAPS, FILL_IN_BLANKS | `checkStructuredV1()` | `checkStructuredV2ForTask()` |
| **Special** | SENTENCE_BUILDER | `checkSentenceBuilderV1()` | `checkSentenceBuilderV2ForTask()` |
| **UNSUPPORTED_TYPES** | INTERACTIVE_PDF, INTERACTIVE_IMAGE, MATCHING, ORDERING, **EXPRESSION** | Returns `correct=false, earnedPoints=0` | Same |

**Key Files:**
- `SnapshotQuestionAttemptService.java` — core evaluation logic (lines 82-112 define type lists)
- `StudentExerciseSnapshotService.java` — student-facing DTO mapping (exposes EXPRESSION as TEXT input)
- `ExerciseSnapshotFactory.java` — builds V1/V2 snapshots from Exercise
- `ExerciseSnapshotV1.java`, `ExerciseSnapshotV2.java` — record definitions

### 2.3 EXPRESSION in Current Storage

| Layer | Storage |
|-------|---------|
| **Authoring** | `QuestionOptionEntity.text` (single correct option, `isCorrect=true`) |
| **Snapshot V1** | `ExerciseSnapshotV1.OptionSnapshot.text` (flat options array) |
| **Snapshot V2** | `ExerciseSnapshotV2.OptionSnapshot.text` (per-task options + V1-compat `questions[].options[]`) |
| **Student DTO** | Exposed as `InputType.TEXT` with key `"answer"` (V1) or `"<taskId>:answer"` (V2) |
| **Legacy Flow** | `SimpleValueQuestionAnswerService` — only SHORT_TEXT, NUMBER; EXPRESSION returns 400 |

### 2.4 Backend Math Validator Status

- **Not yet implemented** as a separate component
- Core mathematical engine exists in **Frontend** (`frontend/src/features/lesson-editor/model/math-engine/`)
- `expression-v1.md` defines canonical contract for future backend implementation
- Current Legacy/Snapshot flows do **not** perform mathematical evaluation for EXPRESSION

---

## 3. Gap Analysis

| # | Требование (expression-v1.md) | Текущее состояние (Snapshot Flow) | Gap | Необходимое изменение | Решение требуется? |
|---|-------------------------------|-----------------------------------|-----|----------------------|-------------------|
| **G1** | **EXPRESSION type support** в Snapshot Flow (§3.1 R1-R7) | `EXPRESSION ∈ UNSUPPORTED_TYPES` (line 111). Возвращает `correct=false, earnedPoints=0` | **Полное отсутствие** математической проверки | Добавить EXPRESSION в `SUPPORTED_TYPES`, реализовать `checkExpressionV1/V2()` используя Backend Math Validator | ✅ Да (архитектурное) |
| **G2** | **Каноническая форма эталона** (§4.1): `integer \| fraction`, `gcd=1`, `d>0`, нет `-0` | Эталон хранится как есть в `OptionSnapshot.text` (может быть `15/10`, `1.5`, `3/2`) | Эталон **не нормализован** при сохранении в Snapshot | При построении Snapshot нормализовать `correctAnswer` через Backend Math Validator (или при проверке) | ✅ Да |
| **G3** | **Язык ответа L_v1** (§4.2): `+ - * / × ÷ −`, скобки, unary, decimals, regroup S1 | Ответ передаётся как строка, но проверка отсутствует | Нет парсера/эvaluator'а для L_v1 на Backend | Backend Math Validator должен парсить L_v1 и вычислять точное `(n,d)` | ✅ Да |
| **G4** | **Точная рациональная модель** (§5.1): `bigint` числитель/знаменатель, никаких `Number/double` | Frontend Core использует `bigint`; Backend не имеет точной арифметики | **Backend не имеет** точной рациональной арифметики | Backend Math Validator: `BigInteger` для `n,d`; cross-multiplication для сравнения | ✅ Да |
| **G5** | **Сравнение перекрёстным умножением** (§8.2): `n₁·d₂ = n₂·d₁` | Текущие валидаторы (TEXT/NUMBER) делают строковое/числовое сравнение | Математическое сравнение **не реализовано** | Реализовать в Backend Math Validator | ✅ Да |
| **G6** | **5 категорий результата** (§8.1): `VERIFIED, NOT_VERIFIED, INVALID_SYNTAX, NON_EVALUABLE, INVALID_CONTRACT` | Snapshot flow возвращает только `boolean correct` + `earnedPoints` | Нет детализации причины ошибки | Расширить `SnapshotAttemptResult` / `AnswerCheckResult` категориями | ✅ Да |
| **G7** | **Раздельные лимиты** (§11.1): ответ ≤1000, эталон ≤500, глубина AST <64 | DTO лимит 500 на `correctAnswer`; Snapshot flow не проверяет длину ответа/глубину | Лимиты **не применяются** в Snapshot проверке | Backend Math Validator должен валидировать лимиты и возвращать категории | ✅ Да |
| **G8** | **Resource Guard** (§11.2): размер чисел, нагрузка, время — **обязателен** | Отсутствует | **Полное отсутствие** защитных лимитов | Backend Math Validator должен включать resource guard (параметры — отдельное PO решение) | ✅ Да |
| **G9** | **Legacy-whitelist для эталона** (§4.3): `15/10`, `20/2`, `1.5`, `-0.5`, `5/1`, `0/5` читаются и нормализуются | Эталон в Snapshot может быть любой строкой (как сохранил автор) | Исторические legacy-формы не нормализуются автоматически | При проверке эталона: читать legacy-whitelist, нормализовать в каноническую форму | ✅ Да |
| **G10** | **Ошибки эталона → INVALID_CONTRACT** (§8.2, §9): пустой, >500, вне whitelist, невычислимый | Snapshot flow не проверяет эталон отдельно; если эталон неверен — просто `correct=false` | **Категоризация ошибки эталона отсутствует** | Backend Math Validator: сначала валидировать эталон, при ошибке → `INVALID_CONTRACT` | ✅ Да |
| **G11** | **V2 Task-based структура**: каждый Task имеет свой `taskType` и `options[]` | `checkAnswerV2()` итерирует Tasks, проверяет каждый по своему `taskType` | **Готово** — архитектура поддерживает per-task проверку | EXPRESSION в V2 будет проверяться как Task с `taskType=EXPRESSION` | ❌ Нет (уже работает) |
| **G12** | **V1 Flat структура**: один вопрос — один тип, плоский `options[]` | `checkAnswerV1()` использует `question.questionType()` и `question.options()` | **Готово** — архитектура поддерживает flat проверку | EXPRESSION в V1 будет проверяться как вопрос с `questionType=EXPRESSION` | ❌ Нет (уже работает) |
| **G13** | **Student DTO для EXPRESSION**: уже выставляется как `InputType.TEXT` с ключом `answer` | `StudentExerciseSnapshotService.mapQuestionV1/V2/mapTaskV2` создаёт `StudentInputDefinition("answer", TEXT, IMMEDIATE)` | **Готово** — Frontend получит поле для ввода | Никаких изменений в DTO не требуется | ❌ Нет |
| **G14** | **Idempotency / Attempt Persistence**: `answer_payload`, `exercise_reference_id`, `question_snapshot_id` | V221 migration добавил все необходимые поля | **Готово** — схема БД готова | Математический результат сохраняется в существующие поля | ❌ Нет |
| **G15** | **Historical Replay**: нужен доступ к `ExerciseReference.snapshot` + `answer_payload` | Схема позволяет, API не реализован | Historical Replay API **отсутствует** | Отдельный документ/задача (out of scope данного контракта) | ❌ Нет (out of scope) |
| **G16** | **DRAFT QuestionVersion в Snapshot** (Final Report §1.2) | `ProgramDraftFactory.copyQuestions()` берёт последнюю DRAFT, если нет PUBLISHED | **Риск**: Snapshot может зафиксировать неопубликованное задание | Требуется решение: запретить DRAFT в Snapshot или документировать | ✅ Да (продуктовое) |
| **G17** | **Единый evaluator для Legacy и Snapshot** (Final Report §Open Decisions) | Legacy: `SimpleValueQuestionAnswerService` (string match); Snapshot: отдельный flow | **Два разных пути** проверки → разные результаты при обновлении вопроса | Backend Math Validator должен использоваться **обоими** flow | ✅ Да (архитектурное) |
| **G18** | **QuestionVersion ID не в Snapshot** (Final Report §2.3) | Snapshot хранит `QuestionSnapshot.id` (≠ QuestionVersion.id) | Нельзя восстановить версию вопроса для аудита | Не блокирует проверку (используется contentJson); для аудита — отдельное решение | ❌ Нет (не блокирует) |

---

## 4. Snapshot V1 Integration

### 4.1 Data Extraction from V1 Snapshot

Для EXPRESSION вопроса в V1 Snapshot структура:

```java
// ExerciseSnapshotV1.QuestionSnapshot
record QuestionSnapshot(
    UUID id,                    // questionSnapshotId
    String title,
    String questionText,
    String explanation,
    String questionType,        // "EXPRESSION"
    Integer difficultyLevel,
    Integer points,
    List<OptionSnapshot> options,  // flat options — ОДИН correct option
    String contentJson          // null для EXPRESSION (не content-payload тип)
) {}

// ExerciseSnapshotV1.OptionSnapshot
record OptionSnapshot(
    UUID id,
    String text,                // ЭТО correctAnswer (например "3/2" или "15/10")
    boolean isCorrect,
    Integer orderNumber
) {}
```

**Извлечение эталона (correctAnswer):**
```java
String correctAnswer = question.options().stream()
    .filter(OptionSnapshot::isCorrect)
    .findFirst()
    .map(OptionSnapshot::text)
    .orElseThrow(() -> new IllegalStateException("EXPRESSION question has no correct option"));
```

### 4.2 Answer Key Convention (V1)

| Question Type | Answer Key in `request.answers()` |
|---------------|-----------------------------------|
| EXPRESSION (V1 flat) | `"answer"` → student expression string |

### 4.3 V1 Check Algorithm

```java
// В SnapshotQuestionAttemptService.checkAnswerV1()
private AnswerCheckResult checkExpressionV1(
        ExerciseSnapshotV1.QuestionSnapshot question,
        Map<String, String> answers,
        int maxPoints) {
    
    String studentAnswer = answers.get("answer");
    if (studentAnswer == null || studentAnswer.trim().isEmpty()) {
        return new AnswerCheckResult(false, 0, EvaluationVerdict.INVALID_SYNTAX);
    }
    
    String correctAnswer = extractCorrectAnswer(question); // from OptionSnapshot.text
    
    // DELEGATE to Backend Math Validator
    MathEvaluationResult result = mathValidator.evaluate(
        correctAnswer,      // reference (canonical or legacy-whitelist)
        studentAnswer,      // student response (L_v1)
        maxPoints
    );
    
    return new AnswerCheckResult(
        result.verdict() == VERIFIED,
        result.earnedPoints(),
        result.verdict()
    );
}
```

### 4.4 V1 Student DTO (Already Implemented)

`StudentExerciseSnapshotService.mapQuestionV1()` уже создаёт для EXPRESSION:
- `StudentInputDefinition("answer", InputType.TEXT, EvaluationMode.IMMEDIATE)`
- Frontend рендерит текстовое поле для ввода

---

## 5. Snapshot V2 Integration

### 5.1 Data Extraction from V2 Snapshot

Для EXPRESSION вопроса в V2 Snapshot структура:

```java
// ExerciseSnapshotV2.QuestionSnapshotV2
record QuestionSnapshotV2(
    UUID id,                    // questionSnapshotId
    String title,
    String questionText,
    String explanation,
    String questionType,        // "EXPRESSION" (для совместимости)
    Integer difficultyLevel,
    Integer points,
    String contentJson,         // null для EXPRESSION
    List<TaskSnapshot> tasks,   // ОДИН Task с taskType=EXPRESSION (position=1)
    List<OptionSnapshot> flatOptions  // V1-compat: options из primary task
) {}

// ExerciseSnapshotV2.TaskSnapshot
record TaskSnapshot(
    UUID id,                    // taskId
    Integer position,           // 1 для primary
    String taskType,            // "EXPRESSION"
    String content,             // question text
    String contentJson,         // null для EXPRESSION
    String generalExplanation,
    String stepByStepSolution,
    List<OptionSnapshot> options  // ОДИН correct option с text=correctAnswer
) {}
```

**Извлечение эталона (correctAnswer):**
```java
// В V2 эталон в TaskSnapshot.options[] (primary task, position=1)
ExerciseSnapshotV2.TaskSnapshot primaryTask = question.tasks().stream()
    .filter(t -> t.position() == 1)
    .findFirst()
    .orElseThrow();

String correctAnswer = primaryTask.options().stream()
    .filter(OptionSnapshot::isCorrect)
    .findFirst()
    .map(OptionSnapshot::text)
    .orElseThrow();
```

### 5.2 Answer Key Convention (V2)

| Task Type | Answer Key in `request.answers()` |
|-----------|-----------------------------------|
| EXPRESSION (V2 task) | `"<taskId>:answer"` → student expression string |

### 5.3 V2 Check Algorithm

```java
// В SnapshotQuestionAttemptService.checkAnswerV2() — внутри цикла по tasks
private AnswerCheckResult checkExpressionV2ForTask(
        ExerciseSnapshotV2.TaskSnapshot task,
        Map<String, String> answers,
        int maxPoints) {
    
    String studentAnswer = answers.get(task.id() + ":answer");
    if (studentAnswer == null || studentAnswer.trim().isEmpty()) {
        return new AnswerCheckResult(false, 0, EvaluationVerdict.INVALID_SYNTAX);
    }
    
    String correctAnswer = extractCorrectAnswer(task); // from TaskSnapshot.options
    
    // DELEGATE to Backend Math Validator
    MathEvaluationResult result = mathValidator.evaluate(
        correctAnswer,
        studentAnswer,
        maxPoints
    );
    
    return new AnswerCheckResult(
        result.verdict() == VERIFIED,
        result.earnedPoints(),
        result.verdict()
    );
}
```

### 5.4 V2 Student DTO (Already Implemented)

`StudentExerciseSnapshotService.mapTaskV2()` уже создаёт для EXPRESSION Task:
- `StudentInputDefinition("answer", InputType.TEXT, EvaluationMode.IMMEDIATE)`
- В `StudentSnapshotTaskResponse` — Frontend рендерит поле ввода внутри Task

---

## 6. Mathematical Evaluation Contract

### 6.1 Backend Math Validator Interface

```java
public interface MathExpressionValidator {
    /**
     * Evaluates student's mathematical expression against reference answer.
     * 
     * @param referenceAnswer  correctAnswer from Snapshot (canonical or legacy-whitelist form)
     * @param studentAnswer    student's response (L_v1 language)
     * @param maxPoints        maximum points for the question/task
     * @return evaluation result with verdict, earned points, and error details
     */
    MathEvaluationResult evaluate(String referenceAnswer, String studentAnswer, int maxPoints);
}

public record MathEvaluationResult(
    EvaluationVerdict verdict,        // VERIFIED, NOT_VERIFIED, INVALID_SYNTAX, NON_EVALUABLE, INVALID_CONTRACT
    int earnedPoints,                 // maxPoints if VERIFIED, else 0
    String normalizedReference,       // canonical form of reference (for audit)
    String normalizedStudent,         // canonical form of student answer (for audit)
    String errorCode,                 // specific error code (e.g., "DIVISION_BY_ZERO", "UNSUPPORTED_OPERATION")
    String errorDetail                // human-readable detail for logging/debug
) {}

public enum EvaluationVerdict {
    VERIFIED,           // both valid, values equal
    NOT_VERIFIED,       // both valid, values differ
    INVALID_SYNTAX,     // student answer: empty, >1000 chars, AST depth ≥64, not L_v1
    NON_EVALUABLE,      // student answer: valid syntax but undefined (1/0, 2^3, x+1)
    INVALID_CONTRACT    // reference: missing/empty/>500/not in whitelist/not evaluable
                       // OR student answer: missing/null/wrong channel
}
```

### 6.2 Evaluation Algorithm (per expression-v1.md §8.3)

```java
MathEvaluationResult evaluate(String reference, String student, int maxPoints) {
    // STEP 1: Validate REFERENCE (correctAnswer)
    String refTrimmed = reference == null ? "" : reference.trim();
    if (refTrimmed.isEmpty()) {
        return INVALID_CONTRACT("reference_empty");
    }
    if (refTrimmed.length() > 500) {
        return INVALID_CONTRACT("reference_too_long");
    }
    
    // Check reference against canonical + legacy whitelist
    if (!isCanonicalForm(refTrimmed) && !isLegacyWhitelist(refTrimmed)) {
        return INVALID_CONTRACT("reference_not_in_whitelist");
    }
    
    // Parse & evaluate reference
    Rational refValue;
    try {
        refValue = parseAndEvaluate(refTrimmed);  // Core parser + evaluator with S1 regroup
    } catch (MathError e) {
        return INVALID_CONTRACT("reference_" + e.code()); // INVALID_EXPRESSION, DIVISION_BY_ZERO, etc.
    }
    
    // STEP 2: Validate STUDENT ANSWER
    if (student == null) {
        return INVALID_CONTRACT("answer_missing");
    }
    String stuTrimmed = student.trim();
    if (stuTrimmed.isEmpty()) {
        return INVALID_SYNTAX("answer_empty");
    }
    if (stuTrimmed.length() > 1000) {
        return INVALID_SYNTAX("answer_too_long");
    }
    
    // Parse student answer (L_v1 grammar)
    AstNode studentAst;
    try {
        studentAst = parseL_v1(stuTrimmed);
    } catch (ParseError e) {
        return INVALID_SYNTAX(e.code()); // UNEXPECTED_TOKEN, MISSING_OPERAND, etc.
    }
    
    // Check AST depth
    if (studentAst.depth() >= 64) {
        return INVALID_SYNTAX("ast_depth_exceeded");
    }
    
    // Evaluate student answer
    Rational stuValue;
    try {
        stuValue = evaluateAst(studentAst); // with S1 regroup
    } catch (MathError e) {
        if (e.code() == DIVISION_BY_ZERO) return NON_EVALUABLE("division_by_zero");
        if (e.code() == UNSUPPORTED_OPERATION) return NON_EVALUABLE("unsupported_operation");
        return NON_EVALUABLE(e.code());
    }
    
    // STEP 3: Compare via cross-multiplication (exact integer arithmetic)
    boolean equal = refValue.numerator().multiply(stuValue.denominator())
                    .equals(stuValue.numerator().multiply(refValue.denominator()));
    
    if (equal) {
        return VERIFIED(maxPoints, refValue.canonical(), stuValue.canonical());
    } else {
        return NOT_VERIFIED(0, refValue.canonical(), stuValue.canonical());
    }
}
```

### 6.3 Resource Guard Requirements (§11.2)

| Guard | Scope | Category on Exceed |
|-------|-------|-------------------|
| Intermediate integer bit-length (n, d, n₁·d₂, n₂·d₁) | Reference parse, Student parse, Comparison | **Требует PO решения** (§11.6 E) |
| Computational steps / time | Parser, Evaluator, Cross-multiply | **Требует PO решения** |
| AST node count | Parser | **Требует PO решения** |

> **Note:** Числовые параметры и категория результата при превышении остаются `[ОТКРЫТО]` до отдельного PO решения перед реализацией Backend Validator. Отсутствие параметров не отменяет обязательности guard'а.

### 6.4 Legacy Whitelist Handling (§4.3, §11.6 G)

```java
boolean isLegacyWhitelist(String s) {
    return switch (s) {
        case "15/10", "20/2", "5/1", "0/5", "1.5", "-0.5" -> true;
        default -> false;
    };
}

// Normalization: legacy → canonical
String normalizeReference(String s) {
    if (isCanonicalForm(s)) return s;
    if (isLegacyWhitelist(s)) return parseAndEvaluate(s).canonical();
    throw new IllegalArgumentException("Not in whitelist: " + s);
}
```

**Policy for Historical Values (§11.6 G):**
- **New/Edited** `correctAnswer` → MUST be in canonical ∪ legacy-whitelist → else `INVALID_CONTRACT`
- **Historical** (pre-existing) values outside whitelist → **TEMPORARILY** accepted without new whitelist check (per PO decision F-09)
- Inventory of historical values required before final policy

---

## 7. Attempt Persistence and Historical Compatibility

### 7.1 Data Saved per Attempt (V221 Schema)

| Column | Source for EXPRESSION |
|--------|----------------------|
| `attempt_source` | `SNAPSHOT` |
| `exercise_reference_id` | From request path |
| `question_snapshot_id` | From request path |
| `answer_payload` | JSON: `{"answer": "..."}` (V1) or `{"<taskId>:answer": "..."}` (V2) |
| `correct` | `verdict == VERIFIED` |
| `earned_points` | `maxPoints` if VERIFIED else 0 |
| `max_points` | `question.points()` from Snapshot |
| `xp_awarded`, `xp_gain_*` | From XpService (only on first VERIFIED) |
| `idempotency_key` | Client-provided UUID |
| `interaction_id` | Server-generated UUID |

### 7.2 Historical Replay Capability

Для воспроизведения исторической проверки EXPRESSION:
1. Load `ExerciseReference` by `exercise_reference_id` → deserialize Snapshot (V1/V2)
2. Find `QuestionSnapshot`/`TaskSnapshot` by `question_snapshot_id`
3. Extract `correctAnswer` from `OptionSnapshot.text` (V1) or `TaskSnapshot.options[].text` (V2)
4. Parse `answer_payload` JSON → get student answer string
5. Re-run `MathExpressionValidator.evaluate(correctAnswer, studentAnswer, maxPoints)`
6. Compare result with stored `correct`, `earned_points`, `verdict` (if stored)

> **Current Gap:** `EvaluationVerdict` категория **не сохраняется** в `student_question_attempts`. Только `correct` (boolean) и `earned_points`.

**Recommendation:** Добавить колонку `evaluation_verdict VARCHAR(30)` для хранения категории (`VERIFIED`, `NOT_VERIFIED`, `INVALID_SYNTAX`, `NON_EVALUABLE`, `INVALID_CONTRACT`). Без этого исторический replay не может восстановить полную категоризацию.

### 7.3 Backward Compatibility with Pre-EXPRESSION Attempts

| Attempt Era | `attempt_source` | `answer_payload` | Handling |
|-------------|------------------|------------------|----------|
| Pre-EXPRESSION (other types) | `SNAPSHOT` / `LEGACY` | Various | Unchanged — existing evaluators handle |
| EXPRESSION before integration | `SNAPSHOT` | `{"answer": "..."}` | Stored as `correct=false, earnedPoints=0` (UNSUPPORTED_TYPES). **Cannot be re-evaluated** without historical replay (different verdict semantics). |
| EXPRESSION after integration | `SNAPSHOT` | `{"answer": "..."}` | Evaluated by Math Validator, full verdict stored |

**No migration needed** for historical attempts. They remain with `correct=false`. Re-evaluation only possible via Historical Replay API (future).

---

## 8. Legacy / Snapshot Consistency

### 8.1 Current Divergence

| Flow | Evaluation Method | Reference Source |
|------|-------------------|------------------|
| **Legacy Submit** (`QuestionAnswerController` → `SimpleValueQuestionAnswerService`) | String exact match (`trim().toLowerCase()`) | Live `QuestionVersionEntity` → `QuestionOptionEntity.text` |
| **Snapshot Flow** (`SnapshotQuestionAttemptService`) | **No evaluation for EXPRESSION** (UNSUPPORTED) | Frozen `ExerciseReference.snapshot` → `OptionSnapshot.text` |

### 8.2 Target State (Post-Integration)

| Flow | Evaluation Method | Reference Source |
|------|-------------------|------------------|
| **Legacy Submit** | **MathExpressionValidator** | Live `QuestionVersionEntity` → `QuestionOptionEntity.text` |
| **Snapshot Flow** | **MathExpressionValidator** | Frozen `ExerciseReference.snapshot` → `OptionSnapshot.text` |

**Both flows MUST use the same `MathExpressionValidator` implementation** to guarantee identical results for the same (reference, student) pair.

### 8.3 Integration Points

| Flow | Current Entry Point | Integration Change |
|------|---------------------|-------------------|
| Legacy Submit | `QuestionAnswerController.submitAnswer()` → `SimpleValueQuestionAnswerService.submitAnswer()` | Add EXPRESSION to supported types in controller; delegate to `MathExpressionValidator` |
| Snapshot Submit | `SnapshotQuestionAttemptService.submitSnapshotAttempt()` → `checkAnswerV1/V2()` | Add EXPRESSION to `SUPPORTED_TYPES`; add `checkExpressionV1/V2ForTask()` delegating to `MathExpressionValidator` |

### 8.4 Reference Normalization Consistency

- **Legacy Flow:** Reference from live `QuestionOptionEntity.text` — may be legacy form (`15/10`, `1.5`)
- **Snapshot Flow:** Reference from frozen `OptionSnapshot.text` — captured at snapshot time, may be legacy form

**Both must pass through `normalizeReference()`** (canonical ∪ legacy-whitelist → canonical) before evaluation. This ensures:
- Same mathematical result regardless of stored form
- `INVALID_CONTRACT` for new/edited references outside whitelist
- Historical legacy forms in Snapshots are correctly normalized

---

## 9. Open Product and Architecture Decisions

| # | Вопрос | Варианты | Последствия | Рекомендация | Кто принимает решение |
|---|--------|----------|-------------|--------------|----------------------|
| **OD1** | **DRAFT QuestionVersion в Snapshot** (Final Report §1.2, Gap G16) | A. Запретить: при создании Snapshot требовать PUBLISHED версию вопроса<br>B. Разрешить: документировать, что Snapshot может зафиксировать DRAFT<br>C. Разрешить с предупреждением: логировать, но не блокировать | A: Гарантирует, что Snapshot = опубликованное задание. Может блокировать создание Draft программы, если вопросы не опубликованы.<br>B: Проще реализация. Риск: ученик получает неопубликованное содержимое.<br>C: Компромисс, но не решает проблему качества. | **A** — требовать PUBLISHED версию при создании ExerciseReference. Если нет PUBLISHED — ошибка/пропуск вопроса. Это соответствует принципу "Snapshot = опубликованное задание". | **PO** (продуктовое) |
| **OD2** | **QuestionVersionEntity ID в Snapshot** (Final Report §2.3, Gap G18) | A. Добавить `questionVersionId` в `QuestionSnapshot`/`QuestionSnapshotV2`<br>B. Не добавлять — для проверки не нужен (используется contentJson)<br>C. Добавить опционально для аудита | A: Требует миграции Snapshot схемы (V3), изменения factory, увеличение размера JSON. Полезно для аудита.<br>B: Текущего достаточно. Аудит можно делать через ExerciseReference + questionSnapshotId.<br>C: Сложнее, неясная семантика. | **B** — не добавлять. Для воспроизведения проверки достаточно Snapshot contentJson. Аудит версии — отдельная задача, если потребуется. | **Архитектор** (техническое) |
| **OD3** | **Historical Replay API** (Final Report §Open Decisions, Gap G15) | A. Реализовать как часть интеграции EXPRESSION<br>B. Отдельный документ/задача после интеграции<br>C. Не реализовывать — достаточен прямой доступ к БД | A: Расширяет scope интеграции. Нужен для аудита и отладки.<br>B: Чистая разделение ответственностей. Интеграция даёт данные, Replay — отдельный продукт.<br>C: Операционный риск. | **B** — отдельная задача. Контракт интеграции обеспечивает необходимые данные (snapshot + answer_payload). Replay API проектируется отдельно. | **PO / Архитектор** |
| **OD4** | **Единый Evaluator для Legacy и Snapshot** (Gap G17) | A. Оба flow вызывают один `MathExpressionValidator` bean<br>B. Legacy flow остаётся на string match, только Snapshot получает Math Validator<br>C. Два разных validator'а с единым интерфейсом | A: Гарантирует идентичные результаты. Требует рефакторинга `SimpleValueQuestionAnswerService`.<br>B: Разные результаты для одного вопроса (live vs frozen). Нарушает консистентность.<br>C: Дублирование логики, риск расхождений. | **A** — обязательно. `MathExpressionValidator` должен быть single source of truth для математической проверки во всех flow. | **Архитектор** (архитектурное) |
| **OD5** | **Resource Guard Parameters** (expression-v1.md §11.2, §11.6 E) | A. Установить консервативные дефолты (например, max bits=4096, max time=100ms), категория `NON_EVALUABLE`<br>B. Ждать явного PO решения перед любой реализацией<br>C. Реализовать без guard'а, добавить позже | A: Позволяет начать реализацию. Риск: параметры могут потребовать изменения.<br>B: Блокирует реализацию до решения PO.<br>C: Небезопасно — DoS вектор через большие числа/глубокие AST. | **A с оговоркой** — реализовать guard с конфигурируемыми параметрами (application.yml), дефолты консервативные. Категория превышения — `NON_EVALUABLE` (как `DIVISION_BY_ZERO`). PO подтверждает/корректирует до релиза. | **PO** (параметры) + **Архитектор** (категория) |
| **OD6** | **EvaluationVerdict Persistence** (Gap G15, §7.2) | A. Добавить колонку `evaluation_verdict` в `student_question_attempts` (миграция)<br>B. Не сохранять — выводить из `correct` + контекста<br>C. Сохранять в `answer_payload` как расширение JSON | A: Полная историческая воспроизводимость. Требует миграции Vxxx.<br>B: Потеря информации для `INVALID_SYNTAX` vs `NON_EVALUABLE` vs `INVALID_CONTRACT`.<br>C: Нет схемы, сложно запрашивать. | **A** — добавить колонку. Необходима для полного Historical Replay и аналитики. Миграция простая (nullable, default NULL для старых записей). | **Архитектор / DBA** |
| **OD7** | **Historical correctAnswer Outside Whitelist Policy** (expression-v1.md §11.6 G) | A. При проверке исторических Snapshots: принимать любые непустые строки, пытаться вычислить<br>B. При проверке исторических Snapshots: если вне whitelist → `INVALID_CONTRACT`<br>C. Инвентаризация → PO решение → затем политика | A: Максимальная обратная совместимость. Риск: принять `x^2`, `1/0` как валидные эталоны.<br>B: Строго, но может сломать старые задания.<br>C: Правильный процесс, но требует времени. | **C** — процесс F-09: сначала инвентаризация, затем PO решение. Пока — временно пропускать исторические значения без whitelist проверки (как в F-09). | **PO** (после инвентаризации) |

---

## 10. Recommended Integration Plan

### Phase 1: Backend Math Validator Implementation (Tech Spec → Approval Gate → Implementation)
1. Define `MathExpressionValidator` interface and `MathEvaluationResult` record
2. Implement exact rational arithmetic (`BigInteger` numerator/denominator)
3. Implement L_v1 parser (recursive descent, grammar per §4.2)
4. Implement evaluator with S1 regroup (port from Frontend Core)
5. Implement cross-multiplication comparison
6. Implement Resource Guard (configurable limits, `NON_EVALUABLE` on exceed)
7. Implement Legacy Whitelist normalization
8. Unit tests against `expression-v1.md` examples (§7.3, §8.2, §9)

### Phase 2: Snapshot Flow Integration
1. Add `MathExpressionValidator` bean to `SnapshotQuestionAttemptService`
2. Add `EXPRESSION` to `SUPPORTED_TYPES` (remove from `UNSUPPORTED_TYPES`)
3. Implement `checkExpressionV1()` and `checkExpressionV2ForTask()`
4. Update `AnswerCheckResult` to carry `EvaluationVerdict`
5. Propagate verdict to attempt persistence (new column `evaluation_verdict`)

### Phase 3: Legacy Flow Integration
1. Add EXPRESSION to supported types in `QuestionAnswerController`
2. Refactor `SimpleValueQuestionAnswerService` to delegate EXPRESSION to `MathExpressionValidator`
3. Ensure both flows use same validator instance

### Phase 4: Historical Compatibility & Migration
1. Migration Vxxx: add `evaluation_verdict VARCHAR(30)` to `student_question_attempts`
2. Inventory historical EXPRESSION `correctAnswer` values (per F-09)
3. PO decision on historical policy (OD7)

### Phase 5: Verification & Acceptance
1. Integration tests: Legacy vs Snapshot same (reference, answer) → same verdict
2. Snapshot V1/V2 EXPRESSION end-to-end tests
3. Resource Guard stress tests
4. Historical Replay smoke test (manual)

---

## 11. Acceptance Criteria

| AC ID | Criterion | Verification Method |
|-------|-----------|---------------------|
| **AC1** | EXPRESSION questions in Snapshot V1 Activities are evaluated mathematically | E2E test: create Program Draft with EXPRESSION question → publish → student submits answer → `VERIFIED`/`NOT_VERIFIED` per math equivalence |
| **AC2** | EXPRESSION questions in Snapshot V2 Activities (Task-based) are evaluated mathematically | E2E test: same as AC1 but V2 snapshot schema |
| **AC3** | Mathematical equivalence follows S1 regroup semantics (`1/2 ÷ 3/4 = 2/3`) | Unit tests: all examples from `expression-v1.md` §7.3, §8.2, §9 |
| **AC4** | Five verdict categories correctly returned and persisted | Unit tests: each category triggered; DB column `evaluation_verdict` populated |
| **AC5** | Legacy whitelist forms (`15/10`, `1.5`) accepted as reference and normalized | Unit tests: reference=`15/10`, student=`3/2` → `VERIFIED` |
| **AC6** | New/edited reference outside whitelist → `INVALID_CONTRACT` | Unit test: reference=`1/2+1/3` → `INVALID_CONTRACT` |
| **AC7** | Student answer limits enforced: >1000 chars → `INVALID_SYNTAX`, AST depth ≥64 → `INVALID_SYNTAX` | Unit tests |
| **AC8** | Resource Guard active: huge integers / deep recursion → `NON_EVALUABLE` | Stress test |
| **AC9** | Legacy Submit (live) and Snapshot Submit (frozen) produce **identical verdict** for same (reference, answer) pair | Integration test: same correctAnswer + studentAnswer → both flows → same `MathEvaluationResult` |
| **AC10** | Historical attempts (pre-integration) remain unchanged (`correct=false`) | Migration test: old attempts untouched |
| **AC11** | Student DTO for EXPRESSION exposes text input field (already implemented) | Manual/Existing test |
| **AC12** | Idempotency works for EXPRESSION attempts (duplicate request → cached result) | Existing idempotency test covers |

---

## 12. References

- `docs/specifications/expression-v1.md` — Canonical EXPRESSION v1 contract
- `docs/specifications/math-system-v1.md` — Top-level Math System requirements
- `SNAPSHOT_LIFECYCLE_COW_FINAL_REPORT.md` — Stage 3 Final Verification
- `docs/ai/student-question-attempt-audit.md` — Attempt persistence audit
- `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/snapshot/SnapshotQuestionAttemptService.java`
- `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/StudentExerciseSnapshotService.java`
- `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java`
- `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/SimpleValueQuestionAnswerService.java`
- `backend/src/main/resources/db/migration/V221__add_idempotency_key_to_student_question_attempts.sql`
- `frontend/src/features/lesson-editor/model/math-engine/` — Core Math Engine (reference implementation)

---

**Статус документа:** Интеграция реализована и runtime-проверена (2026-11-23). Разделы 3–9 сохраняют исторический контекст Gap Analysis и открытые решения OD1–OD7, которые не были приняты в рамках этой интеграции.  
**Подтверждение реализации:** `EXPRESSION_SNAPSHOT_RUNTIME_VERIFICATION_REPORT_CORRECTED.md`.