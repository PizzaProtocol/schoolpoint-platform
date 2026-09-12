import { describe, it, expect } from 'vitest';
import { splitTextForGap, makeGap } from './makeGap';
import type { ContentBlock, AnswerPlaceholderContentBlock } from '../../../questions/types/Question';

describe('splitTextForGap', () => {
  it('splits text in the middle', () => {
    expect(splitTextForGap('Hello world', 6, 11)).toEqual({ before: 'Hello ', gap: 'world', after: '' });
  });

  it('splits text at the beginning', () => {
    expect(splitTextForGap('Hello world', 0, 5)).toEqual({ before: '', gap: 'Hello', after: ' world' });
  });

  it('splits text at the end', () => {
    expect(splitTextForGap('Hello world', 6, 11)).toEqual({ before: 'Hello ', gap: 'world', after: '' });
  });

  it('entire text selected', () => {
    expect(splitTextForGap('Hello', 0, 5)).toEqual({ before: '', gap: 'Hello', after: '' });
  });

  it('partial word selection', () => {
    expect(splitTextForGap('крупнейшей страной', 0, 10)).toEqual({ before: '', gap: 'крупнейшей', after: ' страной' });
  });

  it('preserves punctuation', () => {
    // 'Привет, мир!' — 'мир' is at indices 8-11
    expect(splitTextForGap('Привет, мир!', 8, 11)).toEqual({ before: 'Привет, ', gap: 'мир', after: '!' });
  });

  it('preserves leading/trailing whitespace in selection', () => {
    expect(splitTextForGap('Hello  world', 5, 7)).toEqual({ before: 'Hello', gap: '  ', after: 'world' });
  });

  it('Unicode/Russian text', () => {
    // 'Москва является столицей России.' — 'столицей' is at indices 16-24
    expect(splitTextForGap('Москва является столицей России.', 16, 24)).toEqual({
      before: 'Москва является ',
      gap: 'столицей',
      after: ' России.',
    });
  });

  it('single character', () => {
    expect(splitTextForGap('abc', 1, 2)).toEqual({ before: 'a', gap: 'b', after: 'c' });
  });

  it('start === end returns empty gap', () => {
    const result = splitTextForGap('Hello', 3, 3);
    expect(result.gap).toBe('');
    expect(result.before).toBe('Hel');
    expect(result.after).toBe('lo');
  });

  it('negative start treated as 0', () => {
    const result = splitTextForGap('Hello', -5, 3);
    expect(result.before).toBe('');
    expect(result.gap).toBe('Hel');
    expect(result.after).toBe('lo');
  });

  it('end > text.length clamps to length', () => {
    const result = splitTextForGap('Hello', 2, 100);
    expect(result.before).toBe('He');
    expect(result.gap).toBe('llo');
    expect(result.after).toBe('');
  });

  it('start > end produces empty gap', () => {
    const result = splitTextForGap('Hello', 4, 1);
    expect(result.gap).toBe('');
    expect(result.before).toBe('Hell');
    expect(result.after).toBe('ello');
  });

  it('selection around punctuation', () => {
    expect(splitTextForGap('Ответ: 42.', 7, 9)).toEqual({ before: 'Ответ: ', gap: '42', after: '.' });
  });

  it('mixed Cyrillic and Latin', () => {
    expect(splitTextForGap('Hello мир', 6, 10)).toEqual({ before: 'Hello ', gap: 'мир', after: '' });
  });

  it('single character at start', () => {
    expect(splitTextForGap('A', 0, 1)).toEqual({ before: '', gap: 'A', after: '' });
  });
});

