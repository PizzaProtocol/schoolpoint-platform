# Mathematical Solution Verification — Functional Requirements & User Scenarios

**Project:** SchoolPoint-Monorepo  
**Stage:** 6.2 — Requirements Formalization (synchronized with Stage 6.4 decisions)  
**Based on:** `docs/audit/mathematical-solution-verification-audit.md` (Stage 6.1)  
**Status:** Draft — synchronized with Product Owner Decisions (Stage 6.4); awaiting Approval Gate  
**Constraints:** No architecture, API, DTO, DB design, or implementation. Requirements only.  
**Related:** `docs/decisions/mathematical-solution-verification-pdr.md` (PDR), `docs/specifications/mathematical-solution-verification.md` (Specification)

---

## 1. Conventions & Key Distinctions

### 1.1 Core terms

| Term | Definition |
|------|------------|
| **Authoring-time Step Generation** | Existing `Step Engine` (`steps.ts`) — generates pedagogical sequences for *correct* expressions authored by teachers. Input: single valid expression. Output: `CalculationStep[]` with rules, ASTs, LaTeX. **Does not validate arbitrary student sequences.** |
| **Student-time Solution Verification** | New capability — validates a **student-provided sequence** of expressions (steps), checking each transition for mathematical equivalence, permissible transformation, and pedagogical correctness. Output: a structured verification result (see §1.2). |
| **Semantic Problem Expression** (F-02) | The **authoritative mathematical expression of the task** used as the basis for all comparisons (first-step matching, expected value, reference-consistency check). It is distinct from the *displayed problem text* and its formatting/layout; no DB/DTO or storage design is implied by this distinction. |
| **Mathematical Equivalence** | Two expressions have identical exact rational value (cross-multiplication: `a.n × b.d = b.n × a.d`). Foundation: existing `Rational.valueEquals()` (backend `Rational.java:826-829`, frontend `rational.ts:68-76`). |
| **Permissible Transformation** | A transition from step `k` to step `k+1` that follows an allowed pedagogical rule (e.g., "add fractions with common denominator", "reduce fraction", "write integer as fraction"). **Equivalence alone is NOT sufficient** — e.g., jumping `2+2 → 4` in one step may skip required intermediate work. |
| **Step** | A single mathematical expression in the student's solution sequence, submitted as plain text (e.g., `"1/2 + 1/3"`, `"5/6"`). In step-by-step mode the first step restates the problem expression; the last step is the final answer. |
| **Submission mode** | **Step-by-step mode**: a multi-step solution (or a single step when answer-only is not permitted). **Answer-only mode**: a single step interpreted as the final answer (permitted only if OQ-07 allows it). |

### 1.2 Result model (C-01)

Every verification result SHALL be expressed through these five concepts. Scenario descriptions use exactly this vocabulary.

| Concept | Values / Meaning |
|---------|------------------|
| **Verdict** | **Exactly three values** per [РЕШЕНИЕ PO: OQ-03]: `VERIFIED`, `PARTIAL_CORRECT`, `NOT_VERIFIED`. `INCORRECT_FINAL` is NEVER a Verdict value; it is an Error category (R-01). |
| **Error category** | One of the 8 canonical categories in FR-ERROR-01, or `N/A` where no category applies (see invariants below). |
| **Error subtype** | No error subtype is produced: by [РЕШЕНИЕ PO: OQ-15] a true NO-OP is not an error. `DUPLICATE_STEP` is a retired name, not a produced value. |
| **Error code** | Concrete parser/evaluator/check code (e.g., `MISSING_OPERAND`, `DIVISION_BY_ZERO`, `EQUIVALENCE_FAILURE`, `REFERENCE_VALUE_CONFLICT`, `REFERENCE_NOT_EVALUABLE`). |
| **Step index** | 1-based position of the affected step, or `N/A` when no step is at fault. |

**Result invariants (normative).** Every result SHALL have all five fields populated according to the table below. `N/A` is an explicit marker value; the field is never omitted. **The Verdict domain has exactly three values.** Rows with `N/A` in the Verdict column are **non-verification outcomes**: no student solution evaluation was performed, therefore no verdict is issued. The meaning of `N/A` is defined normatively below.

| Verdict | Error category | Error subtype | Error code | Step index |
|---|---|---|---|---|
| `VERIFIED` | `N/A` | `N/A` | `N/A` | `N/A` |
| `NOT_VERIFIED` | one of the 6 student categories | `N/A` | the concrete parser/evaluator/check code (FR-ERROR-02/03) | integer `k`, 1 ≤ k ≤ n |
| `PARTIAL_CORRECT` | one of the 6 student categories | `N/A` | as for `NOT_VERIFIED` | integer `k` |
| `N/A` (no verdict issued — task defect) | `REFERENCE_MISMATCH` | `N/A` | `REFERENCE_VALUE_CONFLICT` or `REFERENCE_NOT_EVALUABLE` | `N/A` |
| `N/A` (no verdict issued — task defect) | `INVALID_PROBLEM_EXPRESSION` | `N/A` | one of `PROBLEM_PARSE_ERROR`, `PROBLEM_NOT_EVALUABLE`, `PROBLEM_UNSUPPORTED_OPERATION`, `PROBLEM_LIMIT_EXCEEDED` | `N/A` |
| `N/A` (no verdict issued — input-structure rejection) | `N/A` | `N/A` | input-structure status: `EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG` | `N/A` |

**Semantics of N/A (normative).** Every result field is always present in the result contract. `N/A` is an explicit marker value of a field that means "no value applies to this field for this result". It is not an absent field, and it is not a verdict. For the Verdict field specifically: `N/A` means that no verdict was issued. This applies to task defects (`REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`), input-structure rejections (`EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG`), and technical outcomes (`COMPUTATION_BUDGET_EXHAUSTED`). The Verdict domain for an issued verdict is exactly `VERIFIED`, `NOT_VERIFIED`, `PARTIAL_CORRECT`; `N/A` is not a fourth verdict value.

The six student categories are: `SYNTAX_ERROR`, `COMPUTATION_ERROR`, `EQUIVALENCE_FAILURE`, `INVALID_TRANSFORMATION`, `PROBLEM_MISMATCH`, `INCORRECT_FINAL`. The Error category domain is therefore: the 8 canonical categories, or `N/A` where no category applies (verified results and input-structure rejections).

**Three verdicts and non-verification outcomes.** The only Verdict values are `VERIFIED`, `PARTIAL_CORRECT` and `NOT_VERIFIED`. `PARTIAL_CORRECT` requires **at least one successfully verified mathematical transition before the first error**; a syntactically correct expression, a restatement of the Semantic Problem Expression, and a step whose correctness was not verified do not count as mathematical progress ([РЕШЕНИЕ PO: OQ-03]). Task defects (`REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`), input-structure rejections (`EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG`) and the technical status `COMPUTATION_BUDGET_EXHAUSTED` are **non-verification outcomes**: the student solution is not evaluated, no verdict is issued, and the Verdict field carries the explicit marker `N/A` meaning "no verdict was issued". These states are not student errors; task defects are routed per [РЕШЕНИЕ PO: OQ-17] and do not affect points.

**Answer-only note:** the single step is step index 1, and for `INCORRECT_FINAL` in answer-only mode the step index is 1.

**Task defect is not a separate field.** A result represents a task defect if and only if its Error category is `REFERENCE_MISMATCH` or `INVALID_PROBLEM_EXPRESSION`. Consumers SHALL derive the task-defect flag from the category; the result model carries no independent `taskDefect` attribute. Routing to author/system and the attempt policy (OQ-17) are keyed on this derived flag.

**Input-structure statuses**: `EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG` are rejection statuses decided **before** the sequence check; no verdict is issued (Verdict field `N/A`), category is `N/A`, step index is `N/A`.

**Technical status outside the five fields:** `COMPUTATION_BUDGET_EXHAUSTED` (FR-ERROR-01) is returned when the `ResourceGuard` budget is exhausted; the five result fields are not populated and no verdict is issued.

**Retired / non-canonical names**: `INVALID_STEP`, `INVALID_SYNTAX`, `NON_EVALUABLE`, `STEP_SKIPPED`, `WORK_REQUIRED`, `NOT_VERIFIED`-as-category, `DUPLICATE_STEP` (no error subtype is produced — [РЕШЕНИЕ PO: OQ-15]), `NOT_APPLICABLE`-as-verdict and the phrase "or similar" are **not** verdict or category names. Where an existing `ExpressionValidationStatus` value must be returned for compatibility, it is a **technical status field**, separate from `Verdict` / `Error category`.

### 1.3 Processing stages and First Error

| Stage | Name | What it covers | Relation to first-error priority |
|-------|------|----------------|----------------------------------|
| 0 | **Task-configuration pre-check** | Semantic Problem Expression parses/evaluates (`INVALID_PROBLEM_EXPRESSION`); stored `correctAnswer` consistency with that expression (`REFERENCE_MISMATCH`) | Runs **before** any student evaluation and **overrides** student verdicts (§1.4) |
| 1 | **Input-structure check** | `EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG` | Runs before the sequence check; not a step error |
| 2 | **First-step check** (step-by-step mode, path with restatement): **2a** reuse of parsed SPE and its value, **2b** parse `step[0]`, **2c** evaluate `step[0]` and compare with SPE — see the normative breakdown below. The path without restatement ([РЕШЕНИЕ PO: OQ-16]) is also permitted; the decision does not define a criterion for choosing between the two paths (see §1.3 note and PDR). | `step[0]` vs Semantic Problem Expression per [РЕШЕНИЕ PO: OQ-13] (`PROBLEM_MISMATCH`, `SYNTAX_ERROR`, `COMPUTATION_ERROR`) | First step error with index 1 |
| 3 | **Sequential transition and final-state loop** | For `i = 1 … n`: (3a, only for `i ≥ 2`) syntax, evaluability, equivalence, rule match; (3b) final-state check of `step[i]` against `correctAnswer` and, if required by OQ-05, the canonical form. Success at 3b stops the loop with `VERIFIED`. | Earliest failing `i` wins (FR-FIRST-05); success at 3b ends processing (OQ-02) |
| 4 | **End-of-sequence outcome** | Reached only if the loop completes without a final state at 3b: `INCORRECT_FINAL` by value, or `INCORRECT_FINAL` by form (code `FORM_MISMATCH`), step index `n` | Only when no stage-3 error and no final state exist |

