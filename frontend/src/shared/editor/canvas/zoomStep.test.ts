import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  parsePercentInput,
  stepZoom,
  zoomToPercent,
} from './zoomStep';

const MIN = 0.2;
const MAX = 3.0;

describe('stepZoom — fixed 5pp button step', () => {
  it('steps 86% → 91% → 96% on zoom-in', () => {
    expect(stepZoom(0.86, 1, MIN, MAX)).toBeCloseTo(0.91, 10);
    expect(stepZoom(0.91, 1, MIN, MAX)).toBeCloseTo(0.96, 10);
  });

  it('steps back 96% → 91% on zoom-out', () => {
    expect(stepZoom(0.96, -1, MIN, MAX)).toBeCloseTo(0.91, 10);
  });

  it('clamps at the maximum zoom', () => {
    expect(stepZoom(MAX, 1, MIN, MAX)).toBe(MAX);
    expect(stepZoom(2.99, 1, MIN, MAX)).toBe(MAX);
  });

  it('clamps at the minimum zoom', () => {
    expect(stepZoom(MIN, -1, MIN, MAX)).toBe(MIN);
    expect(stepZoom(0.21, -1, MIN, MAX)).toBe(MIN);
  });

  it('preserves fractional zoom instead of snapping to a grid', () => {
    expect(stepZoom(0.864, 1, MIN, MAX)).toBeCloseTo(0.914, 10);
  });

  it('respects custom limits (task editor RF defaults)', () => {
    expect(stepZoom(2.0, 1, 0.5, 2.0)).toBe(2.0);
    expect(stepZoom(0.5, -1, 0.5, 2.0)).toBe(0.5);
    expect(stepZoom(1.0, 1, 0.5, 2.0)).toBeCloseTo(1.05, 10);
  });

  it('falls back to the minimum for non-finite input', () => {
    expect(stepZoom(Number.NaN, 1, MIN, MAX)).toBe(MIN);
  });
});

describe('clampZoom', () => {
  it('passes through in-range values', () => {
    expect(clampZoom(1.25, MIN, MAX)).toBe(1.25);
  });

  it('clamps out-of-range values to the bounds', () => {
    expect(clampZoom(5, MIN, MAX)).toBe(MAX);
    expect(clampZoom(-1, MIN, MAX)).toBe(MIN);
  });
});

describe('zoomToPercent', () => {
  it.each([
    [1, 100],
    [0.86, 86],
    [0.864, 86],
    [1.25, 125],
    [0.2, 20],
    [3.0, 300],
  ])('renders %s zoom as %s%%', (zoom, expected) => {
    expect(zoomToPercent(zoom)).toBe(expected);
  });
});

describe('parsePercentInput — manual percent entry', () => {
  it.each([
    ['125', 1.25],
    ['86', 0.86],
    ['100', 1],
    ['86%', 0.86],
    ['  100  ', 1],
    ['1 25', 1.25],
    ['12,5', 0.125],
    ['0.5', 0.005],
  ])('parses %s as %s zoom factor', (raw, expected) => {
    expect(parsePercentInput(raw)).toBeCloseTo(expected, 10);
  });

  it.each(['', '   ', 'abc', '%', 'NaN'])('rejects %s as null (caller reverts, no crash)', (raw) => {
    expect(parsePercentInput(raw)).toBeNull();
  });

  it('returns out-of-range numbers for the caller to clamp (no silent drop)', () => {
    expect(parsePercentInput('500')).toBeCloseTo(5, 10);
    expect(parsePercentInput('-5')).toBeCloseTo(-0.05, 10);
  });
});
