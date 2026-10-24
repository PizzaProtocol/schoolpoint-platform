import { describe, expect, it } from 'vitest';
import {
  MAX_MARKS,
  clearFontSize,
  clearTextColor,
  getFontSize,
  getTextColor,
  hasMark,
  normalizeMarks,
  setFontSize,
  setTextColor,
  toggleLegacyMark,
} from './textMarks';
import type { TextMark } from './types';

describe('normalizeMarks — legacy string marks', () => {
  it('deduplicates and applies canonical order', () => {
    expect(normalizeMarks(['inlineCode', 'bold', 'inlineCode'])).toEqual(['bold', 'inlineCode']);
  });

  it('keeps the canonical legacy order regardless of input order', () => {
    expect(normalizeMarks(['inlineCode', 'bold'])).toEqual(['bold', 'inlineCode']);
    expect(
      normalizeMarks(['underline', 'bold', 'italic', 'strikethrough', 'inlineCode']),
    ).toEqual(['bold', 'italic', 'underline', 'strikethrough', 'inlineCode']);
  });

  it('drops unknown strings', () => {
    expect(normalizeMarks(['bold', 'neon'])).toEqual(['bold']);
  });

  it('returns undefined for empty / non-array input', () => {
    expect(normalizeMarks([])).toBeUndefined();
    expect(normalizeMarks('bold')).toBeUndefined();
    expect(normalizeMarks(undefined)).toBeUndefined();
    expect(normalizeMarks(null)).toBeUndefined();
    expect(normalizeMarks({ bold: true })).toBeUndefined();
  });
});

describe('normalizeMarks — textColor (canonical #RRGGBB, verbatim)', () => {
  it('preserves valid colors verbatim (case untouched)', () => {
    expect(normalizeMarks([{ type: 'textColor', color: '#ff5733' }])).toEqual([
      { type: 'textColor', color: '#ff5733' },
    ]);
    expect(normalizeMarks([{ type: 'textColor', color: '#FF5733' }])).toEqual([
      { type: 'textColor', color: '#FF5733' },
    ]);
  });

  it('drops non-canonical color formats (named / rgb / shorthand / alpha / non-6-digit)', () => {
    for (const color of ['red', 'rgb(255, 0, 0)', '#f35', '#ff57332', '#ff573', '#ff5733aa', '']) {
      expect(normalizeMarks([{ type: 'textColor', color }]), `color=${color}`).toBeUndefined();
    }
  });

  it('drops textColor with missing / non-string color or extra keys', () => {
    expect(normalizeMarks([{ type: 'textColor' }])).toBeUndefined();
    expect(normalizeMarks([{ type: 'textColor', color: null }])).toBeUndefined();
    expect(normalizeMarks([{ type: 'textColor', color: '#FF5733', weight: 700 }])).toBeUndefined();
    expect(normalizeMarks([{ textColor: '#FF5733' }])).toBeUndefined();
  });

  it('keeps only one textColor per node', () => {
    expect(
      normalizeMarks([
        { type: 'textColor', color: '#FF0000' },
        { type: 'textColor', color: '#00FF00' },
      ]),
    ).toEqual([{ type: 'textColor', color: '#FF0000' }]);
  });
});

describe('normalizeMarks — fontSize (integer 8..96)', () => {
  it('accepts boundary values 8 and 96', () => {
    expect(normalizeMarks([{ type: 'fontSize', value: 8 }])).toEqual([{ type: 'fontSize', value: 8 }]);
    expect(normalizeMarks([{ type: 'fontSize', value: 96 }])).toEqual([{ type: 'fontSize', value: 96 }]);
  });

  it('drops out-of-range values', () => {
    for (const value of [7, 97, -1, 0]) {
      expect(normalizeMarks([{ type: 'fontSize', value }]), `value=${value}`).toBeUndefined();
    }
  });

  it('drops non-integers / px strings / null / missing value / extra keys', () => {
    expect(normalizeMarks([{ type: 'fontSize', value: 24.5 }])).toBeUndefined();
    expect(normalizeMarks([{ type: 'fontSize', value: '24' }])).toBeUndefined();
    expect(normalizeMarks([{ type: 'fontSize', value: '24px' }])).toBeUndefined();
    expect(normalizeMarks([{ type: 'fontSize', value: null }])).toBeUndefined();
    expect(normalizeMarks([{ type: 'fontSize' }])).toBeUndefined();
    expect(normalizeMarks([{ type: 'fontSize', value: 24, unit: 'px' }])).toBeUndefined();
    expect(normalizeMarks([{ fontSize: 24 }])).toBeUndefined();
  });

  it('keeps only one fontSize per node', () => {
    expect(
      normalizeMarks([
        { type: 'fontSize', value: 24 },
        { type: 'fontSize', value: 32 },
      ]),
    ).toEqual([{ type: 'fontSize', value: 24 }]);
  });
});

