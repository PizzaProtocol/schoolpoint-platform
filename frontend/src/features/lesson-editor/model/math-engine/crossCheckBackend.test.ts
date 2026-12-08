/**
 * T10 — cross-check vectors shared with Backend Golden Tests
 * (`backend/src/test/.../MathCoreExtensionGoldenTest.java`, T9).
 *
 * The Frontend keeps Rational results UNSIMPLIFIED by design, so every
 * comparison uses exact cross-multiplication (`valueEquals`), never floats.
 * Expected values are the Backend's normalized `Rational` values.
 *
 * NOTE: Frontend Math Engine still implements only the L_v1 *parser*
 * (powers/roots/percent/abs syntax is not yet parsed); the shared
 * extension primitives (`pow`, `exactIntRoot`, `nthRoot`) are cross-checked
 * directly below. Completing L_ext parsing on Frontend belongs to T11.
 */

import { describe, it, expect } from 'vitest';
import { evaluateExpression } from './engine';
import { parseExpression, MAX_EXPRESSION_LENGTH } from './parser';
import { exactIntRoot, nthRoot, pow, valueEquals } from './rational';
import type { MathError, Rational } from './types';

const rat = (n: bigint, d = 1n): Rational => ({ n, d });

function valueOf(input: string): Rational {
  const res = evaluateExpression(input);
  expect(res.ok).toBe(true);
  if (!res.ok) throw new Error(`failed: ${res.error?.code} - ${res.error?.message}`);
  return res.result!;
}

/** §8.2 EXPRESSION v1 mapping: Core error code → public category. */
function categoryOf(error: MathError): string {
  switch (error.code) {
    case 'INVALID_EXPRESSION':
    case 'UNEXPECTED_TOKEN':
    case 'MISSING_OPERAND':
    case 'MISSING_PARENTHESIS':
    case 'INVALID_FRACTION':
      return 'INVALID_SYNTAX';
    case 'UNSUPPORTED_OPERATION':
    case 'DIVISION_BY_ZERO':
    case 'ZERO_POWER_ZERO':
    case 'ZERO_NEGATIVE_POWER':
    case 'EXPONENT_TOO_LARGE':
    case 'ROOT_INDEX_OUT_OF_RANGE':
    case 'NO_EXACT_ROOT':
    case 'EVEN_ROOT_OF_NEGATIVE':
      return 'NON_EVALUABLE';
    default:
      return 'OTHER';
  }
}

describe('T10 cross-check: shared arithmetic scenarios (Backend ↔ Frontend)', () => {
  const vectors: Array<[string, bigint, bigint]> = [
    ['42', 42n, 1n],
    ['0', 0n, 1n],
    ['-7', -7n, 1n],
    ['0.5', 1n, 2n],
    ['001.23', 123n, 100n],
    ['1/2 + 1/3', 5n, 6n],
    ['3/4 - 1/2', 1n, 4n],
    ['1/2 ÷ 3/4', 2n, 3n],
    ['1/2/3/4', 2n, 3n],
    ['2 × 3 × 4 / 5', 24n, 5n],
    ['(1 + 2) × 3', 9n, 1n],
    ['1/2 × 3 ÷ 4', 3n, 8n],
    ['10/2 + 10/2', 10n, 1n],
    ['123456789012345678901234567890 + 1', 123456789012345678901234567891n, 1n],
  ];

  it.each(vectors)('%s equals Backend value %s/%s', (input, n, d) => {
    const res = evaluateExpression(input);
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error?.message ?? 'failed');
    expect(valueEquals(res.result!, rat(n, d))).toBe(true);
  });

  it('mathematical equivalence uses cross-multiplication (6/12 ≡ 1/2)', () => {
    expect(valueEquals(rat(6n, 12n), rat(1n, 2n))).toBe(true);
    const res = evaluateExpression('2/3 × 3/4');
    if (!res.ok) throw new Error('unreachable');
    expect(valueEquals(res.result!, rat(1n, 2n))).toBe(true);
  });
});

