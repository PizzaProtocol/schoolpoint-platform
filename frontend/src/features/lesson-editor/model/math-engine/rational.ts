/**
 * SchoolPoint Math Engine — exact rational arithmetic on `bigint`.
 *
 * `Rational` is the source of truth for exact fractions. Results are kept
 * UNSIMPLIFIED (`10/2 + 10/2 → 20/2`); reduction is an explicit, separate
 * operation ({@link reduce}) applied only by step rules that require it.
 * Plain JavaScript `number` is never used for computation here.
 */

import type { MixedNumber, Rational } from './types';

/** Greatest common divisor (always ≥ 0). */
export function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

/** Least common multiple (always ≥ 0). */
export function lcm(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  return (a / gcd(a, b)) * b;
}

/**
 * Validated constructor. Normalizes the sign so the denominator stays
 * positive. Throws `RangeError` on a zero denominator (programmer error —
 * user input must be guarded by the evaluator, which reports
 * `DIVISION_BY_ZERO` instead).
 */
export function makeRational(n: bigint, d: bigint): Rational {
  if (d === 0n) throw new RangeError('Rational denominator must not be zero');
  if (d < 0n) return { n: -n, d: -d };
  return { n, d };
}

/** Exact addition (unsimplified): same denominators add directly. */
export function add(a: Rational, b: Rational): Rational {
  if (a.d === b.d) return { n: a.n + b.n, d: a.d };
  return { n: a.n * b.d + b.n * a.d, d: a.d * b.d };
}

/** Exact subtraction (unsimplified). */
export function subtract(a: Rational, b: Rational): Rational {
  if (a.d === b.d) return { n: a.n - b.n, d: a.d };
  return { n: a.n * b.d - b.n * a.d, d: a.d * b.d };
}

/** Exact multiplication (unsimplified): `2/3 × 3/4 → 6/12`. */
export function multiply(a: Rational, b: Rational): Rational {
  return { n: a.n * b.n, d: a.d * b.d };
}

/**
 * Exact division (unsimplified): `1/2 ÷ 3/4 → 4/6`.
 * Returns `null` on division by zero — the caller reports `DIVISION_BY_ZERO`.
 */
export function divide(a: Rational, b: Rational): Rational | null {
  if (b.n === 0n) return null;
  return makeRational(a.n * b.d, a.d * b.n);
}

/** Structural equality of the exact pair (unsimplified: `20/2 ≠ 10/1`). */
export function equals(a: Rational, b: Rational): boolean {
  return a.n === b.n && a.d === b.d;
}

/** Mathematical equality (reduced comparison): `20/2 ≡ 10/1`. */
export function valueEquals(a: Rational, b: Rational): boolean {
  return a.n * b.d === b.n * a.d;
}

/** -1 | 0 | 1 by exact cross-multiplication. */
export function compare(a: Rational, b: Rational): -1 | 0 | 1 {
  const left = a.n * b.d;
  const right = b.n * a.d;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** Reduce to lowest terms: `6/12 → 1/2`, `20/2 → 10/1`. */
export function reduce(r: Rational): Rational {
  if (r.n === 0n) return { n: 0n, d: 1n };
  const g = gcd(r.n, r.d);
  return { n: r.n / g, d: r.d / g };
}

/** True for integers (`5/1`) and reducible-to-integer values (`20/2`). */
export function isInteger(r: Rational): boolean {
  return r.n % r.d === 0n;
}

/**
 * Mixed-number VIEW of an improper fraction: `21/2 → { whole: 10,
 * remainder: {1,2} }`. Returns `null` for integers and proper fractions.
 * The mathematical value stays `21/2` — this is presentation only.
 */
export function toMixedNumber(r: Rational): MixedNumber | null {
  const reduced = reduce(r);
  if (reduced.d === 1n) return null;
  const absN = reduced.n < 0n ? -reduced.n : reduced.n;
  if (absN < reduced.d) return null;
  const wholeMag = absN / reduced.d;
  const rem = absN % reduced.d;
  if (rem === 0n) return null;
  return {
    whole: reduced.n < 0n ? -wholeMag : wholeMag,
    remainder: { n: rem, d: reduced.d },
  };
}

/**
 * Boundary helper for legacy UI adapters: converts an exact Rational to the
 * legacy `{ n: number; d: number }` shape. Returns `null` when the value
 * exceeds the safe-integer range (precision would be lost).
 */
export function toSafeNumbers(r: Rational): { n: number; d: number } | null {
  const n = Number(r.n);
  const d = Number(r.d);
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) return null;
  return { n, d };
}