describe('normalizeMarks — combined + caps', () => {
  it('orders legacy → textColor → fontSize', () => {
    const result = normalizeMarks([
      { type: 'fontSize', value: 24 },
      { type: 'textColor', color: '#ff5733' },
      'inlineCode',
      'bold',
    ]);
    expect(result).toEqual([
      'bold',
      'inlineCode',
      { type: 'textColor', color: '#ff5733' },
      { type: 'fontSize', value: 24 },
    ]);
  });

  it('mixes valid and invalid entries, dropping the invalid ones', () => {
    expect(
      normalizeMarks(['bold', 'neon', { type: 'textColor', color: 'red' }, { type: 'textColor', color: '#123ABC' }, 42]),
    ).toEqual(['bold', { type: 'textColor', color: '#123ABC' }]);
  });

  it(`dedups to the canonical marks and stays within ${MAX_MARKS}`, () => {
    const input = [
      'bold',
      'italic',
      'underline',
      'strikethrough',
      'inlineCode',
      { type: 'textColor', color: '#111111' },
      { type: 'fontSize', value: 24 },
      'bold',
      'italic',
      'underline',
    ];
    // Canonical marks cap at 7 (5 legacy + textColor + fontSize); MAX_MARKS
    // is a defensive bound mirroring backend maxItems 8 — never exceeded.
    expect(normalizeMarks(input)).toEqual([
      'bold',
      'italic',
      'underline',
      'strikethrough',
      'inlineCode',
      { type: 'textColor', color: '#111111' },
      { type: 'fontSize', value: 24 },
    ]);
    expect(normalizeMarks(input)?.length ?? 0).toBeLessThanOrEqual(MAX_MARKS);
  });
});

describe('mark helpers', () => {
  it('hasMark reports membership', () => {
    expect(hasMark(['bold', { type: 'textColor', color: '#ff5733' }], 'bold')).toBe(true);
    expect(hasMark(['bold'], 'underline')).toBe(false);
    expect(hasMark(undefined, 'bold')).toBe(false);
  });

  it('getTextColor / getFontSize extract object mark values', () => {
    const marks: TextMark[] = ['bold', { type: 'textColor', color: '#FF0000' }, { type: 'fontSize', value: 24 }];
    expect(getTextColor(marks)).toBe('#FF0000');
    expect(getFontSize(marks)).toBe(24);
    expect(getTextColor(['bold'])).toBeUndefined();
    expect(getFontSize(undefined)).toBeUndefined();
  });

  it('toggleLegacyMark toggles and normalizes', () => {
    expect(toggleLegacyMark(['underline', 'bold'], 'bold')).toEqual(['underline']);
    expect(toggleLegacyMark(['bold'], 'italic')).toEqual(['bold', 'italic']);
    expect(toggleLegacyMark([{ type: 'textColor', color: '#FF0000' }], 'bold')).toEqual([
      'bold',
      { type: 'textColor', color: '#FF0000' },
    ]);
    expect(toggleLegacyMark([], 'bold')).toEqual(['bold']);
    expect(toggleLegacyMark(undefined, 'bold')).toEqual(['bold']);
  });

  it('setTextColor replaces the existing textColor', () => {
    expect(setTextColor(['bold', { type: 'textColor', color: '#FF0000' }], '#00FF00')).toEqual([
      'bold',
      { type: 'textColor', color: '#00FF00' },
    ]);
  });

  it('setTextColor with a canonical color sets a single textColor', () => {
    expect(setTextColor(['bold'], '#FF0000')).toEqual(['bold', { type: 'textColor', color: '#FF0000' }]);
    expect(setTextColor([{ type: 'textColor', color: '#FF0000' }], '#FF0000')).toEqual([
      { type: 'textColor', color: '#FF0000' },
    ]);
  });

  it('setTextColor with a non-canonical color clears textColor', () => {
    expect(setTextColor(['bold', { type: 'textColor', color: '#FF0000' }], 'red')).toEqual(['bold']);
  });

  it('clearTextColor removes only the textColor mark', () => {
    expect(clearTextColor(['bold', { type: 'textColor', color: '#FF0000' }])).toEqual(['bold']);
    expect(clearTextColor(['bold'])).toEqual(['bold']);
    expect(clearTextColor([{ type: 'textColor', color: '#FF0000' }])).toBeUndefined();
  });

  it('setFontSize sets / replaces a single fontSize', () => {
    expect(setFontSize(['bold'], 24)).toEqual(['bold', { type: 'fontSize', value: 24 }]);
    expect(setFontSize(['bold', { type: 'fontSize', value: 24 }], 28)).toEqual([
      'bold',
      { type: 'fontSize', value: 28 },
    ]);
  });

  it('setFontSize with an invalid value clears fontSize', () => {
    expect(setFontSize(['bold', { type: 'fontSize', value: 24 }], 24.5)).toEqual(['bold']);
    expect(setFontSize(['bold', { type: 'fontSize', value: 24 }], 97)).toEqual(['bold']);
  });

  it('clearFontSize removes only the fontSize mark', () => {
    expect(clearFontSize(['bold', { type: 'fontSize', value: 24 }])).toEqual(['bold']);
    expect(clearFontSize([{ type: 'fontSize', value: 24 }])).toBeUndefined();
  });
});