**Stage 2 — first step (step-by-step mode, path with restatement).** Processing is strictly ordered; each sub-step depends only on the results of the previous ones:

- **2a. Reuse of the Semantic Problem Expression.** The SPE was parsed and evaluated in stage 0. Its parsed form and its value are taken from stage 0 and are NOT recomputed here.
- **2b. Parse `step[0]`.** Parsing is the first operation performed on `step[0]`. Parse failure → `SYNTAX_ERROR`, step index 1, verdict `NOT_VERIFIED`; stop. Parsing succeeds → continue. A syntax error always has priority over the correspondence check ([РЕШЕНИЕ PO: OQ-13]).
- **2c. Check mathematical equivalence with the SPE.** Evaluate `step[0]` (evaluation failure → `COMPUTATION_ERROR`, step index 1, stop); compare its exact rational value with the SPE value ([РЕШЕНИЕ PO: OQ-13]). Equal → passes. Otherwise → `PROBLEM_MISMATCH`, step index 1. Normalized-form identity is **not** a matching criterion and is **not** an alternative criterion: only mathematical equivalence is used. Normalized ASTs are used exclusively for NO-OP layer-1 classification (FR-INPUT-06), not for matching `step[0]` to the SPE.

If `step[0]` passes, stage 3 starts at `i = 2`. The path without restatement is described below; [РЕШЕНИЕ PO: OQ-16] permits both paths but does not define how the system determines which one the student intended — this remains an open ambiguity requiring PO clarification (see PDR, «Открытая неоднозначность, требующая уточнения PO»). Neither path may be selected by a self-invented heuristic.

**Answer-only path (when OQ-07 permits single-step answers).** The sequence has exactly one element `e`, which is also the final answer. Processing is:

1. Stage 0 (task pre-check) as usual; a task defect overrides everything.
2. Stage 1: the sequence is accepted as a single step (not `INCOMPLETE_SOLUTION`).
3. Parse `e`: parse failure → `SYNTAX_ERROR`, step index 1, verdict `NOT_VERIFIED`.
4. Evaluate `e`: evaluation failure → `COMPUTATION_ERROR`, step index 1, verdict `NOT_VERIFIED`.
5. Compare the value of `e` with the value of `correctAnswer` (FR-EQUIV-06). Different → `INCORRECT_FINAL`, step index 1, verdict `NOT_VERIFIED`.
6. Equal → verdict `VERIFIED`, unless OQ-05 requires canonical form, in which case the form check (stage 4b) runs.

Stages 2 and 3 do not apply. No `PROBLEM_MISMATCH` is raised in this path.

**Step-by-step path without restatement (permitted by [РЕШЕНИЕ PO: OQ-16]).** The student's first element `step[0]` is the first transformation rather than a restatement of the Semantic Problem Expression. The Semantic Problem Expression is then treated as a virtual `step[-1]`, and the transition `SPE → step[0]` is checked with the same stages as any other transition. The decision does not specify a criterion for choosing this path over the restatement path; the ambiguity is explicitly open (see PDR). When this path is used:

1. Stage 0 as usual.
2. Stage 1 as usual; the minimum length for this path is two elements (`step[0]` plus at least one further element), otherwise the input is handled as answer-only or `INCOMPLETE_SOLUTION` per OQ-07.
3. **Transition `SPE → step[0]`** (reported as step index 1): parse `step[0]` (`SYNTAX_ERROR`, step 1); evaluate it (`COMPUTATION_ERROR`, step 1); equivalence with the SPE value (`EQUIVALENCE_FAILURE`, step 1); permissibility against the Rule Registry (`INVALID_TRANSFORMATION`, step 1; the same rule-matching semantics as FR-TRANS-02 apply, with the SPE as the left-hand side).
4. Stage 3 continues from `i = 2`, and stage 4 as usual.

Under this path, `EQUIVALENCE_FAILURE` at step 1 is possible, and `PROBLEM_MISMATCH` is NOT raised, because the first element is not required to restate the problem. Both paths remain permitted by [РЕШЕНИЕ PO: OQ-16]; the criterion that determines which path applies is not defined by the approved decisions and requires PO clarification.

**First Error** is the earliest problem **by processing order and step index**: stage-0 task defects and stage-1 input-structure errors are decided first and are not ranked against student step errors; within stage 3, the lowest step index wins regardless of error category; stage 4 errors are reported only when no stage-3 error exists.

**Stopping rule (OQ-02).** Processing stops at the first index `i` at which the final state is reached (step 3b). Steps `i+1 … n` are not evaluated for correctness and their errors are never reported. Display-only parsing of later steps is permitted and does not affect the result (FR-FIRST-03).

### 1.4 Critical distinctions

- Existing `ExpressionValidator` checks **final answer equivalence only** (single expression vs canonical `correctAnswer`).
- New verification checks **every adjacent pair** in a sequence and **whether the transformation itself is allowed**.
- A final-answer mismatch is **not automatically a student error**: with a mathematically correct student solution and a contradictory stored `correctAnswer`, the result is the task defect `REFERENCE_MISMATCH`, not `INCORRECT_FINAL` (S-03).
- **Transitivity:** with a matching `step[0]`, all-equivalent transitions and a mathematically correct reference, `step[n-1] ≡ correctAnswer` necessarily holds; a value divergence in a multi-step solution is `EQUIVALENCE_FAILURE` at that transition, never `INCORRECT_FINAL` (FR-FIRST-04).

---

## 2. User Scenarios

### Scenario S-01: Student Submits Complete Correct Solution (Standard Path)

| Aspect | Description |
|--------|-------------|
| **Actor** | Student |
| **Preconditions / Inputs** | - EXPRESSION-type exercise open in student view<br>- Semantic Problem Expression: `1/2 + 1/3`; displayed text may be `"1/2 + 1/3 = ?"`<br>- Stored `correctAnswer = "5/6"` (consistent with the problem expression)<br>- Step-by-step mode; steps: `["1/2 + 1/3", "3/6 + 2/6", "5/6"]`<br>- **Explicit assumption:** the active Rule Registry configuration (per [РЕШЕНИЕ PO: OQ-01], [РЕШЕНИЕ PO: OQ-06], [РЕШЕНИЕ PO: OQ-08], [РЕШЕНИЕ PO: OQ-12]) permits both transitions `1/2 + 1/3 → 3/6 + 2/6` (`COMMON_DENOMINATOR`, the step-by-step form of the addition) and `3/6 + 2/6 → 5/6` (`ADD_NUMERATORS` followed by `REDUCE_FRACTION`, or a composite rule per [РЕШЕНИЕ PO: OQ-08]). If the configuration does not permit them, the result is `INVALID_TRANSFORMATION` at the first disallowed step, which is a valid outcome of the Registry configuration, not a defect of this scenario. |
| **Trigger** | Student clicks "Submit" / "Check Solution" |
| **System Behavior** | 1. **Stage 0:** validate the Semantic Problem Expression (parses/evaluates to `5/6`) and its consistency with `correctAnswer = "5/6"` — both pass.<br>2. **Stage 1:** input structure valid (3 steps, within limits per [РЕШЕНИЕ PO: OQ-14]).<br>3. **Stage 2:** the parsed SPE and its value are reused from stage 0 (2a); `step[0]` is parsed successfully (2b); its value equals the SPE value (mathematical equivalence per [РЕШЕНИЕ PO: OQ-13], 2c); pass, stage 3 starts at `i = 2`. This scenario uses the path with restatement, which is permitted by [РЕШЕНИЕ PO: OQ-16]; the criterion for choosing between the two permitted paths is not defined by the approved decisions (see PDR).<br>4. **Stage 3:** sequentially for `i = 2, 3`: parse/validate → evaluate → equivalence via `valueEquals()` → rule match. All pass. **No batch pre-parsing** of later steps (FR-FIRST-01, FR-INPUT-04).<br>5. **Stage 4:** final step `5/6` equivalent to `correctAnswer = "5/6"`. Per transitivity (§1.4), a value mismatch would be impossible here; if [РЕШЕНИЕ PO: OQ-05] mandates canonical form for this task, the separate form check runs (S-09). |
| **Outcome** | - Verdict: `VERIFIED`<br>- Category / Code / Step index: `N/A`<br>- Points: per grading policy ([РЕШЕНИЕ PO: OQ-04])<br>- Valid under the explicit Registry assumption above. |
| **Exceptions & Edge Cases** | - Alternative equivalent paths ([РЕШЕНИЕ PO: OQ-01]); trailing steps after the answer ([РЕШЕНИЕ PO: OQ-02])<br>- First-step restatement vs starting from first transformation ([РЕШЕНИЕ PO: OQ-16]); matching strictness ([РЕШЕНИЕ PO: OQ-13])<br>- Defective reference → `REFERENCE_MISMATCH` takes precedence regardless of the student's work (S-03) |

---

### Scenario S-02: Student Submits Partially Correct Solution (First Error at Intermediate Step)

| Aspect | Description |
|--------|-------------|
| **Actor** | Student |
| **Preconditions / Inputs** | - Same valid task as S-01<br>- Steps: `["1/2 + 1/3", "2/5", "5/6"]` (`1/2+1/3 ≢ 2/5`) |
| **Trigger** | Student clicks "Submit" / "Check Solution" |
| **System Behavior** | 1. Stages 0–2 pass: task data valid; `step[0]` is parsed successfully (2b) and its value equals the SPE value (mathematical equivalence per [РЕШЕНИЕ PO: OQ-13], 2c). `step[0]` is a **restatement of the input condition**, which is not mathematical progress per [РЕШЕНИЕ PO: OQ-03].<br>2. Stage 3, `i = 2`: parse/evaluate `step[1] = 2/5`; equivalence `5/6 ≢ 2/5` → `EQUIVALENCE_FAILURE` at step 2.<br>3. **Stop** (FR-FIRST-01/FR-FIRST-05). `step[2]` is not parsed/evaluated for correctness (display-only parsing allowed). |
| **Outcome** | - Verdict: `NOT_VERIFIED`. Per [РЕШЕНИЕ PO: OQ-03] there is **no successfully verified mathematical transition before the first error**: `step[0]` merely restates the SPE (not progress), and the first transition `step[0] → step[1]` fails. Therefore `PARTIAL_CORRECT` does not apply.<br>- Category: `EQUIVALENCE_FAILURE`; Code: `EQUIVALENCE_FAILURE`; Step index: 2<br>- Points: no partial credit for a mathematically verified part; per [РЕШЕНИЕ PO: OQ-04] (с учётом педагогической значимости); UI highlights step 2<br>- Explanation: "Step 2: `1/2 + 1/3` does not equal `2/5`." |
| **Exceptions & Edge Cases** | - `PARTIAL_CORRECT` would apply only if at least one mathematically correct transition had been verified before the first error (e.g., a correct transition at step 2 followed by an error at step 3) — [РЕШЕНИЕ PO: OQ-03].<br>- A syntax error at step 3 would **not** be reported — the earlier transition error wins (FR-FIRST-05)<br>- First-step mismatch (`PROBLEM_MISMATCH`) would be reported at stage 2, before transition checks |

