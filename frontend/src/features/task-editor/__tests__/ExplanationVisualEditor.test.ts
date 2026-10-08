import { describe, expect, it } from 'vitest';
import {
  insertBlockAt,
  isGeneratorHeading,
  isSeparatorText,
  isStepMarker,
  moveBlock,
  parseToBlocks,
  reorderBlocksOnDrop,
  serializeBlocks,
  type ExplanationBlock,
} from '../components/ExplanationVisualEditor';

/**
 * Regression: the steps generator (`buildStepsExplanationText`) emits a bare
 * `↓` line before every formula. Those separators must never become blocks
 * (huge empty space) — only content paragraphs flow.
 */
describe('isSeparatorText', () => {
  it('treats bare arrow lines as separators', () => {
    expect(isSeparatorText('↓')).toBe(true);
    expect(isSeparatorText('\n↓\n')).toBe(true);
    expect(isSeparatorText('↓↓')).toBe(true);
    expect(isSeparatorText(' → ')).toBe(true);
  });

  it('treats whitespace-only lines as separators', () => {
    expect(isSeparatorText('   ')).toBe(true);
    expect(isSeparatorText('\n\n')).toBe(true);
  });

  it('keeps real content', () => {
    expect(isSeparatorText('Пошаговое решение:')).toBe(false);
    // Arrow inside meaningful text is content, not a separator.
    expect(isSeparatorText('Стрелка ↓ показывает переход')).toBe(false);
    expect(isSeparatorText('10 + 5 = 15')).toBe(false);
  });
});

describe('isGeneratorHeading', () => {
  it('matches generator boilerplate headings exactly', () => {
    expect(isGeneratorHeading('Пошаговое решение:')).toBe(true);
    expect(isGeneratorHeading('  Пошаговое решение:\n')).toBe(true);
    expect(isGeneratorHeading('Пример 1:')).toBe(true);
    expect(isGeneratorHeading('Пример 12:')).toBe(true);
  });

  it('still matches legacy Формула N: headings (stored before the rename)', () => {
    expect(isGeneratorHeading('Формула 1:')).toBe(true);
    expect(isGeneratorHeading('Формула 12:')).toBe(true);
  });

  it('keeps user text merely mentioning these words', () => {
    expect(isGeneratorHeading('Пошаговое решение')).toBe(false);
    expect(isGeneratorHeading('Моё пошаговое решение:')).toBe(false);
    expect(isGeneratorHeading('Пример 1: сложение дробей')).toBe(false);
    expect(isGeneratorHeading('Формула 1: сложение дробей')).toBe(false);
    expect(isGeneratorHeading('Формула:')).toBe(false);
  });
});

describe('isStepMarker — legacy `Шаг N:` markers', () => {
  it('matches whole-line markers', () => {
    expect(isStepMarker('Шаг 1:')).toBe(true);
    expect(isStepMarker('  Шаг 12:  ')).toBe(true);
  });

  it('rejects anything that is not exactly a marker line', () => {
    expect(isStepMarker('Шаг:')).toBe(false);
    expect(isStepMarker('Шаг 1: находим знаменатель')).toBe(false);
    expect(isStepMarker('шаг 1:')).toBe(false);
    expect(isStepMarker('Пример 1:')).toBe(false);
  });
});

/* ── Fixtures ──────────────────────────────────────────────────────── */

let seq = 0;
function formula(text: string, display = false): ExplanationBlock {
  seq += 1;
  return { id: `f${seq}`, kind: 'formula', text, display };
}
function text(textValue: string): ExplanationBlock {
  seq += 1;
  return { id: `t${seq}`, kind: 'text', text: textValue, display: false };
}

function kinds(blocks: ExplanationBlock[]): string[] {
  return blocks.map((block) => block.kind);
}

/* ── Parsing: one free flow ────────────────────────────────────────── */

