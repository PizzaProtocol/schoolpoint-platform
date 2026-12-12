import { describe, it, expect } from 'vitest';
import { rationalToLatex, fractionToMixedLatex, canonicalAnswerToLatex } from './rationalLatex';

/**
 * Rational → display LaTeX (derived representation only, never a value source).
 * No reduction here: `{20,2}` → `\frac{20}{2}`, never `10`.
 * (Tests are written per spec; execution is deferred — see task instructions.)
 */
describe('rationalToLatex', () => {
  it('{20,2} → \\frac{20}{2}, not 10 and not plain text', () => {
    expect(rationalToLatex({ n: 20, d: 2 })).toBe('\\frac{20}{2}');
  });

  it('{5,6} → \\frac{5}{6}', () => {
    expect(rationalToLatex({ n: 5, d: 6 })).toBe('\\frac{5}{6}');
  });

  it('unsimplified {6,12} → \\frac{6}{12}, not \\frac{1}{2}', () => {
    const latex = rationalToLatex({ n: 6, d: 12 });
    expect(latex).toBe('\\frac{6}{12}');
    expect(latex).not.toBe('\\frac{1}{2}');
  });

  it('integer {5,1} → 5, never 5/1', () => {
    expect(rationalToLatex({ n: 5, d: 1 })).toBe('5');
  });

  it('negative {-1,2} → -\\frac{1}{2}', () => {
    expect(rationalToLatex({ n: -1, d: 2 })).toBe('-\\frac{1}{2}');
  });

  it('negative {-10,2} → -\\frac{10}{2}', () => {
    expect(rationalToLatex({ n: -10, d: 2 })).toBe('-\\frac{10}{2}');
  });

  it('zero numerator {0,2} → \\frac{0}{2}, never reduced to 0', () => {
    expect(rationalToLatex({ n: 0, d: 2 })).toBe('\\frac{0}{2}');
  });
});

describe('fractionToMixedLatex', () => {
  it('proper fraction {1,5} → \\frac{1}{5}', () => {
    expect(fractionToMixedLatex(1n, 5n)).toBe('\\frac{1}{5}');
  });

  it('improper fraction {7,5} → 1\\frac{2}{5}', () => {
    expect(fractionToMixedLatex(7n, 5n)).toBe('1\\frac{2}{5}');
  });

  it('improper fraction {7,3} → 2\\frac{1}{3}', () => {
    expect(fractionToMixedLatex(7n, 3n)).toBe('2\\frac{1}{3}');
  });

  it('negative improper {-7,5} → -\\(1\\frac{2}{5}\\)', () => {
    expect(fractionToMixedLatex(-7n, 5n)).toBe('-\\left(1\\frac{2}{5}\\right)');
  });

  it('negative improper {-7,3} → -\\(2\\frac{1}{3}\\)', () => {
    expect(fractionToMixedLatex(-7n, 3n)).toBe('-\\left(2\\frac{1}{3}\\right)');
  });

  it('proper negative fraction {-2,3} → -\\frac{2}{3}', () => {
    expect(fractionToMixedLatex(-2n, 3n)).toBe('-\\frac{2}{3}');
  });

  it('integer {10,1} → 10', () => {
    expect(fractionToMixedLatex(10n, 1n)).toBe('10');
  });

  it('negative integer {-4,1} → -4', () => {
    expect(fractionToMixedLatex(-4n, 1n)).toBe('-4');
  });

  it('reducible improper {10,5} → 2 (exact integer)', () => {
    expect(fractionToMixedLatex(10n, 5n)).toBe('2');
  });

  it('reducible improper {14,10} → 1\\frac{2}{5} (reduced from 14/10 to 7/5, then mixed)', () => {
    // The function reduces first (14/10 → 7/5), then converts to mixed number
    expect(fractionToMixedLatex(14n, 10n)).toBe('1\\frac{2}{5}');
  });
});

describe('canonicalAnswerToLatex', () => {
  it('improper fraction "7/5" → 1\\frac{2}{5}', () => {
    expect(canonicalAnswerToLatex('7/5')).toBe('1\\frac{2}{5}');
  });

  it('negative improper "-7/5" → -\\(1\\frac{2}{5}\\)', () => {
    expect(canonicalAnswerToLatex('-7/5')).toBe('-\\left(1\\frac{2}{5}\\right)');
  });

  it('improper fraction "7/3" → 2\\frac{1}{3}', () => {
    expect(canonicalAnswerToLatex('7/3')).toBe('2\\frac{1}{3}');
  });

  it('proper fraction "1/5" → \\frac{1}{5}', () => {
    expect(canonicalAnswerToLatex('1/5')).toBe('\\frac{1}{5}');
  });

  it('proper negative "-2/3" → -\\frac{2}{3}', () => {
    expect(canonicalAnswerToLatex('-2/3')).toBe('-\\frac{2}{3}');
  });

  it('integer "10" → 10', () => {
    expect(canonicalAnswerToLatex('10')).toBe('10');
  });

  it('negative integer "-4" → -4', () => {
    expect(canonicalAnswerToLatex('-4')).toBe('-4');
  });

  it('zero "0" → 0', () => {
    expect(canonicalAnswerToLatex('0')).toBe('0');
  });

  it('empty string → null', () => {
    expect(canonicalAnswerToLatex('')).toBeNull();
  });

  it('division by zero "7/0" → null', () => {
    expect(canonicalAnswerToLatex('7/0')).toBeNull();
  });

  it('non-mathematical text "Москва" → null', () => {
    expect(canonicalAnswerToLatex('Москва')).toBeNull();
  });

  it('decimal "1.5" → 1.5', () => {
    expect(canonicalAnswerToLatex('1.5')).toBe('1.5');
  });

  it('already LaTeX "\\frac{7}{5}" → passed through', () => {
    expect(canonicalAnswerToLatex('\\frac{7}{5}')).toBe('\\frac{7}{5}');
  });

  it('mixed number "1 2/5" → 1\\frac{2}{5}', () => {
    expect(canonicalAnswerToLatex('1 2/5')).toBe('1\\frac{2}{5}');
  });

  it('negative mixed "-1 2/5" → -1\\frac{2}{5}', () => {
    expect(canonicalAnswerToLatex('-1 2/5')).toBe('-1\\frac{2}{5}');
  });

  it('reducible improper "10/5" → 2 (exact integer)', () => {
    expect(canonicalAnswerToLatex('10/5')).toBe('2');
  });

  it('reducible improper "14/10" → 1\\frac{2}{5} (reduced from 14/10 to 7/5, then mixed)', () => {
    // The function reduces first (14/10 → 7/5), then converts to mixed number
    expect(canonicalAnswerToLatex('14/10')).toBe('1\\frac{2}{5}');
  });
});