---

### Scenario S-03: Final-Answer Check — Reference Defect vs Student Error

**Priority rule:** the stage-0 `REFERENCE_MISMATCH` check is performed **independently of the student's answer and before any student verdict**. If the stored `correctAnswer` contradicts the Semantic Problem Expression, the result is the task defect `REFERENCE_MISMATCH` and **no student error (`INCORRECT_FINAL`) is recorded**, regardless of what the student submitted. Scoring/attempt handling for task defects is governed by [РЕШЕНИЕ PO: OQ-17] (distinct from [РЕШЕНИЕ PO: OQ-04]).

| Aspect | Description |
|--------|-------------|
| **Actor** | Student; Author/System (task defect) |
| **Preconditions / Inputs** | - Semantic Problem Expression: `1/2 + 1/3` → expected value `5/6`<br>- **Defective reference:** stored `correctAnswer = "4/6"` (`4/6 ≢ 5/6`)<br>- Two student inputs to distinguish:<br>&nbsp;&nbsp;(a) answer-only `["4/6"]` — student happens to match the defective reference;<br>&nbsp;&nbsp;(b) answer-only `["3/4"]` — student differs from both the defective reference and the true value. |
| **Trigger** | Student clicks "Submit" |
| **System Behavior** | 1. **Stage 0:** evaluate the Semantic Problem Expression → `5/6`; compare with `correctAnswer = "4/6"` → inconsistent → `REFERENCE_MISMATCH`.<br>2. **Task defect wins:** both (a) and (b) produce the same non-verification outcome — no verdict is issued (Verdict field `N/A`), category `REFERENCE_MISMATCH`, step index `N/A`.<br>3. Case (a) is **not** `VERIFIED` (matching a wrong reference is not success). Case (b) is **not** `INCORRECT_FINAL` (the student is not blamed for a defective task).<br>4. Author/system is notified; attempt handling per [РЕШЕНИЕ PO: OQ-17] — попытка не оценивается, баллы не начисляются/не списываются, требуется исправить задание. |
| **Outcome** | - Verdict: `N/A` (no verdict issued — task defect, not a fourth verdict); Category: `REFERENCE_MISMATCH`; Subtype: `N/A`; Code: `REFERENCE_VALUE_CONFLICT`; Step index: `N/A`<br>- No student error recorded; points not assigned as a student-result penalty ([РЕШЕНИЕ PO: OQ-17]) |
| **Exceptions & Edge Cases** | - If `correctAnswer = "5/"` (cannot be parsed/evaluated), the category remains `REFERENCE_MISMATCH` but the code is `REFERENCE_NOT_EVALUABLE`<br>- With a **correct** reference (`correctAnswer = "5/6"`), answer-only wrong value (`["4/6"]`) → `INCORRECT_FINAL` ([РЕШЕНИЕ PO: OQ-07]; FR-FIRST-04, case 1)<br>- Required-form mismatch with correct reference and valid transitions is covered separately in S-09 |

---

### Scenario S-04: Mathematically Equivalent Transition with Skipped Intermediate Work

| Aspect | Description |
|--------|-------------|
| **Actor** | Student |
| **Preconditions / Inputs** | - Problem: `"2/3 × 3/4 = ?"`; Semantic Problem Expression `2/3 × 3/4` → `1/2`; correct reference `1/2`<br>- Steps: `["2/3 × 3/4", "1/2"]`. Mathematical facts: `2/3 × 3/4 = 6/12 = 1/2`; `step[0]` evaluates to `1/2` and is equivalent to `step[1]`; the intermediate form `6/12` is **not written** by the student. |
| **Trigger** | Student clicks "Submit" |
| **System Behavior** | 1. Parse/evaluate both steps → `1/2 ≡ 1/2` (equivalent).<br>2. Check permissibility against the Rule Registry: `2/3 × 3/4 → 1/2` skips `MULTIPLY_FRACTIONS` (`6/12`) and `REDUCE_FRACTION` (`1/2`).<br>3. Result **depends on Registry configuration** ([РЕШЕНИЕ PO: OQ-01], [РЕШЕНИЕ PO: OQ-06], [РЕШЕНИЕ PO: OQ-08], [РЕШЕНИЕ PO: OQ-12]): explicit-step policy → `INVALID_TRANSFORMATION`; skip-allowed policy or composite rule → transition accepted. |
| **Outcome** | - If disallowed: Verdict `NOT_VERIFIED`; Category `INVALID_TRANSFORMATION`; Step index 2; Explanation: "Show the multiplication step `2/3 × 3/4 = 6/12`, then reduce to `1/2`." (pedagogical detail level per [РЕШЕНИЕ PO: OQ-10])<br>- If allowed: verification continues to stage 4 |
| **Exceptions & Edge Cases** | - Advanced grades may permit skipping ([РЕШЕНИЕ PO: OQ-01]); "obvious" reductions boundary ([РЕШЕНИЕ PO: OQ-06]); composite rules ([РЕШЕНИЕ PO: OQ-08]) |

---

### Scenario S-05: Invalid / Malformed Student Step (Syntax Error)

| Aspect | Description |
|--------|-------------|
| **Actor** | Student |
| **Preconditions / Inputs** | - Valid task as in S-01; steps: `["1/2 + 1/3", "3/6 +", "5/6"]` (step 2 incomplete) |
| **Trigger** | Student clicks "Submit" |
| **System Behavior** | 1. Stage 2 passes. Stage 3, `i = 2`: parsing `3/6 +` fails with `MISSING_OPERAND`.<br>2. Classification: `SYNTAX_ERROR` at step 2; stop verification. |
| **Outcome** | - Verdict `NOT_VERIFIED`; Category `SYNTAX_ERROR`; Code `MISSING_OPERAND`; Step index 2<br>- Points per [РЕШЕНИЕ PO: OQ-04]; Explanation: "Step 2: incomplete expression — missing operand after `+`." |
| **Exceptions & Edge Cases** | - Empty step string → `EMPTY_ANSWER` (`SYNTAX_ERROR`)<br>- A syntax failure in the **single-step answer-only path** follows §1.3 (step index 1, `NOT_VERIFIED`), not the transition path shown above<br>- Single step exceeds the per-expression length limit → `EXPRESSION_TOO_LONG` at that step, category `SYNTAX_ERROR`, step index `k` (FR-INPUT-03, case 1). This is NOT `SEQUENCE_TOO_LONG`.<br>- Too many steps, or total input volume above the limit → `SEQUENCE_TOO_LONG` at stage 1 (FR-INPUT-03, cases 2–3) per [РЕШЕНИЕ PO: OQ-14].<br>- **Unsupported operations are NOT syntax errors** — they are `COMPUTATION_ERROR` cases in S-06 |

---

### Scenario S-06: Non-Evaluable Student Step (Computation Error); Invalid Problem Expression Separately

| Aspect | Description |
|--------|-------------|
| **Actor** | Student; Author/System (separate task-defect case) |
| **Preconditions / Inputs** | - **Main case:** valid Semantic Problem Expression `1/2 + 1/3` with correct reference `5/6`; student steps `["1/2 + 1/3", "1/2 ÷ 0", "0"]`. The computation error arises **in the student's step 2**, not in the task.<br>- **Separate task-defect case:** the Semantic Problem Expression itself is `1/2 ÷ 0` (non-evaluable task input). |
| **Trigger** | Student clicks "Submit" |
| **System Behavior** | 1. **Main case:** stage 0 passes. Stage 3, `i = 2`: `step[1] = 1/2 ÷ 0` parses but evaluation fails with `DIVISION_BY_ZERO` → `COMPUTATION_ERROR` at step 2. Stop (FR-INPUT-04 validates evaluability before equivalence).<br>2. **Separate task-defect case:** stage 0 detects that the Semantic Problem Expression cannot be parsed/evaluated, or contains an inadmissible operation → `INVALID_PROBLEM_EXPRESSION` (task defect). The student's attempt is not evaluated and is not counted as a student error. |
| **Outcome** | - Main case: Verdict `NOT_VERIFIED`; Category `COMPUTATION_ERROR`; Code `DIVISION_BY_ZERO`; Step index 2; Points per [РЕШЕНИЕ PO: OQ-04]<br>- Task-defect case: Verdict `N/A` (no verdict issued — task defect); Category `INVALID_PROBLEM_EXPRESSION`; Code `PROBLEM_NOT_EVALUABLE` (for `1/2 ÷ 0` as the problem); Step index `N/A`; routed to author/admin; attempt handling per [РЕШЕНИЕ PO: OQ-17] — попытка не оценивается, баллы не начисляются/не списываются, требуется исправить задание |
| **Exceptions & Edge Cases** | - `0^0`, `0^-1` → `ZERO_POWER_ZERO`, `ZERO_NEGATIVE_POWER`<br>- Even root of negative → `EVEN_ROOT_OF_NEGATIVE`; no exact root → `EXACT_ROOT_NOT_EXISTS`<br>- `UNSUPPORTED_OPERATION` (variables, powers outside L_ext) → `COMPUTATION_ERROR` / non-evaluable<br>- `COMPUTATION_LIMIT_EXCEEDED` in a student step is an infrastructure outcome (`COMPUTATION_BUDGET_EXHAUSTED`), not `COMPUTATION_ERROR` (FR-ERROR-01). |

---

### Scenario S-07: Empty Sequence, Single-Step Submission and Input-Structure Rejections

