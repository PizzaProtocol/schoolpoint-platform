# Production-Grade Semantic Audit: GradeFilter & Related Components

**Audit Date:** 2026-05-08  
**Auditor:** Principal Engineer  
**Scope:** GradeFilter.java, GradeSpecification.java, filtering semantics

---

## Executive Summary

**VERDICT: CRITICAL DEFECT**

A critical semantic mismatch exists in `GradeSpecification.java` that breaks filtering consistency. The `GradeFilter.studentId` is being compared against `student_profile.id` when it should be compared against `users.id`.

---

## 1. Semantic Mapping Table

| Component | studentId means | Source |
|-----------|-----------------|--------|
| `CreateGradeRequest.studentId` | `users.id` | [CreateGradeRequest.java:48-49](src/main/java/ru/ildar/schoolpoint/grade/dto/CreateGradeRequest.java) |
| `GradeResponse.studentId` | `users.id` | [GradeMapper.java:12](src/main/java/ru/ildar/schoolpoint/grade/mapper/GradeMapper.java) |
| `GradeFilter.studentId` | `student_profile.id` (BUG) | [GradeSpecification.java:36](src/main/java/ru/ildar/schoolpoint/grade/spec/GradeSpecification.java) |
| `GradeRepository.existsByStudentId...` | `users.id` | [GradeRepository.java:19-20](src/main/java/ru/ildar/schoolpoint/grade/repository/GradeRepository.java) |

---

## 2. Detailed Analysis

### 2.1 Database Schema (V1__init.sql)

```sql
-- student_profile has its own id AND user_id
CREATE TABLE student_profile (
    id BIGSERIAL PRIMARY KEY,           -- student_profile.id
    user_id BIGINT NOT NULL UNIQUE,     -- student_profile.user_id
    ...
);

-- grades.student_id references student_profile.user_id, NOT student_profile.id!
ALTER TABLE grades
    ADD CONSTRAINT fk_grades_student FOREIGN KEY (student_id) REFERENCES student_profile(user_id);
```

**Key Insight:** `grades.student_id` → `student_profile.user_id` (which is `users.id`)

### 2.2 Entity Mapping (GradeEntity.java:37-38)

```java
@JoinColumn(name = "student_id", referencedColumnName = "user_id", nullable = false)
private StudentProfile student;
```

**Key Insight:** The `student` join column references `user_id`, not `id`.

### 2.3 GradeMapper - Response Mapping (GradeMapper.java:12)

```java
entity.getStudent().getUser().getId()  // Returns users.id
```

**Key Insight:** `GradeResponse.studentId` = `users.id` ✓

### 2.4 CreateGradeRequest - Request Mapping (CreateGradeRequest.java:35-49)

```java
/**
 * The user ID of the student (from the {@code users} table).
 * CRITICAL: This field contains users.id, NOT student_profile.id.
 */
@JsonProperty("studentId")
Long studentId
```

**Key Insight:** `CreateGradeRequest.studentId` = `users.id` ✓

### 2.5 GradeSpecification - THE BUG (GradeSpecification.java:32-36)

```java
Join<GradeEntity, StudentProfile> studentJoin = root.join("student");

if (filter.studentId() != null) {
    predicates.add(cb.equal(studentJoin.get("id"), filter.studentId()));  // BUG!
}
```

**Key Insight:** `studentJoin.get("id")` = `student_profile.id` (the primary key)

**THE BUG:** This compares `student_profile.id` with `filter.studentId()`, but:
- `filter.studentId()` is expected to be `users.id` (from frontend using GradeResponse.studentId)
- `studentJoin.get("id")` is `student_profile.id`

These are **different values** in the database!

---

## 3. Proof of Semantic Mismatch

### Database Value Example:

| users.id | student_profile.id | student_profile.user_id |
|----------|---------------------|------------------------|
| 100      | 50                  | 100                    |

- `GradeResponse.studentId` returns `100` (users.id)
- `GradeFilter.studentId` is compared against `50` (student_profile.id)
- **Result:** Filter with `studentId=100` will NOT match any records!

---

## 4. Production Risks

| Risk | Severity | Description |
|------|----------|-------------|
| Broken filtering | CRITICAL | Frontend using `GradeResponse.studentId` for filtering returns empty results |
| API inconsistency | CRITICAL | Request/Response/Filter use different ID semantics |
| Security bypass | HIGH | Role-based access control may fail silently |
| Data integrity | MEDIUM | No errors thrown, just empty results |

---

## 5. Root Cause Analysis

The bug exists because:

1. `StudentProfile` extends `BaseEntity` and has its own `id` field (auto-generated)
2. `StudentProfile` also has a `user` field with `user_id` as the FK
3. The `GradeSpecification` incorrectly uses `studentJoin.get("id")` instead of `studentJoin.get("user").get("id")`

---

## 6. Fix Required

**File:** `src/main/java/ru/ildar/schoolpoint/grade/spec/GradeSpecification.java`

**Current (BROKEN):**
```java
Join<GradeEntity, StudentProfile> studentJoin = root.join("student");
if (filter.studentId() != null) {
    predicates.add(cb.equal(studentJoin.get("id"), filter.studentId()));
}
```

**Fixed:**
```java
Join<GradeEntity, StudentProfile> studentJoin = root.join("student");
if (filter.studentId() != null) {
    predicates.add(cb.equal(studentJoin.get("user").get("id"), filter.studentId()));
}
```

---

## 7. Final Verdict

| Category | Status |
|----------|--------|
| Semantic consistency | **BROKEN** |
| API consistency | **BROKEN** |
| Filtering correctness | **BROKEN** |
| Production safety | **CRITICAL DEFECT** |

**VERDICT: CRITICAL DEFECT**

The `GradeFilter.studentId` filtering is **completely broken** and will return empty results when used with `GradeResponse.studentId` values from the frontend.