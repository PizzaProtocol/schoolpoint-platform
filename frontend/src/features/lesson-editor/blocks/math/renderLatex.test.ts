import { describe, it, expect } from 'vitest';
import { normalizeDisplayLatex, renderLatex } from './renderLatex';

/**
 * Regression: legacy stored formulas with a literal `*` must render explicit
 * multiplication as `\cdot` — without touching `\ast`, escaped asterisks,
 * text-command arguments, or the stored value itself (display-only).
 *
 * Critical: `\cdot` must always be followed by a separator. `a*b` → `a\cdotb`
 * is parsed by KaTeX as the single unknown command `\cdotb` and renders as a
 * red ParseError — this was the production bug.
 */
describe('normalizeDisplayLatex', () => {
  it.each([
    ['a*b', 'a\\cdot b'],
    ['x^m*x^n', 'x^m\\cdot x^n'],
    ['3*(-2)', '3\\cdot (-2)'],
    ['a*5', 'a\\cdot 5'],
    ['a*\\frac{1}{2}', 'a\\cdot \\frac{1}{2}'],
    ['a*\\sqrt{x}', 'a\\cdot \\sqrt{x}'],
    ['a*b*c', 'a\\cdot b\\cdot c'],
    ['3a^2b * (-2) * a^3 * 5b^4', '3a^2b \\cdot (-2) \\cdot a^3 \\cdot 5b^4'],
  ])('normalizes %s → %s', (input, expected) => {
    expect(normalizeDisplayLatex(input)).toBe(expected);
  });

  it('produces exactly one separator after \\cdot regardless of input spacing', () => {
    expect(normalizeDisplayLatex('a * b')).toBe('a \\cdot b');
    // Pre-* whitespace is preserved verbatim (harmless in LaTeX); the
    // separator after \cdot is always exactly one space.
    expect(normalizeDisplayLatex('a  *  b')).toBe('a  \\cdot b');
    expect(normalizeDisplayLatex('a *\n b')).toBe('a \\cdot b');
  });

  it('handles operands closed by groups: fractions, braces, parens', () => {
    expect(normalizeDisplayLatex('\\frac{1}{2}*x')).toBe('\\frac{1}{2}\\cdot x');
    expect(normalizeDisplayLatex('(a+b)*c')).toBe('(a+b)\\cdot c');
    expect(normalizeDisplayLatex('x^{2}*3')).toBe('x^{2}\\cdot 3');
    expect(normalizeDisplayLatex('\\sqrt{x}*a')).toBe('\\sqrt{x}\\cdot a');
  });

  it('leaves \\cdot, \\times, × and \\ast untouched', () => {
    expect(normalizeDisplayLatex('3 \\cdot (-2) \\cdot 5 = -30')).toBe('3 \\cdot (-2) \\cdot 5 = -30');
    expect(normalizeDisplayLatex('a \\times b')).toBe('a \\times b');
    expect(normalizeDisplayLatex('a × b')).toBe('a × b');
    expect(normalizeDisplayLatex('a \\ast b')).toBe('a \\ast b');
  });

  it('does not touch escaped asterisks or text-command arguments', () => {
    expect(normalizeDisplayLatex('a \\* b')).toBe('a \\* b');
    expect(normalizeDisplayLatex('\\text{2*3} + x')).toBe('\\text{2*3} + x');
    expect(normalizeDisplayLatex('\\mathrm{a*b} * c')).toBe('\\mathrm{a*b} \\cdot c');
  });

  it('leaves malformed stars without operands on both sides unchanged', () => {
    expect(normalizeDisplayLatex('* 2')).toBe('* 2');
    expect(normalizeDisplayLatex('2 *')).toBe('2 *');
    expect(normalizeDisplayLatex('2 ** 3')).toBe('2 ** 3');
    expect(normalizeDisplayLatex('2 * = 3')).toBe('2 * = 3');
  });
});

describe('renderLatex with normalized multiplication', () => {
  /** KaTeX renders \cdot as the ⋅ (U+22C5) glyph inside a .mop span. */
  function expectCleanRender(latex: string): string {
    const html = renderLatex(latex);
    expect(html).not.toBeNull();
    expect(html).toContain('⋅');
    // No KaTeX error markup and no merged command names like \cdota/\cdotb.
    expect(html).not.toContain('katex-error');
    expect(html).not.toContain('ParseError');
    expect(html).not.toMatch(/cdot[a-z]/i);
    return html!;
  }

  it('renders a*b as a clean cdot, not the unknown command \\cdotb', () => {
    expectCleanRender('a*b');
  });

  it('renders the original problem formula without errors', () => {
    const html = expectCleanRender('3a^2b * (-2) * a^3 * 5b^4');
    // Three multiplication operators → three ⋅ glyphs.
    expect(html.match(/⋅/g)).toHaveLength(3);
  });

  it('renders variables, numbers, parens, fractions and roots after \\cdot', () => {
    expectCleanRender('x^m*x^n');
    expectCleanRender('3*(-2)');
    expectCleanRender('a*5');
    expectCleanRender('a*\\frac{1}{2}');
    expectCleanRender('\\sqrt{x}*a');
    expectCleanRender('a*b*c');
  });

  it('still renders \\times and \\ast as their own symbols', () => {
    const times = renderLatex('a \\times b');
    expect(times).not.toBeNull();
    expect(times).not.toContain('katex-error');
    expect(times).toContain('×');
    const ast = renderLatex('a \\ast b');
    expect(ast).not.toBeNull();
    expect(ast).not.toContain('katex-error');
  });
});
