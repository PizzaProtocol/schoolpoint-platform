import type { Rational } from './evaluator';
import type { Rational as EngineRational } from '../math-engine';

/**
 * Derived display LaTeX for an unsimplified Rational (never a value source).
 *
 * - `d === 1` → plain integer (`5`), never `5/1`;
 * - otherwise → `\frac{n}{d}` with the sign outside (`-\frac{1}{2}`),
 *   so `{ n: 20, d: 2 }` becomes `\frac{20}{2}` — NOT `10`.
 *
 * Accepts both the legacy number-based Rational and the exact bigint core
 * Rational. No reduction is applied here: the input is already the
 * unsimplified evaluation result, and a `Normalizer` (e.g. `20/2 → 10`) is
 * a separate iteration owned by the Step Engine. Feed the output to the
 * existing KaTeX wrapper (`renderLatex`); never hand-draw fractions in
 * HTML/CSS.
 */
export function rationalToLatex(r: Rational | EngineRational): string {
  const d = typeof r.d === 'bigint' ? r.d : BigInt(r.d);
  const n = typeof r.n === 'bigint' ? r.n : BigInt(r.n);
  if (d === 1n) return String(n);
  if (n < 0n) return `-\\frac{${String(-n)}}{${String(d)}}`;
  return `\\frac{${String(n)}}{${String(d)}}`;
}

/**
 * Converts a fraction (numerator, denominator) to mixed number LaTeX if it's an improper fraction.
 * Proper fractions (|n| < d) are returned as-is via rationalToLatex.
 * Integers (d === 1) are returned as plain numbers.
 * The fraction is REDUCED first (matching the final step engine behavior).
 * This is used for DISPLAY of correctAnswer only — never for intermediate computation steps.
 */
export function fractionToMixedLatex(n: bigint, d: bigint): string {
  if (d === 1n) return String(n);
  if (d === 0n) return `\\frac{${String(n)}}{${String(d)}}`; // Let KaTeX handle division by zero visually
  
  // Reduce the fraction first (matching the step engine's final result)
  const g = gcd(n < 0n ? -n : n, d);
  const reducedN = n / g;
  const reducedD = d / g;
  
  const absN = reducedN < 0n ? -reducedN : reducedN;
  if (absN < reducedD) {
    // Proper fraction — render as simple fraction
    return rationalToLatex({ n: reducedN, d: reducedD });
  }
  
  // Improper fraction — convert to mixed number
  const whole = absN / reducedD;
  const remainder = absN % reducedD;
  
  if (remainder === 0n) {
    // Exact integer
    return reducedN < 0n ? String(-whole) : String(whole);
  }
  
  const fracPart = rationalToLatex({ n: remainder, d: reducedD });
  const core = `${String(whole)}${fracPart}`;
  
  if (reducedN < 0n) {
    // Negative mixed number: -(whole + fraction)
    return `-\\left(${core}\\right)`;
  }
  return core;
}

/** Greatest common divisor (always ≥ 0). */
function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

/**
 * Canonical `correctAnswer` text → display LaTeX, or `null` when the value is
 * not a mathematical one.
 *
 * **CANONICAL VALUE ≠ DISPLAY VALUE.** The stored answer stays exactly what
 * the Math Engine produced (`formatRational`: `10`, `7/6`, `20/2`, `-7/6`) or
 * what the teacher typed — this function never rewrites it, never reduces it
 * and never touches floating point. It only derives the LaTeX the EXISTING
 * KaTeX path (`renderLatex`) already renders everywhere else, so a stored
 * `7/6` shows as a real fraction instead of plain text.
 *
 * Shapes accepted (all exact integer arithmetic via `bigint` — a rational is
 * never converted to a JS `number`):
 * - integer / decimal → itself (`10`, `-5`, `0`, `1.5`);
 * - fraction → `rationalToLatex` (`7/6` → `\frac{7}{6}`, `-7/6` →
 *   `-\frac{7}{6}`, unsimplified `20/2` → `\frac{20}{2}`, `0/5` → `\frac{0}{5}`);
 * - mixed number → the engine's own view (`1 1/6` → `1\frac{1}{6}`, matching
 *   `mixedNumberToLatex`);
 * - already-LaTeX (`\frac{7}{6}`, `$…$`, `$$…$$`) → passed through verbatim,
 *   so the renderer sees the source LaTeX once and never a double-escaped form.
 *
 * `null` (→ the caller keeps plain text) for empty values, `7/0`, and every
 * non-mathematical string such as `Москва` or `x+5`: an unrenderable value
 * must never become a formula and never break the composer. The caller decides
 * WHEN to apply this (answer format), never the string alone — see the
 * `questionType === 'NUMBER'` gate in `QuestionComposer`, which keeps a `7/6`
 * inside a `SHORT_TEXT` answer as plain text. The corollary is that `n/d` is
 * inherently ambiguous INSIDE a numeric answer (`12/2024` reads as a fraction
 * there) — the stored value is never rewritten to compensate.
 */
export function canonicalAnswerToLatex(answer: string): string | null {
  const text = stripMathDelimiters(answer.trim());
  if (text.length === 0) return null;

  // Already a LaTeX command: the renderer consumes the source as-is, so a
  // stored `\frac{7}{6}` renders as a fraction instead of literal text.
  if (text.includes('\\')) return text;

  if (/^[+-]?(?:\d+\.\d+|\.\d+)$/.test(text) || /^[+-]?\d+$/.test(text)) return text;

  const mixed = /^([+-]?\d+)\s+(\d+)\/(\d+)$/.exec(text);
  if (mixed != null) {
    const [, whole, num, den] = mixed;
    const d = BigInt(den);
    if (d === 0n) return null;
    return `${whole}${rationalToLatex({ n: BigInt(num), d })}`;
  }

  const fraction = /^([+-]?\d+)\/(\d+)$/.exec(text);
  if (fraction != null) {
    const [, num, den] = fraction;
    const d = BigInt(den);
    if (d === 0n) return null;
    return fractionToMixedLatex(BigInt(num), d);
  }

  return null;
}

/** Unwrap a single `$…$` / `$$…$$` math delimiter pair (explanation storage format). */
function stripMathDelimiters(text: string): string {
  if (text.startsWith('$$') && text.endsWith('$$') && text.length > 4) {
    return text.slice(2, -2).trim();
  }
  if (text.startsWith('$') && text.endsWith('$') && text.length > 2) {
    return text.slice(1, -1).trim();
  }
  return text;
}
