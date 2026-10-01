import { describe, it, expect } from 'vitest';
import {
  add,
  compare,
  divide,
  equals,
  isInteger,
  makeRational,
  multiply,
  reduce,
  subtract,
  toMixedNumber,
  valueEquals,
} from './rational';

const rat = (n: bigint, d: bigint) => makeRational(n, d);

describe('rational (exact bigint arithmetic)', () => {
  it('add keeps exact form: 1/2 + 1/3 → 5/6', () => {
    expect(add(rat(1n, 2n), rat(1n, 3n))).toEqual({ n: 5n, d: 6n });
  });

  it('add with same denominators adds directly: 10/2 + 10/2 → 20/2 (never reduced)', () => {
    expect(add(rat(10n, 2n), rat(10n, 2n))).toEqual({ n: 20n, d: 2n });
  });

  it('subtract: 1/2 - 1/3 → 1/6; 1/2 - 1/2 → 0/2', () => {
    expect(subtract(rat(1n, 2n), rat(1n, 3n))).toEqual({ n: 1n, d: 6n });
    expect(subtract(rat(1n, 2n), rat(1n, 2n))).toEqual({ n: 0n, d: 2n });
  });

  it('multiply is not reduced: 2/3 × 3/4 → 6/12', () => {
    expect(multiply(rat(2n, 3n), rat(3n, 4n))).toEqual({ n: 6n, d: 12n });
  });

  it('divide is not reduced: 1/2 ÷ 3/4 → 4/6', () => {
    expect(divide(rat(1n, 2n), rat(3n, 4n))).toEqual({ n: 4n, d: 6n });
  });

  it('divide by zero returns null (never NaN/Infinity)', () => {
    expect(divide(rat(1n, 2n), rat(0n, 1n))).toBeNull();
    expect(divide(rat(1n, 2n), rat(0n, 5n))).toBeNull();
  });

  it('reduce: 6/12 → 1/2; 20/2 → 10/1; 0/5 → 0/1', () => {
    expect(reduce(rat(6n, 12n))).toEqual({ n: 1n, d: 2n });
    expect(reduce(rat(20n, 2n))).toEqual({ n: 10n, d: 1n });
    expect(reduce(rat(0n, 5n))).toEqual({ n: 0n, d: 1n });
  });

  it('compare and equals: structural vs value equality', () => {
    expect(compare(rat(1n, 2n), rat(1n, 3n))).toBe(1);
    expect(compare(rat(1n, 3n), rat(1n, 2n))).toBe(-1);
    expect(compare(rat(2n, 4n), rat(1n, 2n))).toBe(0);
    expect(equals(rat(20n, 2n), rat(10n, 1n))).toBe(false);
    expect(valueEquals(rat(20n, 2n), rat(10n, 1n))).toBe(true);
  });

  it('isInteger: 10/2 and 5/1 are integers, 5/6 is not', () => {
    expect(isInteger(rat(10n, 2n))).toBe(true);
    expect(isInteger(rat(5n, 1n))).toBe(true);
    expect(isInteger(rat(5n, 6n))).toBe(false);
  });

  it('toMixedNumber: 21/2 → 10 1/2; proper fractions and integers → null', () => {
    expect(toMixedNumber(rat(21n, 2n))).toEqual({ whole: 10n, remainder: { n: 1n, d: 2n } });
    expect(toMixedNumber(rat(5n, 6n))).toBeNull();
    expect(toMixedNumber(rat(20n, 2n))).toBeNull();
    expect(toMixedNumber(rat(-21n, 2n))).toEqual({ whole: -10n, remainder: { n: 1n, d: 2n } });
  });

  it('negative values: sign lives on the numerator, denominator stays positive', () => {
    expect(rat(-1n, 2n)).toEqual({ n: -1n, d: 2n });
    expect(rat(1n, -2n)).toEqual({ n: -1n, d: 2n });
    expect(rat(-1n, -2n)).toEqual({ n: 1n, d: 2n });
    expect(add(rat(-1n, 2n), rat(1n, 3n))).toEqual({ n: -1n, d: 6n });
  });

  it('zero: 0/5 is valid, zero denominator throws', () => {
    expect(rat(0n, 5n)).toEqual({ n: 0n, d: 5n });
    expect(() => rat(1n, 0n)).toThrow(RangeError);
  });

  it('large integers stay exact (beyond Number.MAX_SAFE_INTEGER)', () => {
    const big = 123456789012345678901234567890n;
    expect(add({ n: big, d: 1n }, { n: 1n, d: 1n })).toEqual({ n: big + 1n, d: 1n });
    expect(multiply({ n: big, d: 1n }, { n: 2n, d: 1n })).toEqual({ n: big * 2n, d: 1n });
  });
});
