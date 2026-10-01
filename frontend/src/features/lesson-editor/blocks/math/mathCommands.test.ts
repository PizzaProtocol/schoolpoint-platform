import { describe, expect, it } from 'vitest';
import katex from 'katex';
import {
  SUPPORTED_MATH_COMMANDS,
  allMathCommands,
  autocompleteMathCommands,
  detectCommandToken,
  insertCommandAtCursor,
  leadingCommandName,
  replaceCommandToken,
  searchMathCommands,
} from './mathCommands';

describe('SUPPORTED_MATH_COMMANDS config integrity', () => {
  it('covers the full reference surface (categories and item count)', () => {
    expect(SUPPORTED_MATH_COMMANDS.length).toBeGreaterThanOrEqual(10);
    const total = allMathCommands().length;
    expect(total).toBeGreaterThanOrEqual(50);
  });

  it('every item has a Russian name, an insertable command and a preview', () => {
    for (const category of SUPPORTED_MATH_COMMANDS) {
      expect(category.category.trim().length).toBeGreaterThan(0);
      expect(category.items.length).toBeGreaterThan(0);
      for (const item of category.items) {
        expect(item.name.trim().length).toBeGreaterThan(0);
        expect(item.command.trim().length).toBeGreaterThan(0);
        expect(item.preview.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('every preview actually renders through KaTeX (throwOnError: true)', () => {
    for (const category of SUPPORTED_MATH_COMMANDS) {
      for (const item of category.items) {
        expect(
          () => katex.renderToString(item.preview, { throwOnError: true, displayMode: false }),
          `preview must render: ${item.name} → ${item.preview}`,
        ).not.toThrow();
      }
    }
  });

  it('insertable commands are unique across the whole reference', () => {
    const commands = allMathCommands().map((item) => item.command);
    expect(new Set(commands).size).toBe(commands.length);
  });

  it('Greek letters are only the ones the renderer supports', () => {
    const greek = SUPPORTED_MATH_COMMANDS.find((c) => c.category === 'Греческие буквы');
    expect(greek).toBeDefined();
    const commands = greek!.items.map((item) => item.command);
    for (const expected of ['\\alpha', '\\beta', '\\pi', '\\Delta', '\\Sigma', '\\omega']) {
      expect(commands).toContain(expected);
    }
  });
});

describe('fraction solution templates («Сложение и вычитание дробей»)', () => {
  const category = SUPPORTED_MATH_COMMANDS.find((c) => c.category === 'Сложение и вычитание дробей');

  it('covers the textbook micro-steps: НОЗ, multipliers, expansion, numerator sum/difference', () => {
    expect(category).toBeDefined();
    expect(category!.items.map((item) => item.name)).toEqual([
      'Общий знаменатель (НОЗ)',
      'Дополнительные множители',
      'Приведение к общему знаменателю',
      'Сумма числителей',
      'Разность числителей',
    ]);
  });

  it('renders multipliers as backslash ticks strictly above their numerators, denominator clean', () => {
    const multipliers = category!.items.find((item) => item.name === 'Дополнительные множители')!;
    expect(multipliers.command).toContain(
      '\\frac{\\overset{{\\color{#4ADE80}\\overset{2}{\\backslash}}}{2}}{3}',
    );
    expect(multipliers.command).toContain('\\backslash');
    expect(multipliers.command).not.toContain('\\scriptscriptstyle/');
    expect(multipliers.command).not.toContain('^');
  });

  it('is discoverable by school wording («множители», «знаменатель», «числители», «ноз»)', () => {
    for (const query of ['множители', 'знаменатель', 'числители', 'ноз']) {
      const found = searchMathCommands(query).flatMap((c) => c.items.map((i) => i.name));
      expect(found.length).toBeGreaterThan(0);
    }
    const multipliers = searchMathCommands('множители').flatMap((c) => c.items);
    expect(multipliers.map((i) => i.name)).toContain('Дополнительные множители');
  });

  it('every template insertion lands Tab stops inside editable slots', () => {
    for (const item of category!.items) {
      expect(item.insertion).toBeDefined();
      expect(item.insertionPlaceholders!.length).toBeGreaterThan(0);
      for (const at of item.insertionPlaceholders!) {
        // Caret sits inside an editable slot, never outside the insertion.
        expect(at).toBeGreaterThan(0);
        expect(at).toBeLessThan(item.insertion!.length);
        if (item.name === 'Общий знаменатель (НОЗ)') continue;
        expect(item.insertion![at - 1]).toBe('{');
        expect(item.insertion![at]).toBe('}');
      }
    }
  });

  it('НОЗ template stops land on both denominator slots', () => {
    const noz = category!.items.find((item) => item.name === 'Общий знаменатель (НОЗ)')!;
    expect(noz.insertionPlaceholders).toEqual([11, 13]);
    expect(noz.insertion).toBe('\\text{НОЗ}(, ) = ');
  });
});

describe('searchMathCommands', () => {
  it('empty query returns the full reference', () => {
    const result = searchMathCommands('');
    expect(result).toHaveLength(SUPPORTED_MATH_COMMANDS.length);
    expect(result.flatMap((c) => c.items)).toHaveLength(allMathCommands().length);
  });

  it('finds square roots by Russian keyword', () => {
    const result = searchMathCommands('корень');
    const commands = result.flatMap((c) => c.items).map((i) => i.command);
    expect(commands).toContain('\\sqrt{x}');
    expect(commands).toContain('\\sqrt{x^2+1}');
    expect(commands).toContain('\\sqrt[n]{x}');
  });

  it('finds the same items by Latin alias, case-insensitively', () => {
    const ru = searchMathCommands('корень');
    const en = searchMathCommands('SQRT');
    expect(en.flatMap((c) => c.items).map((i) => i.command)).toEqual(
      ru.flatMap((c) => c.items).map((i) => i.command),
    );
  });

  it('finds fractions and matches the category label too', () => {
    const result = searchMathCommands('дробь');
    expect(result.some((c) => c.category === 'Дроби')).toBe(true);
    expect(result.flatMap((c) => c.items).some((i) => i.command === '\\frac{a}{b}')).toBe(true);
  });

  it('drops categories with zero matches and returns [] for a miss', () => {
    expect(searchMathCommands('zzz-не-существует')).toEqual([]);
    const result = searchMathCommands('корень');
    for (const category of result) {
      expect(category.category === 'Греческие буквы').toBe(false);
    }
  });
});

describe('insertCommandAtCursor', () => {
  it('inserts at the caret in the middle of the text', () => {
    const { text, caret } = insertCommandAtCursor('x+', 1, 1, '^2');
    expect(text).toBe('x^2+');
    expect(caret).toBe(3);
  });

  it('inserts at the end when the caret is at the end', () => {
    const { text, caret } = insertCommandAtCursor('x+', 2, 2, '\\sqrt{x}');
    expect(text).toBe('x+\\sqrt{x}');
    expect(caret).toBe(10);
  });

  it('replaces the selected range', () => {
    const { text } = insertCommandAtCursor('12345', 1, 4, '\\frac{a}{b}');
    expect(text).toBe('1\\frac{a}{b}5');
  });

  it('clamps stale out-of-bounds selections to a safe insert', () => {
    const { text } = insertCommandAtCursor('ab', 10, 10, 'c');
    expect(text).toBe('abc');
    expect(insertCommandAtCursor('ab', 2, 0, 'c').text).toBe('abc');
  });

  it('inserts into an empty field', () => {
    const { text, caret } = insertCommandAtCursor('', 0, 0, 'x^2');
    expect(text).toBe('x^2');
    expect(caret).toBe(3);
  });
});

describe('inline autocomplete — token detection', () => {
  it('detects the backslash-letters token right before the caret', () => {
    expect(detectCommandToken('x + \\sq', 7)).toEqual({ query: 'sq', tokenStart: 4, tokenEnd: 7 });
  });

  it('opens on a bare backslash (empty query)', () => {
    expect(detectCommandToken('x \\', 3)).toEqual({ query: '', tokenStart: 2, tokenEnd: 3 });
  });

  it('detects a token when the caret is in the middle of it', () => {
    expect(detectCommandToken('\\sqrt', 3)).toEqual({ query: 'sq', tokenStart: 0, tokenEnd: 3 });
  });

  it('does not trigger on ordinary text, powers or operators', () => {
    expect(detectCommandToken('hello', 5)).toBeNull();
    expect(detectCommandToken('x^2', 3)).toBeNull();
    expect(detectCommandToken('a+b=c', 5)).toBeNull();
  });

  it('does not trigger on a token without a backslash prefix', () => {
    expect(detectCommandToken('sq', 2)).toBeNull();
  });
});

describe('leadingCommandName', () => {
  it('extracts the first command name of a formula', () => {
    expect(leadingCommandName('\\sqrt{x}')).toBe('sqrt');
    expect(leadingCommandName('x=\\frac{a}{b}')).toBe('frac');
    expect(leadingCommandName('S=\\pi r^2')).toBe('pi');
    expect(leadingCommandName('\\left( \\frac{a}{b} \\right)')).toBe('left');
  });

  it('returns null when there is no LaTeX command', () => {
    expect(leadingCommandName('x^2+bx+c=0')).toBeNull();
    expect(leadingCommandName('')).toBeNull();
  });
});

describe('autocompleteMathCommands', () => {
  it('filters \\sq down to square roots', () => {
    const result = autocompleteMathCommands('sq');
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((item) => leadingCommandName(item.command)?.startsWith('sq'))).toBe(true);
    expect(result.map((item) => item.command)).toContain('\\sqrt{x}');
  });

  it('finds fractions for \\fr', () => {
    const result = autocompleteMathCommands('fr');
    expect(result.map((item) => item.command)).toContain('\\frac{a}{b}');
  });

  it('finds Greek letters for \\alp', () => {
    const result = autocompleteMathCommands('alp');
    expect(result.map((item) => item.command)).toContain('\\alpha');
  });

  it('finds \\infty for \\inf', () => {
    const result = autocompleteMathCommands('inf');
    expect(result.map((item) => item.command)).toContain('\\infty');
  });

  it('ranks exact name matches first', () => {
    const result = autocompleteMathCommands('in');
    expect(result[0]?.command).toBe('\\in');
  });

  it('caps the bare-backslash list and returns [] for an unknown command', () => {
    expect(autocompleteMathCommands('').length).toBeLessThanOrEqual(8);
    expect(autocompleteMathCommands('zzz-не-команда')).toEqual([]);
  });
});

describe('replaceCommandToken', () => {
  it('replaces the typed token and puts the caret inside the braces', () => {
    const { text, caret } = replaceCommandToken('x + \\sq', 4, 7, '\\sqrt{}', 6);
    expect(text).toBe('x + \\sqrt{}');
    expect(caret).toBe(10);
  });

  it('replaces mid-formula without touching the surroundings', () => {
    const { text, caret } = replaceCommandToken('x + \\sq + y', 4, 7, '\\sqrt{}', 6);
    expect(text).toBe('x + \\sqrt{} + y');
    expect(caret).toBe(10);
  });

  it('commands without placeholders put the caret at the end', () => {
    const { text, caret } = replaceCommandToken('\\sq', 0, 3, '\\alpha', 6);
    expect(text).toBe('\\alpha');
    expect(caret).toBe(6);
  });

  it('clamps stale token bounds to a safe replace', () => {
    const { text, caret } = replaceCommandToken('\\sq', 10, 10, '\\alpha', 6);
    expect(text).toBe('\\sq\\alpha');
    expect(caret).toBe(9);
  });
});
