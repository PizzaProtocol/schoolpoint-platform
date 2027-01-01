import { describe, expect, it } from 'vitest';
import {
  QUESTION_REFERENCE_MAX_SCALE,
  QUESTION_REFERENCE_MIN_SCALE,
  clampQuestionReferenceScale,
  computeQuestionReferenceScale,
  scaleQuestionReferenceSize,
} from './questionReferenceScale';

describe('questionReferenceScale', () => {
  it('clamps scale to min/max and handles non-finite input', () => {
    expect(clampQuestionReferenceScale(0)).toBe(QUESTION_REFERENCE_MIN_SCALE);
    expect(clampQuestionReferenceScale(Number.NaN)).toBe(1);
    expect(clampQuestionReferenceScale(0.01)).toBe(QUESTION_REFERENCE_MIN_SCALE);
    expect(clampQuestionReferenceScale(99)).toBe(QUESTION_REFERENCE_MAX_SCALE);
    expect(clampQuestionReferenceScale(1.23456)).toBe(1.235);
  });

  it('scales proportionally from the bottom-right corner (dominant axis)', () => {
    const base = { startScale: 1, startWidth: 860, startHeight: 400, baseWidth: 860, baseHeight: 400 };
    expect(computeQuestionReferenceScale({ ...base, dx: 430, dy: 100 })).toBe(1.5);
    expect(computeQuestionReferenceScale({ ...base, dx: 10, dy: 200 })).toBe(1.5);
    // Down-left decreases the scale uniformly; clamp prevents inversion.
    expect(computeQuestionReferenceScale({ ...base, dx: -430, dy: -100 })).toBe(0.5);
    expect(computeQuestionReferenceScale({ ...base, dx: -5000, dy: -5000 })).toBe(QUESTION_REFERENCE_MIN_SCALE);
  });

  it('computes scaled wrapper dimensions from the unscaled card size', () => {
    expect(scaleQuestionReferenceSize(860, 400, 1.5)).toEqual({ width: 1290, height: 600 });
    expect(scaleQuestionReferenceSize(700, 350, 0.5)).toEqual({ width: 350, height: 175 });
  });
});
