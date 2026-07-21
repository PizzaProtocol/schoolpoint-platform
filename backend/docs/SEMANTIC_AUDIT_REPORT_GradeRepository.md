# Production-Grade Semantic Audit: GradeRepository.java

**Audit Date:** 2026-05-08  
**Auditor:** Principal Engineer  
**Scope:** `GradeRepository.java` and `existsByStudentIdAndCourseIdAndLessonDateAndCategory(...)` method

---

## Executive Summary

**VERDICT: SAFE**

The `existsByStudentIdAndCourseIdAndLessonDateAndCategory` method in `GradeRepository.java` is **semantically correct** and consistent with the current API semantics. Despite the misleading method name, the generated SQL correctly filters by `users.id` (via the FK to `student_profile.user_id`), which matches the semantics of `CreateGradeRequest.studentId`, `GradeResponse.studentId`, and `GradeFilter.studentId`.

---

## 1. Exact Spring Data Interpretation

### Method Name Analysis

```java
boolean existsByStudentIdAndCourseIdAndLessonDateAndCategory(
    Long studentId, Long courseId, LocalDate lessonDate, GradeCategory category);
```

**Spring Data parsing of `StudentId`:**

| Component | Interpretation |
|-----------|----------------|
| `Student` | The `student` property of `GradeEntity` (type: `StudentProfile`) |
| `Id` | The ID property of the target entity |

**Critical insight:** For a `@ManyToOne` association with `@JoinColumn(name = "student_id", referencedColumnName = "user_id")`, Spring Data generates a query that uses the **foreign key column directly**, not a join to the target entity's primary key.

### Generated Query Semantics

The method generates SQL equivalent to:

```sql
SELECT CASE WHEN COUNT(g) > 0 THEN true ELSE false END
FROM grades g
WHERE g.student_id = ?
  AND g.course_id = ?
  AND g.lesson_date = ?
  AND g.category = ?
```

**Key point:** The `student_id` column in the `grades` table stores `student_profile.user_id` values (which equals `users.id`), NOT `student_profile.id` values.

---

## 2. Database Schema Analysis

### V1__init.sql (lines 88-135)

```sql
CREATE TABLE student_profile (
    id BIGSERIAL PRIMARY KEY,           -- student_profile.id
    user_id BIGINT NOT NULL UNIQUE,     -- student_profile.user_id = users.id
    ...
);

CREATE TABLE grades (
    ...
    student_id BIGINT NOT NULL,         -- grades.student_id
    ...
);

ALTER TABLE grades
    ADD CONSTRAINT fk_grades_student 
    FOREIGN KEY (student_id) REFERENCES student_profile(user_id);
```

### Entity Mapping (GradeEntity.java:37-38)

```java
@ManyToOne(fetch = FetchType.LAZY, optional = false)
@JoinColumn(name = "student_id", referencedColumnName = "user_id", nullable = false)
private StudentProfile student;
```

**Key insight:** The `referencedColumnName = "user_id"` means:
- The FK column `grades.student_id` stores `student_profile.user_id` values
- `student_profile.user_id` = `users.id`

---

## 3. Semantic Mapping Table

| Component | studentId means | Source |
|-----------|-----------------|--------|
| `CreateGradeRequest.studentId` | `users.id` | [CreateGradeRequest.java:48-49](src/main/java/ru/ildar/schoolpoint/grade/dto/CreateGradeRequest.java) |
| `GradeResponse.studentId` | `users.id` | [GradeMapper.java:12](src/main/java/ru/ildar/schoolpoint/grade/mapper/GradeMapper.java) |
| `GradeFilter.studentId` | `users.id` | [GradeSpecification.java:36](src/main/java/ru/ildar/schoolpoint/grade/spec/GradeSpecification.java) |
| `GradeRepository.existsByStudentId...` | `users.id` | [GradeRepository.java:19-20](src/main/java/ru/ildar/schoolpoint/grade/repository/GradeRepository.java) |

---

## 4. Consistency Analysis

### 4.1 CreateGradeRequest → GradeRepository Flow

```java
// 1. Request comes with studentId = users.id (e.g., 100)
CreateGradeRequest request = new CreateGradeRequest(courseId, 100L, ...);

// 2. Service looks up StudentProfile by user_id
StudentProfile student = studentProfileRepository.findByUser_Id(100L);
// This finds the StudentProfile where user_id = 100

// 3. Entity is saved with student_id = 100 (user_id value)
entity.setStudent(student); // grades.student_id = 100

// 4. Duplicate check uses the same value
gradeRepository.existsByStudentIdAndCourseIdAndLessonDateAndCategory(100L, ...);
// WHERE grades.student_id = 100 ✓ MATCHES!
```