describe('T10 cross-check: limits and error categories (§8.1/§8.2)', () => {
  it('expression over 1000 chars → INVALID_SYNTAX on both sides', () => {
    const res = parseExpression('1'.repeat(MAX_EXPRESSION_LENGTH + 1));
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('INVALID_SYNTAX');
  });

  it('AST depth ≥ 64 → INVALID_SYNTAX on both sides', () => {
    const res = parseExpression('-'.repeat(64) + '1');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('INVALID_SYNTAX');
  });

  it('division by zero → NON_EVALUABLE on both sides', () => {
    const res = evaluateExpression('1/0');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('NON_EVALUABLE');
  });

  it('unsupported variable → NON_EVALUABLE on both sides', () => {
    const res = evaluateExpression('x + 1');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('NON_EVALUABLE');
  });

  it('malformed fraction 1//2 → INVALID_SYNTAX on both sides (diagnostic codes differ)', () => {
    const res = parseExpression('1//2');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('INVALID_SYNTAX');
    expect(res.error.code).toBe('INVALID_FRACTION');
  });

  it('0^0 → NON_EVALUABLE on both sides (§5.6)', () => {
    const res = evaluateExpression('0^0');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('NON_EVALUABLE');
    expect(res.error.code).toBe('ZERO_POWER_ZERO');
  });

  it('0^-1 → NON_EVALUABLE on both sides (§5.6)', () => {
    const res = evaluateExpression('0^-1');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('NON_EVALUABLE');
    expect(res.error.code).toBe('ZERO_NEGATIVE_POWER');
  });

  it('0^-4096 → NON_EVALUABLE on both sides (§5.6)', () => {
    const res = evaluateExpression('0^-4096');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('NON_EVALUABLE');
    expect(res.error.code).toBe('ZERO_NEGATIVE_POWER');
  });

  it('2^4097 → NON_EVALUABLE on both sides (§5.6)', () => {
    const res = evaluateExpression('2^4097');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('NON_EVALUABLE');
    expect(res.error.code).toBe('EXPONENT_TOO_LARGE');
  });

  it('√[1]{4} → NON_EVALUABLE (root index out of range)', () => {
    const res = evaluateExpression('\\sqrt[1]{4}');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('NON_EVALUABLE');
    expect(res.error.code).toBe('ROOT_INDEX_OUT_OF_RANGE');
  });

  it('√[101]{4} → NON_EVALUABLE (root index out of range)', () => {
    const res = evaluateExpression('\\sqrt[101]{4}');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('NON_EVALUABLE');
    expect(res.error.code).toBe('ROOT_INDEX_OUT_OF_RANGE');
  });

  it('√(-4) → NON_EVALUABLE (even root of negative)', () => {
    const res = evaluateExpression('√-4');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('NON_EVALUABLE');
    expect(res.error.code).toBe('EVEN_ROOT_OF_NEGATIVE');
  });

  it('√2 → NON_EVALUABLE (no exact root)', () => {
    const res = evaluateExpression('√2');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(categoryOf(res.error!)).toBe('NON_EVALUABLE');
    expect(res.error.code).toBe('NO_EXACT_ROOT');
  });
});