| Aspect | Description |
|--------|-------------|
| **Actor** | Student |
| **Preconditions / Inputs** | - (a) `[]`; (b) `["5/6"]` (answer-only); (c) too many steps, or total submitted input volume above the limit ([РЕШЕНИЕ PO: OQ-14]; FR-INPUT-03 cases 2–3) |
| **Trigger** | Student clicks "Submit" |
| **System Behavior** | 1. **Stage 0** first confirms task validity (if the task is defective, `REFERENCE_MISMATCH` / `INVALID_PROBLEM_EXPRESSION` wins over any input-structure or student result).<br>2. **Stage 1** input-structure check: (a) → `EMPTY_SEQUENCE` rejection; (c) → `SEQUENCE_TOO_LONG` rejection; non-verification outcome — no verdict issued (Verdict field `N/A`), category and step index `N/A`.<br>3. (b) Single step, **answer-only mode permitted by [РЕШЕНИЕ PO: OQ-07]** for this task: the step is the final answer; FR-EQUIV-07 / [РЕШЕНИЕ PO: OQ-13] first-step check does **not** apply and no `PROBLEM_MISMATCH` is raised. Process per §1.3 "Answer-only path": parse `e` (failure → `SYNTAX_ERROR`, step 1); evaluate `e` (failure → `COMPUTATION_ERROR`, step 1); compare its value with `correctAnswer` via FR-EQUIV-06 (different → `INCORRECT_FINAL`, step 1); equal → `VERIFIED` unless [РЕШЕНИЕ PO: OQ-05] requires canonical form (S-09 Variant B). A defective reference → `REFERENCE_MISMATCH` from stage 0 (S-03).<br>4. (b) **Answer-only forbidden by [РЕШЕНИЕ PO: OQ-07]** for this task: reject with `INCOMPLETE_SOLUTION` (non-verification outcome, no verdict issued); no parse/evaluation of the step, no `PROBLEM_MISMATCH`. |
| **Outcome** | - (a) Verdict `N/A` (no verdict issued — input-structure rejection); Category `N/A`; Subtype `N/A`; Code (input-structure status) `EMPTY_SEQUENCE`; Step index `N/A`<br>- (c) Verdict `N/A` (no verdict issued — input-structure rejection); Category `N/A`; Subtype `N/A`; Code (input-structure status) `SEQUENCE_TOO_LONG`; Step index `N/A`<br>- (b, allowed) Verdict `NOT_VERIFIED` with category `SYNTAX_ERROR`, `COMPUTATION_ERROR` or `INCORRECT_FINAL` at step 1 (subtype `N/A` — NO-OP is not an error), or `VERIFIED` with all fields `N/A` when correct; `PARTIAL_CORRECT` is not applicable to a single-step answer ([РЕШЕНИЕ PO: OQ-03])<br>- (b, forbidden) Verdict `N/A` (no verdict issued — input-structure rejection); Category `N/A`; Subtype `N/A`; Code (input-structure status) `INCOMPLETE_SOLUTION`; Step index `N/A` |
| **Exceptions & Edge Cases** | - Single step with syntax error → `SYNTAX_ERROR` at step 1<br>- First-step problem-match applies **only** in step-by-step mode ([РЕШЕНИЕ PO: OQ-16]) |

---

### Scenario S-08: Duplicate / Identical Consecutive Steps

| Aspect | Description |
|--------|-------------|
| **Actor** | Student |
| **Preconditions / Inputs** | - Valid task as in S-01; steps `["1/2 + 1/3", "3/6 + 2/6", "3/6 + 2/6", "5/6"]` (NO-OP at step 3, before the final answer at step 4)<br>- **Explicit assumption:** the transitions `1/2 + 1/3 → 3/6 + 2/6` and `3/6 + 2/6 → 5/6` are **permitted by the active Rule Registry configuration** (per [РЕШЕНИЕ PO: OQ-01], [РЕШЕНИЕ PO: OQ-06], [РЕШЕНИЕ PO: OQ-08], [РЕШЕНИЕ PO: OQ-12]), so the NO-OP at step 3 is not shadowed by an earlier transition failure. |
| **Trigger** | Student clicks "Submit" |
| **System Behavior** | 1. Step 2 passes. Step 3 repeats `3/6 + 2/6` exactly — a **NO-OP** with no new mathematical or pedagogical result.<br>2. Classification uses two layers (FR-INPUT-06): layer 1 compares normalized ASTs (whitespace/formatting removed); layer 2 assigns exactly one mutually exclusive class — **NO-OP** (identical normalized ASTs; includes exact text repetition and formatting-only differences), **FORM_CHANGE** (values equal, forms differ, e.g., `2/4 → 1/2` — candidate for `REDUCE_FRACTION`, not an error), or **OTHER** (values differ; `EQUIVALENCE_FAILURE`).<br>3. Only the NO-OP class is governed by **[РЕШЕНИЕ PO: OQ-15]**, and it is resolved **before the Rule Registry is consulted** (FR-TRANS-02): no Registry rule is needed or looked up for `3/6 + 2/6 → 3/6 + 2/6`. NO-OP is accepted with an optional non-blocking warning; verification continues to step 4, where the correct final answer is reached. |
| **Outcome** | - Verdict `VERIFIED` at step 4; NO-OP at step 3 accepted with optional non-blocking warning, no error recorded, `DUPLICATE_STEP` is not produced<br>- Trailing NO-OP after the correct final answer would be ignored per [РЕШЕНИЕ PO: OQ-02] |
| **Exceptions & Edge Cases** | - A NO-OP at step 3 is not a final state unless the repeated value also satisfies the required canonical form (if any); if the final state is reached at an earlier index (step 3b), step 3 is not evaluated and the result is `VERIFIED`, not an error ([РЕШЕНИЕ PO: OQ-02])<br>- Trailing duplicates after the correct final answer are governed by [РЕШЕНИЕ PO: OQ-02] — ignored (verification already stopped)<br>- Equivalent form changes (`2/4 → 1/2`) are `FORM_CHANGE`, not `NO-OP`, and are candidates for a genuine Registry rule |

---

### Scenario S-09: Required Canonical Form Mismatch

| Aspect | Description |
|--------|-------------|
| **Actor** | Student |
| **Preconditions / Inputs** | - Valid task; Semantic Problem Expression `1/2 + 1/3`; **correct** `correctAnswer = "5/6"`<br>- [РЕШЕНИЕ PO: OQ-05] — учитель задал обязательную каноническую форму для этого задания (например, сокращённая дробь)<br>- **Variant A (multi-step):** steps `["1/2 + 1/3", "3/6 + 2/6", "10/12"]` — every transition is mathematically equivalent (`3/6 + 2/6 ≡ 10/12` per `valueEquals()`) and permissible. No step before the final one has the required form, so the final state is not reached early.<br>- **Explicit assumption:** the active Rule Registry configuration (per [РЕШЕНИЕ PO: OQ-01], [РЕШЕНИЕ PO: OQ-06], [РЕШЕНИЕ PO: OQ-08]) permits the equivalent-scaling transition `3/6 + 2/6 → 10/12`. If the configuration does not permit it, the sequence stops at step 3 with `INVALID_TRANSFORMATION` and the form check is not reached. This is a valid, documented outcome of the Registry configuration, not a defect of this scenario.<br>- **Variant A-early-stop (OQ-02 demonstration):** steps `["1/2 + 1/3", "3/6 + 2/6", "5/6", "10/12"]` with the same required canonical form `5/6`. At index 3 the step `5/6` satisfies both the value condition and the canonical form, so the final state is reached (step 3b) and verification stops; step 4 (`10/12`) is not evaluated. Result: `VERIFIED`.<br>- **Variant B — answer-only (independent of Registry configuration):** steps `["10/12"]`, correct `correctAnswer = "5/6"`, [РЕШЕНИЕ PO: OQ-05] requires canonical form. Value equivalence passes (FR-EQUIV-06); the form check fails. Requires [РЕШЕНИЕ PO: OQ-07] to permit answer-only mode. |
| **Trigger** | Student clicks "Submit" |
| **System Behavior** | 1. **Variant A:** stages 0–2 pass. In the stage-3 loop, transition `3/6 + 2/6 → 10/12` passes 3a (mathematically equivalent and permitted under the explicit Registry assumption). At 3b the value of `10/12` equals `correctAnswer`, but the required canonical form is not satisfied, so the final state is not reached and the loop continues. The sequence ends at `i = n = 3` with no final state: stage 4 yields `INCORRECT_FINAL` **by form**, step index 3.<br>2. **Variant A-early-stop:** at `i = 3` the step `5/6` satisfies both value and required form; 3b succeeds, processing stops with `VERIFIED`, and step 4 is not evaluated.<br>3. **Variant B:** the answer-only path of §1.3 applies (no stages 2/3); value equivalence passes, form check fails.<br>4. Result in Variants A and B: `INCORRECT_FINAL` **by form only**, with no transition error. If no canonical form is required, the first step with the correct value reaches the final state and verdict is `VERIFIED`. |
| **Outcome** | - Variant A, canonical form required: Verdict `NOT_VERIFIED`; Category `INCORRECT_FINAL`; Code `FORM_MISMATCH`; Step index 3 (end of sequence, no final state); Points per [РЕШЕНИЕ PO: OQ-04]<br>- Variant A-early-stop: Verdict `VERIFIED`; step 4 (`10/12`) is not evaluated, no `FORM_MISMATCH`<br>- Variant B, canonical form required: Verdict `NOT_VERIFIED`; Category `INCORRECT_FINAL`; Code `FORM_MISMATCH`; Step index 1<br>- If form not required: Verdict `VERIFIED` at the first step with the correct value |
| **Exceptions & Edge Cases** | - Variant A-early-stop demonstrates [РЕШЕНИЕ PO: OQ-02]: as soon as a step has the correct value **and** the required form (`5/6` at index 3), verification stops with `VERIFIED`; any later representation (`10/12`) is not evaluated and **no** `FORM_MISMATCH` is issued. A final state is reached only when value **and** required form are both satisfied.<br>- Variant B does **not** depend on Rule Registry configuration ([РЕШЕНИЕ PO: OQ-07] permits answer-only mode)<br>- Variant A depends on Registry configuration ([РЕШЕНИЕ PO: OQ-01], [РЕШЕНИЕ PO: OQ-06]): without the Registry assumption the sequence stops at step 3 with `INVALID_TRANSFORMATION` before the form check<br>- Form policy is orthogonal to `Rational.valueEquals()`; a form requirement must not be applied at intermediate steps unless explicitly configured |

---

## 3. Functional Requirements

### 3.1 Mathematical Equivalence Checking (FR-EQUIV)