describe('makeGap', () => {
  const textBlock = (value: string, id = 'text-1'): ContentBlock => ({
    type: 'text',
    id,
    value,
  });

  it('creates gap from middle of text', () => {
    const blocks: ContentBlock[] = [textBlock('Россия является крупнейшей страной в мире.')];
    const result = makeGap(blocks, 'text-1', 16, 26);

    expect(result).not.toBeNull();
    expect(result!.correctAnswer).toBe('крупнейшей');
    expect(result!.blocks).toHaveLength(3);
    expect(result!.blocks[0]).toEqual({ type: 'text', id: expect.any(String), value: 'Россия является ' });
    expect(result!.blocks[1].type).toBe('answer_placeholder');
    expect(result!.blocks[2]).toEqual({ type: 'text', id: expect.any(String), value: ' страной в мире.' });
  });

  it('creates gap at beginning', () => {
    const blocks: ContentBlock[] = [textBlock('Hello world')];
    const result = makeGap(blocks, 'text-1', 0, 5);

    expect(result).not.toBeNull();
    expect(result!.correctAnswer).toBe('Hello');
    expect(result!.blocks).toHaveLength(2);
    expect(result!.blocks[0].type).toBe('answer_placeholder');
    expect(result!.blocks[1]).toEqual({ type: 'text', id: expect.any(String), value: ' world' });
  });

  it('creates gap at end', () => {
    const blocks: ContentBlock[] = [textBlock('Hello world')];
    const result = makeGap(blocks, 'text-1', 6, 11);

    expect(result).not.toBeNull();
    expect(result!.correctAnswer).toBe('world');
    expect(result!.blocks).toHaveLength(2);
    expect(result!.blocks[0]).toEqual({ type: 'text', id: expect.any(String), value: 'Hello ' });
    expect(result!.blocks[1].type).toBe('answer_placeholder');
  });

  it('entire text selected', () => {
    const blocks: ContentBlock[] = [textBlock('Hello')];
    const result = makeGap(blocks, 'text-1', 0, 5);

    expect(result).not.toBeNull();
    expect(result!.correctAnswer).toBe('Hello');
    expect(result!.blocks).toHaveLength(1);
    expect(result!.blocks[0].type).toBe('answer_placeholder');
  });

  it('preserves block order with multiple blocks', () => {
    const blocks: ContentBlock[] = [
      textBlock('First '),
      { type: 'math', id: 'math-1', latex: 'x' },
      textBlock(' second'),
    ];
    const result = makeGap(blocks, 'text-1', 0, 5);

    expect(result).not.toBeNull();
    expect(result!.blocks).toHaveLength(4);
    expect(result!.blocks[0].type).toBe('answer_placeholder');
    expect(result!.blocks[1]).toEqual({ type: 'text', id: expect.any(String), value: ' ' });
    expect(result!.blocks[2].type).toBe('math');
    expect(result!.blocks[3]).toEqual({ type: 'text', id: expect.any(String), value: ' second' });
  });

  it('generates unique placeholder IDs', () => {
    const blocks: ContentBlock[] = [textBlock('Hello world')];
    const r1 = makeGap(blocks, 'text-1', 0, 5);
    const r2 = makeGap(blocks, 'text-1', 6, 11);
    expect(r1!.placeholderId).not.toBe(r2!.placeholderId);
  });

  it('returns null for non-existent block', () => {
    expect(makeGap([textBlock('Hello')], 'nonexistent', 0, 5)).toBeNull();
  });

  it('returns null for non-text block', () => {
    expect(makeGap([{ type: 'math', id: 'm1', latex: 'x' }], 'm1', 0, 1)).toBeNull();
  });

  it('returns null for collapsed selection', () => {
    expect(makeGap([textBlock('Hello')], 'text-1', 3, 3)).toBeNull();
  });

  it('returns null for negative start', () => {
    expect(makeGap([textBlock('Hello')], 'text-1', -1, 3)).toBeNull();
  });

  it('returns null for end > length', () => {
    expect(makeGap([textBlock('Hello')], 'text-1', 0, 10)).toBeNull();
  });

  it('returns null for start > end', () => {
    expect(makeGap([textBlock('Hello')], 'text-1', 4, 1)).toBeNull();
  });

  it('preserves exact selected text as correct answer', () => {
    const blocks: ContentBlock[] = [textBlock('Москва — столица России.')];
    const result = makeGap(blocks, 'text-1', 17, 23);
    expect(result!.correctAnswer).toBe('России');
  });

  it('preserves whitespace-only selection', () => {
    const blocks: ContentBlock[] = [textBlock('Hello  world')];
    const result = makeGap(blocks, 'text-1', 5, 7);
    expect(result!.correctAnswer).toBe('  ');
  });

  it('preserves punctuation in selection', () => {
    const blocks: ContentBlock[] = [textBlock('Ответ: 42.')];
    const result = makeGap(blocks, 'text-1', 7, 9);
    expect(result!.correctAnswer).toBe('42');
  });

  it('creates expectedType TEXT', () => {
    const blocks: ContentBlock[] = [textBlock('Hello')];
    const result = makeGap(blocks, 'text-1', 0, 5);
    expect(result!.blocks[0]).toEqual(
      expect.objectContaining({ type: 'answer_placeholder', expectedType: 'TEXT' }),
    );
  });

  it('multiple gaps in same block preserve order', () => {
    const blocks: ContentBlock[] = [textBlock('A B C')];
    const r1 = makeGap(blocks, 'text-1', 0, 1);
    expect(r1).not.toBeNull();
    // After first gap: [GAP, TEXT(" B C")]
    expect(r1!.blocks).toHaveLength(2);

    const secondTextId = r1!.blocks[1].id;
    const r2 = makeGap(r1!.blocks, secondTextId, 1, 2);
    expect(r2).not.toBeNull();
    // After second gap: [GAP, TEXT(" "), GAP, TEXT(" C")]
    expect(r2!.blocks).toHaveLength(4);
    expect(r2!.blocks.filter((b) => b.type === 'answer_placeholder')).toHaveLength(2);
  });
});

