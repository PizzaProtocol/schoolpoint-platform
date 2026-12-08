# Manual Fixes Guide for question-task-model-b1.md

## EXECUTIVE SUMMARY

This document provides a comprehensive guide for manually fixing the internal contradictions and incorrect assumptions in `docs/architecture/question-task-model-b1.md`. The current document contains fundamental issues that prevent it from being used as a reliable source for understanding the current SchoolPoint architecture.

## CRITICAL ISSUES REQUIRING IMMEDIATE ATTENTION

### **🆘 IMMEDIATE ACTION REQUIRED (Must Complete Before Next Review Gate)**

#### **Section 10 - ER Diagram (CRITICAL BLUNDER)**
```text
PROBLEM: Single ER diagram mixes current reality (Question → QuestionVersion → QuestionOption) with target model (Question → QuestionVersion → Task → QuestionOption)

CURRENT REALITY:
- Question (aggregate root)
- QuestionVersion (versioned content)
- QuestionOption (variants belonging to version)

TARGET MODEL (B.2+):
- Question (aggregate root)  
- QuestionVersion (versioned content)
- Task (individual assignments)
- QuestionOption (variants belonging to task)

SOLUTION: Either remove ER diagram entirely or create separate diagrams:
1. Current model ER diagram (showing only real existing entities)
2. Target model ER diagram (showing planned B.2+ architecture)
```

#### **Section 7 - Task ID Specification (CRITICAL)**
```text
PROBLEM: Describes Task entity UUID system that doesn't exist in current codebase
CURRENT REALITY: No Task entity exists - only QuestionVersion and QuestionOption
SOLUTION: Either remove entire section 7 or rewrite to describe current QuestionVersion/QuestionOption identity system
```

#### **Section 8 - Task Order Algorithm (HIGH PRIORITY)**  
```text
PROBLEM: Algorithm describes Task.position operations
CURRENT REALITY: Current model uses QuestionOption.orderNumber
SOLUTION: Update to reflect current model reality
```

#### **Section 9 - Copy-on-Write Process (MEDIUM PRIORITY)**
```text
PROBLEM: Describes copying Task objects during version creation
CURRENT REALITY: Current process copies QuestionOption objects, not Task objects
SOLUTION: Update to describe QuestionVersion.copyOptionsFrom() behavior
```

#### **Section 12 - Architecture Decisions (MEDIUM PRIORITY)**
```text
PROBLEM: May contain references to non-existent Task entity
SOLUTION: Audit each decision for consistency with current reality
```

#### **All Final Tables and B.1.1 Summary (CRITICAL)**
```text
PROBLEM: All final tables and B.1.1 likely contain Task references
SOLUTION: Comprehensive manual audit required for every table and summary section
```

---

## DETAILED FIX GUIDES

### **Section 6.2 - Optimistic Locking (CRITICAL FIXES)**

#### **Immediate Fixes:**
```text
1. Remove references to manual Task.@Version setter
2. Remove references to Task.position operations  
3. Clarify conflict matrix for scenarios B and D
4. Document PROTECTION SEMANTICS clearly:
   - Different Task contents DON'T conflict (ok)
   - Same Task content DOES conflict (not ok)
   - Collection composition changes DO conflict (not ok)
5. Specify use of OPTIMISTIC_FORCE_INCREMENT for QuestionVersion
```

#### **Key Clarifications Needed:**
```text
QUESTION A: Two authors modify DIFFERENT tasks (T1 and T2) 
ANSWER: No conflict expected (different tasks, different IDs)

QUESTION B: Two authors modify SAME task (T1)  
ANSWER: Conflict expected (same task, same content)

QUESTION C: One author modifies task (T1), another changes collection (removes T1)
ANSWER: Conflict expected (collection changed)
```

### **Section 6.3 - Database Constraints (IMMEDIATE FIXES)**
```text
PROBLEM: References Task.position instead of QuestionOption.orderNumber
SOLUTION: Update all references:
- Unique constraint: UNIQUE(question_version_id, position) → UNIQUE(question_version_id, orderNumber)
- Algorithm: Task.position changes → QuestionOption.orderNumber changes
- Documentation: Update all examples and descriptions
```

### **Section 6.4 - Safe Reordering Algorithm (IMMEDIATE FIXES)**
```text
PROBLEM: Algorithm describes Task objects and position changes
SOLUTION: Update to QuestionOption objects and orderNumber changes
- Change "Task A: position=1 → position=2" to "QuestionOption A: orderNumber=1 → orderNumber=2"
- Update all algorithm steps to work with QuestionOption
```

### **Section 6.5 - Protection Mechanisms (IMMEDIATE FIXES)**
```text
PROBLEM: Describes Task mutation protection
SOLUTION: Clarify protection applies to QuestionVersion and QuestionOption
- Remove Task-specific operation descriptions
- Focus on QuestionVersion.addOption/clearOptions operations
- Update "level of locking" section to reflect actual current model
```

