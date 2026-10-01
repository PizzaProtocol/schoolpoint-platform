import type { MathNode } from './mathAst';
import { evaluateNode, legacyToCore } from '../math-engine';
import { toSafeNumbers } from '../math-engine';

/**
 * Exact rational evaluator over the structured AST.
 * No LaTeX here by design: evaluation input is ALWAYS `MathNode`.
 *
 * Compatibility facade over the SchoolPoint Math Engine (`../math-engine`):
 * the single source of truth for exact arithmetic is the framework-agnostic
 * core (bigint Rational, recursive evaluator). This module keeps the legacy
 * number-based `Rational` shape for existing UI/tests and converts at the
 * boundary (exact within the safe-integer range; oversized values report
 * `non-finite` instead of silently losing precision).
 *
 * Unsimplified-fraction iteration: results keep their natural arithmetic
 * form — NO reduction is ever applied here.
 * - same denominators: `a/b + c/b → (a+c)/b` (NOT `(a*b+c*b)/(b*b)`),
 *   so `10/2 + 10/2 → 20/2`, `1/3 + 1/3 → 2/3`;
 * - different denominators: `(a*d + c*b)/(b*d)`, so `1/2 + 1/3 → 5/6`;
 * - `2/3 × 3/4 → 6/12`, `1/2 ÷ 3/4 → 4/6` (NOT `1/2`, NOT `2/3`).
 *
 * A `Normalizer` (e.g. `20/2 → 10`) is a separate iteration (see the core
 * Step Engine: `REDUCE_FRACTION` / `CONVERT_TO_INTEGER`) and must NOT be
 * added here. All arithmetic is exact integer arithmetic on the
 * numerator/denominator pair — no floating-point is involved, so there is
 * nothing to round (`0.1 + 0.2 → 3/10`, never `0.30000000000000004`).
 * Denominators are kept positive (sign lives on the numerator).
 */

export interface Rational {
  /** Numerator: integer, carries the sign. */
  n: number;
  /** Denominator: positive integer, never 0 in a valid Rational. */
  d: number;
}

export type EvalOk = { ok: true; rational: Rational; value: number };
export type EvalFail = { ok: false; reason: 'division-by-zero' | 'non-finite'; message: string };
export type EvalResult = EvalOk | EvalFail;

export function evaluate(node: MathNode): EvalResult {
  const result = evaluateNode(legacyToCore(node));
  if (!result.ok) {
    if (result.error.code === 'DIVISION_BY_ZERO') {
      return { ok: false, reason: 'division-by-zero', message: 'Деление на ноль' };
    }
    return { ok: false, reason: 'non-finite', message: result.error.message };
  }
  const safe = toSafeNumbers(result.value);
  if (safe == null) {
    return { ok: false, reason: 'non-finite', message: 'Результат не является конечным числом' };
  }
  return { ok: true, rational: safe, value: safe.n / safe.d };
}

/**
 * Unsimplified display: integers as-is (`5`), everything else as `n/d`
 * (`20/2`, `5/6`, `6/12`) — never reduced, never floating-point.
 */
export function formatRational(r: Rational): string {
  if (r.d === 1) return String(r.n);
  return `${r.n}/${r.d}`;
}

/** Legacy numeric formatter (kept for compatibility; rational path uses `formatRational`). */
export function formatResult(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(parseFloat(value.toPrecision(10)));
}