| ID | Requirement |
|----|-------------|
| **FR-EQUIV-01** | The system SHALL parse each student step expression using the L_ext grammar (reuse existing Parser: frontend `parser.ts`, backend `Parser.java`). |
| **FR-EQUIV-02** | The system SHALL evaluate each parsed step to an exact `Rational` (bigint/BigInteger) using the existing Evaluator (frontend `evaluator.ts`, backend `Evaluator.java`). |
| **FR-EQUIV-03** | The system SHALL determine mathematical equivalence of two steps `A` and `B` by comparing their exact rational values via cross-multiplication (`A.n × B.d == B.n × A.d`), reusing existing `Rational.valueEquals()` (frontend `rational.ts:68-76`, backend `Rational.java:826-829`). |
| **FR-EQUIV-04** | Equivalence check SHALL be performed for **every adjacent pair** in the sequence: `(step[0], step[1])`, …, `(step[n-2], step[n-1])`. |
| **FR-EQUIV-05** | If any adjacent pair is NOT mathematically equivalent, the transition SHALL be classified as `EQUIVALENCE_FAILURE` and verification SHALL stop at that pair (first-error semantics). |
| **FR-EQUIV-06** | The final step SHALL be checked for **value equivalence** against canonical `correctAnswer` (as existing `ExpressionValidator` does), as a check separate from inter-step equivalence. **Format/canonical-form checking is NOT part of this equivalence check**: it is a separate, [РЕШЕНИЕ PO: OQ-05]-gated stage (see FR-FIRST-04 and S-09) and SHALL NOT be reported as an equivalence failure. Per [РЕШЕНИЕ PO: OQ-02], the final state is reached only when the value matches **and** the required form (if [РЕШЕНИЕ PO: OQ-05] specifies one) is satisfied; until then verification continues and later steps are not ignored. Once the final state is reached, subsequent steps are ignored and do not produce `FORM_MISMATCH`. The final-state check is applied at each index of the stage-3 loop (FR-FIRST-01, step 3b), not only to the last element; the form check is part of that final-state check only when OQ-05 requires it. |
| **FR-EQUIV-07** | The role of the first element depends on **submission mode** ([РЕШЕНИЕ PO: OQ-07]) and the Semantic Problem Expression (§1.1):<br>• **Step-by-step mode, path with restatement**: verify `step[0]` against the Semantic Problem Expression according to stages 2a–2c of §1.3 — reuse the parsed SPE and its value from stage 0 (2a), parse `step[0]` (2b; parse failure is `SYNTAX_ERROR` at step 1, with priority over the correspondence check per [РЕШЕНИЕ PO: OQ-13]), then apply the **sole** OQ-13 criterion (2c): mathematical equivalence (equal exact rational value, e.g., `5/6` for `1/2 + 1/3`). Normalized-form identity is **not** a criterion and **not** an alternative. Mismatch → `PROBLEM_MISMATCH` at step 1.<br>• **Step-by-step mode without restatement** (permitted by [РЕШЕНИЕ PO: OQ-16]): the first element is the first transformation, so FR-EQUIV-07 does not compare it to the problem expression; instead the transition `SPE → step[0]` is checked as any other transition (equivalence and Registry rule match at step 1). The approved decisions do **not** define a criterion for choosing between the two paths; this remains an open ambiguity requiring PO clarification (see PDR).<br>• **Answer-only mode** (if [РЕШЕНИЕ PO: OQ-07] permits): the single step is the final answer processed via the answer-only path of §1.3; FR-EQUIV-07 does **not** apply and no `PROBLEM_MISMATCH` is raised (FR-INPUT-02).<br>• If answer-only is forbidden, single-step input is rejected as `INCOMPLETE_SOLUTION` without `PROBLEM_MISMATCH`.<br>Scope: arithmetic expression tasks; equations, word problems and composite conditions are out of scope. |

### 3.2 Transformation Permissibility Checking (FR-TRANS)

| ID | Requirement |
|----|-------------|
| **FR-TRANS-01** | The system SHALL maintain a **Transformation Rule Registry** defining allowed transformations between steps. Each rule specifies: (a) unique code, (b) preconditions on `step[i-1]`/`step[i]` (AST patterns, rational values), (c) optional required intermediate forms. The 22 `CalculationRule` variants (`types.ts:57-78`) SHALL serve as a reference catalogue of pedagogical operation types, which is the vocabulary for naming Registry rules. A `CalculationRule` variant is NOT by itself a validation rule. Each validation rule is a separate specification (preconditions on `step[i-1]`/`step[i]`, optional required forms) that MAY be derived from one or more operation types. No one-to-one correspondence between generation rules and validation rules is assumed; the mapping is an analysis task for the Registry design stage. The Registry's content/scope/configuration (active rules, alternative paths, step skipping, composite rules, no-op/duplicate handling) **is defined by Product Owner decisions** [РЕШЕНИЕ PO: OQ-01], [РЕШЕНИЕ PO: OQ-06], [РЕШЕНИЕ PO: OQ-08], [РЕШЕНИЕ PO: OQ-12], [РЕШЕНИЕ PO: OQ-15]. **Configurability is limited to existing rule types**: enabling/disabling rules, setting parameters and selecting presets per program/grade. Adding **fundamentally new types of mathematical transformation** is outside this configuration mechanism and requires a separate change (not designed here). The Registry MUST be reconfigurable without code changes. |
| **FR-TRANS-02** | For each mathematically equivalent adjacent pair that is NOT in the NO-OP class (FR-INPUT-06), the system SHALL attempt to match the transition against the Rule Registry. If **no rule matches**, the transition SHALL be classified as `INVALID_TRANSFORMATION` (even if equivalent). **NO-OP transitions are handled exclusively by FR-INPUT-06 and [РЕШЕНИЕ PO: OQ-15]**: a true NO-OP is accepted without a Registry rule, with an optional non-blocking warning; verification continues. A NO-OP is **never** classified as `DUPLICATE_STEP` or `INVALID_TRANSFORMATION` under any settings. The Registry therefore does not need, and SHALL NOT contain, a rule whose only effect is to accept an identical repetition. |
| **FR-TRANS-03** | The Registry SHALL provide a configuration mechanism for the **existing** rule set (enable/disable, parameters, presets). Its scope is defined by [РЕШЕНИЕ PO: OQ-12] — hierarchical model: base presets per curriculum/grade + teacher-level overrides (extend, restrict, configure per question). **Introduction of new transformation types is explicitly out of scope of this configurability requirement** (see FR-TRANS-01). |
| **FR-TRANS-04** | The system SHALL distinguish `EQUIVALENCE_FAILURE` (mathematically wrong) from `INVALID_TRANSFORMATION` (mathematically correct but pedagogically not allowed) as separate categories with different feedback. |
| **FR-TRANS-05** | The Registry MAY support **composite rules** (e.g., `1/2 + 1/3 → 5/6` combining `COMMON_DENOMINATOR` + `ADD_NUMERATORS` + `REDUCE_FRACTION`). Support and matching are configurable per OQ-08; if not enabled, only single-step transformations are matched. |

### 3.3 First-Error Detection & Sequencing (FR-FIRST)

| ID | Requirement |
|----|-------------|
| **FR-FIRST-01** | The system SHALL apply this deterministic **functional processing order** (§1.3):<br>1. **Stage 0 — task pre-check:** validate the Semantic Problem Expression (`INVALID_PROBLEM_EXPRESSION`) and consistency of stored `correctAnswer` with its expected value (`REFERENCE_MISMATCH`). Both are decided **before** any student evaluation and override student results.<br>2. **Stage 1 — input structure:** `EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG` (two independent limits: step count and total input volume — [РЕШЕНИЕ PO: OQ-14]).<br>3. **Stage 2 — first step (step-by-step mode, path with restatement), in this order (§1.3):** 2a reuse of parsed SPE and its value from stage 0; 2b parse `step[0]` (`SYNTAX_ERROR` at step 1, stop); 2c check mathematical equivalence per [РЕШЕНИЕ PO: OQ-13] (evaluate `step[0]`, compare value with SPE); mismatch → `PROBLEM_MISMATCH` at step 1. **Path without restatement** (permitted by [РЕШЕНИЕ PO: OQ-16]): the transition `SPE → step[0]` is checked as any other transition (syntax → evaluability → equivalence → rule match, all at step 1), and `PROBLEM_MISMATCH` is not raised. The criterion for choosing between the two paths is not defined by the approved decisions and is an open PO clarification item (see PDR).<br>4. **Stage 3 — sequential loop, index by index.** For `i = 1 … n` (transition check only for `i ≥ 2`):
   - 3a. Transition `i-1 → i`: syntax → evaluability → equivalence → rule match (including NO-OP handling per FR-INPUT-06). Any failure is reported at step index `i` and processing stops.
   - 3b. Final-state check of `step[i]`: value equal to `correctAnswer` and, if OQ-05 requires canonical form, form equal to the required form. If the final state is reached, processing stops with `VERIFIED` and steps `i+1 … n` are not evaluated (OQ-02).
