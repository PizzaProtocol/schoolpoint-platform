import { describe, expect, it } from 'vitest';
import { describeFractionAddSub } from './fractionSolution';
import { parseExpression } from './parser';
import type { MathNode } from './types';

function astOf(input: string): MathNode {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new Error(`test input must parse: ${input}`);
  return parsed.ast;
}

describe('describeFractionAddSub — textbook values for fraction add/subtract', () => {
  it('2/3 + 1/2: common 6, multipliers 2 and 3, scaled numerators 4 and 3', () => {
    const detail = describeFractionAddSub(astOf('2/3+1/2'));
    expect(detail).not.toBeNull();
    expect(detail!.isAdd).toBe(true);
    expect(detail!.leftNum).toBe(2n);
    expect(detail!.rightNum).toBe(1n);
    expect(detail!.leftDen).toBe(3n);
    expect(detail!.rightDen).toBe(2n);
    expect(detail!.common).toBe(6n);
    expect(detail!.leftMult).toBe(2n);
    expect(detail!.rightMult).toBe(3n);
    expect(detail!.leftProduct).toBe(4n);
    expect(detail!.rightProduct).toBe(3n);
  });

  it('3/4 - 1/6: subtraction with common 12', () => {
    const detail = describeFractionAddSub(astOf('3/4-1/6'));
    expect(detail).not.toBeNull();
    expect(detail!.isAdd).toBe(false);
    expect(detail!.leftDen).toBe(4n);
    expect(detail!.rightDen).toBe(6n);
    expect(detail!.common).toBe(12n);
    expect(detail!.leftMult).toBe(3n);
    expect(detail!.rightMult).toBe(2n);
    expect(detail!.leftProduct).toBe(9n);
    expect(detail!.rightProduct).toBe(2n);
  });

  it('equal denominators still describe (generator keeps the generic path)', () => {
    const detail = describeFractionAddSub(astOf('10/2+10/2'));
    expect(detail).not.toBeNull();
    expect(detail!.leftMult).toBe(1n);
    expect(detail!.rightMult).toBe(1n);
    expect(detail!.common).toBe(2n);
  });

  it('non-add/subtract roots return null (generic path)', () => {
    expect(describeFractionAddSub(astOf('2/3*3/4'))).toBeNull();
    expect(describeFractionAddSub(astOf('1/2/3/4'))).toBeNull();
    expect(describeFractionAddSub(astOf('2/3'))).toBeNull();
    expect(describeFractionAddSub(astOf('2+3'))).toBeNull();
  });

  it('integer operands are not fraction examples (generic path)', () => {
    expect(describeFractionAddSub(astOf('1+1/2'))).toBeNull();
  });
});