describe('parseToBlocks — free textbook flow', () => {
  it('alternates text paragraphs and formulas in document order', () => {
    const blocks = parseToBlocks(
      'Приводим к общему знаменателю\n$$\\frac{2\\times2}{3\\times2}$$\nУмножаем числитель и знаменатель\n$$\\frac{4}{6}$$',
    );
    expect(kinds(blocks)).toEqual(['text', 'formula', 'text', 'formula']);
    expect(blocks[0]!.text).toBe('Приводим к общему знаменателю');
    expect(blocks[1]).toMatchObject({ kind: 'formula', text: '\\frac{2\\times2}{3\\times2}', display: true });
    expect(blocks[3]).toMatchObject({ kind: 'formula', text: '\\frac{4}{6}' });
  });

  it('drops generator ↓ separators and headings; formulas keep flowing', () => {
    const blocks = parseToBlocks('Пошаговое решение:\n$10/2 + 10/2$\n↓\n$\\frac{10+10}{2}$\n↓\n$10$');
    expect(kinds(blocks)).toEqual(['formula', 'formula', 'formula']);
    expect(blocks.map((b) => b.text)).toEqual(['10/2 + 10/2', '\\frac{10+10}{2}', '10']);
  });

  it('drops legacy `Шаг N:` markers: their content flows, markers vanish', () => {
    const blocks = parseToBlocks('Шаг 1:\nНаходим общий знаменатель\n$$\\frac{2\\times2}{3\\times2}$$\nШаг 2:\nСкладываем\n$b$');
    expect(kinds(blocks)).toEqual(['text', 'formula', 'text', 'formula']);
    expect(blocks.map((b) => b.text)).toEqual([
      'Находим общий знаменатель',
      '\\frac{2\\times2}{3\\times2}',
      'Складываем',
      'b',
    ]);
  });

  it('empty / whitespace-only explanation yields no blocks (empty state)', () => {
    expect(parseToBlocks('')).toEqual([]);
    expect(parseToBlocks('  \n ')).toEqual([]);
  });

  it('fraction micro-step insert flows as captions + formulas (incl. НОЗ and short-tick marks)', () => {
    const inserted =
      'Исходное выражение:\n$2/3 + 1/2$\n' +
      'Находим наименьший общий знаменатель:\n$\\text{НОЗ}(3, 2) = 6$\n' +
      'Дополнительные множители:\n$\\frac{2{\\color{#4ADE80}\\overset{2}{\\scriptscriptstyle/}}}{3} + \\frac{1{\\color{#4ADE80}\\overset{3}{\\scriptscriptstyle/}}}{2}$\n' +
      'Приводим к общему знаменателю:\n$\\frac{2\\times2+1\\times3}{6}$\n' +
      'Вычисляем числители:\n$\\frac{4}{6} + \\frac{3}{6}$\n' +
      'Складываем числители:\n$\\frac{4+3}{6}$\n$\\frac{7}{6}$';
    const blocks = parseToBlocks(inserted);
    expect(kinds(blocks)).toEqual([
      'text', 'formula', 'text', 'formula', 'text', 'formula', 'text', 'formula',
      'text', 'formula', 'text', 'formula', 'formula',
    ]);
    // The short-tick mark line stays ONE formula block (round-trips).
    expect(blocks[5]).toMatchObject({
      kind: 'formula',
      text: '\\frac{2{\\color{#4ADE80}\\overset{2}{\\scriptscriptstyle/}}}{3} + \\frac{1{\\color{#4ADE80}\\overset{3}{\\scriptscriptstyle/}}}{2}',
    });
    expect(serializeBlocks(blocks)).toBe(inserted);
  });
});

/* ── Serialization ─────────────────────────────────────────────────── */

describe('serializeBlocks', () => {
  it('writes the flow without any markers', () => {
    expect(
      serializeBlocks([text('Приводим к общему знаменателю'), formula('a'), text('Умножаем'), formula('b')]),
    ).toBe('Приводим к общему знаменателю\n$a$\nУмножаем\n$b$');
  });

  it('keeps display math in `$$…$$` and inline math in `$…$`', () => {
    expect(serializeBlocks([formula('\\frac{1}{2}', true)])).toBe('$$\\frac{1}{2}$$');
    expect(serializeBlocks([formula('x^2', false)])).toBe('$x^2$');
  });

  it('never persists empty blocks (no litter)', () => {
    expect(serializeBlocks([text('   '), formula('')])).toBe('');
    expect(serializeBlocks([text('   '), formula('a'), formula('')])).toBe('$a$');
  });

  it('migrates legacy marker strings into the marker-free flow and stays stable', () => {
    const legacy = 'Шаг 1:\n$a$\nШаг 2:\nПояснение\n$b$';
    const once = serializeBlocks(parseToBlocks(legacy));
    expect(once).toBe('$a$\nПояснение\n$b$');
    expect(once).not.toContain('Шаг');
    // Second pass must not change anything (idempotent migration).
    expect(serializeBlocks(parseToBlocks(once))).toBe(once);
  });

  it('round-trips generator output into a clean flow', () => {
    const legacy = 'Пошаговое решение:\n$10/2+10/2$\n↓\n$\\frac{20}{2}$\n↓\n$10$';
    const once = serializeBlocks(parseToBlocks(legacy));
    expect(once).toBe('$10/2+10/2$\n$\\frac{20}{2}$\n$10$');
    expect(serializeBlocks(parseToBlocks(once))).toBe(once);
  });
});

