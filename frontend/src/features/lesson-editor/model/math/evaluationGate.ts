import type { MathAnalysis } from './mathEngine';
import { expressionBeforeEquals, hasExplicitEquals } from './equalsGate';
import { advanceStep, type EvaluationState } from './stepEvaluator';

/**
 * UI/action gate for stepwise evaluation (single source of truth for the
 * «no `=` → no result» lifecycle).
 *
 * `=` is an explicit user action that STARTS (and advances) the evaluation,
 * not just a character in the string. The gate therefore tracks an *anchor*:
 * the `leftPart` (expression before the first `=`) for which evaluation was
 * explicitly started. The result panel is visible only while the live input
 * still contains `=` AND its left part matches the anchor.
 *
 * Transitions for a live-input change:
 * - `equals-absent` — no `=` in the input: formula only, evaluation cleared.
 * - `anchored` — `=` present and the left part matches the anchor: keep the
 *   current step (stepping continues).
 * - `equals-introduced` — `=` appeared (typed, toolbar, or pasted) while no
 *   evaluation was anchored: start a fresh sequence at step 0.
 * - `expression-changed` — `=` was already present and the user edited the
 *   expression: hide the result until an explicit `=` press re-anchors it.
 *   (The `=` character is still in the string, so presence alone must NOT
 *   re-trigger evaluation — otherwise the old result would linger without a
 *   new explicit request.)
 */

export type EqualsTransition = 'equals-absent' | 'anchored' | 'equals-introduced' | 'expression-changed';

export interface ClassifiedLive {
  hasEquals: boolean;
  leftPart: string;
  transition: EqualsTransition;
}

export function classifyLive(live: string, prevHasEquals: boolean, anchorLeft: string | null): ClassifiedLive {
  const hasEquals = hasExplicitEquals(live);
  const leftPart = expressionBeforeEquals(live);
  if (!hasEquals) return { hasEquals, leftPart, transition: 'equals-absent' };
  if (anchorLeft !== null && anchorLeft === leftPart) return { hasEquals, leftPart, transition: 'anchored' };
  if (!prevHasEquals) return { hasEquals, leftPart, transition: 'equals-introduced' };
  return { hasEquals, leftPart, transition: 'expression-changed' };
}

/**
 * Starts a fresh stepwise sequence from an `ok` analysis: the first `=`
 * must show step 0 (the first intermediate transformation), never the bare
 * `currentStep === -1` state whose UI fallback would render the final
 * rational immediately. Returns null when there is nothing to step through
 * (`invalid` / `non-evaluable` / `empty` keep their existing panel behavior
 * without an evaluation state).
 */
export function startEvaluationState(analysis: MathAnalysis): EvaluationState | null {
  if (analysis.status !== 'ok' || !analysis.evaluationState) return null;
  return advanceStep(analysis.evaluationState);
}
