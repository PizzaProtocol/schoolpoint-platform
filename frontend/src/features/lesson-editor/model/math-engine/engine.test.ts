import { describe, it, expect } from 'vitest';
import { evaluateExpression } from './engine';

function resultOf(input: string): { n: bigint; d: bigint } {
  const res = evaluateExpression(input);
  expect(res.ok).toBe(true);
  if (!res.ok) throw new Error(`failed: ${res.error?.code}`);
  return res.result!;
}

describe('engine — exact evaluation', () => {
  it('basic arithmetic: 2+3→5, 10-4→6, 3×4→12, 20÷5→{20,5}→step 4', () => {
    expect(resultOf('2 + 3')).toEqual({ n: 5n, d: 1n });
    expect(resultOf('10 - 4')).toEqual({ n: 6n, d: 1n });
    expect(resultOf('3 × 4')).toEqual({ n: 12n, d: 1n });
    // Unsimplified core result; the final CONVERT_TO_INTEGER step yields 4.
    expect(resultOf('20 ÷ 5')).toEqual({ n: 20n, d: 5n });
    const withSteps = evaluateExpression('20 ÷ 5');
    if (!withSteps.ok) throw new Error('unreachable');
    expect(withSteps.steps!.at(-1)!.rule).toBe('CONVERT_TO_INTEGER');
    expect(withSteps.steps!.at(-1)!.latex).toBe('4');
  });

  it('precedence: 2 + 3 × 4 → 14; (2 + 3) × 4 → 20', () => {
    expect(resultOf('2 + 3 × 4')).toEqual({ n: 14n, d: 1n });
    expect(resultOf('(2 + 3) × 4')).toEqual({ n: 20n, d: 1n });
    expect(resultOf('((2 + 3) × 4)')).toEqual({ n: 20n, d: 1n });
  });

  it('fractions: 1/2+1/3→5/6, 1/2-1/3→1/6, 2/3×3/4→6/12, 1/2÷3/4→4/6', () => {
    expect(resultOf('1/2 + 1/3')).toEqual({ n: 5n, d: 6n });
    expect(resultOf('1/2 - 1/3')).toEqual({ n: 1n, d: 6n });
    expect(resultOf('2/3 × 3/4')).toEqual({ n: 6n, d: 12n });
    expect(resultOf('1/2 ÷ 3/4')).toEqual({ n: 4n, d: 6n });
  });

  it('10/2 + 10/2 → 20/2 exactly (unsimplified)', () => {
    expect(resultOf('10/2 + 10/2')).toEqual({ n: 20n, d: 2n });
    expect(resultOf('10/2 + 11/2')).toEqual({ n: 21n, d: 2n });
  });

  it('integer × fraction: the RESULT is unchanged by the school step rewrite', () => {
    // The steps now teach 3 → 3/1 first; the exact computed value is identical
    // to what the previous divide-based path produced.
    expect(resultOf('3 × 2/9')).toEqual({ n: 6n, d: 9n });
    expect(resultOf('2/9 × 3')).toEqual({ n: 6n, d: 9n });
    expect(resultOf('10 × 1/2')).toEqual({ n: 10n, d: 2n });
    expect(resultOf('4 × 3/8')).toEqual({ n: 12n, d: 8n });
    expect(resultOf('5 × 2/3')).toEqual({ n: 10n, d: 3n });
    expect(resultOf('3/2 × 6')).toEqual({ n: 18n, d: 2n });
  });

  it('integer × fraction: the final step is the reduced fraction / integer', () => {
    for (const [input, rule, latex] of [
      ['3 × 2/9', 'REDUCE_FRACTION', '\\frac{2}{3}'],
      ['2/9 × 3', 'REDUCE_FRACTION', '\\frac{2}{3}'],
      ['10 × 1/2', 'CONVERT_TO_INTEGER', '5'],
      ['3/2 × 6', 'CONVERT_TO_INTEGER', '9'],
    ] as const) {
      const res = evaluateExpression(input);
      if (!res.ok) throw new Error(`failed: ${input}`);
      expect(res.steps!.at(-1)!.rule).toBe(rule);
      expect(res.steps!.at(-1)!.latex).toBe(latex);
    }
  });

  it('division keeps its own algorithm (1/2 ÷ 3/4 is NOT taught as a product)', () => {
    const res = evaluateExpression('1/2 ÷ 3/4');
    if (!res.ok) throw new Error('unreachable');
    expect(res.steps!.map((s) => s.rule)).toEqual(['DIVIDE_FRACTIONS', 'DIVIDE', 'REDUCE_FRACTION']);
  });

  it('edge cases: 0/5, negatives, chains', () => {
    expect(resultOf('0/5')).toEqual({ n: 0n, d: 5n });
    expect(resultOf('-1/2')).toEqual({ n: -1n, d: 2n });
    expect(resultOf('1/-2')).toEqual({ n: -1n, d: 2n });
    expect(resultOf('-1/-2')).toEqual({ n: 1n, d: 2n });
    expect(resultOf('1/2 + 1/2')).toEqual({ n: 2n, d: 2n });
    expect(resultOf('1/2 - 1/2')).toEqual({ n: 0n, d: 2n });
    expect(resultOf('1/3 + 1/3 + 1/3')).toEqual({ n: 3n, d: 3n });
  });

  it('division by zero is a structured error (never NaN/Infinity)', () => {
    const res = evaluateExpression('1/0');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(res.error?.code).toBe('DIVISION_BY_ZERO');
    expect(res.result).toBeUndefined();
  });

  it('invalid syntax is a structured error', () => {
    const res = evaluateExpression('2 +');
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error('unreachable');
    expect(res.error?.code).toBe('MISSING_OPERAND');
  });

  it('returns normalized expression, AST, and steps', () => {
    const res = evaluateExpression('10/2 + 10/2');
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error('unreachable');
    expect(res.normalizedExpression).toBe('10/2 + 10/2');
    expect(res.ast?.kind).toBe('add');
    expect(res.steps!.length).toBeGreaterThan(0);
  });

  it('large integers stay exact end-to-end', () => {
    expect(resultOf('123456789012345678901234567890 + 1')).toEqual({
      n: 123456789012345678901234567891n,
      d: 1n,
    });
  });
});
