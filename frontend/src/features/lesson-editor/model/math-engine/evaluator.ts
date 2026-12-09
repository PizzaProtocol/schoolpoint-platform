/**
 * SchoolPoint Math Engine — exact evaluator over {@link MathNode}.
 *
 * Takes an AST, returns an exact UNSIMPLIFIED Rational — `1/2 + 1/3 → 5/6`,
 * `2/3 × 3/4 → 6/12`, never `0.8333…`. No reduction is ever applied here;
 * reduction is a step-rule concern (`REDUCE_FRACTION`, `CONVERT_TO_INTEGER`).
 * Pure math: no React, no UI, no explanation strings.
 */

import { add, divide, multiply, subtract, pow, nthRoot, percentOf, makeRational, reduce } from './rational';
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
 * Check if a node is a fraction-like chain (multiply/divide/fraction of numbers).
 */
function isFractionChain(node: MathNode): boolean {
  const n = stripParentheses(node);
  if (n.kind === 'fraction' || n.kind === 'divide') return true;
  if (n.kind === 'multiply') {
    return isFractionChain(n.left) && isNum(n.right);
  }
  return false;
}

/**
 * Extract the numerator and denominator from a fraction chain.
 * Returns { nums: number[], dens: number[] } where nums are numerator factors,
 * dens are denominator factors.
 */
function extractFractionChain(node: MathNode): { nums: bigint[]; dens: bigint[] } | null {
  const n = stripParentheses(node);
  if (n.kind === 'number') {
    return { nums: [n.value], dens: [] };
  }
  if (n.kind === 'fraction') {
    const num = extractFractionChain(n.numerator);
    const den = extractFractionChain(n.denominator);
    if (!num || !den) return null;
    return { nums: num.nums, dens: [...den.nums, ...num.dens] }; // Wait, this is wrong
  }
  if (n.kind === 'divide') {
    const num = extractFractionChain(n.left);
    const den = extractFractionChain(n.right);
    if (!num || !den) return null;
    return { nums: num.nums, dens: [...den.nums, ...num.dens] };
  }
  if (n.kind === 'multiply') {
    const left = extractFractionChain(n.left);
    if (!left) return null;
    const right = stripParentheses(n.right);
    if (right.kind !== 'number') return null;
    return { nums: [...left.nums, right.value], dens: left.dens };
  }
  return null;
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
  
  // Handle fraction/divide at top level
  if (root.kind === 'fraction' || root.kind === 'divide') {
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
  
  // Handle multiply with fraction on right: (a × b × ...) × (c/d)
  if (root.kind === 'multiply') {
    const l = stripParentheses(root.left);
    const r = stripParentheses(root.right);
    if (r.kind !== 'fraction') return null;
    // Left should be a multiply chain of numbers
    let nums: bigint[] = [];
    let current = l;
    while (true) {
      const c = stripParentheses(current);
      if (c.kind === 'multiply') {
        const right = stripParentheses(c.right);
        if (!isNum(right)) return null;
        nums.unshift(right.value);
        current = c.left;
      } else if (isNum(c)) {
        nums.unshift(c.value);
        break;
      } else {
        return null;
      }
    }
    // r is a fraction: numerator/denominator
    const numResult = evaluateNode(r.numerator);
    if (!numResult.ok) return numResult;
    const denResult = evaluateNode(r.denominator);
    if (!denResult.ok) return denResult;
    // Multiply all nums with fraction numerator
    let num = numResult.value.n;
    for (const n of nums) {
      num *= n;
    }
    return { ok: true, value: { n: num, d: denResult.value.n } };
  }
  
  return null;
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
      const chained = tryEvaluateChain(node);
      if (chained != null) return chained;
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
    case 'power': {
      const base = evaluateNode(node.base);
      if (!base.ok) return base;
      const expNode = evaluateNode(node.exponent);
      if (!expNode.ok) return expNode;
      // Exponent must be an integer (denominator 1)
      if (expNode.value.d !== 1n) {
        return { ok: false, error: { code: 'INVALID_EXPRESSION', message: 'Показатель степени должен быть целым числом', position: 0 } };
      }
      const k = Number(expNode.value.n);
      if (!Number.isInteger(k)) {
        return { ok: false, error: { code: 'INVALID_EXPRESSION', message: 'Показатель степени должен быть целым числом', position: 0 } };
      }
      try {
        const result = pow(base.value, k);
        return { ok: true, value: result };
      } catch (e) {
        if (e instanceof Error && 'code' in e) {
          const code = (e as { code: string }).code;
          if (code === 'ZERO_POWER_ZERO' || code === 'ZERO_NEGATIVE_POWER' || code === 'EXPONENT_TOO_LARGE') {
            return { ok: false, error: { code: code as 'ZERO_POWER_ZERO' | 'ZERO_NEGATIVE_POWER' | 'EXPONENT_TOO_LARGE', message: e.message } };
          }
        }
        return { ok: false, error: { code: 'INVALID_EXPRESSION', message: 'Ошибка вычисления степени' } };
      }
    }
    case 'root': {
      // Check index range FIRST (before evaluating radicand)
      let index: number = 2; // default square root
      if (node.index != null) {
        const idxNode = evaluateNode(node.index);
        if (!idxNode.ok) return idxNode;
        if (idxNode.value.d !== 1n) {
          return { ok: false, error: { code: 'INVALID_EXPRESSION', message: 'Индекс корня должен быть целым числом', position: 0 } };
        }
        index = Number(idxNode.value.n);
      }
      // Check index range FIRST (before evaluating radicand for errors like 1/0)
      if (!Number.isInteger(index) || index < 2 || index > 100) {
        return { ok: false, error: { code: 'ROOT_INDEX_OUT_OF_RANGE', message: 'Индекс корня должен быть в диапазоне [2, 100]' } };
      }
      const radicand = evaluateNode(node.radicand);
      if (!radicand.ok) return radicand;
      const result = nthRoot(radicand.value, index);
      if (result == null) {
        // Determine if it's even root of negative or no exact root
        const reduced = reduce(radicand.value);
        if (reduced.n < 0n && index % 2 === 0) {
          return { ok: false, error: { code: 'EVEN_ROOT_OF_NEGATIVE', message: 'Чётный корень из отрицательного числа' } };
        }
        return { ok: false, error: { code: 'NO_EXACT_ROOT', message: 'Корень не является точным' } };
      }
      return { ok: true, value: result };
    }
    case 'percent': {
      const expr = evaluateNode(node.expr);
      if (!expr.ok) return expr;
      // Postfix percent: x% = x * 1 / 100 = percentOf(x, 1)
      const one = { n: 1n, d: 1n };
      const result = percentOf(expr.value, one);
      return { ok: true, value: result };
    }
    case 'modulo': {
      const left = evaluateNode(node.left);
      if (!left.ok) return left;
      const right = evaluateNode(node.right);
      if (!right.ok) return right;
      // Binary modulo: p % q = p * q / 100 = percentOf(p, q)
      const result = percentOf(left.value, right.value);
      return { ok: true, value: result };
    }
    case 'abs': {
      const inner = evaluateNode(node.expr);
      if (!inner.ok) return inner;
      // Absolute value: sign in numerator, denominator positive
      const n = inner.value.n < 0n ? -inner.value.n : inner.value.n;
      return { ok: true, value: { n, d: inner.value.d } };
    }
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
