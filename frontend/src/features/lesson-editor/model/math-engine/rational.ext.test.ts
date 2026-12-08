import { describe, it, expect } from 'vitest';
import {
  pow,
  exactIntRoot,
  nthRoot,
  percentOf,
  gcd,
  RationalPowError,
} from './rational';
import type { Rational } from './types';

const rat = (n: bigint, d = 1n): Rational => ({ n, d });

describe('rational.ts — L_ext primitives (F-02, F-01)', () => {
  // F-02: pow(0, 0) semantics
  describe('pow: 0^0 and 0^(-k) errors (§5.6)', () => {
    it('throws RangeError for 0^0', () => {
      expect(() => pow(rat(0n), 0)).toThrow(RangeError);
      expect(() => pow(rat(0n), 0)).toThrow('0^0 is undefined');
    });

    it('throws RangeError for 0^(-k)', () => {
      expect(() => pow(rat(0n), -1)).toThrow(RangeError);
      expect(() => pow(rat(0n), -1)).toThrow('0^negative exponent is undefined');
      expect(() => pow(rat(0n), -4096)).toThrow(RangeError);
    });

    it('returns 0 for 0^k (k > 0)', () => {
      expect(pow(rat(0n), 1)).toEqual(rat(0n));
      expect(pow(rat(0n), 5)).toEqual(rat(0n));
      expect(pow(rat(0n), 4096)).toEqual(rat(0n));
    });

    it('returns 1 for x^0 (x ≠ 0)', () => {
      expect(pow(rat(5n), 0)).toEqual(rat(1n));
      expect(pow(rat(-3n), 0)).toEqual(rat(1n));
      expect(pow(rat(1n, 2n), 0)).toEqual(rat(1n));
    });

    it('handles negative exponents for non-zero base', () => {
      expect(pow(rat(2n), -1)).toEqual(rat(1n, 2n));
      expect(pow(rat(2n), -2)).toEqual(rat(1n, 4n));
      expect(pow(rat(2n, 3n), -2)).toEqual(rat(9n, 4n));
      // (-2)^-3 = 1/(-2)^3 = 1/(-8) = -1/8 (sign in numerator, positive denominator)
      expect(pow(rat(-2n), -3)).toEqual(rat(-1n, 8n));
    });

    // Direct tests for pow({ n: 0n, d: 1n }, k) per review remarks
    it('pow({ n: 0n, d: 1n }, 0) throws RationalPowError with code ZERO_POWER_ZERO', () => {
      const zero = rat(0n);
      expect(() => pow(zero, 0)).toThrow(RationalPowError);
      expect(() => pow(zero, 0)).toThrow('0^0 is undefined');
      try {
        pow(zero, 0);
      } catch (e) {
        expect(e).toBeInstanceOf(RationalPowError);
        expect((e as RationalPowError).code).toBe('ZERO_POWER_ZERO');
      }
    });

    it('pow({ n: 0n, d: 1n }, -1) throws RationalPowError with code ZERO_NEGATIVE_POWER', () => {
      const zero = rat(0n);
      expect(() => pow(zero, -1)).toThrow(RationalPowError);
      expect(() => pow(zero, -1)).toThrow('0^negative exponent is undefined');
      try {
        pow(zero, -1);
      } catch (e) {
        expect(e).toBeInstanceOf(RationalPowError);
        expect((e as RationalPowError).code).toBe('ZERO_NEGATIVE_POWER');
      }
    });

    it('pow({ n: 0n, d: 1n }, 1) returns { n: 0n, d: 1n }', () => {
      expect(pow(rat(0n), 1)).toEqual(rat(0n));
    });
  });

  // F-01: pow with |k| ≤ 4096
  describe('pow: exponent boundary |k| ≤ 4096 (§1.2)', () => {
    it('accepts k = ±4096', () => {
      expect(pow(rat(2n), 4096)).toEqual(rat(2n ** 4096n));
      expect(pow(rat(2n), -4096)).toEqual(rat(1n, 2n ** 4096n));
      expect(pow(rat(1n), 4096)).toEqual(rat(1n));
      expect(pow(rat(1n), -4096)).toEqual(rat(1n));
    });

    it('rejects |k| > 4096 without narrowing', () => {
      expect(() => pow(rat(2n), 4097)).toThrow(RationalPowError);
      expect(() => pow(rat(2n), -4097)).toThrow(RationalPowError);
      expect(() => pow(rat(0n), -1)).toThrow(RationalPowError);
      try {
        pow(rat(2n), 4097);
      } catch (e) {
        expect(e).toBeInstanceOf(RationalPowError);
        expect((e as RationalPowError).code).toBe('EXPONENT_TOO_LARGE');
      }
    });
  });

  // F-01: exactIntRoot
  describe('exactIntRoot: exact integer roots with early stop', () => {
    it('finds exact roots', () => {
      expect(exactIntRoot(9n, 2)).toBe(3n);
      expect(exactIntRoot(27n, 3)).toBe(3n);
      expect(exactIntRoot(16n, 4)).toBe(2n);
      expect(exactIntRoot(1n, 100)).toBe(1n);
    });

    it('returns null for non-exact roots', () => {
      expect(exactIntRoot(10n, 2)).toBeNull();
      expect(exactIntRoot(28n, 3)).toBeNull();
    });

    it('handles 0 and 1', () => {
      expect(exactIntRoot(0n, 2)).toBe(0n);
      expect(exactIntRoot(0n, 5)).toBe(0n);
      expect(exactIntRoot(1n, 2)).toBe(1n);
    });

    it('early stop without resource error for large numbers', () => {
      // (2^2047 + 1)^2 > 2^4094, early stop should trigger
      const large = (1n << 2047n) + 1n;
      expect(exactIntRoot(large * large, 2)).toBe(large);
      // Non-exact large number
      expect(exactIntRoot(large * large + 1n, 2)).toBeNull();
    });

    it('throws for n < 2', () => {
      expect(() => exactIntRoot(4n, 1)).toThrow(RangeError);
      expect(() => exactIntRoot(4n, 0)).toThrow(RangeError);
    });

    it('4096-bit exact root: sqrt((2^2048-1)^2) = 2^2048-1', () => {
      const root = (1n << 2048n) - 1n;
      expect(exactIntRoot(root * root, 2)).toBe(root);
    });
  });

  // F-01: nthRoot
  describe('nthRoot: rational roots with sign rules (§2.2)', () => {
    it('finds exact roots for q=1', () => {
      expect(nthRoot(rat(16n), 2)).toEqual(rat(4n));
      expect(nthRoot(rat(27n), 3)).toEqual(rat(3n));
      expect(nthRoot(rat(1n), 100)).toEqual(rat(1n));
    });

    it('finds exact roots for q>1', () => {
      expect(nthRoot(rat(4n, 9n), 2)).toEqual(rat(2n, 3n));
      expect(nthRoot(rat(8n, 27n), 3)).toEqual(rat(2n, 3n));
    });

    it('handles odd root of negative', () => {
      expect(nthRoot(rat(-8n), 3)).toEqual(rat(-2n));
      expect(nthRoot(rat(-8n, 27n), 3)).toEqual(rat(-2n, 3n));
      expect(nthRoot(rat(-1n), 3)).toEqual(rat(-1n));
    });

    it('returns null for even root of negative', () => {
      expect(nthRoot(rat(-4n), 2)).toBeNull();
      expect(nthRoot(rat(-4n, 9n), 2)).toBeNull();
    });

    it('returns null for non-exact roots', () => {
      expect(nthRoot(rat(10n), 2)).toBeNull();
      expect(nthRoot(rat(2n, 3n), 2)).toBeNull();
    });

    it('throws for index out of range [2, 100]', () => {
      expect(() => nthRoot(rat(4n), 1)).toThrow(RangeError);
      expect(() => nthRoot(rat(4n), 101)).toThrow(RangeError);
      expect(() => nthRoot(rat(4n), 0)).toThrow(RangeError);
    });
  });

  // F-01: percentOf
  describe('percentOf: p % q = p*q/100 with gcd pre-reduction (§5.2)', () => {
    it('computes postfix percent: value% = value/100', () => {
      // With gcd pre-reduction: gcd(50, 100) = 50, 50/50=1, 100/50=2
      // Result: 1*1 / (1*1*2) = 1/2
      expect(percentOf(rat(50n), rat(1n))).toEqual(rat(1n, 2n));
      expect(percentOf(rat(1n, 2n), rat(1n))).toEqual(rat(1n, 200n));
    });

    it('computes binary modulo: p % q = p*q/100 (unsimplified)', () => {
      // 50 % 20: gcd(50, 100) = 50, n_p' = 1, s = 2
      // Result: (1 * 20) / (1 * 1 * 2) = 20/2 (unsimplified)
      expect(percentOf(rat(50n), rat(20n))).toEqual(rat(20n, 2n));
      // (1/2) % (1/4): gcd(1, 100) = 1, n_p' = 1, s = 100
      // Result: (1 * 1) / (2 * 4 * 100) = 1/800
      expect(percentOf(rat(1n, 2n), rat(1n, 4n))).toEqual(rat(1n, 800n));
    });

    it('uses gcd pre-reduction: g = gcd(|n_p|, 100) (unsimplified result)', () => {
      // 50 % 20: gcd(50, 100) = 50, n_p' = 1, s = 2
      // Result: (1 * 20) / (1 * 1 * 2) = 20/2 (unsimplified)
      expect(percentOf(rat(50n), rat(20n))).toEqual(rat(20n, 2n));
      
      // 25 % 40: gcd(25, 100) = 25, n_p' = 1, s = 4
      // Result: (1 * 40) / (1 * 1 * 4) = 40/4 (unsimplified)
      expect(percentOf(rat(25n), rat(40n))).toEqual(rat(40n, 4n));
      
      // 75 % 60: gcd(75, 100) = 25, n_p' = 3, s = 4
      // Result: (3 * 60) / (1 * 1 * 4) = 180/4 (unsimplified)
      expect(percentOf(rat(75n), rat(60n))).toEqual(rat(180n, 4n));
    });

    it('handles negative p (unsimplified result)', () => {
      // -50 % 20: gcd(50, 100) = 50, n_p' = -1, s = 2
      // Result: (-1 * 20) / (1 * 1 * 2) = -20/2 (unsimplified)
      expect(percentOf(rat(-50n), rat(20n))).toEqual(rat(-20n, 2n));
    });
  });

  // F-01: gcd
  describe('gcd: always ≥ 0', () => {
    it('returns positive gcd', () => {
      expect(gcd(48n, 18n)).toBe(6n);
      expect(gcd(-48n, 18n)).toBe(6n);
      expect(gcd(48n, -18n)).toBe(6n);
      expect(gcd(0n, 5n)).toBe(5n);
      expect(gcd(0n, 0n)).toBe(0n);
    });
  });
});
