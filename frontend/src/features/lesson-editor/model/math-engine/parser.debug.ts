import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';
import { stripParentheses } from './parser';

describe('parser debug', () => {
  it('2/3 × 3/4', () => {
    const result = parseExpression('2/3 × 3/4');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    console.log('AST:', JSON.stringify(result.ast, (_key, value) => 
      typeof value === 'bigint' ? value.toString() + 'n' : value, 2));
    const stripped = stripParentheses(result.ast);
    console.log('Stripped:', JSON.stringify(stripped, (_key, value) => 
      typeof value === 'bigint' ? value.toString() + 'n' : value, 2));
  });
});
