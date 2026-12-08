import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';

describe('debug lexer tokens — T10 regression', () => {
  it('1//2 never produces a valid AST', () => {
    const result = parseExpression('1//2');
    expect(result.ok).toBe(false);
  });
});