5. **Stage 4 — end of sequence.** Reached only if the loop completes without a final state. Outcome per FR-FIRST-04 (`INCORRECT_FINAL` by value or by form).<br>**Answer-only path ([РЕШЕНИЕ PO: OQ-07] — per-task setting):** stages 2 and 3 do not apply. Parse, evaluate and compare the single step as specified in §1.3; a syntax or computation failure in this mode is reported as `SYNTAX_ERROR` / `COMPUTATION_ERROR`, never as `INCORRECT_FINAL`. The same final-state check (3b) applies to the single element.<br>All categories named in FR-ERROR-01 and the input-structure statuses are covered by this order. |
| **FR-FIRST-02** | The result SHALL carry the fields of the result model (§1.2): `verdict`, `category`, `subtype`, `code`, `stepIndex`. **All five fields are always present; `N/A` is an explicit value, and the invariant table in §1.2 is normative.** The Verdict domain contains exactly three values per [РЕШЕНИЕ PO: OQ-03]. Position rules:<br>• `PROBLEM_MISMATCH` → step 1; `SYNTAX_ERROR` / `COMPUTATION_ERROR` / `EQUIVALENCE_FAILURE` / `INVALID_TRANSFORMATION` → affected step `i`; `INCORRECT_FINAL` → final step `n`; **in answer-only mode the single step is also the final step, so `INCORRECT_FINAL` has `stepIndex = 1`**.<br>• `EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG`, `REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION` → `stepIndex = N/A` (task/input context references the Semantic Problem Expression and stored `correctAnswer` where relevant).<br>Category values SHALL come from the canonical classification in FR-ERROR-01 (`SYNTAX_ERROR`, `COMPUTATION_ERROR`, `EQUIVALENCE_FAILURE`, `INVALID_TRANSFORMATION`, `PROBLEM_MISMATCH`, `INCORRECT_FINAL`, `REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`), or `N/A` as defined by the result invariants in §1.2 (verified results and non-verification outcomes). No error subtype is produced ([РЕШЕНИЕ PO: OQ-15]). The **task-defect flag is derived from the category** (`REFERENCE_MISMATCH` or `INVALID_PROBLEM_EXPRESSION`); it is not an independent field. A `REFERENCE_MISMATCH` result carries one of the codes `REFERENCE_VALUE_CONFLICT` / `REFERENCE_NOT_EVALUABLE`.<br>**Reproducibility** ([РЕШЕНИЕ PO: OQ-11]): the full composition of result fields for an attempt SHALL be retained together with the applied rule-set version; storage design is out of scope. |
| **FR-FIRST-03** | Steps after the step at which the final state is reached (OQ-02), and steps after the first error, SHALL NOT be evaluated for equivalence, transformation correctness or final-state status. They MAY be parsed for display purposes only; such parsing MUST NOT change the result. |
| **FR-FIRST-04** | **Transitivity premise:** if `step[0]` matches the Semantic Problem Expression (or the transition `SPE → step[0]` is valid, §1.3) and every checked transition is equivalent, then every checked step `step[i]` has the value of the Semantic Problem Expression. With a correct reference, the value condition of the final state is therefore satisfied at the first index where the form (if any) is satisfied. Consequently a value divergence in a checked sequence is `EQUIVALENCE_FAILURE` at the transition where it first appears and **cannot** become `INCORRECT_FINAL`. `INCORRECT_FINAL` by value is reachable only in answer-only mode (OQ-07) or through a defective reference, which is handled in stage 0. `INCORRECT_FINAL` by form (code `FORM_MISMATCH`) is reachable only when OQ-05 requires canonical form and the sequence ends (stage 4) without a step that satisfies it. Stage 0 defects (`REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`) take priority over any student result and are not graded as student errors (OQ-17). If the Semantic Problem Expression itself is invalid (`INVALID_PROBLEM_EXPRESSION`), the reference-consistency check is not performed; the result is `INVALID_PROBLEM_EXPRESSION` alone. |
| **FR-FIRST-05** | **First-Error Priority Rule:** within Stage 3 the **earliest error by step index** is reported regardless of category (e.g., a transition error at step 2 outranks a syntax error at step 3). Pre-validation of later steps for display is permitted but MUST NOT change the reported first error. Stage-0 task defects and stage-1 input-structure errors are decided before the sequence check and are not ranked against step errors. |

### 3.4 Error Classification (FR-ERROR)

| ID | Requirement |
|----|-------------|
| **FR-ERROR-01** | The system SHALL classify each condition detected in stage 0 (task pre-check) or stages 2–4 (student sequence verification) into exactly one of the following **8 canonical top-level categories** (`SYNTAX_ERROR`, `COMPUTATION_ERROR`, `EQUIVALENCE_FAILURE`, `INVALID_TRANSFORMATION`, `PROBLEM_MISMATCH`, `INCORRECT_FINAL`, `REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION` — this exact list is shared by FR-FIRST-02 and FR-EXPLAIN-01; extending `ExpressionValidationStatus` / `ExpressionStudentErrorCode`). Stage-1 input-structure rejections (`EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG`) are outside the scope of this requirement: they are input-structure statuses defined in FR-ERROR-02 and carry category `N/A`. **No error subtype is produced**: `DUPLICATE_STEP` is a retired name by [РЕШЕНИЕ PO: OQ-15]. **Verdict values** (per [РЕШЕНИЕ PO: OQ-03]) are exactly three: `VERIFIED`, `PARTIAL_CORRECT` (condition: ≥1 successfully verified mathematical transition before first error; a restatement of the SPE is not progress), `NOT_VERIFIED`. Task defects, input-structure rejections and infrastructure outcomes are non-verification outcomes and are **not** verdicts. `INCORRECT_FINAL` is NEVER a Verdict value. |
| | **SYNTAX_ERROR** — step `k` fails to parse (reuse `MISSING_OPERAND`, `MISSING_PARENTHESIS`, `INVALID_FRACTION`, `UNEXPECTED_TOKEN`, `EXPRESSION_TOO_LONG`, `AST_DEPTH_EXCEEDED`, `EMPTY_ANSWER`). |
| | **COMPUTATION_ERROR** — step `k` parses but fails evaluation (`DIVISION_BY_ZERO`, `UNSUPPORTED_OPERATION` (not a syntax error), `EXPONENT_OUT_OF_RANGE`, `ROOT_INDEX_OUT_OF_RANGE`, `EVEN_ROOT_OF_NEGATIVE`, `EXACT_ROOT_NOT_EXISTS`). A `ResourceGuard` budget exhaustion is NOT a `COMPUTATION_ERROR`: it produces the technical status `COMPUTATION_BUDGET_EXHAUSTED` (see below). |
| | **EQUIVALENCE_FAILURE** — steps `k-1` and `k` are valid/evaluable but NOT mathematically equivalent. |
| | **INVALID_TRANSFORMATION** — steps are equivalent but no allowed rule matches. A true NO-OP is **not** INVALID_TRANSFORMATION: it is accepted before Registry lookup by [РЕШЕНИЕ PO: OQ-15]; FORM_CHANGE with equal values and different forms (e.g., `2/4 → 1/2`) is a candidate for a genuine rule, not an error (FR-INPUT-06). |
| | **PROBLEM_MISMATCH** — `step[0]` does not match the Semantic Problem Expression (step-by-step mode only; OQ-13/OQ-16). |
| | **INCORRECT_FINAL** — student error: answer-only wrong value (OQ-07) or required-form mismatch (OQ-05) with a **correct** reference. |
| | **REFERENCE_MISMATCH** — task defect: the stored `correctAnswer` is inconsistent with the Semantic Problem Expression. Two cases, both detected in stage 0 regardless of student answer: (a) `correctAnswer` parses and evaluates, but its value differs from the Semantic Problem Expression value (code `REFERENCE_VALUE_CONFLICT`); (b) `correctAnswer` cannot be parsed or evaluated (code `REFERENCE_NOT_EVALUABLE`). An unevaluable reference is NEVER treated as correct and NEVER as a reference that merely disagrees with a student answer. |
| | **INVALID_PROBLEM_EXPRESSION** — task defect: the Semantic Problem Expression cannot be parsed/evaluated, contains an inadmissible operation, or is otherwise unsuitable for verification. |
| | **Task-defect codes (closed list, FR-ERROR-02).** The `code` of an `INVALID_PROBLEM_EXPRESSION` result identifies the underlying cause: `PROBLEM_PARSE_ERROR` — Semantic Problem Expression fails to parse (underlying parser code recorded as detail); `PROBLEM_NOT_EVALUABLE` — parses but cannot be evaluated (e.g., `1/2 ÷ 0`); `PROBLEM_UNSUPPORTED_OPERATION` — contains an operation outside L_ext; `PROBLEM_LIMIT_EXCEEDED` — the Semantic Problem Expression exceeds a **structural** per-expression limit (`MAX_AST_DEPTH`, `MAX_EXPRESSION_LENGTH`, FR-INTEG-04 class 1). This is a task defect. A **computation-budget exhaustion** (`ResourceGuard`, FR-INTEG-04 class 3) is NOT a task defect and is NOT classified as `INVALID_PROBLEM_EXPRESSION`: it is a verification-infrastructure outcome (see below). The category identifies the defect class; the code identifies the cause. Codes for student steps are unchanged (FR-ERROR-03).<br><br>**Verification-infrastructure outcome (not a classification).** When the computation budget is exhausted during stage 0 or any student stage, the verification does NOT produce a verdict, category or student error. It produces a technical status, returned outside the Verdict / Error category model (§1.2, technical status field), with the reason `COMPUTATION_BUDGET_EXHAUSTED`. The attempt is marked as not evaluable and routed for retry or system handling; it is neither a student error nor a task defect. Per [РЕШЕНИЕ PO: OQ-17] no verdict is issued, no points are awarded or deducted, and retry is allowed; the concrete retry implementation is an open technical question (see PDR). |
| **FR-ERROR-02** | Each condition SHALL carry a machine-readable `code` and a localized explanation template (FR-EXPLAIN); input-structure rejections carry their status as `code` with `category = N/A`. Task-defect codes for `INVALID_PROBLEM_EXPRESSION` are the closed list given under FR-ERROR-01 (`PROBLEM_PARSE_ERROR`, `PROBLEM_NOT_EVALUABLE`, `PROBLEM_UNSUPPORTED_OPERATION`, `PROBLEM_LIMIT_EXCEEDED`); `REFERENCE_MISMATCH` uses `REFERENCE_VALUE_CONFLICT` or `REFERENCE_NOT_EVALUABLE`. |
| **FR-ERROR-03** | Existing codes from `ExpressionStudentErrorCode` / `ExpressionContractErrorCode` SHALL be reused where applicable; new codes SHALL follow the same naming convention. |

### 3.5 Explanation Generation (FR-EXPLAIN)

