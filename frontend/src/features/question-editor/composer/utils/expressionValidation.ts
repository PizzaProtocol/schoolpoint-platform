/**
 * Client-side validation for EXPRESSION correctAnswer format.
 * Mirrors backend InputContractValidator whitelist (EXPRESSION v1 spec §4.1 + §4.3).
 * 
 * Allowed forms:
 * - Canonical (§4.1): integers (0, 42, -7), reduced fractions with positive denominator (3/2, -1/2, 21/2)
 * - Legacy (§4.3): 15/10, 20/2, 1.5, -0.5, 5/1, 0/5
 * Max length: 500 chars after Java-compatible trim
 */

export interface ExpressionValidationResult {
  valid: boolean;
  error?: string;
  hint?: string;
}

/** Legacy whitelist from backend InputContractValidator */
const LEGACY_WHITELIST = new Set([
  '15/10',
  '20/2',
  '1.5',
  '-0.5',
  '5/1',
  '0/5',
]);

const MAX_LENGTH = 500;

/**
 * Java-compatible trim: removes only characters with code point <= 0x20 (U+0020).
 * This matches Java's String.trim() behavior which removes:
 * - U+0020 (space)
 * - U+0009 (tab)
 * - U+000A (newline)
 * - U+000D (carriage return)
 * - Other control characters <= 0x20
 * 
 * It does NOT remove:
 * - U+00A0 (non-breaking space)
 * - U+2003 (em space)
 * - Other Unicode whitespace > 0x20
 */
export function javaTrim(str: string): string {
  let start = 0;
  let end = str.length;

  // Find first character with code point > 0x20
  while (start < end && str.charCodeAt(start) <= 0x20) {
    start++;
  }

  // Find last character with code point > 0x20
  while (end > start && str.charCodeAt(end - 1) <= 0x20) {
    end--;
  }

  return str.slice(start, end);
}

/**
 * Validates if a string matches canonical form §4.1:
 * - Integer: "0" or optional minus followed by non-zero digit and digits
 * - Fraction: optional minus, non-zero digit and digits, slash, non-zero digit and digits
 *   with gcd(abs(num), den) = 1, den > 0, den != 1, num != 0
 */
function isCanonicalForm(value: string): boolean {
  // Integer: "0" or [-]?[1-9][0-9]*
  if (value === '0') return true;
  if (/^-?[1-9]\d*$/.test(value)) return true;

  // Fraction: [-]?[1-9][0-9]*/[1-9][0-9]*
  const slashIndex = value.indexOf('/');
  if (slashIndex <= 0 || slashIndex === value.length - 1) return false;

  const numeratorStr = value.substring(0, slashIndex);
  const denominatorStr = value.substring(slashIndex + 1);

  // Check numerator format: [-]?[1-9][0-9]*
  if (!/^-?[1-9]\d*$/.test(numeratorStr)) return false;

  // Check denominator format: [1-9][0-9]*
  if (!/^[1-9]\d*$/.test(denominatorStr)) return false;

  // Parse as BigInt for gcd and sign checks
  const num = BigInt(numeratorStr);
  const den = BigInt(denominatorStr);

  // Denominator must be positive (sign in numerator)
  if (den <= 0n) return false;

  // gcd(num, den) = 1
  function gcd(a: bigint, b: bigint): bigint {
    a = a < 0n ? -a : a;
    b = b < 0n ? -b : b;
    while (b !== 0n) {
      const t = a % b;
      a = b;
      b = t;
    }
    return a;
  }

  if (gcd(num < 0n ? -num : num, den) !== 1n) return false;

  // den = 1 must be represented as integer
  if (den === 1n) return false;

  // zero must be represented as "0"
  if (num === 0n) return false;

  return true;
}

/**
 * Validates an EXPRESSION correctAnswer value.
 * Returns { valid: true } if valid, or { valid: false, error, hint } with user-friendly message.
 */
export function validateExpressionCorrectAnswer(answer: string): ExpressionValidationResult {
  if (!answer || !javaTrim(answer)) {
    return {
      valid: false,
      error: 'Правильный ответ не указан',
      hint: 'Введите эталонный ответ: целое число (42, -7, 0) или несократимую дробь (3/2, -1/2). Десятичные допускаются только как legacy-исключения: 1.5, -0.5.',
    };
  }

  const trimmed = javaTrim(answer);

  if (trimmed.length > MAX_LENGTH) {
    return {
      valid: false,
      error: `Ответ слишком длинный (максимум ${MAX_LENGTH} символов)`,
      hint: 'Сократите ответ.',
    };
  }

  // Check legacy whitelist first
  if (LEGACY_WHITELIST.has(trimmed)) {
    return { valid: true };
  }

  // Check canonical form
  if (isCanonicalForm(trimmed)) {
    return { valid: true };
  }

  // Not valid - provide helpful error
  return {
    valid: false,
    error: 'Формат ответа не соответствует требованиям EXPRESSION',
    hint: 'Допустимые формы: целое число (42, -7, 0), несократимая дробь (3/2, -1/2, 21/2). Legacy-исключения: 15/10, 20/2, 1.5, -0.5, 5/1, 0/5. Не используйте переменные, корни, степени, LaTeX-команды.',
  };
}

/**
 * Quick check if answer is likely valid (for UI hints without full validation).
 */
export function isExpressionAnswerValid(answer: string): boolean {
  return validateExpressionCorrectAnswer(answer).valid;
}
