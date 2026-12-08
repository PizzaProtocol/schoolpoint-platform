# Audit Report: StudentQuestionAttemptEntity and Answer Submission Flow

**Date**: 2025-11-17  
**Scope**: Complete audit of `StudentQuestionAttemptEntity`, table structure, answer submission/checking chain, and idempotency mechanisms  
**Method**: Source code and migration inspection (no execution, no modifications)

---

## 1. Entity Structure — `StudentQuestionAttemptEntity`

**File**: `backend/src/main/java/ru/ildar/schoolpoint/question/entity/StudentQuestionAttemptEntity.java`

```java
@Entity
@Table(
    name = "student_question_attempts",
    indexes = {
        @Index(name = "idx_student_attempts_student", columnList = "student_profile_id"),
        @Index(name = "idx_student_attempts_question", columnList = "question_id"),
        @Index(name = "idx_student_attempts_answered_at", columnList = "answered_at"),
        @Index(name = "idx_student_attempts_type", columnList = "attempt_type"),
        @Index(name = "idx_student_attempts_interaction", columnList = "interaction_id")
    }
)
public class StudentQuestionAttemptEntity extends BaseEntity {
    // Primary Key (inherited from BaseEntity)
    Long id;                          // BIGINT, IDENTITY (auto-increment)

    // Relationships
    @ManyToOne(fetch = LAZY, optional = false)
    @JoinColumn(name = "student_profile_id", nullable = false, referencedColumnName = "user_id")
    StudentProfileEntity studentProfile;  // FK → student_profiles.user_id (Long)

    @ManyToOne(fetch = LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false)
    QuestionEntity question;              // FK → questions.id (Long)

    // Answer data
    String answer;                        // VARCHAR(255), NOT NULL
    boolean correct;                      // BOOLEAN, NOT NULL
    Integer earnedPoints;                 // INT, NOT NULL
    Instant answeredAt;                   // TIMESTAMP, NOT NULL

    // Classification
    @Enumerated(EnumType.STRING)
    QuestionAttemptType attemptType = QuestionAttemptType.LEARNING;  // VARCHAR(20), NOT NULL

    // Request tracing
    UUID interactionId;                   // UUID, NOT NULL

    // Audit (from BaseEntity)
    Instant createdAt;                    // TIMESTAMP, NOT NULL
    Instant updatedAt;                    // TIMESTAMP, NOT NULL
    Long version;                         // BIGINT, optimistic locking
}
```

### Table Definition (Migration V11)

**File**: `backend/src/main/resources/db/migration/V11__create_legacy_questions.sql:42-63`

```sql
CREATE TABLE student_question_attempts (
    id BIGSERIAL PRIMARY KEY,
    student_profile_id BIGINT NOT NULL,
    question_id BIGINT NOT NULL,
    answer VARCHAR(255) NOT NULL,
    correct BOOLEAN NOT NULL,
    earned_points INT NOT NULL,
    answered_at TIMESTAMP NOT NULL,
    attempt_type VARCHAR(20) NOT NULL DEFAULT 'LEARNING',
    interaction_id UUID NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_sqa_student FOREIGN KEY (student_profile_id) REFERENCES student_profiles(user_id),
    CONSTRAINT fk_sqa_question FOREIGN KEY (question_id) REFERENCES questions(id)
);

CREATE INDEX idx_student_attempts_student ON student_question_attempts(student_profile_id);
CREATE INDEX idx_student_attempts_question ON student_question_attempts(question_id);
CREATE INDEX idx_student_attempts_answered_at ON student_question_attempts(answered_at);
CREATE INDEX idx_student_attempts_type ON student_question_attempts(attempt_type);
CREATE INDEX idx_student_attempts_interaction ON student_question_attempts(interaction_id);
```

### Key Observations

| Aspect | Finding | Evidence |
|--------|---------|----------|
| **Primary Key** | `Long` (BIGSERIAL/IDENTITY) | `BaseEntity.id` @GeneratedValue(IDENTITY) |
| **Student FK** | `student_profile_id` → `student_profiles.user_id` (Long) | `@JoinColumn(referencedColumnName = "user_id")` |
| **Question FK** | `question_id` → `questions.id` (Long) | `@JoinColumn(name = "question_id")` |
| **Unique Constraints** | **NONE** on (student, question, answer) or interaction_id | Migration only has FKs and indexes |
| **Indexes** | 5 single-column indexes only | No composite/unique indexes |

---

## 2. QuestionAttemptRecorder — `recordAttempt()`

**File**: `backend/src/main/java/ru/ildar/schoolpoint/question/service/QuestionAttemptRecorder.java:22-46`