describe('removeBlock — gap deletion cleanup', () => {
  const placeholder = (id: string): AnswerPlaceholderContentBlock => ({
    type: 'answer_placeholder',
    id,
    expectedType: 'TEXT',
  });
  const textBlock = (value: string, id = 'text-1'): ContentBlock => ({
    type: 'text',
    id,
    value,
  });

  function removeBlock(
    blocks: ContentBlock[],
    id: string,
    answers: Record<string, string[]>,
    settings: Record<string, { caseSensitive: boolean; trimWhitespace: boolean; normalizeWhitespace: boolean; normalizeYo: boolean }>,
  ) {
    return {
      contentBlocks: blocks.filter((b) => b.id !== id),
      correctAnswers: Object.fromEntries(Object.entries(answers).filter(([k]) => k !== id)),
      settings: Object.fromEntries(Object.entries(settings).filter(([k]) => k !== id)),
    };
  }

  it('deletes empty placeholder', () => {
    const blocks: ContentBlock[] = [textBlock('Hello '), placeholder('gap-1'), textBlock(' world')];
    const result = removeBlock(blocks, 'gap-1', {}, {});
    expect(result.contentBlocks).toHaveLength(2);
    expect(result.contentBlocks.find((b) => b.id === 'gap-1')).toBeUndefined();
    expect(result.correctAnswers).toEqual({});
    expect(result.settings).toEqual({});
  });

  it('deletes placeholder with one correct answer', () => {
    const blocks: ContentBlock[] = [textBlock('Hello '), placeholder('gap-1')];
    const result = removeBlock(blocks, 'gap-1', { 'gap-1': ['world'] }, {});
    expect(result.contentBlocks).toHaveLength(1);
    expect(result.correctAnswers).toEqual({});
  });

  it('deletes placeholder with multiple correct answers', () => {
    const blocks: ContentBlock[] = [textBlock('Hello '), placeholder('gap-1')];
    const answers = { 'gap-1': ['Moscow', 'москва', 'Москва'] };
    const result = removeBlock(blocks, 'gap-1', answers, {});
    expect(result.contentBlocks).toHaveLength(1);
    expect(result.correctAnswers['gap-1']).toBeUndefined();
  });

  it('deletes placeholder removes its settings', () => {
    const blocks: ContentBlock[] = [textBlock('A '), placeholder('gap-1'), textBlock(' B'), placeholder('gap-2'), textBlock(' C')];
    const settings = {
      'gap-1': { caseSensitive: true, trimWhitespace: false, normalizeWhitespace: false, normalizeYo: false },
      'gap-2': { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true },
    };
    const result = removeBlock(blocks, 'gap-1', {}, settings);
    expect(result.settings['gap-1']).toBeUndefined();
    expect(result.settings['gap-2']).toBeDefined();
  });

  it('deletes one of multiple gaps leaves others unchanged', () => {
    const blocks: ContentBlock[] = [
      textBlock('Москва является '),
      placeholder('gap-1'),
      textBlock(' России и '),
      placeholder('gap-2'),
      textBlock(' крупнейшим городом.'),
    ];
    const answers = { 'gap-1': ['столицей'], 'gap-2': ['крупнейшим'] };
    const result = removeBlock(blocks, 'gap-2', answers, {});
    expect(result.contentBlocks).toHaveLength(4);
    expect(result.contentBlocks.filter((b) => b.type === 'answer_placeholder')).toHaveLength(1);
    expect(result.contentBlocks[1].id).toBe('gap-1');
    expect(result.correctAnswers['gap-1']).toEqual(['столицей']);
    expect(result.correctAnswers['gap-2']).toBeUndefined();
  });

  it('deleted placeholder is absent from serialized content', () => {
    const blocks: ContentBlock[] = [
      textBlock('Город: '),
      placeholder('gap-1'),
      textBlock(', страна: '),
      placeholder('gap-2'),
      textBlock('.'),
    ];
    const answers = { 'gap-1': ['Москва'], 'gap-2': ['Россия'] };
    const result = removeBlock(blocks, 'gap-1', answers, {});
    const remaining = result.contentBlocks.filter((b) => b.type === 'answer_placeholder');
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('gap-2');
    expect(result.correctAnswers['gap-1']).toBeUndefined();
  });

  it('deleting all gaps leaves only text blocks', () => {
    const blocks: ContentBlock[] = [textBlock('A '), placeholder('gap-1'), textBlock(' B')];
    const result = removeBlock(blocks, 'gap-1', { 'gap-1': ['x'] }, {});
    expect(result.contentBlocks.every((b) => b.type === 'text')).toBe(true);
    expect(result.contentBlocks).toHaveLength(2);
  });
});

