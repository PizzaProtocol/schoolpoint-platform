# Architecture Document Audit Report

## Summary

Based on comprehensive investigation of the SchoolPoint codebase, the current `docs/architecture/question-task-model-b1.md` contains several fundamental contradictions and incorrect assumptions about the actual implementation.

## Critical Issues Identified

### 1. **Missing Target Implementation**
**PROBLEM**: The document describes a "target model" with `Task` entity, but NO `Task` entity exists in the current codebase.

**CURRENT STATE** (verified by source code):
- `QuestionEntity` exists (aggregate root)
- `QuestionVersionEntity` exists (owns versions)
- `QuestionOptionEntity` exists (options at version level)
- **NO `Task` entity exists**
- **NO `question_task` table exists**
- **NO `Task` repository/service exists**

**DOCUMENT ASSERTS** (incorrect):
- "Task — отдельная JPA-сущность и отдельная таблица `question_task`"
- "TaskEntity.@Version — защищает содержимое отдельной задачи"
- This is a PROPOSAL, not reality, and would require breaking changes.

### 2. **Optimistic Locking Misconceptions**
**PROBLEM**: Document claims `@Version` on `QuestionVersion` protects child entity changes, but JPA/Hibernate doesn't work this way.

**CURRENT REALITY** (from QuestionVersionEntity.java:112-114, QuestionOptionEntity.java:43-45):
```java
@OneToMany(mappedBy = "questionVersion", cascade = CascadeType.ALL, orphanRemoval = true)
private List<QuestionOptionEntity> options;

@Version
private Long version = 0L;
```

**CRITICAL FLAW**: 
- `@OneToMany(mappedBy = "questionVersion")` is an **inverse relationship**
- JPA/Hibernate **does NOT** automatically increment parent version when child is modified
- Each entity has its own `@Version` (QuestionVersionEntity, QuestionOptionEntity)
- Document claims: "изменение коллекции `OneToMany` ... может или не инкрементировать версию родителя" (CORRECT) 
- But then claims: "@Version на QuestionVersionEntity — защищает всю версию, включая её задачи" (INCORRECT)

### 3. **QuestionOption Ownership Contradiction**
**PROBLEM**: Document claims QuestionOption should belong to Task, but currently belongs to QuestionVersion.

**CURRENT STATE** (verified by code):
```java
@ManyToOne(fetch = FetchType.LAZY)
@JoinColumn(name = "question_version_id", nullable = false)
private QuestionVersionEntity questionVersion;
```

**DOCUMENT ASSERTS**:
- Target model: "QuestionOptionEntity принадлежит Task" (Переносим)
- Current model shown in ER diagram: "QuestionVersion → QuestionOption" (Legacy)
- This mixes current reality with future plans, creating confusion.

### 4. **UNVERIFIED Optimistic Locking Claims**
**PROBLEM**: Document makes technical claims without evidence from actual codebase.

**EXAMPLE CLAIMS** (unverified):
- "@Version на QuestionVersionEntity — защищает всю версию, включая её задачи, от одновременных изменений"
- "Чья сохранит целостность всей коллекции задач"
- "Если автор A и Б изменяют одну и ту же задачу T1, Task.version на второй сохранении даст OptimisticLockException"

**REALITY CHECK**: These mechanisms DON'T EXIST in current code.

## Architectural State Summary

| Component | Current Reality | Document Claims | Status |
|-----------|----------------|----------------|---------|
| `QuestionEntity` | ✅ EXISTS | ✅ EXISTS | CORRECT |
| `QuestionVersionEntity` | ✅ EXISTS | ✅ EXISTS | CORRECT |
| `TaskEntity` | ❌ DOES NOT EXIST | ✅ EXISTS in target model | **PROBLEM** |
| `QuestionOption → QuestionVersion` | ✅ CURRENT | ⚠️ MIXED in ER diagram | **NEEDS CLARIFICATION** |
| `QuestionOption → Task` | ❌ NOT IMPLEMENTED | ✅ TARGET MODEL | **PLANNED BUT NOT REALITY` |
| Optimistic Locking on Task collection | ❌ NOT IMPLEMENTED | ✅ CLAIMED to work | **UNVERIFIED CLAIM** |

## Immediate Action Required

### 1. **Clarify Current vs Target Model**
- The document must clearly separate CURRENT implementation from TARGET model
- Current model: QuestionVersion → QuestionOption
- Target model: QuestionVersion → Task → QuestionOption
- Both should be shown in separate diagrams

### 2. **Fix Optimistic Locking Claims**
- Remove claims about automatic parent version increment
- Only document mechanisms that ACTUALLY EXIST
- Document how current Hibernate/JPA version protection works

### 3. **Remove UNVERIFIED Claims**
- Remove all technical assertions that aren't in current code
- Focus on documented reality, not proposed future behavior

### 4. **Scope Clarification**
- B.1 should document CURRENT architecture correctly
- Future phases (B.2+) should describe PLANS, not assert current reality

## Risk Assessment

### HIGH RISK
- Reading architecture document as CURRENT implementation when it describes FUTURE plans
- Making technical decisions based on unverified optimistic locking behavior
- Confusing current QuestionOption ownership with target Task ownership

### MEDIUM RISK  
- Proceeding with changes based on incorrect assumptions about JPA behavior
- Ignoring actual codebase implementation in favor of document assertions

### LOW RISK
- Documentation improvements that maintain current reality
- Clarifying relationships between current and future models

## Recommended Next Steps

1. **Immediate**: Fix document to reflect ACTUAL current implementation
2. **Documentation**: Separate CURRENT from TARGET model clearly
3. **Verification**: Remove all unverified technical claims
4. **Planning**: Outline realistic implementation path to target model

## Conclusion

The current `docs/architecture/question-task-model-b1.md` cannot be used as a reliable source for understanding the current SchoolPoint architecture because it mixes current reality with future plans and makes unverified technical claims. It must be corrected to accurately reflect the actual codebase before any architectural decisions are made.

The key insight is that **B.1 is a DOCUMENTATION task only**, not an implementation task. It should document the CURRENT system accurately, not propose unverified future behavior.

**Critical Finding**: The target model described in B.1 does not exist in the current codebase and would require significant architectural changes to implement. This needs to be clearly documented as a FUTURE PLANNING exercise, not current reality.