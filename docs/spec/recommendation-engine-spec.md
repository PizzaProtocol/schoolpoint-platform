# Recommendation Engine Specification (Stage 4)

## Overview

The `RecommendationEngine` is a pedagogical layer **above** the Analyzer results. It:
- **Does not affect** `ExpressionValidationStatus`, `isCorrect`, or scoring
- **Does not perform** transformations for the student
- **Does not show** ready results (reduced fraction, GCD, whole part)
- **Does not convert** technical statuses (`NOT_EVALUABLE`, `BUDGET_EXHAUSTED`, `TECHNICAL_FAILURE`) into pedagogical recommendations
- **Does not duplicate** recommendations within a single response

## 1. Conditions → Recommendation Types (Simple Fractions)

Based on `SimpleFractionAnalysis` flags:

| Condition | Recommendation Type | Text (No Result Shown) |
|---|---|---|
| `isImproper && !isIntegerValue` (single fraction) | EXTRACT_WHOLE_PART | «Эту дробь можно записать как смешанное число. Попробуй выделить целую часть.» |
| `isReducible` (single fraction) | REDUCE_FRACTION | «Эту дробь можно сократить. Попробуй найти общий делитель числителя и знаменателя.» |
| `isImproper && isReducible && !isIntegerValue` | BOTH | «Дробь можно сократить и выделить целую часть. Попробуй выполнить оба преобразования.» |
| `isProper && !isReducible` | NONE | — |
| `isIntegerValue` (e.g., `2/1`, `10/5`) | NONE for whole part | — |
| `isZero` (`0/5`) | NONE for reduction (per K4) | — |

**Note on `10/5` (integer value, reducible):** Per contract, `isReducible=true` for `10/5` (gcd(10,5)=5>1), so REDUCE_FRACTION recommendation IS generated. The "no recommendation about whole part" only applies to EXTRACT_WHOLE_PART.

## 2. Compound Fractions

| `CompoundEvaluationStatus` | Recommendation |
|---|---|
| `EVALUATED` + `isImproper`/`isReducible` | Same rules as Simple |
| `NOT_EVALUABLE` | **Not pedagogical.** Technical status. Diagnostic text (not for student): «Выражение в дроби не может быть вычислено: {reason}». Not shown as "advice". |
| `BUDGET_EXHAUSTED` | **Not pedagogical.** «Дробь слишком сложна для анализа» — only for diagnostics, not for student. |
| `TECHNICAL_FAILURE` | **Not shown to student.** Admin log only. |

## 3. NotAnalyzedFractionResult

Not a pedagogical recommendation. Log only, not shown.

## 4. Deduplication

- **Key:** `(recommendationType, ordered identity-deduplicated list of sourceNode identities)` 
- **One recommendation per type** within a single response
- Do not duplicate "reduce" for multiple fractions — single recommendation with all occurrences (or single generic recommendation if we don't expose specific fractions)
- **Do not show specific fractions** in text if it reveals results. Formulation: «Эту дробь можно сократить» — generic.

- **Контракт `sourceNodes` (`List<AstNode>`):**
  - Одинаковые ссылки (`sourceNodeA == sourceNodeB`) удаляются (дедупликация по идентичности).
  - Разные объекты с `equals() == true` сохраняются — структурно равные, но различные узлы не считаются дублями.
  - Порядок первого появления узла в списке сохраняется.
  - Публичный список неизменяемый (unmodifiable, возвращается через `List.copyOf` / `Collections.unmodifiableList`).
  - `List` используется намеренно: identity-based `Set` нарушает стандартный контракт `java.util.Set` при структурном `equals` AST-узлов (два разных объекта с `equals() == true` не должны рассматриваться как один элемент множества).

## 5. Pedagogical Appropriateness (Extensible Policy)

- Thresholds: don't recommend reduction for very large numbers? (Decision: extensible policy, default = recommend)
- Student level: not considered in Stage 4 (no data), provide extension point
- `OriginalForm`: **Do not generate** recommendation "write minus before fraction" without pedagogical justification (from Stage 2a). In Stage 4 — **do not use** `OriginalForm` for recommendations, only for internal classification. If pedagogical recommendation about minus form needed — separate decision, not in this stage.

## 6. Result Format

```java
// RecommendationType enum
enum RecommendationType {
    EXTRACT_WHOLE_PART,
    REDUCE_FRACTION,
    BOTH
}

// Recommendation record
record Recommendation(
    RecommendationType type,
    String text,
    List<AstNode> sourceNodes,
    Severity severity  // INFO/WARNING for UI
)

// RecommendationResult record
record RecommendationResult(
    List<Recommendation> recommendations,
    boolean hasRecommendations
)
```

- Texts are **constants**, not dynamically generated with numbers.

---

## Implementation Summary (Parts 2-3)

### Files to Create:
1. `RecommendationType.java` - enum
2. `RecommendationConfig.java` - Spring `@Configuration`, бин `RecommendationPolicy.DEFAULT` для DI/сборки `RecommendationEngine`
3. `Severity.java` - enum (INFO, WARNING)
4. `Recommendation.java` - record
5. `RecommendationResult.java` - record
6. `RecommendationTexts.java` - constants
7. `RecommendationPolicy.java` - interface + DefaultRecommendationPolicy
8. `RecommendationDeduplicator.java` - deduplication logic
9. `RecommendationEngine.java` - main entry point

### Integration:
- In `ExpressionValidatorImpl.validate()` after Analyzer → call `RecommendationEngine.recommend(fractionFormAnalysis)`
- Add `recommendations` field to `ExpressionValidationResult` (additive, like Stage 5)

### Tests Required:
1. Conditions → recommendations mapping
2. Compound fractions handling
3. NotAnalyzedFractionResult → no pedagogical recommendation
4. Deduplication
5. No numbers in recommendation texts
6. No effect on scoring
7. Regression: all 184 existing tests pass