describe('T10 cross-check: extension primitives (rational.ts ↔ Rational.java)', () => {
  it('pow: k = 0, ±1, ±2, ±4096 and fraction bases', () => {
    expect(pow(rat(5n), 0)).toEqual(rat(1n));
    expect(pow(rat(2n), 1)).toEqual(rat(2n));
    expect(pow(rat(2n), -1)).toEqual(rat(1n, 2n));
    expect(pow(rat(2n), 2)).toEqual(rat(4n));
    expect(pow(rat(2n), -2)).toEqual(rat(1n, 4n));
    expect(pow(rat(-2n), 3)).toEqual(rat(-8n));
    expect(pow(rat(1n), 4096)).toEqual(rat(1n));
    expect(pow(rat(1n), -4096)).toEqual(rat(1n));
    expect(pow(rat(1n, 2n), 3)).toEqual(rat(1n, 8n));
    expect(pow(rat(2n, 3n), -2)).toEqual(rat(9n, 4n));
  });

  // L_ext: Full parser/evaluator integration tests
  it('L_ext: power (^) with various bases and exponents', () => {
    expect(valueEquals(valueOf('2^3'), rat(8n))).toBe(true);
    expect(valueEquals(valueOf('2^3^2'), rat(512n))).toBe(true); // right-associative
    expect(valueEquals(valueOf('(1/2)^3'), rat(1n, 8n))).toBe(true);
    expect(valueEquals(valueOf('5^0'), rat(1n))).toBe(true);
    expect(valueEquals(valueOf('2^-1'), rat(1n, 2n))).toBe(true);
    expect(valueEquals(valueOf('0^5'), rat(0n))).toBe(true);
  });

  it('L_ext: roots (√, \\sqrt)', () => {
    expect(valueEquals(valueOf('√9'), rat(3n))).toBe(true);
    expect(valueEquals(valueOf('√(1/4)'), rat(1n, 2n))).toBe(true);
    expect(valueEquals(valueOf('\\sqrt{16}'), rat(4n))).toBe(true);
    expect(valueEquals(valueOf('\\sqrt[3]{27}'), rat(3n))).toBe(true);
    expect(valueEquals(valueOf('\\sqrt[3]{8/27}'), rat(2n, 3n))).toBe(true);
    expect(valueEquals(valueOf('\\sqrt[3]{-8}'), rat(-2n))).toBe(true);
  });

  it('L_ext: postfix percent (%)', () => {
    expect(valueEquals(valueOf('50%'), rat(1n, 2n))).toBe(true);
    expect(valueEquals(valueOf('100%'), rat(1n))).toBe(true);
    expect(valueEquals(valueOf('(1/2)%'), rat(1n, 200n))).toBe(true);
    expect(valueEquals(valueOf('250%'), rat(5n, 2n))).toBe(true);
  });

  it('L_ext: binary modulo (%)', () => {
    expect(valueEquals(valueOf('50 % 20'), rat(10n))).toBe(true);
    expect(valueEquals(valueOf('1/2 % 1/4'), rat(1n, 800n))).toBe(true);
    expect(valueEquals(valueOf('25 % 40'), rat(10n))).toBe(true);
    expect(valueEquals(valueOf('100 % 50 * 2'), rat(100n))).toBe(true); // left-associative
  });

  it('L_ext: absolute value (|...|, abs(...))', () => {
    expect(valueEquals(valueOf('| -5 |'), rat(5n))).toBe(true);
    expect(valueEquals(valueOf('| 5 |'), rat(5n))).toBe(true);
    expect(valueEquals(valueOf('abs(-5)'), rat(5n))).toBe(true);
    expect(valueEquals(valueOf('| -3/2 |'), rat(3n, 2n))).toBe(true);
    expect(valueEquals(valueOf('|2-5|'), rat(3n))).toBe(true);
    expect(valueEquals(valueOf('| | -5 | |'), rat(5n))).toBe(true);
  });

  it('L_ext: precedence combinations', () => {
    expect(valueEquals(valueOf('2^3*4'), rat(32n))).toBe(true);
    expect(valueEquals(valueOf('50%*2'), rat(1n))).toBe(true);
    expect(valueEquals(valueOf('| -3 | * 2'), rat(6n))).toBe(true);
    expect(valueEquals(valueOf('√4 * 2'), rat(4n))).toBe(true);
    expect(valueEquals(valueOf('100 % 50 * 2'), rat(100n))).toBe(true);
  });

  it('L_ext: R-ABS-ADJ adjacency rule', () => {
    expect(valueEquals(valueOf('| -3 | + 2'), rat(5n))).toBe(true);
    expect(valueEquals(valueOf('| -3 | - 2'), rat(1n))).toBe(true);
    expect(valueEquals(valueOf('| -3 | ^ 2'), rat(9n))).toBe(true);
    expect(valueEquals(valueOf('| -50 | %'), rat(1n, 2n))).toBe(true);
    expect(valueEquals(valueOf('abs(-3) + 2'), rat(5n))).toBe(true);
  });

  it('L_ext: boundary cases', () => {
    expect(valueEquals(valueOf('√4'), rat(2n))).toBe(true); // min index
    expect(valueEquals(valueOf('\\sqrt[100]{1}'), rat(1n))).toBe(true); // max index
    expect(valueEquals(valueOf('2^-4096'), rat(1n, 2n ** 4096n))).toBe(true); // min exponent
    expect(valueEquals(valueOf('1^4096'), rat(1n))).toBe(true); // max exponent
    expect(valueEquals(valueOf('(3/2)^2'), rat(9n, 4n))).toBe(true); // fraction base
    expect(valueEquals(valueOf('√(4/9)'), rat(2n, 3n))).toBe(true); // root of fraction
    expect(valueEquals(valueOf('√√16'), rat(2n))).toBe(true); // nested root
    expect(valueEquals(valueOf('2^(3*2)'), rat(64n))).toBe(true); // parenthesized exponent
  });

  it('pow: |k| > 4096 rejected without narrowing', () => {
    expect(() => pow(rat(2n), 4097)).toThrow(RangeError);
    expect(() => pow(rat(2n), -4097)).toThrow(RangeError);
    expect(() => pow(rat(0n), -1)).toThrow(RangeError);
  });

  it('exactIntRoot: exact roots and early stop without resource error', () => {
    expect(exactIntRoot(9n, 2)).toBe(3n);
    expect(exactIntRoot(27n, 3)).toBe(3n);
    expect(exactIntRoot(1n, 100)).toBe(1n);
    expect(exactIntRoot(10n, 2)).toBeNull();
    expect(exactIntRoot((1n << 2047n) + 1n, 2)).toBeNull();
  });

  it('nthRoot: q=1/q>1, sign and invalid index', () => {
    expect(nthRoot(rat(16n), 2)).toEqual(rat(4n));
    expect(nthRoot(rat(27n), 3)).toEqual(rat(3n));
    expect(nthRoot(rat(4n, 9n), 2)).toEqual(rat(2n, 3n));
    expect(nthRoot(rat(-8n), 3)).toEqual(rat(-2n));
    expect(nthRoot(rat(-8n, 27n), 3)).toEqual(rat(-2n, 3n));
    expect(nthRoot(rat(-4n), 2)).toBeNull();
    expect(nthRoot(rat(10n), 2)).toBeNull();
    expect(() => nthRoot(rat(4n), 1)).toThrow(RangeError);
    expect(() => nthRoot(rat(4n), 101)).toThrow(RangeError);
  });

  it('4096-bit exact root: sqrt((2^2048-1)^2) = 2^2048-1', () => {
    const root = (1n << 2048n) - 1n;
    expect(exactIntRoot(root * root, 2)).toBe(root);
    const result = nthRoot(rat(root * root), 2)!;
    expect(valueEquals(result, rat(root))).toBe(true);
  });
});
