import { describe, expect, it } from 'vitest';
import {
  buildMathExamples,
  clearUnavailableExampleSections,
  joinExplanationSections,
  mathExampleIndexOf,
  pruneExplanationSections,
  setExampleSection,
  setGeneralSection,
  splitExplanationSections,
} from '../components/explanationSections';
import type { ContentBlock } from '../../questions/types/Question';

describe('splitExplanationSections', () => {
  it('returns everything as general when no markers exist (legacy text)', () => {
    const sections = splitExplanationSections('Моё объяснение\n$10+5$');
    expect(sections.general).toBe('Моё объяснение\n$10+5$');
    expect(sections.byExample.size).toBe(0);
  });

  it('splits general + per-example sections by markers', () => {
    const sections = splitExplanationSections(
      'Общая подводка\n\nПример 1:\n$1+1$\n\nПример 2:\n$2+2$',
    );
    expect(sections.general).toBe('Общая подводка\n');
    expect(sections.byExample.get(1)).toBe('$1+1$\n');
    expect(sections.byExample.get(2)).toBe('$2+2$');
  });

  it('keeps orphan markers (unknown positions) instead of destroying them', () => {
    const sections = splitExplanationSections('Текст\n\nПример 9:\n$9$');
    expect(sections.byExample.get(9)).toBe('$9$');
  });

  it('merges duplicated markers for the same position', () => {
    const sections = splitExplanationSections('Пример 1:\n$a$\nПример 1:\n$b$');
    expect(sections.byExample.get(1)).toContain('$a$');
    expect(sections.byExample.get(1)).toContain('$b$');
  });

  it('ignores marker-like text that is not a whole line', () => {
    const sections = splitExplanationSections('См. Пример 1: выше\n$x$');
    expect(sections.byExample.size).toBe(0);
    expect(sections.general).toContain('См. Пример 1: выше');
  });

  it('still parses legacy Формула N: markers (stored before the rename)', () => {
    const sections = splitExplanationSections(
      'Общая подводка\n\nФормула 1:\n$1+1$\n\nФормула 2:\n$2+2$',
    );
    expect(sections.general).toBe('Общая подводка\n');
    expect(sections.byExample.get(1)).toBe('$1+1$\n');
    expect(sections.byExample.get(2)).toBe('$2+2$');
  });

  it('re-emits legacy markers as Пример N: on the next write (self-migrating)', () => {
    const next = setExampleSection('Общее\n\nФормула 1:\n$a$', 2, '$b$');
    expect(next).toContain('Пример 1:\n$a$');
    expect(next).toContain('Пример 2:\n$b$');
    expect(next).not.toContain('Формула');
  });
});

describe('joinExplanationSections', () => {
  it('round-trips split output without data loss', () => {
    const raw = 'Общая подводка\n\nПример 1:\n$1+1$\n\nПример 2:\n$2+2$\n\nПример 9:\n$9$';
    const joined = joinExplanationSections(splitExplanationSections(raw));
    expect(splitExplanationSections(joined)).toEqual(splitExplanationSections(raw));
  });

  it('skips empty bodies and trims whitespace', () => {
    expect(joinExplanationSections({ general: '  ', byExample: new Map() })).toBe('');
    expect(
      joinExplanationSections({ general: '', byExample: new Map([[1, '  \n ']]) }),
    ).toBe('');
  });

  it('orders sections numerically', () => {
    const joined = joinExplanationSections({
      general: '',
      byExample: new Map([[2, '$b$'], [1, '$a$']]),
    });
    expect(joined.indexOf('Пример 1:')).toBeLessThan(joined.indexOf('Пример 2:'));
  });
});

describe('setExampleSection / setGeneralSection', () => {
  it('writes one section without touching the rest', () => {
    const next = setExampleSection('Общее\n\nПример 1:\n$a$', 2, '$b$');
    expect(next).toContain('Общее');
    expect(next).toContain('Пример 1:\n$a$');
    expect(next).toContain('Пример 2:\n$b$');
  });

  it('empty body removes the marker', () => {
    const next = setExampleSection('Пример 1:\n$a$', 1, '  ');
    expect(next).not.toContain('Пример 1:');
    expect(next).not.toContain('$a$');
  });

  it('setGeneralSection replaces only the general slice', () => {
    const next = setGeneralSection('Старое\n\nПример 1:\n$a$', 'Новое');
    expect(next).toContain('Новое');
    expect(next).not.toContain('Старое');
    expect(next).toContain('Пример 1:\n$a$');
  });
});

describe('buildMathExamples', () => {
  const blocks: ContentBlock[] = [
    { type: 'text', id: 't1', value: 'Условие' },
    { type: 'math', id: 'm1', latex: '1+1=' },
    { type: 'math', id: 'm2', latex: '2+2=' },
  ];

  it('numbers math blocks in canvas order, joining insights where present', () => {
    const examples = buildMathExamples(blocks, {
      m1: { analysis: { status: 'ok' } as never, anchored: true },
    });
    expect(examples).toHaveLength(2);
    expect(examples[0]).toMatchObject({ blockId: 'm1', index: 1, latex: '1+1=', anchored: true });
    expect(examples[0]!.analysis).not.toBeNull();
    // No insight yet (no `=`) — still a target for manual explanations.
    expect(examples[1]).toMatchObject({ blockId: 'm2', index: 2, latex: '2+2=', anchored: false });
    expect(examples[1]!.analysis).toBeNull();
  });

  it('returns empty list without math blocks', () => {
    expect(buildMathExamples([{ type: 'text', id: 't', value: 'x' }], {})).toEqual([]);
  });
});

