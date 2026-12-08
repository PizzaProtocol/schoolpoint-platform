# Audit: Mathematical Solution Verification Capabilities

**Project:** SchoolPoint-Monorepo  
**Stage:** 6 — Mathematical Solution Verification  
**Date:** 2026-11-24  
**Scope:** Technical audit of existing mechanisms for building, representing, and verifying sequences of mathematical steps  
**Constraint:** No code modifications — evidence-only analysis

---

## 1. Executive Summary

This audit establishes the factual state of SchoolPoint's mathematical solution verification capabilities before designing a dedicated verification mechanism. The system has **robust exact rational arithmetic** and **step-by-step explanation generation** for *authoring* (teacher-facing), but **lacks student-facing solution verification** — i.e., the ability to verify whether a *student's sequence of steps* is mathematically correct, identify the first error, classify error types, or explain why a transition between steps is invalid.

**Key finding:** The existing "Step Engine" builds pedagogical explanations for *correct* expressions (authoring-time), but there is **no mechanism to validate a student's step sequence** against mathematical correctness rules.

---

## 2. Inventory of Existing Components

| Component | Location | Purpose | Status |
|-----------|----------|---------|--------|
| **Frontend Math Engine (Core)** | `frontend/src/features/lesson-editor/model/math-engine/` | Exact rational arithmetic (`bigint`), parsing, AST, evaluator, step generation | ✅ Production |
| **Frontend Math Engine (Compat Layer)** | `frontend/src/features/lesson-editor/model/math/` | Legacy number-based API, `equalsGate`, `latexParser`, `stepEvaluator` | ✅ Production |
| **Step Engine (Frontend)** | `frontend/src/features/lesson-editor/model/math-engine/steps.ts` | Generates structured `CalculationStep[]` for *correct* expressions | ✅ Production |
| **Backend Expression Validator** | `backend/src/main/java/.../assessment/application/validation/expression/` | Validates *single final answer* (EXPRESSION type) against canonical `correctAnswer` | ✅ Production |
| **Backend Math Core (Parser/Evaluator/Rational)** | `backend/src/main/java/.../assessment/application/validation/expression/math/` | Java port of frontend math engine for answer validation | ✅ Production |
| **TaskEntity.stepByStepSolution** | `backend/src/main/java/.../assessment/domain/TaskEntity.java:59` | Stores author-authored step-by-step solution (free-text LaTeX) | ✅ Schema only |
| **MathBlock / Math Editor** | `frontend/src/features/lesson-editor/blocks/math/` | UI for authoring LaTeX formulas with KaTeX preview | ✅ Production |
| **QuestionComposer / Answer Panel** | `frontend/src/features/content-studio/exercises/components/` | Authoring flow: formula → computed result → explicit "Use as answer" | ✅ Production |

---

## 3. Frontend: Math Engine and Step Engine

### 3.1 Math Engine Core (`math-engine/`)

**Files:** `types.ts`, `parser.ts`, `evaluator.ts`, `rational.ts`, `engine.ts`, `steps.ts`, `format.ts`, `latexAdapter.ts`

**Capabilities (confirmed by source):**

| Capability | Evidence |
|------------|----------|
| Exact rational arithmetic on `bigint` (no float) | `rational.ts:1-8,36-40` — `Rational {n:bigint, d:bigint}`; all ops use `bigint` |
| Parsing plain-text arithmetic (`+ - * / × ÷`, parens, unary, decimals) | `parser.ts:70-87,284-340` — recursive descent with precedence |
| AST with 14 node kinds (incl. L_ext: power, root, percent, modulo, abs) | `types.ts:39-52` — `MathNode` union type |
| Structured error codes (7 codes) | `types.ts:105-118` — `MathErrorCode` |
| Evaluation returns exact `Rational` (unsimplified) | `evaluator.ts:4-8,234-268` — `evaluateNode` returns `EvalResult` |
| Special regrouping `tryEvaluateChain` for `((a/b)⊕c)/d` chains | `evaluator.ts:151-186` — S1 regrouping logic |
| Legacy LaTeX AST → Core AST adapter | `latexAdapter.ts:1-50` — `legacyToCore` duck-typed |