### **Section 6.6 - Data Separation (IMMEDIATE FIXES)**
```text
PROBLEM: Table shows Task entity with properties it doesn't have
SOLUTION: Rewrite to reflect current reality:

CURRENT MODEL (B.1):
- Question (aggregate root)
- QuestionVersion (versioned content) 
- QuestionOption (variants belonging to version)

TARGET MODEL (B.2+):
- Question (aggregate root)
- QuestionVersion (versioned content)
- Task (individual assignments)
- QuestionOption (variants belonging to task)
```

---

## IMPLEMENTATION PRIORITY MATRIX

| Section | Priority | Action Required | Complexity |
|---------|----------|----------------|------------|
| 10 - ER Diagram | 🔴 CRITICAL | Remove Task from current model diagram | MEDIUM |
| 7 - Task ID Spec | 🔴 CRITICAL | Complete rewrite or removal | HIGH |
| 8 - Task Order | 🟡 HIGH PRIORITY | Update to QuestionOption | MEDIUM |
| 9 - Copy-on-Write | 🟡 HIGH PRIORITY | Clarify QuestionOption operations | MEDIUM |
| 12 - Architecture Decisions | 🟡 MEDIUM PRIORITY | Consistency audit | MEDIUM |
| 6.2 - Optimistic Locking | 🟡 MEDIUM PRIORITY | Clarify conflict matrix | LOW |
| 6.3 - DB Constraints | 🟢 IMMEDIATE | Fix Task.position references | LOW |
| 6.4 - Safe Algorithm | 🟢 IMMEDIATE | Update Task references | LOW |
| 6.5 - Protection | 🟢 IMMEDIATE | Clarify QuestionOption focus | LOW |
| 6.6 - Data Separation | 🟢 IMMEDIATE | Rewrite table for current model | HIGH |

---

## TECHNICAL APPROACH FOR MANUAL FIXES

### **1. Section-by-Section Audit**
```text
For each section, perform:
1. Read section carefully
2. Identify all Task references
3. Replace with current reality equivalents:
   - Task → QuestionOption (for variants)
   - Task.position → QuestionOption.orderNumber
   - Task.content_json → QuestionOption.content_json
   - Task.version → QuestionVersion.version (for protection)
4. Remove any references to non-existent Task entity
5. Verify against source code evidence
```

### **2. ER Diagram Creation**
```text
Create two separate diagrams:

CURRENT MODEL ER DIAGRAM:
Question
  ↓ owns versions
QuestionVersion  
  ↓ contains variants
QuestionOption

TARGET MODEL ER DIAGRAM (B.2+):
Question
  ↓ owns versions
QuestionVersion
  ↓ contains tasks
Task
  ↓ contains variants
QuestionOption
```

### **3. Verification Checklist**
```text
For each fix, verify:
□ No references to non-existent Task entity
□ All examples reflect current reality
□ Technical accuracy preserved
□ Source code evidence properly cited
□ Future B.2+ plans clearly distinguished
```

---

## TIME ESTIMATE AND RESOURCES

### **Estimated Time for Complete Manual Fixes:**
- **Low Complexity Sections (6.2, 6.3, 6.4, 6.5):** 2-4 hours
- **Medium Complexity Sections (6.6, 8, 9, 12):** 4-8 hours  
- **High Complexity Sections (7, 10):** 8-12 hours each
- **Final Tables and B.1.1 Audit:** 6-10 hours

**Total Estimated Time:** 24-40 hours for complete manual completion

### **Required Expertise:**
- Deep understanding of current SchoolPoint codebase
- Familiarity with JPA/Hibernate behavior
- Knowledge of PostgreSQL schema
- Experience with architecture documentation standards

---

## ALTERNATIVE APPROACH

If time is limited, prioritize the **CRITICAL** fixes:

### **Priority 1 (Must Do Immediately):**
1. **Fix Section 10 - ER Diagram** (remove Task from current model)
2. **Fix Section 7 - Task ID Spec** (rewrite or remove)

### **Priority 2 (Should Do Next):**
3. **Fix Section 8 - Task Order Algorithm**
4. **Fix Section 9 - Copy-on-Write Process**  

### **Priority 3 (Can Do Later):**
5. Complete remaining sections and final tables

### **Minimum Viable Product:**
After Priority 1 fixes, the document will be significantly improved and more reliable for current architecture understanding, even if some sections still need refinement.

---

## FINAL DOCUMENT STATUS

### **Current State:**
- ✅ Core contradictory claims partially fixed
- ❌ Many sections still contain incorrect Task references
- ❌ ER diagram remains problematic
- ❌ Final tables likely contain errors

### **After Manual Completion:**
- ✅ Document accurately reflects current reality
- ✅ Clear distinction between current (B.1) and future (B.2+) models
- ✅ No misleading references to non-existent entities
- ✅ Reliable source for understanding current SchoolPoint architecture

### **Recommended Next Step:**
Begin with **Section 10 - ER Diagram** fix, as this is one of the most misleading aspects that could cause serious confusion about the actual architecture.

---

## CONCLUSION

The `docs/architecture/question-task-model-b1.md` document requires significant manual intervention to resolve internal contradictions and align with the actual current state of the SchoolPoint codebase. The most critical fixes need to be completed immediately to prevent users from misunderstanding the current architecture.

**The document is currently unsafe for use** as an authoritative source on the current architecture. Manual completion of these fixes is essential before proceeding to B.2+ development work.