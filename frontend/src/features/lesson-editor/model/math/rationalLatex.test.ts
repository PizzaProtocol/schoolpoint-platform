import { describe, it, expect } from 'vitest';
import { rationalToLatex } from './rationalLatex';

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