### 3.2 Step Engine (`steps.ts`)

**Purpose:** Generate *pedagogical step sequences* for **correct** expressions (authoring-time display).

**Confirmed capabilities:**

| Capability | Evidence |
|------------|----------|
| Builds `CalculationStep[]` with `rule`, `before`/`after` AST, `latex`, `explanation` | `steps.ts:95-103` — `CalculationStep` interface; `StepBuilder.push()` |
| Rules: 22 variants (`ADD`, `SUBTRACT`, `MULTIPLY`, `DIVIDE`, `POWER`, `ROOT`, `PERCENT`, `MODULO`, `ABS`, `ADD_FRACTIONS`, `SUBTRACT_FRACTIONS`, `MULTIPLY_FRACTIONS`, `DIVIDE_FRACTIONS`, `COMMON_DENOMINATOR`, `ADD_NUMERATORS`, `SUBTRACT_NUMERATORS`, `REDUCE_FRACTION`, `CONVERT_TO_INTEGER`, `CONVERT_TO_MIXED_NUMBER`, `WRITE_AS_FRACTION`, `NORMALIZE_FRACTION`) | `types.ts:57-78` — `CalculationRule` union type (lines 58-78) |
| Fraction add/subtract micro-steps (НОЗ, additional multipliers, combine) | `steps.ts:230-285` — `buildAddSubSteps` |
| Integer × fraction / fraction × integer as single algorithm (`WRITE_AS_FRACTION`) | `steps.ts:337-399` — `buildMultiplySteps` |
| Division chain regrouping (`divideChainPattern`) mirrors evaluator S1 | `steps.ts:438-542` — `buildDivideSteps`, `divideChainPattern` |
| Tail reduction: `REDUCE_FRACTION` → `CONVERT_TO_INTEGER` / `CONVERT_TO_MIXED_NUMBER` | `steps.ts:114-137` — `StepBuilder.tail()` |
| `MAX_STEPS = 64` defensive cap | `steps.ts:22` |

**What it does NOT do (confirmed by absence):**

| Missing Capability | Evidence |
|---------------------|----------|
| Verify a *student-provided* step sequence | No function accepts two consecutive expressions and validates transition |
| Detect first error in a step sequence | No sequence validation logic exists |
| Classify mathematical error types (conceptual, arithmetic, procedural) | Only parser/evaluator errors for *single expressions* |
| Explain *why* a transition is invalid | No comparison/diff logic between steps |
| Check if a specific transformation rule was correctly applied | Steps are generated, not validated |

### 3.3 Compat Layer & Step Evaluator (`model/math/`)

**Files:** `stepEvaluator.ts`, `mathEngine.ts`, `mathAnswerView.ts`, `evaluationGate.ts`

**Key findings:**

- `stepEvaluator.ts` maps **engine-generated** `CalculationStep[]` → legacy `StepRepresentation[]` for UI display (`ruleToPhase`, `toLegacyStep`). **Only works on pre-validated correct expressions.**
- `mathEngine.ts:71-105` `analyzeLatex()` runs parser → evaluator → step engine **only when `=` present** and left part is valid. Returns `MathAnalysis` with `evaluationState` containing steps.
- `mathAnswerView.ts:79-84` `getMathFinalPayload()` extracts **final step's rational** as `correctAnswer` payload (e.g., `1.5` → `3/2`).
- `mathAnswerView.ts:181-202` `buildStepsExplanationText()` generates **teacher-facing explanation text** from engine steps (fraction micro-steps or generic `↓` chain).

---

## 4. Backend: Math Validator and Math Core

### 4.1 Expression Validator (`ExpressionValidatorImpl.java`)

**Contract:** Validates a **single student final answer** against a canonical `correctAnswer`.

