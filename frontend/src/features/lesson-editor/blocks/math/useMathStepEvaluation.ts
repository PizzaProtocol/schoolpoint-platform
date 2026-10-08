import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  advanceEvaluationStep,
  analyzeLatex,
  classifyLive,
  expressionBeforeEquals,
  hasExplicitEquals,
  startEvaluationState,
  type EvaluationState,
  type MathAnalysis,
} from '../../model/math';

export interface MathStepEvaluation {
  /** Current analysis for render (gated: result UI only while anchored). */
  analysis: MathAnalysis;
  /** True while the input still contains `=` and matches the `=`-anchor. */
  anchored: boolean;
  /** Persisted stepping state (null until the first `=` starts it). */
  evaluationState: EvaluationState | null;
  /**
   * Explicit `=` action: starts/advances the evaluation instead of inserting
   * a character. Returns true when the press was consumed (no insertion);
   * false lets the `=` insert normally (first `=` while absent, or an extra
   * `=` on an already-final anchored expression).
   */
  pressEquals: () => boolean;
}

/**
 * Why the `=`-gate dropped the held evaluation. `equals-absent` — the `=` was
 * deleted; `expression-changed` — the left part was edited after `=`.
 */
export type MathResetReason = 'equals-absent' | 'expression-changed';

export interface MathStepEvaluationOptions {
  /**
   * Fired from the SAME effect that clears `evaluationState`/`evalAnchor`, and
   * only on a real transition (never on mount, never on a no-op). Owners of
   * content derived from a step sequence — the QuestionComposer's per-example
   * explanation sections — use it to invalidate that content at the exact
   * moment the sequence is dropped, instead of watching for the state.
   *
   * Optional and additive: `MathBlock` (lesson editor) does not pass it.
   */
  onEvaluationReset?: (reason: MathResetReason) => void;
}

/**
 * Single shared `=`-transition logic for every math input (MathBlock,
 * QuestionComposer): the explicit-`=` gate that starts the step sequence at
 * step 0 and advances it on every repeated `=`.
 *
 * Lifecycle (`=` gates DISPLAY, never answer assignment):
 * - no `=` → formula only, evaluation cleared;
 * - `=` introduced → anchor the left part, start at step 0;
 * - repeated `=` while anchored → `advanceStep`, up to the final step;
 * - expression edited after `=` → hide the stale result until a new `=`;
 * - `=` removed → result hidden.
 *
 * The engine owns the steps (`MathEvaluationResult.steps`); this hook only
 * owns which step is currently displayed. No math is computed here.
 */
export function useMathStepEvaluation(
  live: string,
  { onEvaluationReset }: MathStepEvaluationOptions = {},
): MathStepEvaluation {
  // `evalAnchor` is the `=`-gate anchor — the left part (expression before
  // the first `=`) for which evaluation was EXPLICITLY started via `=`.
  // The result panel is visible only while the live input still contains `=`
  // AND its left part matches the anchor (strict «no `=` → no result»).
  const [evaluationState, setEvaluationState] = useState<EvaluationState | null>(null);
  const [evalAnchor, setEvalAnchor] = useState<string | null>(null);
  const prevHasEqualsRef = useRef(false);
  // Structured-model evaluation (LaTeX stays render-only; the AST computes).
  // The persisted evaluation state is passed ONLY while anchored; otherwise
  // the engine derives a fresh (unstarted) state that the panel never shows.
  const hasEquals = hasExplicitEquals(live);
  const leftPart = expressionBeforeEquals(live);
  const anchored = hasEquals && evalAnchor === leftPart;
  const activeState = anchored ? evaluationState : null;
  const analysis = useMemo(() => analyzeLatex(live, activeState ?? undefined), [live, activeState]);

  // `=`-gate lifecycle: introducing `=` starts the sequence at step 0,
  // removing `=` or editing the expression clears it (result hides until an
  // explicit `=` press re-anchors). While anchored, stepping state is kept.
  // The two reset branches also notify `onEvaluationReset` — a step sequence
  // that no longer exists must not stay described in the explanation.
  useEffect(() => {
    const { transition } = classifyLive(live, prevHasEqualsRef.current, evalAnchor);
    prevHasEqualsRef.current = hasExplicitEquals(live);
    if (transition === 'anchored') return;
    if (transition === 'equals-absent') {
      if (evaluationState !== null || evalAnchor !== null) {
        setEvaluationState(null);
        setEvalAnchor(null);
        onEvaluationReset?.('equals-absent');
      }
      return;
    }
    if (transition === 'equals-introduced') {
      setEvalAnchor(expressionBeforeEquals(live));
      setEvaluationState(startEvaluationState(analysis));
      return;
    }
    // expression-changed: hide the stale result until an explicit `=` press.
    if (evaluationState !== null || evalAnchor !== null) {
      setEvaluationState(null);
      setEvalAnchor(null);
      onEvaluationReset?.('expression-changed');
    }
  }, [live, analysis, evaluationState, evalAnchor, onEvaluationReset]);

  const pressEquals = useCallback((): boolean => {
    if (!hasEquals) return false;
    if (anchored && analysis.status === 'ok' && evaluationState && !analysis.isFinalStep) {
      setEvaluationState(advanceEvaluationStep(evaluationState));
      return true;
    }
    if (!anchored) {
      // Hidden result with `=` present (expression edited after `=`):
      // re-anchor and start a fresh sequence from the new expression.
      setEvalAnchor(leftPart);
      setEvaluationState(startEvaluationState(analysis));
      return true;
    }
    return false;
  }, [hasEquals, anchored, analysis, evaluationState, leftPart]);

  return { analysis, anchored, evaluationState, pressEquals };
}
