import { describe, expect, it } from 'vitest';
import { progressPercent } from './progress';

describe('progressPercent', () => {
  it('calculates rounded percentage', () => {
    expect(progressPercent(12, 25)).toBe(48);
    expect(progressPercent(2, 5)).toBe(40);
  });

  it('returns 0 when planned is 0 or negative', () => {
    expect(progressPercent(5, 0)).toBe(0);
    expect(progressPercent(0, 0)).toBe(0);
    expect(progressPercent(5, -1)).toBe(0);
  });

  it('clamps to 0..100 and handles non-finite values', () => {
    expect(progressPercent(10, 5)).toBe(100);
    expect(progressPercent(-3, 5)).toBe(0);
    expect(progressPercent(Number.NaN, 5)).toBe(0);
    expect(progressPercent(5, Number.NaN)).toBe(0);
    expect(progressPercent(5, Number.POSITIVE_INFINITY)).toBe(0);
  });
});
