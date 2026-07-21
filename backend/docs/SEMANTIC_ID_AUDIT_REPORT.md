# Semantic ID Audit Report - Student-Related Identifiers

## Executive Summary

This audit identifies **critical semantic ambiguity** in the student-related identifier usage across the codebase. The primary issue is the **misleading naming** of `studentId` in DTOs and APIs, which actually represents `users.id` rather than `student_profile.id`.

---

## Database Schema Reference

| Table | Primary Key | Key Columns |
|-------|-------------|-------------|
| `users` | `id` (BIGSERIAL) | `id`, `email`, `name`, `role` |
| `student_profile` | `id` (BIGSERIAL) | `id`, `user_id` (FK→users.id), `parent_id` |
| `parent_profile` | `id` (BIGSERIAL) | `id`, `user_id` (FK→users.id) |
| `grades` | `id` (BIGSERIAL) | `student_id` (FK→student_profile.user_id) |
| `course_student` | `id` (BIGSERIAL) | `student_id` (FK→student_profile.id) |

**Critical Note:** The `grades.student_id` column has a foreign key to `student_profile.user_id` (not `student_profile.id`).

---

## Semantic ID Mapping Table

| Location | Variable/Field | Actual Meaning | Notes |
|----------|----------------|----------------|-------|
| [`CreateGradeRequest.java`](src/main/java/ru/ildar/schoolpoint/grade/dto/CreateGradeRequest.java:13) | `studentId` | `users.id` | **MISLEADING** - named "studentId" but holds user ID |
| [`GradeResponse.java`](src/main/java/ru/ildar/schoolpoint/grade/dto/GradeResponse.java:8) | `studentId` | `student_profile.id` (intended) | Currently `null` in mapper - incomplete |
| [`GradeFilter.java`](src/main/java/ru/ildar/schoolpoint/grade/dto/GradeFilter.java:4) | `studentId` | `student_profile.id` (intended) | **INCONSISTENT** with CreateGradeRequest |
| [`GradeEntity.student`](src/main/java/ru/ildar/schoolpoint/grade/entity/GradeEntity.java:37) | `@JoinColumn(name = "student_id", referencedColumnName = "user_id")` | `users.id` | Entity stores StudentProfile, but FK points to user_id |
| [`CourseStudentEntity.student`](src/main/java/ru/ildar/schoolpoint/grade/entity/CourseStudentEntity.java:43) | `@JoinColumn(name = "student_id")` | `student_profile.id` | **DIFFERENT** from GradeEntity! |
| [`GradeRepository.existsByStudentIdAndCourseIdAndLessonDateAndCategory`](src/main/java/ru/ildar/schoolpoint/grade/repository/GradeRepository.java:19) | `studentId` | `student_profile.id` | Method name suggests student_profile.id |
| [`CourseStudentRepository.existsByCourseIdAndStudent_User_IdAndActiveTrue`](src/main/java/ru/ildar/schoolpoint/grade/repository/CourseStudentRepository.java:8) | `studentUserId` | `users.id` | Parameter correctly named |
| [`CourseStudentRepository.existsByCourseIdAndStudentIdAndActiveTrue`](src/main/java/ru/ildar/schoolpoint/grade/repository/CourseStudentRepository.java:13) | `studentId` | `student_profile.id` | **INCONSISTENT** with other method |
| [`GradeSpecification.studentId`](src/main/java/ru/ildar/schoolpoint/grade/spec/GradeSpecification.java:35) | `filter.studentId()` | `student_profile.id` | Joins on `studentJoin.get("id")` |
| [`GradeService.buildGradeEntity`](src/main/java/ru/ildar/schoolpoint/grade/service/GradeService.java:70) | `request.studentId()` | `users.id` | Compared with `currentUser.getId()` (users.id) |
| [`GradeService.buildGradeEntity`](src/main/java/ru/ildar/schoolpoint/grade/service/GradeService.java:96) | `request.studentId()` | `users.id` | Used in `findByUser_Id()` lookup |
| [`GradeService.buildGradeEntity`](src/main/java/ru/ildar/schoolpoint/grade/service/GradeService.java:103) | `student.getUser().getId()` | `users.id` | Used for enrollment check |
| [`GradeAccessValidator.validateCanCreateGrade`](src/main/java/ru/ildar/schoolpoint/grade/service/GradeAccessValidator.java:28) | `student.getUser().getId()` | `users.id` | Compared with `currentUser.getId()` |
| [`StudentProfileRepository.findByUser_Id`](src/main/java/ru/ildar/schoolpoint/user/repository/StudentProfileRepository.java:8) | `userId` | `users.id` | Correctly named |

---

## Critical Issues Identified

### 1. **Semantic Ambiguity in `studentId` Naming**

**Location:** [`CreateGradeRequest.java`](src/main/java/ru/ildar/schoolpoint/grade/dto/CreateGradeRequest.java:13)

