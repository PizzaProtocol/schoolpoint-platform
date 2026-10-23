import { describe, expect, it } from 'vitest';
import {
  ACCENT_CONTRAST_DARK,
  ACCENT_CONTRAST_LIGHT,
  getAccentContrastText,
} from './appAccent';

describe('getAccentContrastText', () => {
  it('returns dark text for the light GREEN accent', () => {
    expect(getAccentContrastText('#4ADE80')).toBe(ACCENT_CONTRAST_DARK);
  });

  it('returns light text for the PURPLE accent (higher contrast vs white)', () => {
    expect(getAccentContrastText('#8B5CF6')).toBe(ACCENT_CONTRAST_LIGHT);
  });

  it('returns only the two existing design tokens', () => {
    for (const accent of ['#4ADE80', '#3B82F6', '#F97316', '#8B5CF6', '#EC4899', '#EF4444']) {
      const next = getAccentContrastText(accent);
      expect([ACCENT_CONTRAST_LIGHT, ACCENT_CONTRAST_DARK]).toContain(next);
    }
  });

  it('falls back to the previous dark token for unparseable input', () => {
    expect(getAccentContrastText('')).toBe(ACCENT_CONTRAST_DARK);
    expect(getAccentContrastText('not-a-color')).toBe(ACCENT_CONTRAST_DARK);
  });
});