/* ── Reorder: every block moves ────────────────────────────────────── */

describe('moveBlock — ↑/↓ reorder path for every block', () => {
  const blocks: ExplanationBlock[] = [formula('1+1'), text('Комментарий'), formula('2')];

  it('moves text and formulas up and down', () => {
    expect(moveBlock(blocks, blocks[1]!.id, -1).map((b) => b.id)).toEqual([
      blocks[1]!.id, blocks[0]!.id, blocks[2]!.id,
    ]);
    expect(moveBlock(blocks, blocks[0]!.id, 1).map((b) => b.id)).toEqual([
      blocks[1]!.id, blocks[0]!.id, blocks[2]!.id,
    ]);
  });

  it('is a no-op at the edges and for unknown ids', () => {
    expect(moveBlock(blocks, blocks[0]!.id, -1)).toBe(blocks);
    expect(moveBlock(blocks, blocks[2]!.id, 1)).toBe(blocks);
    expect(moveBlock(blocks, 'nope', 1)).toBe(blocks);
  });

  it('does not mutate the input array', () => {
    const before = blocks.map((b) => b.id);
    moveBlock(blocks, blocks[1]!.id, -1);
    expect(blocks.map((b) => b.id)).toEqual(before);
  });
});

describe('insertBlockAt — contextual insert', () => {
  it('inserts a text explanation between two formulas (textbook flow)', () => {
    const blocks = parseToBlocks('$$\\frac{2}{3}$$\n$$\\frac{4}{6}$$');
    const next = insertBlockAt(blocks, 1, 'text');
    expect(kinds(next)).toEqual(['formula', 'text', 'formula']);
    const filled = next.map((b) => (b.kind === 'text' && b.text === '' ? { ...b, text: 'Доп. множители' } : b));
    expect(serializeBlocks(filled)).toBe('$$\\frac{2}{3}$$\nДоп. множители\n$$\\frac{4}{6}$$');
  });

  it('clamps out-of-range indexes', () => {
    const blocks = parseToBlocks('$a$');
    expect(insertBlockAt(blocks, 99, 'formula')).toHaveLength(2);
    expect(insertBlockAt(blocks, -5, 'text')).toHaveLength(2);
    expect(insertBlockAt(blocks, -5, 'text')[0]!.kind).toBe('text');
  });
});

describe('reorderBlocksOnDrop — every block drags', () => {
  const blocks: ExplanationBlock[] = [formula('1+1'), text('Комментарий'), formula('2')];
  const [first, second, third] = blocks as [ExplanationBlock, ExplanationBlock, ExplanationBlock];

  it('moves any block above/below any other block', () => {
    expect(reorderBlocksOnDrop(blocks, second.id, first.id).map((b) => b.id)).toEqual([
      second.id, first.id, third.id,
    ]);
    expect(reorderBlocksOnDrop(blocks, first.id, third.id).map((b) => b.id)).toEqual([
      second.id, third.id, first.id,
    ]);
  });

  it('is a no-op without a target, on self-drop, or for unknown ids', () => {
    expect(reorderBlocksOnDrop(blocks, second.id, null)).toBe(blocks);
    expect(reorderBlocksOnDrop(blocks, second.id, second.id)).toBe(blocks);
    expect(reorderBlocksOnDrop(blocks, 'nope', first.id)).toBe(blocks);
    expect(reorderBlocksOnDrop(blocks, second.id, 'nope')).toBe(blocks);
  });

  it('does not mutate the input array', () => {
    const before = blocks.map((b) => b.id);
    reorderBlocksOnDrop(blocks, second.id, first.id);
    expect(blocks.map((b) => b.id)).toEqual(before);
  });
});
