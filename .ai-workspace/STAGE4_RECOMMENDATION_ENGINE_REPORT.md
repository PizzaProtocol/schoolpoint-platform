# Stage 4: Recommendation Engine - Implementation Report

## Overview
Successfully implemented the pedagogical Recommendation Engine (Stage 4) as a separate layer above the FractionFormAnalyzer results. The engine generates human-readable recommendations for students without affecting mathematical evaluation.

## Specification (Part 1) - Confirmed & Implemented

### Conditions → Recommendation Types (Simple Fractions)
| Condition | Recommendation | Text |
|---|---|---|
| `isImproper && !isIntegerValue` | EXTRACT_WHOLE_PART | «Эту дробь можно записать как смешанное число. Попробуй выделить целую часть.» |
| `isReducible` (not zero per K4) | REDUCE_FRACTION | «Эту дробь можно сократить. Попробуй найти общий делитель числителя и знаменателя.» |
| `isImproper && isReducible && !isIntegerValue` | BOTH | «Дробь можно сократить и выделить целую часть. Попробуй выполнить оба преобразования.» |
| `isProper && !isReducible` | NONE | — |
| `isIntegerValue` (e.g., `2/1`, `10/5`) | REDUCE_FRACTION if reducible | No EXTRACT_WHOLE_PART |
| `isZero` (`0/5`) | NONE (per K4) | — |

### Compound Fractions
| Status | Recommendation |
|---|---|
| `EVALUATED` + `isImproper`/`isReducible` | Same rules as Simple (only EXTRACT_WHOLE_PART since isReducible=null) |
| `NOT_EVALUABLE` | Not pedagogical (diagnostic log only) |
| `BUDGET_EXHAUSTED` | Not pedagogical (diagnostic log only) |
| `TECHNICAL_FAILURE` | Not shown to student (admin log only) |

### NotAnalyzedFractionResult
- Not pedagogical, log only

### Deduplication
- Key: `(recommendationType, set of sourceNode identities)`
- One recommendation per type per response
- Merges sourceNodes for same type

### Pedagogical Appropriateness
- Extensible `RecommendationPolicy` interface with `DEFAULT` implementation
- Thresholds, student level: extension points (not used in Stage 4)
- `OriginalForm`: NOT used for recommendations (per spec)

### Result Format
- `Recommendation` record: type, text, sourceNodes, severity
- `RecommendationResult` record: list + hasRecommendations flag
- Texts are CONSTANTS - no dynamic generation with numbers

## Implementation (Part 2)

### New Files Created (backend/src/main/java/ru/ildar/schoolpoint/math/fraction/recommendation/)
1. **RecommendationType.java** - Enum: EXTRACT_WHOLE_PART, REDUCE_FRACTION, BOTH
2. **Severity.java** - Enum: INFO, WARNING
3. **Recommendation.java** - Record with validation
4. **RecommendationResult.java** - Record with factory methods
5. **RecommendationTexts.java** - Constant texts (NO numbers/GCD/results)
6. **RecommendationPolicy.java** - Functional interface + DEFAULT policy
7. **RecommendationDeduplicator.java** - Deduplication by type
8. **RecommendationEngine.java** - Main entry point

### Integration Points
- **ExpressionValidationResult**: Added `RecommendationResult recommendations` field (6th component, additive like Stage 5)
- **ExpressionValidatorImpl**: 
  - Added `RecommendationEngine` dependency (with default)
  - Calls `recommendFractions()` after fraction analysis
  - Passes recommendations to all factory methods

### Key Constraints Respected
- ✅ Does NOT affect `ExpressionValidationStatus`, `isCorrect`, scoring
- ✅ Does NOT perform transformations for student
- ✅ Does NOT show ready results (no reduced fraction, GCD, whole part)
- ✅ Does NOT convert technical statuses to pedagogical recommendations
- ✅ Does NOT duplicate recommendations
- ✅ Does NOT use `OriginalForm` for recommendations
- ✅ Does NOT modify Analyzer, EquivalenceEngine, Rational, ParsedStep, Evaluator, ResourceGuard

## Tests (Part 3)

### RecommendationEngineTest.java (16 tests)
1. **Conditions → Recommendations**:
   - `12/5` → EXTRACT_WHOLE_PART ✅
   - `12/10` → BOTH ✅
   - `6/18` → REDUCE_FRACTION ✅
   - `3/5` → NONE ✅
   - `0/5` → NONE (K4) ✅
   - `10/5` → REDUCE_FRACTION (not EXTRACT_WHOLE_PART) ✅
   - `2/1` → NONE ✅

2. **Compound Fractions**:
   - `EVALUATED` + improper → EXTRACT_WHOLE_PART ✅
   - `NOT_EVALUABLE` → no pedagogical ✅
   - `BUDGET_EXHAUSTED` → no pedagogical ✅

3. **NotAnalyzedFractionResult** → no pedagogical ✅

4. **Deduplication**:
   - Multiple reducible (6/18 + 4/12) → ONE REDUCE_FRACTION ✅
   - Different types (BOTH + EXTRACT_WHOLE_PART) → TWO recommendations ✅

5. **No Numbers in Texts**:
   - All constant texts verified regex `.*\d.*` fails ✅

6. **No Effect on Scoring**:
   - `verified()` with recommendations → VERIFIED status ✅
   - `notVerified()` with recommendations → NOT_VERIFIED status ✅

### Regression Tests (140 tests pass)
- FractionFormAnalyzerTest: 35 tests ✅
- RecommendationEngineTest: 16 tests ✅
- ExpressionValidatorImplTest: 62 tests ✅
- ExpressionValidationContractTest: 16 tests ✅
- FractionFormAnalyzerIntegrationTest: 11 tests ✅

## Files Modified
1. `backend/src/main/java/ru/ildar/schoolpoint/math/fraction/recommendation/` (8 new files)
2. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationResult.java` (added recommendations field)
3. `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidatorImpl.java` (integrated RecommendationEngine)
4. `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationContractTest.java` (updated for new constructor)
5. `backend/src/test/java/ru/ildar/schoolpoint/math/fraction/recommendation/RecommendationEngineTest.java` (new test file)

## Specification Document
- `docs/spec/recommendation-engine-spec.md` - Complete specification

## Verification
- ✅ All 140 related tests pass
- ✅ No changes to Math Core (Analyzer, EquivalenceEngine, Rational, etc.)
- ✅ Recommendations are pure side-channel
- ✅ Technical statuses correctly excluded from pedagogical recommendations
- ✅ Deduplication works correctly
- ✅ No numbers/GCD/results in recommendation texts
- ✅ Recommendations don't affect validation status

## Next Steps
Stage 4 is complete. Stage 6 (UI for recommendations) can now proceed independently.
