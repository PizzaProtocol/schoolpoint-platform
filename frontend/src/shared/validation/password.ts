import { z } from 'zod';

export const PASSWORD_RULES = {
  minLength: 8,
  maxLength: 128,
  patterns: {
    uppercase: /[A-Z]/,
    lowercase: /[a-z]/,
    digit: /\d/,
    special: /[!@#$%^&*(),.?":{}|<>]/,
  },
} as const;

export const passwordSchema = z
  .string()
  .min(PASSWORD_RULES.minLength, 'At least 8 characters')
  .regex(PASSWORD_RULES.patterns.uppercase, 'At least 1 uppercase letter')
  .regex(PASSWORD_RULES.patterns.lowercase, 'At least 1 lowercase letter')
  .regex(PASSWORD_RULES.patterns.digit, 'At least 1 digit')
  .regex(PASSWORD_RULES.patterns.special, 'At least 1 special character');

export function createPasswordChecks(password: string) {
  return {
    length: password.length >= PASSWORD_RULES.minLength,
    uppercase: PASSWORD_RULES.patterns.uppercase.test(password),
    lowercase: PASSWORD_RULES.patterns.lowercase.test(password),
    digit: PASSWORD_RULES.patterns.digit.test(password),
    special: PASSWORD_RULES.patterns.special.test(password),
  };
}
