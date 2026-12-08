import { describe, it, expect } from 'vitest';
import { evaluateExpression } from './engine';
import { valueEquals } from './rational';
import type { Rational } from './types';

const rat = (n: bigint, d = 1n): Rational => ({ n, d });

function resultOf(input: string): Rational {
  const res = evaluateExpression(input);
  expect(res.ok).toBe(true);
  if (!res.ok) throw new Error(`failed: ${res.error?.code} - ${res.error?.message}`);
  return res.result!;
}

function valueOf(input: string): Rational {
  const res = evaluateExpression(input);
  expect(res.ok).toBe(true);
  if (!res.ok) throw new Error(`failed: ${res.error?.code} - ${res.error?.message}`);
  return res.result!;
}

function expectError(input: string, code: string): void {
  const res = evaluateExpression(input);
  expect(res.ok).toBe(false);
  if (res.ok) throw new Error('unreachable');
  expect(res.error?.code).toBe(code);
}

describe('engine — L_ext evaluation (F-01)', () => {
  // Power
  describe('power (^)', () => {
    it('2^3 = 8', () => {
      expect(resultOf('2^3')).toEqual(rat(8n));
    });

    it('right-associative: 2^3^2 = 2^(3^2) = 2^9 = 512', () => {
      expect(resultOf('2^3^2')).toEqual(rat(512n));
    });

    it('5^0 = 1', () => {
      expect(resultOf('5^0')).toEqual(rat(1n));
    });

    it('2^-1 = 1/2', () => {
      expect(valueEquals(valueOf('2^-1'), rat(1n, 2n))).toBe(true);
    });

    it('(1/2)^3 = 1/8', () => {
      expect(valueEquals(valueOf('(1/2)^3'), rat(1n, 8n))).toBe(true);
    });

    it('0^5 = 0', () => {
      expect(resultOf('0^5')).toEqual(rat(0n));
    });

    it('0^0 → ZERO_POWER_ZERO error', () => {
      expectError('0^0', 'ZERO_POWER_ZERO');
    });

    it('0^-1 → ZERO_NEGATIVE_POWER error', () => {
      expectError('0^-1', 'ZERO_NEGATIVE_POWER');
    });

    it('exponent > 4096 → EXPONENT_TOO_LARGE error', () => {
      expectError('2^4097', 'EXPONENT_TOO_LARGE');
    });

    it('exponent = 4096 works', () => {
      expect(resultOf('1^4096')).toEqual(rat(1n));
    });
  });

  // Roots
  describe('roots (√, \\sqrt)', () => {
    it('√9 = 3', () => {
      expect(resultOf('√9')).toEqual(rat(3n));
    });

    it('√(1/4) = 1/2', () => {
      expect(valueEquals(valueOf('√(1/4)'), rat(1n, 2n))).toBe(true);
    });

    it('√16 = 4', () => {
      expect(resultOf('\\sqrt{16}')).toEqual(rat(4n));
    });

    it('\\sqrt[3]{27} = 3', () => {
      expect(resultOf('\\sqrt[3]{27}')).toEqual(rat(3n));
    });

    it('\\sqrt[3]{8/27} = 2/3', () => {
      expect(valueEquals(valueOf('\\sqrt[3]{8/27}'), rat(2n, 3n))).toBe(true);
    });

    it('√(-4) → EVEN_ROOT_OF_NEGATIVE error', () => {
      expectError('√-4', 'EVEN_ROOT_OF_NEGATIVE');
    });

    it('∛(-8) = -2', () => {
      expect(resultOf('\\sqrt[3]{-8}')).toEqual(rat(-2n));
    });

    it('√2 → NO_EXACT_ROOT error', () => {
      expectError('√2', 'NO_EXACT_ROOT');
    });

    it('index out of range → ROOT_INDEX_OUT_OF_RANGE error', () => {
      expectError('\\sqrt[1]{4}', 'ROOT_INDEX_OUT_OF_RANGE');
    });

    it('index = 100 works', () => {
      expect(resultOf('\\sqrt[100]{1}')).toEqual(rat(1n));
    });

    it('\\sqrt[101]{4} → ROOT_INDEX_OUT_OF_RANGE error', () => {
      expectError('\\sqrt[101]{4}', 'ROOT_INDEX_OUT_OF_RANGE');
    });

    it('\\sqrt[0]{4} → ROOT_INDEX_OUT_OF_RANGE error', () => {
      expectError('\\sqrt[0]{4}', 'ROOT_INDEX_OUT_OF_RANGE');
    });
  });

  // Percent (postfix)
  describe('postfix percent (%)', () => {
    it('50% = 1/2', () => {
      expect(valueEquals(valueOf('50%'), rat(1n, 2n))).toBe(true);
    });

    it('100% = 1', () => {
      expect(valueEquals(valueOf('100%'), rat(1n))).toBe(true);
    });

    it('(1/2)% = 1/200', () => {
      expect(valueEquals(valueOf('(1/2)%'), rat(1n, 200n))).toBe(true);
    });

    it('250% = 5/2', () => {
      expect(valueEquals(valueOf('250%'), rat(5n, 2n))).toBe(true);
    });
  });

  // Binary modulo
  describe('binary modulo (%)', () => {
    it('50 % 20 = 10', () => {
      // 50 * 20 / 100 = 10
      expect(valueEquals(valueOf('50 % 20'), rat(10n))).toBe(true);
    });

    it('1/2 % 1/4 = 1/800', () => {
      // (1/2) * (1/4) / 100 = 1/800
      expect(valueEquals(valueOf('1/2 % 1/4'), rat(1n, 800n))).toBe(true);
    });

    it('25 % 40 = 10', () => {
      // 25 * 40 / 100 = 10
      expect(valueEquals(valueOf('25 % 40'), rat(10n))).toBe(true);
    });

    it('100 % 50 * 2 = (100 % 50) * 2 = 100', () => {
      // Left-associative same precedence
      expect(valueEquals(valueOf('100 % 50 * 2'), rat(100n))).toBe(true);
    });
  });

  // Absolute value
  describe('absolute value (|...|, abs(...))', () => {
    it('| -5 | = 5', () => {
      expect(resultOf('| -5 |')).toEqual(rat(5n));
    });

    it('| 5 | = 5', () => {
      expect(resultOf('| 5 |')).toEqual(rat(5n));
    });


    it('abs(-5) = 5', () => {
      expect(resultOf('abs(-5)')).toEqual(rat(5n));
    });

    it('| -3/2 | = 3/2', () => {
      expect(valueEquals(valueOf('| -3/2 |'), rat(3n, 2n))).toBe(true);
    });

    it('|2-5| = 3', () => {
      expect(resultOf('|2-5|')).toEqual(rat(3n));
    });

    it('nested: | | -5 | | = 5', () => {
      expect(resultOf('| | -5 | |')).toEqual(rat(5n));
    });
  });

  // Precedence combinations
  describe('precedence combinations', () => {
    it('2^3*4 = (2^3)*4 = 32', () => {
      expect(resultOf('2^3*4')).toEqual(rat(32n));
    });

    it('50%*2 = (50%)*2 = 1', () => {
      expect(valueEquals(valueOf('50%*2'), rat(1n))).toBe(true);
    });

    it('| -3 | * 2 = 6', () => {
      expect(resultOf('| -3 | * 2')).toEqual(rat(6n));
    });

    it('√4 * 2 = 4', () => {
      expect(resultOf('√4 * 2')).toEqual(rat(4n));
    });

    it('100 % 50 * 2 = (100 % 50) * 2 = 100', () => {
      expect(valueEquals(valueOf('100 % 50 * 2'), rat(100n))).toBe(true);
    });
  });

  // L_v1 compatibility
  describe('L_v1 compatibility (regression)', () => {
    it('10/2 + 10/2 = 10', () => {
      expect(valueEquals(valueOf('10/2 + 10/2'), rat(10n))).toBe(true);
    });

    it('1/2 + 1/3 = 5/6', () => {
      expect(valueEquals(valueOf('1/2 + 1/3'), rat(5n, 6n))).toBe(true);
    });

    it('2 + 3 × 4 = 14', () => {
      expect(resultOf('2 + 3 × 4')).toEqual(rat(14n));
    });

    it('(2 + 3) × 4 = 20', () => {
      expect(resultOf('(2 + 3) × 4')).toEqual(rat(20n));
    });

    it('2/3 × 3/4 = 1/2 (value)', () => {
      expect(valueEquals(valueOf('2/3 × 3/4'), rat(1n, 2n))).toBe(true);
    });

    it('1/2 ÷ 3/4 = 2/3 (value)', () => {
      expect(valueEquals(valueOf('1/2 ÷ 3/4'), rat(2n, 3n))).toBe(true);
    });

    it('division by zero → DIVISION_BY_ZERO', () => {
      expectError('1/0', 'DIVISION_BY_ZERO');
    });
  });

  // R-ABS-ADJ: adjacency rule for bare abs
  describe('R-ABS-ADJ: prevEndedWithBareAbs adjacency', () => {
    it('unary + does not break bare abs adjacency: | -3 | + 2', () => {
      expect(resultOf('| -3 | + 2')).toEqual(rat(5n));
    });

    it('unary - does not break bare abs adjacency: | -3 | - 2', () => {
      expect(resultOf('| -3 | - 2')).toEqual(rat(1n));
    });

    it('postfix ^ breaks bare abs adjacency: | -3 | ^ 2', () => {
      // | -3 | = 3, then 3^2 = 9
      expect(resultOf('| -3 | ^ 2')).toEqual(rat(9n));
    });

    it('postfix % breaks bare abs adjacency: | -50 | %', () => {
      // | -50 | = 50, then 50% = 1/2
      expect(valueEquals(valueOf('| -50 | %'), rat(1n, 2n))).toBe(true);
    });

    it('abs(...) treated as bare abs for adjacency: abs(-3) + 2', () => {
      expect(resultOf('abs(-3) + 2')).toEqual(rat(5n));
    });
  });

  // Boundary tests for L_ext operations
  describe('L_ext boundary cases', () => {
    it('root index 2 works (minimum)', () => {
      expect(resultOf('√4')).toEqual(rat(2n));
    });

    it('root index 100 works (maximum)', () => {
      expect(resultOf('\\sqrt[100]{1}')).toEqual(rat(1n));
    });

    it('exponent -4096 works (minimum)', () => {
      expect(valueEquals(valueOf('2^-4096'), rat(1n, 2n ** 4096n))).toBe(true);
    });

    it('exponent 4096 works (maximum)', () => {
      expect(resultOf('1^4096')).toEqual(rat(1n));
    });

    it('exponent -4097 → EXPONENT_TOO_LARGE', () => {
      expectError('2^-4097', 'EXPONENT_TOO_LARGE');
    });

    it('exponent 4097 → EXPONENT_TOO_LARGE', () => {
      expectError('2^4097', 'EXPONENT_TOO_LARGE');
    });

    it('fractional base with integer exponent: (3/2)^2 = 9/4', () => {
      expect(valueEquals(valueOf('(3/2)^2'), rat(9n, 4n))).toBe(true);
    });

    it('root of fraction: √(4/9) = 2/3', () => {
      expect(valueEquals(valueOf('√(4/9)'), rat(2n, 3n))).toBe(true);
    });

    it('nested root: √√16 = 2', () => {
      expect(resultOf('√√16')).toEqual(rat(2n));
    });

    it('power with parenthesized exponent: 2^(3*2) = 2^6 = 64', () => {
      expect(resultOf('2^(3*2)')).toEqual(rat(64n));
    });

    // Conflict test: root index checked before radicand
    it('\\sqrt[101]{1/0} → ROOT_INDEX_OUT_OF_RANGE (not DIVISION_BY_ZERO)', () => {
      expectError('\\sqrt[101]{1/0}', 'ROOT_INDEX_OUT_OF_RANGE');
    });
  });
});