```java
public StudentQuestionAttemptEntity recordAttempt(
        StudentProfileEntity studentProfile,
        QuestionEntity question,
        String userAnswer,
        boolean isCorrect,
        int earnedPoints,
        QuestionAttemptType attemptType,
        Instant timestamp,
        UUID interactionId
) {
    StudentQuestionAttemptEntity attempt = new StudentQuestionAttemptEntity();
    attempt.setStudentProfile(studentProfile);
    attempt.setQuestion(question);
    attempt.setAnswer(userAnswer);
    attempt.setCorrect(isCorrect);
    attempt.setEarnedPoints(earnedPoints);
    attempt.setAnsweredAt(timestamp);
    attempt.setAttemptType(attemptType);
    attempt.setInteractionId(interactionId);

    return attemptRepository.save(attempt);
}
```

### Additional Method

```java
// Checks if student already solved this question correctly (for LEARNING flow)
public boolean isAlreadySolved(Long studentProfileId, Long questionId) {
    return attemptRepository.existsByStudentProfileIdAndQuestionIdAndCorrectTrue(
            studentProfileId, questionId);
}
```

**Repository**: `StudentQuestionAttemptRepository.java:11`

---

## 3. Complete Answer Submission Chain

### 3.1 Entry Point — `QuestionService.submitAnswer()`

**File**: `backend/src/main/java/ru/ildar/schoolpoint/question/service/QuestionService.java:74-101`

```java
@Transactional
public SubmitAnswerResponse submitAnswer(CurrentUser currentUser, SubmitAnswerRequest request) {
    // 1. Rate limiting (in-memory, per-user, 3 seconds)
    questionRateLimitService.validateAnswerRateLimit(currentUser.userId());

    // 2. Generate trace IDs
    Instant now = timeProvider.now();
    UUID interactionId = UUID.randomUUID();      // Per-request trace ID
    UUID questionEventId = UUID.randomUUID();    // For QuestionSolvedEvent
    UUID xpEventId = UUID.randomUUID();          // For XPChangedEvent

    // 3. Load entities (student profile with pessimistic lock)
    StudentProfileEntity studentProfile = loadStudentProfile(currentUser.userId());
    QuestionEntity question = loadAndValidateLearningQuestion(request.questionId());

    // 4. Process answer through flow processor
    QuestionFlowResult flowResult = learningQuestionFlowProcessor.processAnswer(
            studentProfile, question, request.answer(), now, interactionId);

    // 5. Publish domain events (async, after commit)
    publishEvents(questionEventId, xpEventId, studentProfile, question, flowResult, now, interactionId);

    // 6. Return response
    return new SubmitAnswerResponse(
            flowResult.correct(),
            flowResult.earnedXp(),
            studentProfile.getTotalXp(),
            question.getCorrectAnswer()
    );
}
```

### 3.2 Flow Processing — `LearningQuestionFlowProcessor` → `AbstractQuestionFlowProcessor`

**File**: `backend/src/main/java/ru/ildar/schoolpoint/question/flow/AbstractQuestionFlowProcessor.java:31-57`

```java
public QuestionFlowResult processAnswer(
        StudentProfileEntity studentProfile,
        QuestionEntity question,
        String userAnswer,
        Instant timestamp,
        UUID interactionId
) {
    // 1. CHECK CORRECTNESS (exact match, case-insensitive, trimmed)
    boolean isCorrect = exactQuestionAnswerChecker.matches(question.getCorrectAnswer(), userAnswer);

    // 2. INCORRECT ANSWER → record attempt (0 points), return incorrect
    if (!isCorrect) {
        recordAttempt(studentProfile, question, userAnswer, false, 0, timestamp, interactionId);
        return QuestionFlowResult.incorrect(interactionId);
    }

    // 3. CORRECT ANSWER → check if already solved
    boolean alreadySolved = questionAttemptRecorder.isAlreadySolved(studentProfile.getId(), question.getId());

    if (alreadySolved) {
        // Already solved correctly before → record attempt (0 points), return alreadySolved
        recordAttempt(studentProfile, question, userAnswer, true, 0, timestamp, interactionId);
        return QuestionFlowResult.alreadySolved(interactionId);
    }

    // 4. FIRST CORRECT ANSWER → apply progression, earn XP
    return processCorrectAnswer(studentProfile, question, userAnswer, timestamp, interactionId);
}
```

### 3.3 Correctness Determination — `ExactQuestionAnswerChecker`

**File**: `backend/src/main/java/ru/ildar/schoolpoint/question/service/ExactQuestionAnswerChecker.java:29-38`

```java
public boolean matches(String expected, String actual) {
    if (expected == null || actual == null) return false;
    
    String normalizedExpected = normalize(expected);
    String normalizedActual = normalize(actual);
    
    return normalizedExpected.equals(normalizedActual);
}

private String normalize(String answer) {
    return answer.trim().toLowerCase();
}
```