**Algorithm (§8.3 of EXPRESSION v1 spec):**
1. Validate input contract (`correctAnswer` format, presence, length ≤ 500)
2. Parse & evaluate `correctAnswer` (L_v1 grammar) → `Rational` (errors → `INVALID_CONTRACT`)
3. Parse & evaluate `studentAnswer` (L_ext grammar) → `Rational` (syntax errors → `INVALID_SYNTAX`; computation errors → `NON_EVALUABLE`)
4. Compare via `Rational.valueEquals()` (cross-multiplication)
5. Return `VERIFIED` / `NOT_VERIFIED` / error status

**Statuses:** `VERIFIED`, `NOT_VERIFIED`, `INVALID_CONTRACT`, `INVALID_SYNTAX`, `NON_EVALUABLE`

**Evidence:** `ExpressionValidatorImpl.java:52-100` — `validate()` method; `ExpressionValidationResult.java` status codes.

**Component Readiness vs. Student Flow Availability:**
- **Component readiness:** `ExpressionValidatorImpl` is fully implemented and production-ready for validating a single EXPRESSION answer against its canonical `correctAnswer`. It correctly implements the EXPRESSION v1 specification (§8.3) with typed error codes and exact rational comparison.
- **Student Flow availability (Snapshot V1):** The V1 snapshot evaluator (`checkExpressionV1`, `SnapshotQuestionAttemptService.java:532-583`) delegates to `ExpressionValidator` for EXPRESSION. Full single-answer validation works in V1.
- **Student Flow availability (Snapshot V2):** EXPRESSION is **included in `SUPPORTED_TYPES`** (`SnapshotQuestionAttemptService.java:104-108`, line 107) and has an explicit evaluation branch at line 326-327 calling `checkExpressionV2ForTask` (lines 592-643), which delegates to `ExpressionValidator`. However, there is a **special fallback behavior**: after the first failure on any other task type, the loop **skips all non-EXPRESSION tasks** but **continues evaluating EXPRESSION tasks** (line 285-286: `if (firstFailure != null && taskType != QuestionType.EXPRESSION) continue;`). This means EXPRESSION tasks are evaluated even when other tasks have already failed — preserving `ExpressionContractException` visibility (comment lines 282-287). The `StudentExerciseSnapshotService.java:324,453` note "EXPRESSION type is not yet supported by Snapshot evaluator (in UNSUPPORTED_TYPES)" is **stale/incorrect for V2** — EXPRESSION is NOT in `UNSUPPORTED_TYPES` (lines 112-117) and IS evaluated via the explicit branch.
- **Summary:** The validator component is fully used in both V1 and V2 snapshot flows. V2 has a special "evaluate even after first failure" mode for EXPRESSION, not exclusion.

**What it does NOT do:**
- Accept a sequence of steps
- Validate intermediate transformations
- Identify first error in a multi-step solution
- Classify error types beyond syntax/computation categories

### 4.2 Backend Math Core (`math/` package)

**Files:** `Parser.java`, `Evaluator.java`, `Rational.java`, `Lexer.java`, AST node classes

**Capabilities (mirrors frontend core):**
- Exact `BigInteger` rational arithmetic (`Rational.java:36-879`)
- Parser with L_v1 + L_ext grammar (`Parser.java:69-692`)
- Evaluator with S1 regrouping (`Evaluator.java:176-300` `tryS1Regroup`)
- Resource guards (`ResourceGuard.java`) for computation limits
- Typed error codes (`EvaluationErrorCode`, `ExpressionStudentErrorCode`, `ExpressionContractErrorCode`)

**No step-sequence validation logic exists.**

### 4.3 TaskEntity.stepByStepSolution

**Field:** `TaskEntity.java:59` — `private String stepByStepSolution;`

**Nature:** Free-text LaTeX string authored by teacher. **No structure, no validation, no parsing.** Used only for display in student feedback (if `AnswerFeedbackMode` permits).

---

## 5. Data Models and APIs

### 5.1 EXPRESSION Question Flow

