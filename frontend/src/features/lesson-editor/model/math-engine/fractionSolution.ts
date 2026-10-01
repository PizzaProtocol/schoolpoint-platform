/**
 * SchoolPoint Math Engine — pedagogical data for the classic school
 * add/subtract-fractions algorithm.
 *
 * The step engine (`steps.ts`) owns the mathematics and its sequence is
 * intentionally structural: `COMMON_DENOMINATOR` (expanded `×` form) →
 * `ADD|SUBTRACT_FRACTIONS` (combined result) → reduction tail. The textbook
 * micro-steps a teacher shows — the least common denominator
 * (`\text{НОЗ}(3, 2) = 6`), the accent-colored additional-multiplier mark
 * strictly above each numerator (school-slant `\backslash` tick over the
 * numerator with the digit in `\overset` above the tick, never a `^`
 * superscript),
 * the intermediate computed form
 * (`\frac{4}{6} + \frac{3}{6}`) and the single-bar numerator sum
 * (`\frac{4+3}{6}`) — are PRESENTATION of values the engine already
 * computes, not new mathematics. This module exposes exactly those values
 * (operand denominators, common denominator, multipliers, scaled
 * numerators, as-written operand LaTeX) so the explanation generator can
 * render the full micro-step cycle without a second evaluator and without
 * touching the step sequence (canvas stepping and the result panel keep
 * their established contract).
 *
 * Returns `null` unless the root is a binary add/subtract of two
 * fraction-shaped operands — every other shape keeps the generic
 * explanation path.
 */

import { evaluateNode } from './evaluator';
import { stripParentheses } from './parser';
import { lcm } from './rational';
import type { MathNode, Rational } from './types';

/**
 * Exact pedagogical values for one fraction add/subtract example.
 * All integers are `bigint` (engine-exact); the legacy boundary converts
 * to safe numbers and falls back to the generic path when out of range.
 */
export interface FractionAddSubDetail {
  /** True for `+`, false for `−`. */
  isAdd: boolean;
  /** Operand numerators (`2` and `1` — the annotation lives inside them). */
  leftNum: bigint;
  rightNum: bigint;
  /** Operand denominators (`3` and `2` for НОЗ display). */
  leftDen: bigint;
  rightDen: bigint;
  /** Common denominator (`lcm`). */
  common: bigint;
  /** Additional multipliers (rendered OVER each fraction). */
  leftMult: bigint;
  rightMult: bigint;
  /** Already-scaled numerators (intermediate computed values). */
  leftProduct: bigint;
  rightProduct: bigint;
}

function asFraction(node: MathNode): MathNode | null {
  const stripped = stripParentheses(node);
  return stripped.kind === 'fraction' ? stripped : null;
}

function mustEval(node: MathNode): Rational | null {
  const res = evaluateNode(node);
  return res.ok ? res.value : null;
}

export function describeFractionAddSub(ast: MathNode): FractionAddSubDetail | null {
  const root = stripParentheses(ast);
  if (root.kind !== 'add' && root.kind !== 'subtract') return null;
  if (asFraction(root.left) == null || asFraction(root.right) == null) return null;

  const leftVal = mustEval(root.left);
  const rightVal = mustEval(root.right);
  if (leftVal == null || rightVal == null) return null;

  const common = lcm(leftVal.d, rightVal.d);
  const leftMult = common / leftVal.d;
  const rightMult = common / rightVal.d;
  return {
    isAdd: root.kind === 'add',
    leftNum: leftVal.n,
    rightNum: rightVal.n,
    leftDen: leftVal.d,
    rightDen: rightVal.d,
    common,
    leftMult,
    rightMult,
    leftProduct: leftVal.n * leftMult,
    rightProduct: rightVal.n * rightMult,
  };
}