```java
public record CreateGradeRequest(
    @NotNull Long courseId,
    @NotNull Long studentId,  // ← This is users.id, NOT student_profile.id!
    ...
)
```

**Problem:** The field is named `studentId` but the code comment at line 95 of [`GradeService.java`](src/main/java/ru/ildar/schoolpoint/grade/service/GradeService.java:95) explicitly states:
> "Note: request.studentId refers to userId, not student profile id"

This is a **dangerous misnomer** that can cause:
- API consumers to pass wrong values
- Confusion during code reviews
- Bugs when developers assume `studentId` means `student_profile.id`

---

### 2. **Inconsistent ID Usage Between Entities**

| Entity | `student_id` Column References |
|--------|--------------------------------|
| `GradeEntity` | `student_profile.user_id` (users.id) |
| `CourseStudentEntity` | `student_profile.id` (student_profile.id) |

**Problem:** The same column name `student_id` references **different tables** in different entities:
- In `grades` table: FK to `student_profile.user_id`
- In `course_student` table: FK to `student_profile.id`

This is a **database design inconsistency** that creates confusion.

---

### 3. **Inconsistent Repository Method Signatures**

**Location:** [`CourseStudentRepository.java`](src/main/java/ru/ildar/schoolpoint/grade/repository/CourseStudentRepository.java)

```java
// Method 1: Uses user_id (correctly named parameter)
boolean existsByCourseIdAndStudent_User_IdAndActiveTrue(
    Long courseId,
    Long studentUserId  // ← Correctly named
);

// Method 2: Uses student_profile.id (misleading parameter name)
boolean existsByCourseIdAndStudentIdAndActiveTrue(
    Long courseId,
    Long studentId  // ← Misleading - this is student_profile.id
);
```

**Problem:** Two methods with similar names but different ID semantics.

---

### 4. **Incomplete Mapper Implementation**

**Location:** [`GradeMapper.java`](src/main/java/ru/ildar/schoolpoint/grade/mapper/GradeMapper.java:12)

```java
return new GradeResponse(
    entity.getId(),
    null, // studentId временно убрать  ← INCOMPLETE
    null, // courseId временно убрать
    ...
);
```

**Problem:** The `studentId` in `GradeResponse` is always `null`, making the field useless.

---

### 5. **Specification Query Ambiguity**

**Location:** [`GradeSpecification.java`](src/main/java/ru/ildar/schoolpoint/grade/spec/GradeSpecification.java:35-36)

```java
if (filter.studentId() != null) {
    predicates.add(cb.equal(studentJoin.get("id"), filter.studentId()));
}
```

**Problem:** This filters by `student_profile.id`, but:
- `CreateGradeRequest.studentId` is `users.id`
- A client filtering by the same `studentId` value from the request would get no results

---

## Potential Dangerous Scenarios

### Scenario 1: ID Collision Between Tables
If `users.id` = 100 and `student_profile.id` = 100 exist for different students, code that confuses these could:
- Access wrong student's data
- Create grades for wrong student
- Bypass security checks

### Scenario 2: API Consumer Confusion
An API consumer might:
1. Get a `GradeResponse` with `studentId: null`
2. Try to create a grade using that `studentId`
3. Get "Student not found" error because they passed `student_profile.id` when `users.id` was expected

### Scenario 3: Filter Mismatch
```java
// Client creates grade with studentId = 100 (users.id)
CreateGradeRequest req = new CreateGradeRequest(courseId, 100L, ...);

// Later tries to filter by the same ID
GradeFilter filter = new GradeFilter(100L, ...); // Expects student_profile.id
// Returns empty results!
```

---

## Recommendations (For Future Reference - NOT to be implemented per audit scope)

1. **Rename `CreateGradeRequest.studentId` to `userId`** - accurately reflects the semantic meaning
2. **Align `GradeResponse.studentId`** to return `student.getUser().getId()` for consistency
3. **Consider database schema alignment** - make `grades.student_id` reference `student_profile.id` consistently
4. **Add validation** to ensure `studentId` in requests corresponds to a valid student user
5. **Document the ID semantics** in API documentation

---

## Summary of ID Semantics

| Concept | Database Column | Entity Field | DTO Field |
|---------|-----------------|--------------|-----------|
| User ID | `users.id` | `UserEntity.id` | N/A (implicit in auth) |
| Student Profile ID | `student_profile.id` | `StudentProfile.id` | `GradeResponse.studentId` (intended) |
| Student User ID | `student_profile.user_id` | `StudentProfile.user.id` | `CreateGradeRequest.studentId` (actual) |
| Grade Student ID | `grades.student_id` | `GradeEntity.student` | FK to `student_profile.user_id` |
| Enrollment Student ID | `course_student.student_id` | `CourseStudentEntity.student` | FK to `student_profile.id` |

---

*Report generated for semantic ID audit only. No code changes were made.*