| ID | Requirement |
|----|-------------|
| **FR-EXPLAIN-01** | For **each category in the canonical classification** (`SYNTAX_ERROR`, `COMPUTATION_ERROR`, `EQUIVALENCE_FAILURE`, `INVALID_TRANSFORMATION`, `PROBLEM_MISMATCH`, `INCORRECT_FINAL`, `REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION` — identical to FR-ERROR-01 and FR-FIRST-02), the system SHALL produce a localized explanation string describing the condition with category-specific content:<br>• `REFERENCE_MISMATCH` / `INVALID_PROBLEM_EXPRESSION` — author/system-facing: inconsistent task data; the student's work MUST NOT be described as a student error.<br>• `PROBLEM_MISMATCH` — student-facing: first step does not match the task (step-by-step mode).<br>• `INCORRECT_FINAL` — student-facing: wrong final value or wrong required form.<br>• `SYNTAX_ERROR` / `COMPUTATION_ERROR` — single-step parse/evaluation failure (FR-EXPLAIN-05). |
| **FR-EXPLAIN-02** | Explanations SHALL be template-based with placeholders for expressions, codes, step indices and error-specific context. |
| **FR-EXPLAIN-03** | **Mandatory mathematical diagnosis** for `EQUIVALENCE_FAILURE`: show both evaluated rational values and what `step[k]` should have been to preserve equivalence. **Any additional pedagogical explanation or hint is optional and governed by OQ-10** — it is not part of this mandatory diagnosis. |
| **FR-EXPLAIN-04** | **Mandatory diagnosis** for `INVALID_TRANSFORMATION`: state that no active Registry rule matched the transition. **Naming the closest rules, showing expected intermediate steps and the overall pedagogical detail level are optional and governed by [РЕШЕНИЕ PO: OQ-10]** — the primary level is an explanation of the error with a hint at the next step. A NO-OP is not an error, so no error diagnosis is produced for it; an optional non-blocking warning about the absence of transformation is permitted by [РЕШЕНИЕ PO: OQ-15]. |
| **FR-EXPLAIN-05** | For `SYNTAX_ERROR` / `COMPUTATION_ERROR`: reuse localized parser/evaluator messages from `ExpressionStudentErrorCode`. |
| **FR-EXPLAIN-06** | Explanation SHALL be returned in the verification result (`explanation: string`), separate from verdict and category. **Feedback timing** ([РЕШЕНИЕ PO: OQ-09]): the authoritative result, including explanation, is produced by the server after submission (hybrid mode). Client-side syntax/format hints during input are permitted but are not the verification result and are not the assessed outcome. Concrete client/server mechanisms are an open technical question (see PDR). |

### 3.6 Input Validation & Edge Case Handling (FR-INPUT)

| ID | Requirement |
|----|-------------|
| **FR-INPUT-01** | Empty sequence (`[]`) SHALL be rejected in stage 1 with input-structure status `EMPTY_SEQUENCE` (non-verification outcome: no verdict issued, category/step index `N/A`; not a student error). |
| **FR-INPUT-02** | Single-step sequence (`[expr]`) SHALL be handled per [РЕШЕНИЕ PO: OQ-07] — answer-only mode is a per-task setting:<br>• **Answer-only allowed for the task**: accept as final answer; FR-EQUIV-07 does not apply, no `PROBLEM_MISMATCH`. Process per §1.3: parse (`SYNTAX_ERROR`), evaluate (`COMPUTATION_ERROR`), then compare value (`INCORRECT_FINAL` or `VERIFIED`), with the [РЕШЕНИЕ PO: OQ-05] form check where applicable; a stage-0 `REFERENCE_MISMATCH` overrides. A syntax/computation failure here is never `INCORRECT_FINAL`. `PARTIAL_CORRECT` is not applicable to a single-step answer ([РЕШЕНИЕ PO: OQ-03]).<br>• **Answer-only forbidden for the task**: reject in stage 1 with `INCOMPLETE_SOLUTION` (non-verification outcome: no verdict issued, category/step index `N/A`); no equivalence evaluation and no `PROBLEM_MISMATCH`. |
| **FR-INPUT-03** | Three distinct length conditions SHALL be classified separately:<br>1. **Single expression too long** (length of one step, or AST depth, exceeds the per-expression limit from FR-INTEG-04 class 1): code `EXPRESSION_TOO_LONG` (or `AST_DEPTH_EXCEEDED`), category `SYNTAX_ERROR`, step index `k` of the offending step, verdict `NOT_VERIFIED`. The sequence is NOT rejected in stage 1; the error is reported at step `k` by the transition path.<br>2. **Too many steps** (number of elements exceeds the student-sequence limit `maxSteps` per [РЕШЕНИЕ PO: OQ-14]): stage-1 status `SEQUENCE_TOO_LONG` (non-verification outcome: no verdict issued), category and step index `N/A`.<br>3. **Total submitted input volume** exceeds the whole-sequence volume limit `maxTotalInputLength` per [РЕШЕНИЕ PO: OQ-14]: stage-1 status `SEQUENCE_TOO_LONG`; a separate input-structure status for volume is not introduced.<br>`MAX_STEPS = 64` (`steps.ts:22` / `Evaluator.java`) is an authoring-time Step Engine cap and does **not** apply to the student-sequence limit. Limits `maxSteps` and `maxTotalInputLength` are independent, configurable per class/curriculum/task. |
| **FR-INPUT-04** | Each step SHALL be validated for syntax/evaluability **at the moment its transition is checked**, not in a batch pre-pass. Failure at step `i` is reported there before equivalence/rule checks, preserving FR-FIRST-05. Pre-validation for display is allowed but MUST NOT affect the reported result. |
| **FR-INPUT-05** | `null`, `undefined` and empty step strings SHALL be treated as `EMPTY_ANSWER` (`SYNTAX_ERROR`) at that position. |
| **FR-INPUT-06** | Classification of a transition in which `step[i]` repeats or re-expresses `step[i-1]` SHALL proceed in two layers.<br><br>**Layer 1 — detection (syntactic, no semantic judgment).** Compare normalized ASTs of `step[i-1]` and `step[i]` (whitespace and formatting removed).<br><br>**Layer 2 — semantic class (mutually exclusive, evaluated in this order):**<br>1. **NO-OP:** normalized ASTs are identical. This class includes exact text repetition and repetition that differs only in whitespace or formatting. Exact repetition is NOT a separate class.<br>2. **FORM_CHANGE:** not NO-OP, and the values are equal but the forms differ (e.g., `2/4 → 1/2`). This is a candidate for a genuine rule such as `REDUCE_FRACTION`; it is NEVER classified as `DUPLICATE_STEP`.<br>3. **OTHER:** not NO-OP, and the values differ. Handled by `EQUIVALENCE_FAILURE` (FR-EQUIV-05).<br><br>Only the NO-OP class is governed by [РЕШЕНИЕ PO: OQ-15]: NO-OP is accepted with an optional non-blocking warning; it is not classified as `DUPLICATE_STEP`. Trailing NO-OPs additionally follow [РЕШЕНИЕ PO: OQ-02] — verification stops at correct final answer, trailing steps ignored. The NO-OP class is resolved before the Rule Registry is consulted (FR-TRANS-02); the Registry is not queried for NO-OP transitions. |

### 3.7 Integration with Existing Components (FR-INTEG)

| ID | Requirement |
|----|-------------|
| **FR-INTEG-01** | The verification engine SHALL reuse the **exact rational arithmetic** (`Rational`), **Parser (L_ext)** and **Evaluator** from the existing Math Core (frontend `math-engine/`, backend `math/`) for parsing/evaluating individual steps and the Semantic Problem Expression. No re-implementation of math primitives. |
| **FR-INTEG-02** | The verification engine SHALL reuse `ExpressionValidator` logic **only for final-answer value equivalence** (final step vs `correctAnswer`) and for stage-0 reference consistency; it SHALL NOT be applied to intermediate steps. Per-step parsing/evaluation uses Parser/Evaluator directly. |
| **FR-INTEG-03** | The `CalculationRule` enum (22 variants, `types.ts:57-78`) SHALL serve as the reference catalogue of operation types for naming Transformation Rule Registry entries. It is NOT a set of validation rules. The Registry's validation rules are specified separately under FR-TRANS-01 and are subject to OQ-01, OQ-06, OQ-08, OQ-12. |
| **FR-INTEG-04** | Three limit classes SHALL be distinguished: **(1) per-expression limits** — `MAX_AST_DEPTH = 64`, `MAX_EXPRESSION_LENGTH = 1000` (per step and per problem expression); **(2) whole-sequence limits** — student step count `maxSteps` and total submitted input volume `maxTotalInputLength` (both per [РЕШЕНИЕ PO: OQ-14], independent, configurable per class/curriculum/task); **(3) computation budget** — `ResourceGuard` (time/operations); exhaustion produces the infrastructure outcome defined under FR-ERROR-01 (`COMPUTATION_BUDGET_EXHAUSTED`), not a task-defect category and not a student error. Limits from class (1) SHALL NOT be presented as student-sequence limits; `MAX_STEPS = 64` belongs to authoring-time Step Engine only. |

---

## 4. Product Owner Decisions (Stage 6.4) — All 17 OQ Resolved

Все 17 открытых продуктовых вопросов получили решения Product Owner. Решения зафиксированы в Product Decision Register: `docs/decisions/mathematical-solution-verification-pdr.md`. Ниже приведена сводная таблица ссылок на решения.

