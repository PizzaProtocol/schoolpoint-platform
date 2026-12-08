import { describe, it, expect } from 'vitest';
import {
  SYSTEM_MIN_ROWS,
  addSystemRow,
  buildSystemLatex,
  clearSystemRow,
  isSystemLatex,
  moveSystemRow,
  parseSystemLatex,
  removeSystemRow,
} from './systemEquations';

describe('buildSystemLatex', () => {
  it('builds a two-row system', () => {
    expect(buildSystemLatex(['2x+y=7', 'x-y=2'])).toBe(
      '\\begin{cases}\n' + '2x+y=7 \\\\' + '\n' + 'x-y=2\n' + '\\end{cases}',
    );
  });

  it('builds a three-row system', () => {
    const latex = buildSystemLatex(['a=1', 'b=2', 'c=3']);
    expect(latex).toContain('a=1 \\\\');
    expect(latex).toContain('b=2 \\\\');
    expect(latex).toContain('c=3\n\\end{cases}');
  });

  it('preserves complex row expressions verbatim', () => {
    const rows = ['\\frac{2x}{3}+y^2=-5', '(a-b)\\cdot c \\le 7'];
    const latex = buildSystemLatex(rows);
    expect(latex).toContain('\\frac{2x}{3}+y^2=-5');
    expect(latex).toContain('(a-b)\\cdot c \\le 7');
  });

  it('keeps empty rows as empty equations', () => {
    const latex = buildSystemLatex(['x=1', '', 'y=2']);
    expect(parseSystemLatex(latex)).toEqual(['x=1', '', 'y=2']);
  });
});

describe('parseSystemLatex', () => {
  it('round-trips a built system', () => {
    const rows = ['2x+y=7', 'x-y=2'];
    expect(parseSystemLatex(buildSystemLatex(rows))).toEqual(rows);
  });

  it('parses a single-line cases string', () => {
    expect(parseSystemLatex('\\begin{cases} a=1 \\\\ b=2 \\end{cases}')).toEqual(['a=1', 'b=2']);
  });

  it('tolerates surrounding whitespace', () => {
    expect(parseSystemLatex('  \\begin{cases}\nx=1\n\\end{cases}  ')).toEqual(['x=1']);
  });

  it('drops a trailing empty fragment from a trailing separator', () => {
    expect(parseSystemLatex('\\begin{cases}\nx=1 \\\\\n\\end{cases}')).toEqual(['x=1']);
  });

  it('returns null for non-system latex', () => {
    expect(parseSystemLatex('x=1')).toBeNull();
    expect(parseSystemLatex('\\frac{1}{2}')).toBeNull();
    expect(parseSystemLatex('')).toBeNull();
  });

  it('returns null when cases is embedded in a larger expression', () => {
    expect(parseSystemLatex('y=\\begin{cases} a \\\\ b \\end{cases}+1')).toBeNull();
  });
});

describe('isSystemLatex', () => {
  it('detects systems and rejects plain latex', () => {
    expect(isSystemLatex(buildSystemLatex(['x=1', 'y=2']))).toBe(true);
    expect(isSystemLatex('x=1')).toBe(false);
  });
});

describe('row operations', () => {
  const rows = ['a', 'b', 'c'];

  it('adds a row', () => {
    expect(addSystemRow(['a', 'b'])).toEqual(['a', 'b', '']);
  });

  it('removes a row above the minimum', () => {
    expect(removeSystemRow(rows, 1)).toEqual(['a', 'c']);
  });

  it('refuses to remove below the minimum', () => {
    const two = ['a', 'b'];
    expect(removeSystemRow(two, 0)).toBe(two);
    expect(removeSystemRow(two, 1)).toBe(two);
    expect(SYSTEM_MIN_ROWS).toBe(2);
  });

  it('moves rows up and down', () => {
    expect(moveSystemRow(rows, 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveSystemRow(rows, 1, 1)).toEqual(['a', 'c', 'b']);
  });

  it('ignores out-of-range moves', () => {
    expect(moveSystemRow(rows, 0, -1)).toBe(rows);
    expect(moveSystemRow(rows, 2, 1)).toBe(rows);
    expect(moveSystemRow(rows, 9, 1)).toBe(rows);
  });

  it('clears a single row', () => {
    expect(clearSystemRow(rows, 1)).toEqual(['a', '', 'c']);
  });
});