**Logic**: Exact string match after `trim()` + `toLowerCase()`. No fuzzy matching, no NLP, no typo tolerance.

### 3.4 First Correct Answer — Progression & XP

**File**: `AbstractQuestionFlowProcessor.java:59-82`

```java
protected QuestionFlowResult processCorrectAnswer(...) {
    int rawPoints = question.getPoints();
    ProgressionResult progressionResult = progressionStrategy.applyProgression(
            studentProfile, rawPoints, timestamp, interactionId);

    int earnedXp = progressionResult.xpEarned();

    // Record successful attempt WITH earned XP
    recordAttempt(studentProfile, question, userAnswer, true, earnedXp, timestamp, interactionId);

    return QuestionFlowResult.solved(earnedXp, progressionResult, interactionId);
}
```

### 3.5 Event Publishing (Async, After Commit)

**File**: `QuestionService.java:119-146`, `QuestionEventPublisher.java:18-33`

Events published:
- `QuestionSolvedEvent` — contains: `eventId`, `interactionId`, `studentProfileId`, `questionId`, `correct`, `earnedPoints`, `timestamp`
- `XPChangedEvent` — only if `deltaXP > 0`

**Listener**: `QuestionSolvedEventListener.java:15-19` — **only logs**, does NOT persist attempts (already done synchronously in flow processor).

---

## 4. `attempt_type` and `interaction_id` Usage

### 4.1 `QuestionAttemptType` Enum

**File**: `backend/src/main/java/ru/ildar/schoolpoint/question/enums/QuestionAttemptType.java`

```java
public enum QuestionAttemptType {
    ONBOARDING,
    LEARNING;

    public static QuestionAttemptType fromFlowType(QuestionFlowType flowType) {
        return flowType == QuestionFlowType.ONBOARDING ? ONBOARDING : LEARNING;
    }
}
```

### 4.2 Flow Processors Set Attempt Type

| Flow | Processor | `getAttemptType()` Returns |
|------|-----------|---------------------------|
| Learning | `LearningQuestionFlowProcessor.java:24` | `QuestionAttemptType.LEARNING` |
| Onboarding | `OnboardingQuestionFlowProcessor.java:25` | `QuestionAttemptType.ONBOARDING` |

### 4.3 `interaction_id` Generation and Flow

```java
// QuestionService.submitAnswer() line 78
UUID interactionId = UUID.randomUUID();

// Passed through entire chain:
learningQuestionFlowProcessor.processAnswer(..., interactionId)
    → AbstractQuestionFlowProcessor.processAnswer(..., interactionId)
    → recordAttempt(..., interactionId)  // saved to DB
    → QuestionFlowResult(..., interactionId)  // returned in response
    → publishEvents(..., interactionId)  // included in domain events
```

**Purpose**: End-to-end request tracing across logs, events, and database. **Not used for idempotency.**

---

## 5. Idempotency / Duplicate Request Protection — Current State

### 5.1 What EXISTS

| Mechanism | Implementation | Scope | Limitation |
|-----------|---------------|-------|------------|
| **Rate Limiting** | `QuestionRateLimitService.java:16-28` | In-memory `ConcurrentHashMap<Long, LocalDateTime>` per user | 3-second window; **resets on app restart**; **per-JVM** (not distributed) |
| **Already-Solved Check** | `QuestionAttemptRecorder.isAlreadySolved()` | Business logic: prevents XP re-earning for same question | Only blocks XP, **still records attempt** with `earnedPoints=0` |
| **Optimistic Locking** | `BaseEntity.version` | Entity-level concurrent update protection | Not applicable to INSERT |

### 5.2 What is MISSING

| Missing Mechanism | Current Risk |
|-------------------|--------------|
| **Database unique constraint on `interaction_id`** | Duplicate HTTP requests (retries, double-clicks) create multiple attempt rows with different `interaction_id` values |
| **Idempotency key from client** | No `Idempotency-Key` header support; server generates `interactionId` |
| **Distributed rate limiting** | In-memory map fails in multi-instance deployments |
| **Unique constraint on (student, question, answer, timestamp window)** | No protection against identical answer resubmission |
| **Request deduplication at controller/filter level** | Each HTTP request executes full transaction |

### 5.3 Duplicate Request Scenarios

| Scenario | Current Behavior |
|----------|------------------|
| User double-clicks "Submit" | Two transactions, two `interaction_id`, two attempt rows (one may earn XP, second gets `alreadySolved=true`, 0 XP) |
| Client retries on timeout | Same as above — both may succeed if first committed before second executes |
| Network glitch causes duplicate | Same — no server-side deduplication |

---

## 6. `ExerciseReference.id` and Relationships

### 6.1 `ExerciseReference` Identity

**File**: `ExerciseReference.java`, `ContentBaseEntity.java`

