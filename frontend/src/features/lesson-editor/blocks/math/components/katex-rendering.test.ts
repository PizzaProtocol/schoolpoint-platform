import { describe, it, expect } from 'vitest';
import { renderLatex } from '../renderLatex';
import { parseExpression } from '../../../model/math-engine/parser';
import { buildCalculationSteps } from '../../../model/math-engine/steps';

/**
 * Task 6.2: Verify all latex from Stage 4 scenarios render without KaTeX errors.
 * Tests that fractions render as \frac{n}{d}, mixed numbers as 1\frac{1}{4}, integers as numbers.
 */
describe('6.2 KaTeX rendering for Stage 4 scenarios', () => {
  const testCases = [
    '1/10 + 1/10',
    '2/7 + 3/7',
    '3/12 + 1/12',
    '1/3 + 1/6',
    '5/8 - 2/8',
    '7/12 - 1/12',
    '2/3 × 3/4',
    '2/5 × 5/2',
    '2/3 ÷ 4/5',
    '1/2 ÷ 1/4',
    '-2/5 + 1/5',
    '-6/18',
    '5/4 + 3/4',
    '5/4',
  ];

  for (const input of testCases) {
    it(`renders all steps for "${input}" without KaTeX errors`, () => {
      const parsed = parseExpression(input);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      
      const steps = buildCalculationSteps(parsed.ast);
      expect(steps.length).toBeGreaterThan(0);
      
      for (const step of steps) {
        const html = renderLatex(step.latex, false);
        expect(html).not.toBeNull();
        expect(html).not.toContain('katex-error');
        expect(html).not.toContain('ParseError');
      }
    });
  }

  it('renders fractions as \\frac{n}{d}', () => {
    const html = renderLatex('\\frac{1}{3}', false);
    expect(html).not.toBeNull();
    expect(html).toContain('frac');
  });

  it('renders mixed numbers as integer + fraction', () => {
    const html = renderLatex('1\\frac{1}{4}', false);
    expect(html).not.toBeNull();
    expect(html).not.toContain('katex-error');
  });

  it('renders integers as plain numbers', () => {
    const html = renderLatex('10', false);
    expect(html).not.toBeNull();
    expect(html).toContain('10');
  });

  it('renders negative fractions with sign outside', () => {
    const html = renderLatex('-\\frac{1}{3}', false);
    expect(html).not.toBeNull();
    expect(html).not.toContain('katex-error');
  });
});
