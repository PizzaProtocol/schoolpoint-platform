import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';
import type { MathNode } from './types';

function parseOk(input: string): MathNode {
  const result = parseExpression(input);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error('unreachable');
  return result.ast;
}

describe('parser', () => {
  it('parses integers and negative numbers', () => {
    expect(parseOk('42')).toEqual({ kind: 'number', value: 42n });
    expect(parseOk('-7')).toEqual({ kind: 'negate', expr: { kind: 'number', value: 7n } });
  });

  it('parses fractions via /', () => {
    expect(parseOk('1/2')).toEqual({
      kind: 'fraction',
      numerator: { kind: 'number', value: 1n },
      denominator: { kind: 'number', value: 2n },
    });
  });

  it('respects precedence: 2 + 3 × 4 → 2 + (3 × 4)', () => {
    expect(parseOk('2 + 3 × 4')).toEqual({
      kind: 'add',
      left: { kind: 'number', value: 2n },
      right: {
        kind: 'multiply',
        left: { kind: 'number', value: 3n },
        right: { kind: 'number', value: 4n },
      },
    });
  });

  it('parentheses override precedence: (2 + 3) × 4', () => {
    const ast = parseOk('(2 + 3) × 4');
    expect(ast.kind).toBe('multiply');
    if (ast.kind !== 'multiply') throw new Error('unreachable');
    expect(ast.left.kind).toBe('parentheses');
  });

  it('supports ÷ and unicode minus', () => {
    expect(parseOk('20 ÷ 5').kind).toBe('divide');
    const neg = parseOk('−7');
    expect(neg).toEqual({ kind: 'negate', expr: { kind: 'number', value: 7n } });
  });

  it('desugars decimals exactly: 0.5 → 5/10 (never a float)', () => {
    expect(parseOk('0.5')).toEqual({
      kind: 'fraction',
      numerator: { kind: 'number', value: 5n },
      denominator: { kind: 'number', value: 10n },
    });
  });

  it('supports large integers exactly', () => {
    expect(parseOk('123456789012345678901234567890')).toEqual({
      kind: 'number',
      value: 123456789012345678901234567890n,
    });
  });

  it('reports MISSING_OPERAND for trailing operators', () => {
    for (const input of ['2 +', '2 ×', '1/', '/ 3']) {
      const result = parseExpression(input);
      expect(result.ok).toBe(false);
      if (result.ok) throw new Error('unreachable');
      expect(result.error.code).toBe('MISSING_OPERAND');
    }
  });

  it('reports MISSING_PARENTHESIS for unclosed parens', () => {
    const result = parseExpression('(2 + 3');
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('unreachable');
    expect(result.error.code).toBe('MISSING_PARENTHESIS');
  });

  it('reports UNEXPECTED_TOKEN for stray closing parens', () => {
    const result = parseExpression('2 + 3)');
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('unreachable');
    expect(result.error.code).toBe('UNEXPECTED_TOKEN');
  });

  it('reports INVALID_FRACTION for double slashes', () => {
    const result = parseExpression('1//2');
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('unreachable');
    expect(result.error.code).toBe('INVALID_FRACTION');
  });

  it('reports INVALID_EXPRESSION for empty input', () => {
    const result = parseExpression('   ');
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('unreachable');
    expect(result.error.code).toBe('INVALID_EXPRESSION');
  });

  it('parses powers as power nodes', () => {
    const result = parseExpression('2^3');
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('unreachable');
    expect(result.ast).toEqual({
      kind: 'power',
      base: { kind: 'number', value: 2n },
      exponent: { kind: 'number', value: 3n },
    });
  });

  it('reports UNSUPPORTED_OPERATION for variables', () => {
    const vars = parseExpression('2x + 5');
    expect(vars.ok).toBe(false);
    if (vars.ok) throw new Error('unreachable');
    expect(vars.error.code).toBe('UNSUPPORTED_OPERATION');
  });

  // New tests for unary minus precedence and postfix √
  describe('unary minus precedence and postfix √', () => {
    it('-2^2 → negate(power(2, 2))', () => {
      const result = parseExpression('-2^2');
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error('unreachable');
      expect(result.ast).toEqual({
        kind: 'negate',
        expr: {
          kind: 'power',
          base: { kind: 'number', value: 2n },
          exponent: { kind: 'number', value: 2n },
        },
      });
    });

    it('2^-1 → power(2, negate(1))', () => {
      const result = parseExpression('2^-1');
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error('unreachable');
      expect(result.ast).toEqual({
        kind: 'power',
        base: { kind: 'number', value: 2n },
        exponent: { kind: 'negate', expr: { kind: 'number', value: 1n } },
      });
    });

    it('-7 → negate(7) (old behavior preserved)', () => {
      const result = parseExpression('-7');
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error('unreachable');
      expect(result.ast).toEqual({
        kind: 'negate',
        expr: { kind: 'number', value: 7n },
      });
    });

    it('2√9 → UNEXPECTED_TOKEN (postfix √ without operator forbidden)', () => {
      const result = parseExpression('2√9');
      expect(result.ok).toBe(false);
      if (result.ok) throw new Error('unreachable');
      expect(result.error.code).toBe('UNEXPECTED_TOKEN');
    });
  });
});