### 4.2 GradeResponse → GradeFilter Flow

```java
// 1. Response returns studentId = users.id
GradeResponse response = new GradeResponse(..., entity.getStudent().getUser().getId(), ...);
// studentId = 100 (users.id)

// 2. Filter uses the same value
GradeFilter filter = new GradeFilter(100L, ...);

// 3. Specification filters by user.id
cb.equal(studentJoin.get("user").get("id"), 100L);
// WHERE student_profile.user_id = 100 ✓ MATCHES!
```

---

## 5. Duplicate Validation Correctness

### 5.1 False Positives Analysis

**Question:** Can the method return `true` when no duplicate exists?

**Answer:** No. The method correctly checks:
- `grades.student_id = ?` (which is `users.id`)
- `grades.course_id = ?`
- `grades.lesson_date = ?`
- `grades.category = ?`

If a grade with these exact values exists, `true` is correctly returned.

### 5.2 False Negatives Analysis

**Question:** Can the method return `false` when a duplicate exists?

**Answer:** No, provided the caller passes the correct `users.id` value.

**Scenario where it could fail:**
- If caller passes `student_profile.id` instead of `users.id`
- This would be a caller error, not a method defect

### 5.3 Example Data

| users.id | student_profile.id | student_profile.user_id |
|----------|---------------------|------------------------|
| 100      | 50                  | 100                    |

- `CreateGradeRequest.studentId = 100` (users.id) ✓
- `GradeRepository.existsByStudentId(100)` checks `grades.student_id = 100` ✓
- The grade is stored with `student_id = 100` (user_id value) ✓

---

## 6. Proof of Correctness

### 6.1 The FK Chain

```
grades.student_id 
  → student_profile.user_id 
  → users.id
```

### 6.2 Value Flow

```
CreateGradeRequest.studentId (users.id)
  ↓
StudentProfileRepository.findByUser_Id(users.id)
  ↓
GradeEntity.student = StudentProfile
  ↓
grades.student_id = StudentProfile.user_id (= users.id)
  ↓
GradeRepository.existsByStudentId(users.id)
  ↓
WHERE grades.student_id = users.id ✓
```

---

## 7. Method Name Semantic Issue (Non-Breaking)

### 7.1 The Misleading Name

The method is named `existsByStudentId` but:
- It does NOT filter by `student_profile.id`
- It filters by `users.id` (via the FK to `user_id`)

### 7.2 Why It Still Works

Despite the misleading name, the method is **functionally correct** because:
1. The FK column `student_id` stores `user_id` values
2. All API components now use `users.id` semantics
3. The value passed matches the value stored

### 7.3 Recommendation (For Future)

Consider renaming to clarify semantics:
```java
// Current (misleading but works)
boolean existsByStudentIdAndCourseIdAndLessonDateAndCategory(...)

// Clearer alternative
boolean existsByUserIdAndCourseIdAndLessonDateAndCategory(...)
```

---

## 8. Final Verdict

| Category | Status |
|----------|--------|
| Spring Data interpretation | **CORRECT** |
| Generated query semantics | **CORRECT** |
| API consistency | **CORRECT** |
| Duplicate validation | **CORRECT** |
| Production safety | **SAFE** |

**VERDICT: SAFE**

The `existsByStudentIdAndCourseIdAndLessonDateAndCategory` method is **semantically correct** and works as expected. The method name is misleading (it filters by `users.id`, not `student_profile.id`), but the behavior is consistent with the current API semantics where `studentId` means `users.id` across all components.

---

## 9. Audit Trail

| File | Line | Finding |
|------|------|---------|
| `GradeRepository.java` | 19-20 | Method signature |
| `GradeEntity.java` | 37-38 | `@JoinColumn(name = "student_id", referencedColumnName = "user_id")` |
| `V1__init.sql` | 135 | `FOREIGN KEY (student_id) REFERENCES student_profile(user_id)` |
| `GradeMapper.java` | 12 | `entity.getStudent().getUser().getId()` returns `users.id` |
| `GradeSpecification.java` | 36 | `studentJoin.get("user").get("id")` filters by `users.id` |
| `GradeService.java` | 96 | `findByUser_Id(request.studentId())` expects `users.id` |