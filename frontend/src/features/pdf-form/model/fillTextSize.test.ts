import { describe, expect, it } from 'vitest';
import { fillTextFontPx, FILL_TEXT_MIN_PX, FILL_TEXT_MAX_PX } from '../model/fillTextSize';

describe('fillTextFontPx', () => {
  it('floors legacy 12px to a readable size', () => {
    expect(fillTextFontPx(20, 12)).toBeGreaterThanOrEqual(FILL_TEXT_MIN_PX);
    expect(fillTextFontPx(20, null)).toBe(FILL_TEXT_MIN_PX);
  });

  it('grows proportionally with tall frames (comfort range)', () => {
    expect(fillTextFontPx(32, 12)).toBeGreaterThanOrEqual(16);
    expect(fillTextFontPx(40, 12)).toBeGreaterThanOrEqual(20);
  });

  it('respects a comfortable authored size', () => {
    expect(fillTextFontPx(30, 20)).toBe(20);
  });

  it('caps huge sizes and never goes below the floor on tiny frames', () => {
    expect(fillTextFontPx(200, 48)).toBe(FILL_TEXT_MAX_PX);
    expect(fillTextFontPx(10, 12)).toBe(FILL_TEXT_MIN_PX);
  });
});