| Stage | Artifact | Format |
|-------|----------|--------|
| Authoring | `questionText` | LaTeX with `$...$` math blocks |
| Authoring | `correctAnswer` | Canonical string: integer, decimal, or fraction `n/d` (unsimplified allowed) |
| Storage | `QuestionOptionEntity.text` | Same as `correctAnswer` (option with `isCorrect=true`) |
| Snapshot | `OptionSnapshot.text` | Same string in `ExerciseSnapshotV1/V2` |
| Student Submit | `SubmitInputAnswerRequest.answers["answer"]` | Student's plain-text expression |
| Validation | `ExpressionValidator.validate()` | Single answer → `ExpressionValidationResult` |

**Key constraint:** `correctAnswer` is a **single value**, not a sequence. No API accepts step sequences.

**Snapshot Flow Note:** 
- **V1:** `checkExpressionV1` (lines 532-583) delegates to `ExpressionValidator` — full single-answer validation.
- **V2:** EXPRESSION is in `SUPPORTED_TYPES` (line 107) with explicit branch at lines 326-327 calling `checkExpressionV2ForTask` (lines 592-643), which delegates to `ExpressionValidator`. Special behavior: after first failure on other tasks, loop continues evaluating EXPRESSION tasks (line 285-286: `if (firstFailure != null && taskType != QuestionType.EXPRESSION) continue;`). EXPRESSION is **NOT** in `UNSUPPORTED_TYPES` (lines 112-117). The comment in `StudentExerciseSnapshotService.java:324,453` is stale for V2.

### 5.2 Step-Related Types (Frontend Only)

| Type | Location | Purpose |
|------|----------|---------|
| `CalculationStep` | `math-engine/types.ts:95-103` | Engine-generated step with AST before/after |
| `StepRepresentation` | `model/math/stepEvaluator.ts:21-30` | UI-facing step with `latex`, `phase`, `rational?`, `rule?` |
| `EvaluationState` | `model/math/stepEvaluator.ts:55-64` | Mutable UI state for stepping through explanation |
| `FractionAddSubDetail` | `model/math/stepEvaluator.ts:39-53` | Pedagogical detail for fraction add/sub micro-steps |

**All are authoring/UI types — none used for student answer validation.**

---

## 6. Analysis of Mathematical Transition Verification Capabilities

### 6.1 Can the system represent a mathematical solution as a sequence of steps?

**Status: PARTIALLY (Authoring only)**

- ✅ **Engine generates steps** for a *single correct expression* (`buildCalculationSteps` → `CalculationStep[]`)
- ✅ **UI displays steps** via `EvaluationState` + `StepRepresentation[]` (stepping forward/back)
- ✅ **Explanation text** generated via `buildStepsExplanationText()` (teacher-facing)
- ❌ **No data model** for *student-provided* step sequence
- ❌ **No API/DTO** to submit a sequence of steps
- ❌ **No persistence** for student step sequences (only final answer stored)

**Evidence:** `steps.ts:174-228` generates steps from *one* AST; `stepEvaluator.ts:138-167` creates state from *one* expression; `ExpressionValidationRequest` only has `correctAnswer` + `studentAnswer` (single strings).

### 6.2 Can the system verify that the next step is mathematically equivalent to the previous?

**Status: ABSENT**

- The evaluator checks **final value equivalence** (`Rational.valueEquals` — cross-multiplication) for *complete expressions only*
- No function compares two arbitrary consecutive expressions
- No concept of "allowed transformation rules" between steps
- Step Engine *generates* correct transitions but cannot *validate* arbitrary ones

**Evidence:** `Rational.java:826-829` `valueEquals()`; `ExpressionValidatorImpl.java:95` comparison; no `verifyTransition(step1, step2)` function exists anywhere.

### 6.3 Can the system identify which transformation was performed between two steps?

**Status: ABSENT**

- Step Engine assigns `CalculationRule` to *generated* steps (22 variants defined in `types.ts:57-78`)
- No pattern-matching or rule-inference logic for arbitrary step pairs
- No AST diffing to classify transformation type

**Evidence:** `types.ts:57-78` lists 22 rule variants but only used in `StepBuilder.push()` during generation (`steps.ts:101-109`); no reverse lookup.

