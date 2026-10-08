import { describe, it, expect } from 'vitest';
import {
  cycleTrueFalse,
  normalizeTrueFalse,
  trueFalseKeyToValue,
  TRUE_FALSE_COLORS,
} from './trueFalse';

describe('trueFalse SSOT', () => {
  it('cycles empty → T → F → empty', () => {
    expect(cycleTrueFalse('')).toBe('T');
    expect(cycleTrueFalse('T')).toBe('F');
    expect(cycleTrueFalse('F')).toBe('');
  });

  it('normalizes canonical, legacy and empty values', () => {
    expect(normalizeTrueFalse('T')).toBe('T');
    expect(normalizeTrueFalse(' t ')).toBe('T');
    expect(normalizeTrueFalse('TRUE')).toBe('T');
    expect(normalizeTrueFalse('f')).toBe('F');
    expect(normalizeTrueFalse('false')).toBe('F');
    expect(normalizeTrueFalse(true)).toBe('T');
    expect(normalizeTrueFalse(false)).toBe('F');
    expect(normalizeTrueFalse('')).toBe('');
    expect(normalizeTrueFalse(null)).toBe('');
    expect(normalizeTrueFalse(undefined)).toBe('');
  });

  it('rejects garbage with null', () => {
    expect(normalizeTrueFalse('да')).toBeNull();
    expect(normalizeTrueFalse('yes')).toBeNull();
    expect(normalizeTrueFalse(42)).toBeNull();
    expect(normalizeTrueFalse('TF')).toBeNull();
  });

  it('maps keyboard input (letters set, Backspace/Delete clear)', () => {
    expect(trueFalseKeyToValue('t')).toBe('T');
    expect(trueFalseKeyToValue('F')).toBe('F');
    expect(trueFalseKeyToValue('Backspace')).toBe('');
    expect(trueFalseKeyToValue('Delete')).toBe('');
    expect(trueFalseKeyToValue('Enter')).toBeNull();
    expect(trueFalseKeyToValue('Tab')).toBeNull();
    expect(trueFalseKeyToValue(' ')).toBeNull();
  });

  it('defines distinct letter colors for T and F', () => {
    expect(TRUE_FALSE_COLORS.T).not.toBe(TRUE_FALSE_COLORS.F);
  });
});