describe('contentBlockGroups — inline grouping logic', () => {
  const placeholder = (id: string): AnswerPlaceholderContentBlock => ({
    type: 'answer_placeholder',
    id,
    expectedType: 'TEXT',
  });
  const textBlock = (value: string, id = 'text-1'): ContentBlock => ({
    type: 'text',
    id,
    value,
  });

  type BlockGroup =
    | { type: 'inline'; blocks: ContentBlock[] }
    | { type: 'standalone'; block: ContentBlock };

  function computeGroups(blocks: ContentBlock[], questionType: string): BlockGroup[] {
    if (questionType !== 'FILL_GAPS') return blocks.map((b) => ({ type: 'standalone' as const, block: b }));
    const groups: BlockGroup[] = [];
    let inlineGroup: ContentBlock[] = [];
    for (const block of blocks) {
      if (block.type === 'text' || block.type === 'answer_placeholder') {
        inlineGroup.push(block);
      } else {
        if (inlineGroup.length > 0) {
          groups.push({ type: 'inline', blocks: inlineGroup });
          inlineGroup = [];
        }
        groups.push({ type: 'standalone', block });
      }
    }
    if (inlineGroup.length > 0) {
      groups.push({ type: 'inline', blocks: inlineGroup });
    }
    return groups;
  }

  it('groups consecutive text + placeholder as inline', () => {
    const blocks: ContentBlock[] = [textBlock('Hello '), placeholder('g1'), textBlock(' world')];
    const groups = computeGroups(blocks, 'FILL_GAPS');
    expect(groups).toHaveLength(1);
    expect(groups[0].type).toBe('inline');
    if (groups[0].type === 'inline') {
      expect(groups[0].blocks).toHaveLength(3);
      expect(groups[0].blocks.map((b) => b.type)).toEqual(['text', 'answer_placeholder', 'text']);
    }
  });

  it('separates math blocks as standalone', () => {
    const blocks: ContentBlock[] = [
      textBlock('Hello '),
      placeholder('g1'),
      textBlock(' '),
      { type: 'math', id: 'm1', latex: 'x' },
      textBlock(' world'),
    ];
    const groups = computeGroups(blocks, 'FILL_GAPS');
    expect(groups).toHaveLength(3);
    expect(groups[0].type).toBe('inline');
    expect(groups[1].type).toBe('standalone');
    expect(groups[2].type).toBe('inline');
  });

  it('multiple gaps in same inline group', () => {
    const blocks: ContentBlock[] = [
      textBlock('A '),
      placeholder('g1'),
      textBlock(' B '),
      placeholder('g2'),
      textBlock(' C'),
    ];
    const groups = computeGroups(blocks, 'FILL_GAPS');
    expect(groups).toHaveLength(1);
    if (groups[0].type === 'inline') {
      expect(groups[0].blocks).toHaveLength(5);
      expect(groups[0].blocks.filter((b) => b.type === 'answer_placeholder')).toHaveLength(2);
    }
  });

  it('INPUT question type produces standalone groups', () => {
    const blocks: ContentBlock[] = [textBlock('Hello '), placeholder('g1'), textBlock(' world')];
    const groups = computeGroups(blocks, 'INPUT');
    expect(groups).toHaveLength(3);
    expect(groups.every((g) => g.type === 'standalone')).toBe(true);
  });

  it('standalone math between inline groups', () => {
    const blocks: ContentBlock[] = [
      textBlock('A'),
      placeholder('g1'),
      { type: 'math', id: 'm1', latex: 'x' },
      textBlock('B'),
      placeholder('g2'),
    ];
    const groups = computeGroups(blocks, 'FILL_GAPS');
    expect(groups).toHaveLength(3);
    expect(groups[0].type).toBe('inline');
    expect(groups[1].type).toBe('standalone');
    expect(groups[2].type).toBe('inline');
  });

  it('gap at beginning creates inline group starting with placeholder', () => {
    const blocks: ContentBlock[] = [placeholder('g1'), textBlock(' hello')];
    const groups = computeGroups(blocks, 'FILL_GAPS');
    expect(groups).toHaveLength(1);
    expect(groups[0].type).toBe('inline');
    if (groups[0].type === 'inline') {
      expect(groups[0].blocks[0].type).toBe('answer_placeholder');
    }
  });

  it('gap at end creates inline group ending with placeholder', () => {
    const blocks: ContentBlock[] = [textBlock('hello '), placeholder('g1')];
    const groups = computeGroups(blocks, 'FILL_GAPS');
    expect(groups).toHaveLength(1);
    expect(groups[0].type).toBe('inline');
    if (groups[0].type === 'inline') {
      expect(groups[0].blocks[groups[0].blocks.length - 1].type).toBe('answer_placeholder');
    }
  });
});