| ID | Решение (кратко) | Затрагиваемые FR / Сценарии | Статус |
|----|------------------|----------------------------|--------|
| **OQ-01** | **Alternative solution paths — C:** стандартные методы + явно разрешённые альтернативные; базовый перечень по программам/классам, teacher overrides. | FR-TRANS-01, FR-TRANS-02, FR-TRANS-03, FR-TRANS-04, S-01, S-04, S-08, S-09 | **[РЕШЕНИЕ PO]** |
| **OQ-02** | **Trailing steps after correct final answer — A:** проверка прекращается на правильном ответе; последующие шаги игнорируются. Финальное состояние = значение + обязательная форма (OQ-05). Отличается от OQ-15. | FR-FIRST-03, FR-FIRST-04, FR-EQUIV-06, FR-INPUT-06, S-01, S-08, S-09 | **[РЕШЕНИЕ PO]** |
| **OQ-03** | **Verdict granularity — B + уточнение A:** ровно три вердикта — `VERIFIED`, `PARTIAL_CORRECT` (≥1 успешно проверенный математический переход до ошибки; повтор условия не прогресс), `NOT_VERIFIED`. `NOT_APPLICABLE` не является вердиктом. Answer-only: `PARTIAL_CORRECT` неприменим. | FR-FIRST-02, FR-ERROR-01, S-02, S-07 | **[РЕШЕНИЕ PO]** |
| **OQ-04** | **Partial credit — C, источник весов A:** с учётом педагогической значимости; базовые веса по программам/классам + teacher overrides. Независимо от OQ-17. Конкретные веса — открытый технический вопрос. | FR-FIRST-04, S-02, S-03, S-05, S-06, S-09 | **[РЕШЕНИЕ PO]** |
| **OQ-05** | **Canonical form of final answer — C:** учитель может задать обязательную форму; иначе достаточно эквивалентности. Математическая правильность и форма — отдельные критерии. Ответ не считается финальным, пока форма не соблюдена (связь с OQ-02). | FR-EQUIV-06, FR-FIRST-04, S-03, S-09 | **[РЕШЕНИЕ PO]** |
| **OQ-06** | **Allowed step skipping — C:** только педагогически допустимые пропуски; правила по программам/классам/заданию + teacher overrides. Эквивалентность не разрешает произвольный пропуск. | FR-TRANS-01, FR-TRANS-02, FR-TRANS-04, S-01, S-04, S-09 | **[РЕШЕНИЕ PO]** |
| **OQ-07** | **Answer-only mode — C:** режим задаётся учителем для задания. Разрешён: проверка значения + форма. Запрещён: `INCOMPLETE_SOLUTION`. | FR-EQUIV-07, FR-INPUT-02, FR-FIRST-04, S-03, S-07 | **[РЕШЕНИЕ PO]** |
| **OQ-08** | **Composite student steps — C:** разрешены в установленных пределах; допустимость по программам/классам/заданию. Принимаются только если все компоненты допустимы. | FR-TRANS-01, FR-TRANS-02, FR-TRANS-05, S-01, S-04 | **[РЕШЕНИЕ PO]** |
| **OQ-09** | **Feedback timing — C:** гибридный режим: клиентские синтаксические/форматные подсказки + авторитетная серверная проверка. | FR-EXPLAIN-06 (уточнён); SV-R-45 | **[РЕШЕНИЕ PO]** |
| **OQ-10** | **Pedagogical explanation level — B:** объяснение ошибки с подсказкой следующего шага; полный разбор — опционально. | FR-EXPLAIN-01, FR-EXPLAIN-03, FR-EXPLAIN-04 | **[РЕШЕНИЕ PO]** |
| **OQ-11** | **Verification data in attempt context — C:** 10 пунктов продуктового состава данных (последовательность, per-step результаты, позиция/категория первой ошибки, вердикт, баллы, объяснение, признаки дефекта/сбоя, версия правил). Storage-дизайн — последующий этап. | FR-FIRST-02 (уточнён); SV-R-44 | **[РЕШЕНИЕ PO]** |
| **OQ-12** | **Rule-set ownership — C:** иерархическая — базовые пресеты по программам/классам + teacher-level overrides (расширить/ограничить/настроить). | FR-TRANS-01, FR-TRANS-03 | **[РЕШЕНИЕ PO]** |
| **OQ-13** | **First-step matching criterion — B:** mathematical equivalence (equal exact rational value) — единственный критерий; нормализованное тождество не требуется и не является альтернативой. Parse-before-match priority. Пример: `1/2 + 1/3` → `5/6` допустим. | FR-EQUIV-07, FR-FIRST-01, S-01, S-02 | **[РЕШЕНИЕ PO]** |
| **OQ-14** | **Student sequence limits — C + B:** два независимых настраиваемых лимита: `maxSteps` (число шагов) и `maxTotalInputLength` (суммарный объём). Значения по классам/программам/заданию. `MAX_STEPS = 64` авторинга не используется. | FR-INPUT-03, FR-INTEG-04, S-07 | **[РЕШЕНИЕ PO]** |
| **OQ-15** | **Duplicate / NO-OP — C:** NO-OP принимается с опциональным warning; не ошибка. `DUPLICATE_STEP` не формируется. FORM_CHANGE (`2/4 → 1/2`) — не NO-OP. NO-OP обрабатывается до Registry. | FR-INPUT-06, FR-TRANS-02, FR-ERROR-01 (удаление подтипа), S-08 | **[РЕШЕНИЕ PO]** |
| **OQ-16** | **First-step restatement — C:** оба варианта разрешены. Критерий выбора path в решении PO не задан — открытая неоднозначность, требующая уточнения PO (см. PDR). | FR-EQUIV-07, FR-FIRST-01, S-01, S-02 | **[РЕШЕНИЕ PO]**; неоднозначность Open |
| **OQ-17** | **Task defect / infrastructure attempt policy — C:** дефекты задания (`REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`) — попытка не оценивается, баллы не меняются, требуется фикс. Инфраструктурные сбои (`COMPUTATION_BUDGET_EXHAUSTED`) — retry allowed, баллы не меняются. Независимо от OQ-04. | FR-FIRST-04, FR-ERROR-01, FR-INTEG-04, S-03, S-06 | **[РЕШЕНИЕ PO]** |

---

## 5. Traceability Matrix: Scenarios → Requirements → Product Decisions

| Scenario | Core FRs | Product Decisions (PDR) |
|----------|----------|-------------------------|
| S-01 (Full correct; explicit Registry assumption) | FR-EQUIV-01..07, FR-TRANS-01..05, FR-FIRST-01..05, FR-INTEG-01..04 | OQ-01, OQ-02, OQ-03, OQ-05, OQ-06, OQ-08, OQ-13, OQ-16 |
| S-02 (First error intermediate) | FR-EQUIV-01..05, FR-TRANS-02, FR-FIRST-01..05, FR-ERROR-01, FR-EXPLAIN-01..03 | OQ-03, OQ-04, OQ-13, OQ-16 |
| S-03 (Reference defect vs student error) | FR-EQUIV-06, FR-FIRST-01, FR-FIRST-04, FR-ERROR-01, FR-EXPLAIN-01, FR-INTEG-02 | OQ-03, OQ-04, OQ-07, OQ-17 |
| S-04 (Equivalent but policy-restricted transition) | FR-EQUIV-01..05, FR-TRANS-01..05, FR-ERROR-01, FR-EXPLAIN-01, FR-EXPLAIN-04 | OQ-01, OQ-06, OQ-08, OQ-10, OQ-12 |
| S-05 (Syntax error) | FR-EQUIV-01, FR-FIRST-01..05, FR-ERROR-01, FR-EXPLAIN-01, FR-EXPLAIN-05, FR-INPUT-04 | OQ-03, OQ-04 |
| S-06 (Computation error / invalid problem expression) | FR-EQUIV-02, FR-FIRST-01, FR-FIRST-04, FR-ERROR-01, FR-EXPLAIN-01, FR-EXPLAIN-05, FR-INTEG-01 | OQ-03, OQ-04, OQ-17 |
| S-07 (Empty / answer-only / too long) | FR-INPUT-01..03, FR-EQUIV-07, FR-FIRST-01..04, FR-ERROR-01 | OQ-03, OQ-07, OQ-13, OQ-14, OQ-16, OQ-17 |
| S-08 (Duplicate steps: NO-OP / FORM_CHANGE / OTHER per FR-INPUT-06) | FR-INPUT-06, FR-TRANS-01, FR-TRANS-02, FR-ERROR-01, FR-FIRST-05 | OQ-01, OQ-02, OQ-06, OQ-08, OQ-12, OQ-15 |
| S-09 (Canonical form mismatch: Variant A / Variant B) | FR-EQUIV-06, FR-FIRST-04, FR-ERROR-01, FR-EXPLAIN-01 | OQ-01, OQ-02, OQ-04, OQ-05, OQ-06, OQ-07 |

**Примечание к трассируемости.** [РЕШЕНИЕ PO: OQ-09] трассируется через уточнённый FR-EXPLAIN-06 → SV-R-45, [РЕШЕНИЕ PO: OQ-11] — через уточнённый FR-FIRST-02 → SV-R-44; эти два решения не объединяются в одну ссылку. [РЕШЕНИЕ PO: OQ-16] разрешает оба path первого шага, но не задаёт критерий выбора — зафиксирована открытая неоднозначность, требующая уточнения PO (PDR, раздел «Открытая неоднозначность, требующая уточнения PO»).

---

## 6. Assumptions & Constraints (from Audit)

1. **Exact rational arithmetic** is the single source of truth for equivalence (no float/double). Audit §3.1, §4.2, §9.
2. **Parser (L_ext) and Evaluator** are production-ready on Frontend (`math-engine/`) and Backend (`math/`). Audit §3.1, §4.2, §9.
3. **`ExpressionValidator`** validates a single final answer against a canonical reference; new verification extends this to sequences and stage-0 reference checks. Audit §4.1.
4. **`Step Engine` (generation) ≠ Verification**. Audit §3.2, §6.1–§6.4.
5. **22 `CalculationRule` variants** (`types.ts:57-78`) are a pedagogical reference catalogue of operation types. They are not, by themselves, validation rules, and no one-to-one mapping to validation rules is assumed. Audit §3.2 and §6 should be re-checked before the mapping is defined.
6. **No API/DTO** for step sequences exists. Audit §5.1, §6.1, §8.
7. **Snapshot V2** evaluates EXPRESSION via `ExpressionValidator`; V1 also. Verification data retention product composition defined by [РЕШЕНИЕ PO: OQ-11]; storage design is out of scope here. Audit §4.1, §5.1.
8. **Limits:** per-expression `ResourceGuard` limits (`MAX_AST_DEPTH = 64`, `MAX_EXPRESSION_LENGTH = 1000`) apply to each step and the problem expression; whole-sequence limits `maxSteps` and `maxTotalInputLength` per [РЕШЕНИЕ PO: OQ-14] are independent, configurable per class/curriculum/task; computation budget is governed by `ResourceGuard`; exhaustion of that budget is a verification-infrastructure outcome (`COMPUTATION_BUDGET_EXHAUSTED`, FR-ERROR-01), not a task defect and not a student error ([РЕШЕНИЕ PO: OQ-17]). The existing `MAX_STEPS = 64` in `steps.ts:22` / `Evaluator.java` is an **authoring-time Step Engine cap** and **does not apply** to the Student Flow sequence limit (FR-INPUT-03). Audit §3.1, §4.2, §9.

---

## 7. Document Metadata

- **Created:** 2026-11-24
- **Author:** AI Agent (Stage 6.2 Requirements Formalization)
- **Source of Truth:** `docs/audit/mathematical-solution-verification-audit.md` (Stage 6.1)
- **Status:** Draft — synchronized with Product Owner Decisions (Stage 6.4); awaiting Approval Gate
- **Next Step:** Approval Gate → Architecture Design
- **Related Documents:** `docs/decisions/mathematical-solution-verification-pdr.md` (PDR), `docs/specifications/mathematical-solution-verification.md` (Specification)

**Functional Requirements Count:** 36 total (FR-EQUIV: 7, FR-TRANS: 5, FR-FIRST: 5, FR-ERROR: 3, FR-EXPLAIN: 6, FR-INPUT: 6, FR-INTEG: 4)

---

**End of Document**  
**File Path:** `docs/requirements/mathematical-solution-verification-requirements.md`