### 6.4 Can the system verify the permissibility of a specific transformation?

**Status: ABSENT**

- No rule registry of "allowed transformations" for student work
- No pedagogical policy engine (e.g., "must reduce fraction before converting to mixed number")
- Step Engine has fixed pedagogical sequences for *correct* expressions only

**Evidence:** `steps.ts` hardcodes pedagogical sequences per operation type; no configurable rule set.

### 6.5 Can the system detect the first error in a sequence of steps?

**Status: ABSENT**

- No sequence validation → no "first error" detection
- Only single-expression validation exists (`ExpressionValidator`)

**Evidence:** No code iterates over a student step sequence.

### 6.6 Can the system classify the type of mathematical error?

**Status: PARTIALLY (Single expression only)**

| Error Category | Supported | Evidence |
|----------------|-----------|----------|
| Syntax errors (malformed expression) | ✅ | `ExpressionStudentErrorCode`: `UNEXPECTED_TOKEN`, `MISSING_OPERAND`, `MISSING_PARENTHESIS`, `INVALID_FRACTION`, `EXPRESSION_TOO_LONG`, `AST_DEPTH_EXCEEDED` |
| Computation errors (÷0, unsupported ops) | ✅ | `NON_EVALUABLE` with codes: `DIVISION_BY_ZERO`, `UNSUPPORTED_OPERATION`, `EXPONENT_OUT_OF_RANGE`, `ROOT_INDEX_OUT_OF_RANGE`, `EVEN_ROOT_OF_NEGATIVE`, `EXACT_ROOT_NOT_EXISTS`, `COMPUTATION_LIMIT_EXCEEDED` |
| Contract errors (bad `correctAnswer`) | ✅ | `INVALID_CONTRACT` with `MISSING_CORRECT_ANSWER`, `INVALID_CANONICAL_FORMAT`, `CORRECT_ANSWER_TOO_LONG` |
| **Mathematical reasoning errors** (wrong rule, skipped step, algebraic error) | ❌ | No classification exists |
| **Procedural errors** (correct math, wrong method) | ❌ | No method validation |

### 6.7 Can the system explain why a transition between steps is incorrect?

**Status: ABSENT**

- No explanation generation for invalid transitions
- Only generic error messages for single-expression failures (e.g., "Division by zero")

---

## 7. Functional Coverage Matrix

| Capability | Status | Component | Evidence |
|------------|--------|-----------|----------|
| **Represent solution as step sequence** | **Partial (Authoring only)** | Frontend Step Engine (`steps.ts`, `stepEvaluator.ts`) | `steps.ts:174-228` `buildCalculationSteps()`; `stepEvaluator.ts:138-167` `createEvaluationState()` — only for *correct* expressions |
| **Verify step equivalence (math equivalence of consecutive expressions)** | **Absent** | — | No function accepts two expressions and checks transition validity; only final answer comparison via `Rational.valueEquals()` (`Rational.java:826-829`) |
| **Identify transformation rule between steps** | **Absent** | — | `CalculationRule` (22 variants, `types.ts:57-78`) only assigned during generation (`steps.ts:101-109`); no inference from arbitrary pair |
| **Verify permissibility of specific transformation** | **Absent** | — | No rule registry or policy engine; pedagogical sequences hardcoded in `buildAddSubSteps`, `buildMultiplySteps`, `buildDivideSteps` |
| **Detect first error in step sequence** | **Absent** | — | No sequence validation logic; `ExpressionValidator` only checks final answer |
| **Classify mathematical error type** | **Partial (Syntax/Computation only)** | Backend `ExpressionValidator` + Parser/Evaluator | `ExpressionStudentErrorCode` (11 codes) covers syntax + computation; no reasoning/procedural error codes |
| **Explain why transition is incorrect** | **Absent** | — | Only static error messages for single-expression failures |

---

## 8. Identified Limitations and Gaps

