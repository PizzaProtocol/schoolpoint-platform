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

/** Error class for rational power operations. */
export class RationalPowError extends RangeError {
  public readonly code: 'ZERO_POWER_ZERO' | 'ZERO_NEGATIVE_POWER' | 'EXPONENT_TOO_LARGE';

  constructor(code: 'ZERO_POWER_ZERO' | 'ZERO_NEGATIVE_POWER' | 'EXPONENT_TOO_LARGE', message: string) {
    super(message);
    this.name = 'RationalPowError';
    this.code = code;
    Object.setPrototypeOf(this, RationalPowError.prototype);
  }
}

/** Helper for bigint exponentiation (since ** may not be available for bigint in older TS targets). */
function bigPow(base: bigint, exp: bigint): bigint {
  if (exp === 0n) return 1n;
  if (exp < 0n) throw new RangeError('Exponent must be non-negative in bigPow');
  let result = 1n;
  let b = base;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result *= b;
    e >>= 1n;
    if (e > 0n) b *= b;
  }
  return result;
}

/**
 * Exact rational power with integer exponent.
 * - |k| ≤ 4096; throws RationalPowError('EXPONENT_TOO_LARGE') otherwise.
 * - 0^0 throws RationalPowError('ZERO_POWER_ZERO').
 * - 0^(-k) throws RationalPowError('ZERO_NEGATIVE_POWER').
 * - Result is NOT reduced (unsimplified).
 */
export function pow(r: Rational, k: number): Rational {
  // Check integer
  if (!Number.isInteger(k)) {
    throw new RangeError('Exponent must be an integer');
  }

  const absK = Math.abs(k);
  if (absK > 4096) {
    throw new RationalPowError('EXPONENT_TOO_LARGE', `Exponent magnitude ${absK} exceeds 4096`);
  }

  if (r.n === 0n) {
    if (k === 0) {
      throw new RationalPowError('ZERO_POWER_ZERO', '0^0 is undefined');
    }
    if (k < 0) {
      throw new RationalPowError('ZERO_NEGATIVE_POWER', '0^negative exponent is undefined');
    }
    return { n: 0n, d: 1n };
  }

  if (k === 0) {
    return { n: 1n, d: 1n };
  }

  if (k > 0) {
    const m = bigPow(r.n, BigInt(k));
    const d = bigPow(r.d, BigInt(k));
    return { n: m, d };
  }

  // k < 0
  const m = bigPow(r.d, BigInt(-k));
  const n = bigPow(r.n, BigInt(-k));
  return makeRational(m, n);
}

/**
 * Exact integer k-th root for bigint.
 * Returns null if not exact.
 * k must be ≥ 2.
 * For negative n with even k, returns null.
 */
export function exactIntRoot(n: bigint, k: number): bigint | null {
  if (!Number.isInteger(k) || k < 2) {
    throw new RangeError('Root index must be an integer ≥ 2');
  }

  if (n < 0n && k % 2 === 0) {
    return null;
  }

  if (n < 2n && n > -2n) { // 0, 1, -1
    return n;
  }

  const isNegative = n < 0n;
  const absN = isNegative ? -n : n;
  const K = BigInt(k);

  // Upper bound: 2^(floor(bitLength/k) + 1)
  const bitLength = absN.toString(2).length;
  let hi = 1n << ((BigInt(bitLength) / K) + 1n);
  let lo = 1n;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1n;
    const midPow = bigPow(mid, K);
    if (midPow === absN) {
      return isNegative ? -mid : mid;
    }
    if (midPow < absN) {
      lo = mid + 1n;
    } else {
      hi = mid - 1n;
    }
  }

  return null;
}

/**
 * Exact rational k-th root.
 * - k must be in [2, 100].
 * - First reduces the rational.
 * - Returns null if root is not exact or if even root of negative.
 * - Sign goes to numerator via makeRational.
 */
export function nthRoot(r: Rational, k: number): Rational | null {
  if (!Number.isInteger(k) || k < 2 || k > 100) {
    throw new RangeError('Root index must be an integer in [2, 100]');
  }

  const reduced = reduce(r);

  if (reduced.n < 0n && k % 2 === 0) {
    return null;
  }

  const isNegative = reduced.n < 0n;
  const absN = isNegative ? -reduced.n : reduced.n;

  const numRoot = exactIntRoot(absN, k);
  const denRoot = exactIntRoot(reduced.d, k);

  if (numRoot === null || denRoot === null) {
    return null;
  }

  const resultNum = isNegative ? -numRoot : numRoot;
  return makeRational(resultNum, denRoot);
}

/**
 * percentOf(p, q) = p * q / 100 with gcd pre-reduction.
 * g = gcd(|p.n|, 100), s = 100 / g, np = p.n / g
 * Result: makeRational(np * q.n, p.d * q.d * s) without simplification.
 */
export function percentOf(p: Rational, q: Rational): Rational {
  const g = gcd(p.n < 0n ? -p.n : p.n, 100n);
  const s = 100n / g;
  const np = p.n / g;
  return makeRational(np * q.n, p.d * q.d * s);
}