describe('mathExampleIndexOf — inverse of buildMathExamples (id → section number)', () => {
  const blocks: ContentBlock[] = [
    { type: 'text', id: 't1', value: 'Условие' },
    { type: 'math', id: 'm1', latex: '1+1=' },
    { type: 'text', id: 't2', value: 'между' },
    { type: 'math', id: 'm2', latex: '2+2=' },
  ];

  it('returns the 1-based position among math blocks only', () => {
    expect(mathExampleIndexOf(blocks, 'm1')).toBe(1);
    expect(mathExampleIndexOf(blocks, 'm2')).toBe(2);
  });

  it('returns null for a non-math block and for an unknown id', () => {
    expect(mathExampleIndexOf(blocks, 't1')).toBeNull();
    expect(mathExampleIndexOf(blocks, 'nope')).toBeNull();
  });

  it('agrees with buildMathExamples positions', () => {
    const built = buildMathExamples(blocks, {});
    for (const example of built) {
      expect(mathExampleIndexOf(blocks, example.blockId)).toBe(example.index);
    }
  });
});

/* The invalidation half of the generated-steps lifecycle: a `Пример N:` body is
   valid ONLY while the N-th math block can still produce steps. */
describe('clearUnavailableExampleSections', () => {
  const both = 'Общий текст\n\nПример 1:\n$10$\n\nПример 2:\n$20$';

  it('keeps everything when every example can still produce steps', () => {
    const next = clearUnavailableExampleSections(both, [
      { index: 1, available: true },
      { index: 2, available: true },
    ]);
    expect(next).toBe(both);
  });

  it('clears the section of a formula that lost its `=`', () => {
    const next = clearUnavailableExampleSections(both, [
      { index: 1, available: false },
      { index: 2, available: true },
    ]);
    expect(next).not.toContain('Пример 1:');
    expect(next).not.toContain('$10$');
    // The other example and the unbound general text are untouched.
    expect(next).toContain('Пример 2:\n$20$');
    expect(next).toContain('Общий текст');
  });

  it('clears every unfounded section at once', () => {
    const next = clearUnavailableExampleSections(both, [
      { index: 1, available: false },
      { index: 2, available: false },
    ]);
    // No empty container / orphan marker is left behind — only the general text.
    expect(next).toBe('Общий текст');
  });

  it('preserves independent user text in the general section (requirement 8)', () => {
    const next = clearUnavailableExampleSections('Моё пояснение\n\nПример 1:\n$10$', [
      { index: 1, available: false },
    ]);
    expect(next).toBe('Моё пояснение');
  });

  it('is a no-op when the target section is already empty (requirement: no error)', () => {
    const raw = 'Общий текст';
    expect(clearUnavailableExampleSections(raw, [{ index: 1, available: false }])).toBe(raw);
  });

  it('is a no-op for an empty availability list', () => {
    expect(clearUnavailableExampleSections(both, [])).toBe(both);
  });

  it('leaves a legacy explanation with no markers untouched', () => {
    // No `Пример N:` markers → nothing is bound to any math block; the text is
    // the general section and must never be dropped by the math lifecycle.
    const legacy = 'Просто текст без маркеров';
    expect(clearUnavailableExampleSections(legacy, [{ index: 1, available: false }])).toBe(legacy);
  });

  it('preserves markers of positions nobody reports (never silently destroyed)', () => {
    const withUnknown = 'Пример 1:\n$10$\n\nПример 7:\n$70$';
    const next = clearUnavailableExampleSections(withUnknown, [{ index: 1, available: false }]);
    expect(next).toBe('Пример 7:\n$70$');
  });
});

describe('pruneExplanationSections', () => {
  const both = 'Общий текст\n\nПример 1:\n$10$\n\nПример 2:\n$20$\n\nПример 3:\n$30$';

  it('keeps everything when all sections are still active', () => {
    const next = pruneExplanationSections(both, [1, 2, 3]);
    expect(next).toBe(both);
  });

  it('drops the section of a deleted example, keeping the others', () => {
    const next = pruneExplanationSections(both, [1, 3]);
    expect(next).toContain('Общий текст');
    expect(next).toContain('Пример 1:\n$10$');
    expect(next).toContain('Пример 3:\n$30$');
    expect(next).not.toContain('Пример 2:');
    expect(next).not.toContain('$20$');
  });

  it('drops every example section when nothing is active', () => {
    const next = pruneExplanationSections(both, []);
    expect(next).toBe('Общий текст');
  });

  it('preserves the general (unbound) section', () => {
    const next = pruneExplanationSections(both, [2]);
    expect(next).toContain('Общий текст');
    expect(next).toContain('Пример 2:\n$20$');
    expect(next).not.toContain('Пример 1:');
    expect(next).not.toContain('Пример 3:');
  });

  it('is a no-op for an explanation with no markers', () => {
    const legacy = 'Просто текст без маркеров';
    expect(pruneExplanationSections(legacy, [1])).toBe(legacy);
  });

  it('never destroys orphan markers of unknown positions', () => {
    const withUnknown = 'Пример 1:\n$10$\n\nПример 7:\n$70$';
    const next = pruneExplanationSections(withUnknown, [1]);
    expect(next).toBe('Пример 1:\n$10$');
  });
});