| Gap | Description | Impact |
|-----|-------------|--------|
| **No student step sequence model** | No DTO, entity, or snapshot field for multi-step student solutions | Cannot store, transmit, or validate step-by-step student work |
| **No transition verification logic** | No function `verifyTransition(prevExpr, nextExpr) → {valid, rule?, error?}` | Core verification capability missing |
| **No transformation rule registry** | Pedagogical rules hardcoded in Step Engine generation only | Cannot configure/extend allowed transformations per curriculum |
| **No error taxonomy for mathematical reasoning** | Only syntax/computation errors classified | Cannot distinguish "arithmetic slip" vs "conceptual misunderstanding" vs "procedural violation" |
| **No first-error detection** | Requires sequence iteration + transition validation | Cannot provide targeted feedback ("Step 3 is where you went wrong") |
| **No explanation generation for errors** | Only generic messages for single-expression failures | Cannot explain *why* a specific step is invalid |
| **Authoring/Student conflation** | Step Engine builds teacher explanations; no separate student verification path | Risk of assuming generation = validation |
| **No API for step-sequence submission** | `SubmitInputAnswerRequest` only has `Map<String,String> answers` (single final answer) | Frontend cannot send steps even if backend existed |
| **Snapshot/Evaluation mismatch** | V2: EXPRESSION ∈ `SUPPORTED_TYPES` (line 107), explicit branch at 326-327 → `checkExpressionV2ForTask` (592-643) → `ExpressionValidator`. Special: after first failure on other tasks, loop continues EXPRESSION tasks (285-286). NOT in `UNSUPPORTED_TYPES` (112-117). V1: `checkExpressionV1` (532-583) → `ExpressionValidator`. `StudentExerciseSnapshotService.java:324,453` comment is stale for V2. | V2 fully evaluates EXPRESSION via validator; special "evaluate after first failure" mode preserves contract exceptions. V1 also works. Comment in StudentExerciseSnapshotService is outdated. |

---

## 9. Dependencies on Existing Math Core

| Math Core Component | Reusable for Step Verification? | Notes |
|---------------------|----------------------------------|-------|
| `Rational` (exact `BigInteger` arithmetic) | ✅ **Yes** | Foundation for equivalence checks; already used in `ExpressionValidator` |
| `Parser` (L_v1/L_ext grammar) | ✅ **Yes** | Can parse each step expression; already production |
| `Evaluator` (exact evaluation + S1 regroup) | ✅ **Yes** | Can evaluate each step to `Rational` for equivalence |
| `valueEquals` (cross-multiplication) | ✅ **Yes** | Core equivalence primitive |
| `ExpressionValidator` pipeline | ⚠️ **Partially** | Validates single answer; would need extension to iterate steps |
| Step Engine (`buildCalculationSteps`) | ⚠️ **Reference only** | Shows *correct* pedagogical sequences; not a validator |
| `ResourceGuard` (computation limits) | ✅ **Yes** | Needed for per-step and total budget enforcement |
| Error codes (`ExpressionStudentErrorCode`) | ⚠️ **Extend** | Need new codes for transition errors, rule violations, procedural errors |

---

## 10. Conclusions and Product Decisions Required

### 10.1 What Already Exists (Solid Foundation)

1. **Exact rational arithmetic** (frontend `bigint` / backend `BigInteger`) — production-grade, tested
2. **Parsing & evaluation** of arithmetic expressions (L_v1/L_ext) — both sides
3. **Single-answer validation component** (`ExpressionValidatorImpl`) — complete pipeline with typed errors, exact rational comparison; production-ready as a component
4. **Step generation for correct expressions** (Step Engine) — pedagogical sequences for authoring
5. **Resource guards** — computation budget framework exists

**Note on Student Flow Availability:** `ExpressionValidatorImpl` is fully integrated in both V1 and V2 snapshot flows. V1 uses `checkExpressionV1` (532-583); V2 uses explicit branch (326-327) → `checkExpressionV2ForTask` (592-643). V2 has a special mode: after first failure on other tasks, EXPRESSION tasks continue to be evaluated (line 285-286) to preserve `ExpressionContractException` visibility. The `StudentExerciseSnapshotService.java:324,453` comment claiming EXPRESSION is "not yet supported" and "in UNSUPPORTED_TYPES" is stale for V2. This distinction matters for product decisions about where step-sequence verification will be surfaced.