```java
// ContentBaseEntity.java:34-36
@Id
@GeneratedValue(strategy = GenerationType.IDENTITY)
protected Long id;  // BIGINT, IDENTITY (auto-increment)
```

```java
// ExerciseReference.java:27-41
@Entity
@Table(name = "exercise_references")
@Getter
public class ExerciseReference extends ContentBaseEntity {
    @Column(name = "original_exercise_id")
    private Long originalExerciseId;  // Provenance only, no FK

    @Column(name = "activity_id", nullable = false, unique = true)
    private Long activityId;  // 1:1 with Activity, unique constraint

    @Column(name = "captured_at", nullable = false, updatable = false)
    private Instant capturedAt;

    @Column(name = "snapshot_schema_version", nullable = false)
    private Integer snapshotSchemaVersion;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "snapshot", nullable = false, columnDefinition = "jsonb", updatable = false)
    private String snapshot;
}
```

### 6.2 Existing Relationships

| From | To | Type | Constraint |
|------|-----|------|------------|
| `ExerciseReference` | `Activity` | Many-to-One (logical 1:1) | `activity_id` UNIQUE, no FK in Activity → ExerciseReference |
| `Activity` | `ExerciseReference` | One-to-One (optional) | `Activity.exerciseReferenceId` (nullable) |
| `ExerciseReference` | `Exercise` (library) | None (provenance only) | `original_exercise_id` — **no FK**, exercise may be deleted |

**Key Invariant** (from `ExerciseReference.java:14-22`):
> Once created, the `snapshot` JSONB NEVER changes. The `originalExerciseId` is for analytics/provenance only. Deleting the source Exercise has zero effect on existing ExerciseReferences.

---

## 7. Summary of Confirmed vs Missing Mechanisms

### ✅ Confirmed Present

| Mechanism | Location |
|-----------|----------|
| Attempt persistence (all answers) | `QuestionAttemptRecorder.recordAttempt()` |
| Correctness checking (exact match) | `ExactQuestionAnswerChecker.matches()` |
| Already-solved XP protection | `QuestionAttemptRecorder.isAlreadySolved()` |
| Attempt classification (LEARNING/ONBOARDING) | `QuestionAttemptType` enum + flow processors |
| Request tracing via `interaction_id` | Generated in `QuestionService`, propagated throughout |
| Rate limiting (basic, in-memory) | `QuestionRateLimitService` |
| Domain events for solved questions | `QuestionEventPublisher` + `QuestionSolvedEventListener` |
| Pessimistic locking on student profile | `StudentProfileRepository.findByUserIdForUpdate()` |
| Optimistic locking on entities | `BaseEntity.version` / `ContentBaseEntity.version` |

### ❌ Confirmed Absent

| Missing Mechanism | Impact |
|-------------------|--------|
| **Unique constraint on `interaction_id`** | Duplicate HTTP requests create duplicate attempt rows |
| **Client-provided idempotency key** | No way for client to guarantee exactly-once semantics |
| **Distributed rate limiting** | Rate limit bypassed in multi-instance deployments |
| **Composite unique constraint (student, question, answer, time window)** | Identical resubmissions not prevented at DB level |
| **Request deduplication filter/interceptor** | Every HTTP request hits the transactional service |
| **`interaction_id` index is non-unique** | Cannot use for upsert or conflict detection |

---

## 8. Key File Reference Map

| Component | File | Key Lines |
|-----------|------|-----------|
| **Entity** | `question/entity/StudentQuestionAttemptEntity.java` | 1-64 |
| **Table Migration** | `db/migration/V11__create_legacy_questions.sql` | 42-63 |
| **Recorder** | `question/service/QuestionAttemptRecorder.java` | 22-51 |
| **Entry Point** | `question/service/QuestionService.java` | 74-101 |
| **Flow Processor (Learning)** | `question/flow/LearningQuestionFlowProcessor.java` | 1-26 |
| **Abstract Flow Logic** | `question/flow/AbstractQuestionFlowProcessor.java` | 31-103 |
| **Correctness Checker** | `question/service/ExactQuestionAnswerChecker.java` | 29-38 |
| **Rate Limiter** | `question/service/QuestionRateLimitService.java` | 16-28 |
| **Event Publisher** | `question/event/QuestionEventPublisher.java` | 18-33 |
| **Event Listener** | `question/event/listener/QuestionSolvedEventListener.java` | 15-19 |
| **Attempt Type Enum** | `question/enums/QuestionAttemptType.java` | 1-10 |
| **ExerciseReference** | `education/domain/model/ExerciseReference.java` | 1-96 |
| **BaseEntity (PK)** | `common/entity/BaseEntity.java` | 22-31 |
| **ContentBaseEntity (PK)** | `common/entity/ContentBaseEntity.java` | 34-36 |

---

*Report generated by code audit — no execution, no modifications.*