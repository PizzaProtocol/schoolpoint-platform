import { describe, it, expect } from 'vitest';
import {
  MIN_FONT_SIZE_PT,
  MAX_FONT_SIZE_PT,
  clampFontSizePt,
  isValidFontSizePt,
} from './pdfFieldConstraints';
import { isValidPdfAnnotation } from './annotationTypes';
import type { PdfAnnotation } from './annotationTypes';

function textBox(fontSize: number): PdfAnnotation {
  return {
    id: 'tb', pageIndex: 0, type: 'TEXT_BOX', color: '#000000', opacity: 1,
    points: [{ x: 10, y: 10 }], text: 'x', fontSize, sortOrder: 0, createdAt: 1,
  };
}

describe('E1.5 pdfFieldConstraints — fontSize 6..72', () => {
  it('constants match backend contract', () => {
    expect(MIN_FONT_SIZE_PT).toBe(6);
    expect(MAX_FONT_SIZE_PT).toBe(72);
  });

  it('clampFontSizePt clamps below 6 and above 72 and rounds', () => {
    expect(clampFontSizePt(2)).toBe(6);
    expect(clampFontSizePt(100)).toBe(72);
    expect(clampFontSizePt(6)).toBe(6);
    expect(clampFontSizePt(72)).toBe(72);
    expect(clampFontSizePt(13.6)).toBe(14);
  });

  it('isValidFontSizePt accepts boundaries and rejects 5/73', () => {
    expect(isValidFontSizePt(6)).toBe(true);
    expect(isValidFontSizePt(72)).toBe(true);
    expect(isValidFontSizePt(5)).toBe(false);
    expect(isValidFontSizePt(73)).toBe(false);
  });

  it('isValidPdfAnnotation enforces TEXT_BOX fontSize 6..72', () => {
    expect(isValidPdfAnnotation(textBox(6))).toBe(true);
    expect(isValidPdfAnnotation(textBox(72))).toBe(true);
    expect(isValidPdfAnnotation(textBox(5))).toBe(false);
    expect(isValidPdfAnnotation(textBox(73))).toBe(false);
  });
});