### 10.2 What Is Missing (Requires New Development)

| Missing Capability | New Development Required |
|--------------------|-------------------------|
| Student step sequence data model (DTO, entity, snapshot) | ✅ Yes — new types, API, persistence |
| Transition verification engine (`verifyTransition`) | ✅ Yes — core algorithmic work |
| Transformation rule registry / policy | ✅ Yes — configurable pedagogical rules |
| Mathematical error taxonomy (reasoning, procedural) | ✅ Yes — new error codes + classification logic |
| First-error detection in sequence | ✅ Yes — sequence iterator + transition validator |
| Explanation generation for invalid transitions | ✅ Yes — new explanation generator |
| Step-sequence submission API | ✅ Yes — extend `SubmitInputAnswerRequest` or new endpoint |
| Snapshot evaluator support for EXPRESSION steps | ✅ Yes — currently explicitly excluded |

### 10.3 Product Decisions Required

| Decision | Options | Impact |
|----------|---------|--------|
| **Step sequence format** | Structured (AST per step) vs. plain-text expressions | Affects parsing cost, storage, client complexity |
| **Allowed transformations** | Fixed curriculum-aligned rules vs. configurable per school/grade | Determines rule registry complexity |
| **Error granularity** | Per-step (first error only) vs. full sequence annotation | Affects feedback UX and API response size |
| **Partial credit / scoring** | Binary (correct/incorrect sequence) vs. per-step scoring | Affects `QuestionAttemptEntity` schema |
| **Authoring vs. Student rules** | Same rule set vs. student-only simplified rules | Affects Step Engine reuse |
| **Snapshot integration** | Extend `ExerciseSnapshotV2` with step sequence vs. new snapshot version | Migration complexity |
| **Client-side vs. Server-side verification** | Hybrid (immediate feedback + authoritative backend) vs. backend-only | Architecture decision |

---

## 11. Appendix: Key Source References

| Area | Files |
|------|-------|
| Frontend Math Engine Core | `frontend/src/features/lesson-editor/model/math-engine/{types,parser,evaluator,rational,engine,steps,format,latexAdapter}.ts` |
| Frontend Step Evaluator/UI | `frontend/src/features/lesson-editor/model/math/{stepEvaluator,mathEngine,mathAnswerView,evaluationGate}.ts` |
| Backend Expression Validator | `backend/src/main/java/.../assessment/application/validation/expression/{ExpressionValidator,ExpressionValidatorImpl,ExpressionValidationResult,ExpressionValidationRequest,InputContractValidator}.java` |
| Backend Math Core | `backend/src/main/java/.../assessment/application/validation/expression/math/{Parser,Evaluator,Rational,Lexer,*.java}` |
| Task/Question Domain | `backend/src/main/java/.../assessment/domain/{TaskEntity,QuestionEntity,QuestionVersionEntity}.java` |
| EXPRESSION v1 Spec | `docs/specifications/expression-v1.md` (canonical) |
| Frontend Compatibility Audit | `docs/audit/expression-v1-frontend-engine-compatibility-audit.md` |
| Stage 0 Verification | `docs/audit/03-expression-audit-verification.md` |

---

## 12. Audit Compliance

- ✅ All findings backed by specific file paths and line numbers
- ✅ No code modified during audit
- ✅ Distinction maintained: step *generation* (authoring) ≠ step *verification* (student)
- ✅ Frontend and Backend analyzed separately
- ✅ Unused/declarative components (e.g., `ExpressionAnswerSchema`, `stepByStepSolution` field) not presented as working verification functionality
- ✅ Gaps formulated as concrete missing capabilities

---

**Document Path:** `docs/audit/mathematical-solution-verification-audit.md`  
**Status:** Complete — ready for Stage 6 planning