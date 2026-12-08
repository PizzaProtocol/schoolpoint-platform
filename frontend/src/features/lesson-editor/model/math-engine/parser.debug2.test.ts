import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';

describe('debug double slash tokens — T10 regression', () => {
  it('1//2 is rejected as INVALID_FRACTION (no silent token stream)', () => {
    const result = parseExpression('1//2');
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('unreachable');
    expect(result.error.code).toBe('INVALID_FRACTION');
  });
});
