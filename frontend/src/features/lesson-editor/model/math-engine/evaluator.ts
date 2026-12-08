/**
 * SchoolPoint Math Engine — exact evaluator over {@link MathNode}.
 *
 * Takes an AST, returns an exact UNSIMPLIFIED Rational — `1/2 + 1/3 → 5/6`,
 * `2/3 × 3/4 → 6/12`, never `0.8333…`. No reduction is ever applied here;
 * reduction is a step-rule concern (`REDUCE_FRACTION`, `CONVERT_TO_INTEGER`).
 * Pure math: no React, no UI, no explanation strings.
 */

import { add, divide, multiply, subtract } from './rational';
import { stripParentheses } from './parser';
import type { MathError, MathNode, Rational } from './types';

export type EvalOk = { ok: true; value: Rational };
export type EvalFail = { ok: false; error: MathError };
export type EvalResult = EvalOk | EvalFail;

const DIV_ZERO: MathError = { code: 'DIVISION_BY_ZERO', message: 'Деление на ноль' };

function isNum(node: MathNode): node is { kind: 'number'; value: bigint } {
  return stripParentheses(node).kind === 'number';
}

/**
 * Chain regroup for same-precedence `× ÷ /` runs, e.g. `2/3*3/4` and
 * `1/2÷3/4` which parse left-associatively as `((a/b)⊕c)/d`.
 * - `((a/b)*c)/d → (a·c)/(b·d)` (value-identical to the plain reading);
 * - `((a/b)/c)/d → (a·d)/(b·c)` (fraction-division intent, established engine
 *   semantics: `1/2 ÷ 3/4 → 4/6`, displayed via the reciprocal step).
 * Fires only for number leaves `c`/`d`, exactly like the step engine, so
 * `evaluate` and `buildCalculationSteps` can never disagree.
 */
function tryEvaluateChain(node: MathNode): EvalResult | null {
  const root = stripParentheses(node);
  if (root.kind !== 'fraction' && root.kind !== 'divide') return null;
  const left = root.kind === 'fraction' ? root.numerator : root.left;
  const right = root.kind === 'fraction' ? root.denominator : root.right;
  const l = stripParentheses(left);
  const r = stripParentheses(right);
  if (r.kind !== 'number') return null;
  if (l.kind !== 'multiply' && l.kind !== 'divide' && l.kind !== 'fraction') return null;
  const factor = l.kind === 'multiply' || l.kind === 'divide' ? l.right : l.denominator;
  const inner = l.kind === 'multiply' || l.kind === 'divide' ? l.left : l.numerator;
  if (!isNum(factor)) return null;
  const fi = stripParentheses(inner);
  if (fi.kind !== 'fraction' && fi.kind !== 'divide') return null;
  const a = evaluateNode(fi.kind === 'fraction' ? fi.numerator : fi.left);
  if (!a.ok) return a;
  const b = evaluateNode(fi.kind === 'fraction' ? fi.denominator : fi.right);
  if (!b.ok) return b;
  const c = evaluateNode(factor);
  if (!c.ok) return c;
  const d = evaluateNode(right);
  if (!d.ok) return d;
  if (l.kind === 'multiply') {
    return { ok: true, value: { n: a.value.n * c.value.n, d: b.value.n * d.value.n } };
  }
  if (c.value.n === 0n || d.value.n === 0n) return { ok: false, error: DIV_ZERO };
  return { ok: true, value: { n: a.value.n * d.value.n, d: b.value.n * c.value.n } };
}

/** Exact evaluation of one AST. Left-associative chains need no special patterns. */
export function evaluateNode(node: MathNode): EvalResult {
  switch (node.kind) {
    case 'number':
      return { ok: true, value: { n: node.value, d: 1n } };
    case 'negate': {
      const inner = evaluateNode(node.expr);
      if (!inner.ok) return inner;
      return { ok: true, value: { n: -inner.value.n, d: inner.value.d } };
    }
    case 'parentheses':
      return evaluateNode(node.expr);
    case 'add': {
      const left = evaluateNode(node.left);
      if (!left.ok) return left;
      const right = evaluateNode(node.right);
      if (!right.ok) return right;
      return { ok: true, value: add(left.value, right.value) };
    }
    case 'subtract': {
      const left = evaluateNode(node.left);
      if (!left.ok) return left;
      const right = evaluateNode(node.right);
      if (!right.ok) return right;
      return { ok: true, value: subtract(left.value, right.value) };
    }
    case 'multiply': {
      const left = evaluateNode(node.left);
      if (!left.ok) return left;
      const right = evaluateNode(node.right);
      if (!right.ok) return right;
      return { ok: true, value: multiply(left.value, right.value) };
    }
    case 'fraction':
    case 'divide': {
      const chained = tryEvaluateChain(node);
      if (chained != null) return chained;
      const left = evaluateNode(node.kind === 'fraction' ? node.numerator : node.left);
      if (!left.ok) return left;
      const right = evaluateNode(node.kind === 'fraction' ? node.denominator : node.right);
      if (!right.ok) return right;
      if (right.value.n === 0n) return { ok: false, error: DIV_ZERO };
      const divided = divide(left.value, right.value);
      if (divided == null) return { ok: false, error: DIV_ZERO };
      return { ok: true, value: divided };
    }
    case 'power':
    case 'root':
    case 'percent':
    case 'modulo':
    case 'abs':
      return {
        ok: false,
        error: { code: 'UNSUPPORTED_OPERATION', message: 'L_ext операция недоступна в L_v1' },
      };
  }
}

/** True when the tree contains any fraction/division (needs fraction steps). */
export function containsFraction(node: MathNode): boolean {
  switch (node.kind) {
    case 'fraction':
    case 'divide':
      return true;
    case 'number':
      return false;
    case 'negate':
      return containsFraction(node.expr);
    case 'parentheses':
      return containsFraction(node.expr);
    case 'power':
      return containsFraction(node.base) || containsFraction(node.exponent);
    case 'root':
      return containsFraction(node.radicand)
        || (node.index != null && containsFraction(node.index));
    case 'percent':
    case 'abs':
      return containsFraction(node.expr);
    case 'modulo':
    case 'add':
    case 'subtract':
    case 'multiply':
      return containsFraction(node.left) || containsFraction(node.right);
    default:
      return false;
  }
}
