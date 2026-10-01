/**
 * SchoolPoint Math Engine — unified entry point.
 *
 * ```text
 * Input expression → Parser → AST → Exact Evaluator → Step Engine
 *   → MathEvaluationResult → existing Renderer / UI
 * ```
 *
 * Synchronous, no network, no heavy dependencies. UI concerns (`=`-gating,
 * answer assignment) stay outside: the engine returns the full sequence,
 * the UI decides which step to show.
 */

import { evaluateNode } from './evaluator';
import { formatCanonical, formatRationalDisplay } from './format';
import { legacyToCore, type LegacyMathNode } from './latexAdapter';
import { parseExpression, stripParentheses } from './parser';
import { buildCalculationSteps, MAX_STEPS } from './steps';
import type { MathError, MathEvaluationResult, MathNode } from './types';

function fail(input: string, error: MathError): MathEvaluationResult {
  return { ok: false, input, error };
}

function succeed(input: string, ast: MathNode): MathEvaluationResult {
  const evaluated = evaluateNode(ast);
  if (!evaluated.ok) return fail(input, evaluated.error);
  const stripped = stripParentheses(ast);
  const steps = buildCalculationSteps(stripped).slice(0, MAX_STEPS);
  return {
    ok: true,
    input,
    normalizedExpression: formatCanonical(stripped),
    ast: stripped,
    result: evaluated.value,
    steps,
  };
}

/**
 * Evaluates a plain-text arithmetic expression
 * (`10/2 + 10/2`, `2 + 3 × 4`, `(2 + 3) × 4`, `1/2 + 1/3`).
 */
export function evaluateExpression(input: string): MathEvaluationResult {
  const parsed = parseExpression(input);
  if (!parsed.ok) return fail(input, parsed.error);
  return succeed(input, parsed.ast);
}

/**
 * Evaluates an already-parsed legacy LaTeX AST (from `latexParser`).
 * Used by the `model/math` compatibility layer (`analyzeLatex` path).
 */
export function evaluateLegacyAst(node: LegacyMathNode, input = ''): MathEvaluationResult {
  return succeed(input, legacyToCore(node));
}

/** Display string for a result (`20/2`, `5`) — correctAnswer payload format. */
export function formatResultDisplay(input: { n: bigint; d: bigint }): string {
  return formatRationalDisplay(input);
}
