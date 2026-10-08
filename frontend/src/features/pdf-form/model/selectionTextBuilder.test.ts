import { describe, it, expect } from 'vitest';
import type { TextPage } from '../api/textLayerClient';
import { buildSelectionText } from './selectionTextBuilder';

let idSeq = 0;

function word(text: string): { id: string; text: string; bbox: { x: number; y: number; width: number; height: number }; confidence: number | null } {
  idSeq += 1;
  return { id: `w${idSeq}`, text, bbox: { x: 0, y: 0, width: 10, height: 10 }, confidence: 0.95 };
}

function pageWithLines(tokenLines: string[][]): { page: TextPage; ids: string[][] } {
  idSeq = 0;
  const ids: string[][] = [];
  const page: TextPage = {
    pageIndex: 0,
    width: 612,
    height: 792,
    coordinateSpace: 'pdf',
    source: 'test.pdf',
    lines: tokenLines.map((tokens, li) => {
      const words = tokens.map((t) => word(t));
      ids.push(words.map((w) => w.id));
      return {
        id: `line-0-${li}`,
        text: tokens.join(' '),
        bbox: { x: 0, y: 0, width: 100, height: 20 },
        words,
      };
    }),
    wordCount: tokenLines.flat().length,
    lineCount: tokenLines.length,
  };
  return { page, ids };
}

describe('selectionTextBuilder (FIX 4.8.2 regression)', () => {
  it('keeps gap token with correct spaces: "This ___ my weekly status update."', () => {
    const { page, ids } = pageWithLines([['This', '___', 'my', 'weekly', 'status', 'update.']]);
    expect(buildSelectionText(page, ids[0])).toBe('This ___ my weekly status update.');
  });

  it('handles double quotes: Add the verb "to be" in the correct form.', () => {
    const { page, ids } = pageWithLines([
      ['Add', 'the', 'verb', '"', 'to', 'be', '"', 'in', 'the', 'correct', 'form.'],
    ]);
    expect(buildSelectionText(page, ids[0])).toBe('Add the verb "to be" in the correct form.');
  });

  it('handles attached quotes: Add the verb "to be" in the correct form.', () => {
    const { page, ids } = pageWithLines([
      ['Add', 'the', 'verb', '"to', 'be"', 'in', 'the', 'correct', 'form.'],
    ]);
    expect(buildSelectionText(page, ids[0])).toBe('Add the verb "to be" in the correct form.');
  });

  it('no space before comma/exclamation: "Hello, world!" (split punctuation)', () => {
    const { page, ids } = pageWithLines([['Hello', ',', 'world', '!']]);
    expect(buildSelectionText(page, ids[0])).toBe('Hello, world!');
  });

  it('no space before comma/exclamation: "Hello, world!" (attached punctuation)', () => {
    const { page, ids } = pageWithLines([['Hello,', 'world!']]);
    expect(buildSelectionText(page, ids[0])).toBe('Hello, world!');
  });

  it('keeps gap token mid-sentence: "Yesterday, the meeting ___ longer than planned."', () => {
    const { page, ids } = pageWithLines([
      ['Yesterday', ',', 'the', 'meeting', '___', 'longer', 'than', 'planned.'],
    ]);
    expect(buildSelectionText(page, ids[0])).toBe('Yesterday, the meeting ___ longer than planned.');
  });

  it('single/double underscore tokens keep spaces', () => {
    const { page, ids } = pageWithLines([['Fill', '_', 'and', '__', 'and', '___', 'now']]);
    expect(buildSelectionText(page, ids[0])).toBe('Fill _ and __ and ___ now');
  });

  it('multi-line selection joins lines with a single space', () => {
    const { page, ids } = pageWithLines([
      ['This', '___', 'my'],
      ['weekly', 'status', 'update.'],
    ]);
    expect(buildSelectionText(page, [...ids[0], ...ids[1]])).toBe('This ___ my weekly status update.');
  });

  it('document order wins over shuffled input id order', () => {
    const { page, ids } = pageWithLines([['a', 'b', 'c']]);
    expect(buildSelectionText(page, [ids[0][2], ids[0][0], ids[0][1]])).toBe('a b c');
  });

  it('composite data-text-word-id values resolve to model words', () => {
    const { page, ids } = pageWithLines([['Hello', ',', 'world', '!']]);
    const composite = ids[0].map((id) => `page:0:word:${id}`);
    expect(buildSelectionText(page, composite)).toBe('Hello, world!');
  });

  it('returns empty string when no word ids match', () => {
    const { page } = pageWithLines([['Hello']]);
    expect(buildSelectionText(page, ['nope'])).toBe('');
    expect(buildSelectionText(page, [])).toBe('');
  });
});
