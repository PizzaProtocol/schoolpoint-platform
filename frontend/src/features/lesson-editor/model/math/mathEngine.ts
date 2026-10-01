import type { MathNode } from './mathAst';
import { evaluate, formatRational, formatResult, type Rational } from './evaluator';
import { expressionBeforeEquals, hasExplicitEquals } from './equalsGate';
import { parseLatex } from './latexParser';
import {
  createEvaluationState,
  advanceStep,
  resetEvaluation,
  getCurrentStep,
  isAtFinalStep,
  type EvaluationState,
  type StepRepresentation,
  type EvaluationPhase,
  type FractionAddSubDetail,
} from './stepEvaluator';

/**
 * Facade: LaTeX → explicit-result gate → structured model → result.
 *
 * ```text
 * latex --contains "="?-- NO --> awaiting-equals (no UI result)
 *         |
 *         YES (part before the first `=`)
 *         v
 * left part --parse--> MathNode --evaluate--> Rational(n/d, unsimplified)
 *                                            ├─ value (number, n/d)
 *                                            └─ display ("20/2")
 * ```
 *
 * A present `=` is the explicit request to evaluate. Without it the
 * expression is shown as a formula only — the parser/evaluator are NOT run
 * for result display. `=` gates DISPLAY, never assignment
 * (`calculate ≠ assign answer`).
 *
 * Status contract for UI:
 * - `empty` — nothing to compute yet (blank, or nothing before `=`)
 * - `awaiting-equals` — no `=`: formula only, NO result UI
 * - `ok` — `=` present + evaluable left part; `value` + `display` are set
 * - `non-evaluable` — `=` present + valid math, but NOT an arithmetic
 *   expression (variables as in `2x+5=17`, unsupported commands); NOT an error
 * - `invalid` — `=` present + malformed left part or evaluation failure (incl. ÷0)
 */

export type MathAnalysisStatus = 'empty' | 'awaiting-equals' | 'ok' | 'non-evaluable' | 'invalid';

export { type EvaluationPhase, type StepRepresentation, type EvaluationState, type FractionAddSubDetail };

export interface MathAnalysis {
  status: MathAnalysisStatus;
  /** Structured model — present only when `status === 'ok'`. */
  ast?: MathNode;
  /**
   * Unsimplified exact result — present only when `status === 'ok'`.
   * E.g. `10/2 + 10/2` gives `{ n: 20, d: 2 }`, never a reduced `10`.
   */
  rational?: Rational;
  /** Numeric mathematical value (`n/d`) — present only when `status === 'ok'`. */
  value?: number;
  /** Unsimplified display for UI / correctAnswer (`"20/2"`) — present when `ok`. */
  display?: string;
  /** Human-readable explanation for `non-evaluable` / `invalid`. */
  message?: string;
  /** Step evaluation state — present when `status === 'ok'` and expression has `=`. */
  evaluationState?: EvaluationState;
  /** Current step representation for display — present when evaluation has started. */
  currentStep?: StepRepresentation;
  /** Whether the evaluation is at the final step (idempotent). */
  isFinalStep?: boolean;
}

export function analyzeLatex(latex: string, evaluationState?: EvaluationState): MathAnalysis {
  if (!hasExplicitEquals(latex)) {
    if (latex.trim().length === 0) return { status: 'empty' };
    return { status: 'awaiting-equals' };
  }
  const leftPart = expressionBeforeEquals(latex);
  const parsed = parseLatex(leftPart);
  if (!parsed.ok) {
    if (parsed.reason === 'empty') return { status: 'empty' };
    if (parsed.reason === 'non-evaluable') return { status: 'non-evaluable', message: parsed.message };
    return { status: 'invalid', message: parsed.message };
  }
  const result = evaluate(parsed.ast);
  if (!result.ok) {
    return { status: 'invalid', message: result.message };
  }

  let state = evaluationState;
  if (!state || state.originalLatex !== leftPart) {
    state = createEvaluationState(leftPart, parsed.ast);
  }

  const currentStep = getCurrentStep(state);

  return {
    status: 'ok',
    ast: parsed.ast,
    rational: result.rational,
    value: result.value,
    display: formatRational(result.rational),
    evaluationState: state,
    currentStep: currentStep ?? undefined,
    isFinalStep: isAtFinalStep(state),
  };
}

export function advanceEvaluationStep(state: EvaluationState): EvaluationState {
  return advanceStep(state);
}

export function resetEvaluationState(state: EvaluationState): EvaluationState {
  return resetEvaluation(state);
}

export function createInitialEvaluationState(latex: string, ast: MathNode): EvaluationState {
  return createEvaluationState(latex, ast);
}

export { formatResult };
