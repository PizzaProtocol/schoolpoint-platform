import { describe, it, expect } from 'vitest';
import {
  javaTrim,
  validateExpressionCorrectAnswer,
  isExpressionAnswerValid,
} from './expressionValidation';

describe('javaTrim - Java String.trim() compatibility', () => {
  it('trims U+0020 (space)', () => {
    expect(javaTrim('  42  ')).toBe('42');
    expect(javaTrim('  hello world  ')).toBe('hello world');
  });

  it('trims U+0009 (tab)', () => {
    expect(javaTrim('\t3/2\t')).toBe('3/2');
    expect(javaTrim('\t\t42\t\t')).toBe('42');
  });

  it('trims U+000A (newline) and U+000D (carriage return)', () => {
    expect(javaTrim('\n42\n')).toBe('42');
    expect(javaTrim('\r\n42\r\n')).toBe('42');
    expect(javaTrim('\r42\r')).toBe('42');
  });

  it('trims other control characters <= 0x20', () => {
    // U+000B (vertical tab), U+000C (form feed), etc.
    expect(javaTrim('\v\f42\f\v')).toBe('42');
  });

  it('does NOT trim U+00A0 (non-breaking space)', () => {
    expect(javaTrim('\u00A042\u00A0')).toBe('\u00A042\u00A0');
  });

  it('does NOT trim U+2003 (em space)', () => {
    expect(javaTrim('\u200342\u2003')).toBe('\u200342\u2003');
  });

  it('does NOT trim other Unicode whitespace > 0x20', () => {
    // U+2000 (en quad), U+2001 (em quad), U+2002 (en space), U+2004 (three-per-em space), etc.
    expect(javaTrim('\u200042\u2000')).toBe('\u200042\u2000');
    expect(javaTrim('\u200142\u2001')).toBe('\u200142\u2001');
    expect(javaTrim('\u200242\u2002')).toBe('\u200242\u2002');
  });

  it('handles empty and all-trimmed strings', () => {
    expect(javaTrim('')).toBe('');
    expect(javaTrim('   ')).toBe('');
    expect(javaTrim('\t\n\r')).toBe('');
  });

  it('does not trim internal whitespace', () => {
    expect(javaTrim('  3 / 2  ')).toBe('3 / 2');
    expect(javaTrim('\t42 43\t')).toBe('42 43');
  });
});

describe('validateExpressionCorrectAnswer - boundary tests for Java trim parity', () => {
  it('accepts canonical forms with U+0020 (space) trimming', () => {
    const result = validateExpressionCorrectAnswer('  42  ');
    expect(result.valid).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it('accepts canonical forms with U+0009 (tab) trimming', () => {
    const result = validateExpressionCorrectAnswer('\t3/2\t');
    expect(result.valid).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it('rejects strings with only U+00A0 (non-breaking space) - not trimmed by Java trim', () => {
    const result = validateExpressionCorrectAnswer('\u00A042\u00A0');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('rejects strings with only U+2003 (em space) - not trimmed by Java trim', () => {
    const result = validateExpressionCorrectAnswer('\u200342\u2003');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('rejects strings with only U+00A0 around a fraction', () => {
    const result = validateExpressionCorrectAnswer('\u00A03/2\u00A0');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('rejects strings with only U+2003 around a fraction', () => {
    const result = validateExpressionCorrectAnswer('\u20033/2\u2003');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('rejects empty string after Java trim', () => {
    const result = validateExpressionCorrectAnswer('   ');
    expect(result.valid).toBe(false);
    expect(result.error).toBe('Правильный ответ не указан');
  });

  it('rejects string with only non-breaking spaces', () => {
    const result = validateExpressionCorrectAnswer('\u00A0\u00A0');
    expect(result.valid).toBe(false);
    expect(result.error).toBe('Правильный ответ не указан');
  });

  it('enforces 500 char limit after Java trim', () => {
    const longAnswer = '4' + '2'.repeat(500);
    const result = validateExpressionCorrectAnswer('  ' + longAnswer + '  ');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('слишком длинный');
  });

  it('accepts 500 char string after Java trim', () => {
    const maxAnswer = '4' + '2'.repeat(499); // 500 chars
    const result = validateExpressionCorrectAnswer('  ' + maxAnswer + '  ');
    expect(result.valid).toBe(true);
  });
});

describe('validateExpressionCorrectAnswer - canonical and legacy forms', () => {
  it('accepts valid integers', () => {
    expect(validateExpressionCorrectAnswer('0').valid).toBe(true);
    expect(validateExpressionCorrectAnswer('42').valid).toBe(true);
    expect(validateExpressionCorrectAnswer('-7').valid).toBe(true);
    expect(validateExpressionCorrectAnswer('123456789').valid).toBe(true);
  });

  it('accepts valid reduced fractions', () => {
    expect(validateExpressionCorrectAnswer('3/2').valid).toBe(true);
    expect(validateExpressionCorrectAnswer('-1/2').valid).toBe(true);
    expect(validateExpressionCorrectAnswer('21/2').valid).toBe(true);
  });

  it('accepts legacy whitelist', () => {
    expect(validateExpressionCorrectAnswer('15/10').valid).toBe(true);
    expect(validateExpressionCorrectAnswer('20/2').valid).toBe(true);
    expect(validateExpressionCorrectAnswer('1.5').valid).toBe(true);
    expect(validateExpressionCorrectAnswer('-0.5').valid).toBe(true);
    expect(validateExpressionCorrectAnswer('5/1').valid).toBe(true);
    expect(validateExpressionCorrectAnswer('0/5').valid).toBe(true);
  });

  it('rejects non-reduced fractions not in legacy whitelist', () => {
    expect(validateExpressionCorrectAnswer('4/2').valid).toBe(false);
    expect(validateExpressionCorrectAnswer('10/5').valid).toBe(false);
  });

  it('rejects fractions with denominator 1', () => {
    expect(validateExpressionCorrectAnswer('42/1').valid).toBe(false);
  });

  it('rejects zero as fraction', () => {
    expect(validateExpressionCorrectAnswer('0/5').valid).toBe(true); // legacy whitelist
    expect(validateExpressionCorrectAnswer('0/2').valid).toBe(false); // not in whitelist
  });

  it('rejects invalid formats', () => {
    expect(validateExpressionCorrectAnswer('1/0').valid).toBe(false);
    expect(validateExpressionCorrectAnswer('1.2.3').valid).toBe(false);
    expect(validateExpressionCorrectAnswer('abc').valid).toBe(false);
    expect(validateExpressionCorrectAnswer('1/2/3').valid).toBe(false);
    expect(validateExpressionCorrectAnswer('').valid).toBe(false);
  });
});

describe('isExpressionAnswerValid', () => {
  it('returns true for valid answers', () => {
    expect(isExpressionAnswerValid('42')).toBe(true);
    expect(isExpressionAnswerValid('3/2')).toBe(true);
    expect(isExpressionAnswerValid('1.5')).toBe(true);
  });

  it('returns false for invalid answers', () => {
    expect(isExpressionAnswerValid('4/2')).toBe(false);
    expect(isExpressionAnswerValid('abc')).toBe(false);
    expect(isExpressionAnswerValid('')).toBe(false);
    expect(isExpressionAnswerValid('\u00A042\u00A0')).toBe(false);
  });
});
