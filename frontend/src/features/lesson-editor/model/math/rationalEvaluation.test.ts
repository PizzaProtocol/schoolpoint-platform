import { describe, it, expect } from 'vitest';
import { analyzeLatex, type MathAnalysis } from './mathEngine';

/**
 * Unsimplified rational results (no reduction iteration).
 *
 * The evaluator must preserve the numerator/denominator of the natural
 * arithmetic form — `10/2 + 10/2` is `20/2`, never `10`.
 * (Tests are written per spec; execution is deferred — see task instructions.)
 */

function analyzeOk(latex: string): MathAnalysis {
  const analysis = analyzeLatex(latex);
  expect(analysis.status).toBe('ok');
  return analysis;
}

describe('unsimplified rational evaluation', () => {
  it('critical regression: 10/2 + 10/2 = gives 20/2, never 10', () => {
    const analysis = analyzeOk('10/2 + 10/2 =');
    expect(analysis.rational).toEqual({ n: 20, d: 2 });
    expect(analysis.value).toBe(10);
    expect(analysis.display).toBe('20/2');
    expect(analysis.display).not.toBe('10');
  });

  it('different denominators: 1/2 + 1/3 = gives 5/6', () => {
    const analysis = analyzeOk('1/2 + 1/3 =');
    expect(analysis.rational).toEqual({ n: 5, d: 6 });
    expect(analysis.display).toBe('5/6');
  });

  it('same denominators: 1/3 + 1/3 = gives 2/3', () => {
    const analysis = analyzeOk('1/3 + 1/3 =');
    expect(analysis.rational).toEqual({ n: 2, d: 3 });
    expect(analysis.display).toBe('2/3');
  });

  it('multiplication is not reduced: 2/3 × 3/4 = gives 6/12, not 1/2', () => {
    const analysis = analyzeOk('2/3 \\times 3/4 =');
    expect(analysis.rational).toEqual({ n: 6, d: 12 });
    expect(analysis.display).toBe('6/12');
    expect(analysis.display).not.toBe('1/2');
  });

  it('division is not reduced: 1/2 ÷ 3/4 = gives 4/6, not 2/3', () => {
    const analysis = analyzeOk('1/2 \\div 3/4 =');
    expect(analysis.rational).toEqual({ n: 4, d: 6 });
    expect(analysis.display).toBe('4/6');
    expect(analysis.display).not.toBe('2/3');
  });

  it('plain integers still display as integers: 2 + 3 = gives 5', () => {
    const analysis = analyzeOk('2 + 3 =');
    expect(analysis.rational).toEqual({ n: 5, d: 1 });
    expect(analysis.display).toBe('5');
  });

  it('single fraction keeps its form: 10/2 = gives 10/2', () => {
    expect(analyzeOk('10/2 =').display).toBe('10/2');
  });

  it('zero numerator: 0/2 + 1/2 = gives 1/2', () => {
    expect(analyzeOk('0/2 + 1/2 =').display).toBe('1/2');
  });

  it('negatives: -1/2 + 1/3 = gives -1/6; 1/2 - 1 = gives -1/2', () => {
    expect(analyzeOk('-1/2 + 1/3 =').display).toBe('-1/6');
    expect(analyzeOk('1/2 - 1 =').display).toBe('-1/2');
  });

  it('negative denominator normalizes the sign: 10/-2 = gives -10/2', () => {
    const analysis = analyzeOk('10/-2 =');
    expect(analysis.rational).toEqual({ n: -10, d: 2 });
    expect(analysis.display).toBe('-10/2');
  });

  it('chained operations stay exact: 1/2 + 1/3 + 1/6 = gives 6/6', () => {
    expect(analyzeOk('1/2 + 1/3 + 1/6 =').display).toBe('6/6');
  });

  it('parens: (1/2 + 1/2) × 2 = gives 4/2', () => {
    expect(analyzeOk('(1/2 + 1/2) \\times 2 =').display).toBe('4/2');
  });

  it('decimals are exact rationals, never floats: 0.1 + 0.2 = gives 3/10', () => {
    const analysis = analyzeOk('0.1 + 0.2 =');
    expect(analysis.rational).toEqual({ n: 3, d: 10 });
    expect(analysis.display).toBe('3/10');
  });

  it('expression change re-derives the form: 10/2 + 20/2 = gives 30/2, not 15', () => {
    const analysis = analyzeOk('10/2 + 20/2 =');
    expect(analysis.rational).toEqual({ n: 30, d: 2 });
    expect(analysis.display).toBe('30/2');
    expect(analysis.display).not.toBe('15');
  });
});

describe('rational gate and failure interplay', () => {
  it('no = means awaiting-equals even for fraction expressions', () => {
    expect(analyzeLatex('10/2 + 10/2').status).toBe('awaiting-equals');
  });

  it('division by zero after = stays invalid: 10 / 0 =', () => {
    const analysis = analyzeLatex('10 / 0 =');
    expect(analysis.status).toBe('invalid');
    expect(analysis.message).toContain('Деление на ноль');
  });

  it('fraction divisor zero after = stays invalid: 1/2 ÷ 0 =', () => {
    expect(analyzeLatex('1/2 \\div 0 =').status).toBe('invalid');
  });

  it('malformed left part after = stays invalid: 10/5 + =', () => {
    expect(analyzeLatex('10/5 + =').status).toBe('invalid');
  });

  it('variable equation after = stays a hint, never a result', () => {
    const analysis = analyzeLatex('2x + 5 = 17');
    expect(analysis.status).toBe('non-evaluable');
  });
});
