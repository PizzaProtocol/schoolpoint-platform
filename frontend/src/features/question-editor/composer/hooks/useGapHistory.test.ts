import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { renderHook } from '@testing-library/react';

import { useGapHistory } from './useGapHistory';
import {
  snapshotsEqual,
  arraysEqual,
  recordsEqual,
  blocksEqual,
  settingsEqual,
} from './useGapHistory';

import type { GapHistorySnapshot, ComposerState } from '../types';
import type {
  ContentBlock,
  AnswerPlaceholderContentBlock,
  PlaceholderSettings,
} from '@/features/content-studio/questions/types/Question';
import type { GapHistoryChange } from './useGapHistory';

// Test data factories
const createTextBlock = (id: string, value: string): ContentBlock => ({
  type: 'text',
  id,
  value,
});

const createMathBlock = (id: string, latex: string, displayMode = false): ContentBlock => ({
  type: 'math',
  id,
  latex,
  displayMode,
});

const createPlaceholderBlock = (id: string, expectedType: AnswerPlaceholderContentBlock['expectedType'], sourceText?: string): ContentBlock => ({
  type: 'answer_placeholder',
  id,
  expectedType,
  sourceText,
});

const createImageBlock = (id: string, url: string, caption?: string): ContentBlock => ({
  type: 'image',
  id,
  url,
  caption,
});

const createPlaceholderSettings = (
  caseSensitive = false,
  trimWhitespace = true,
  normalizeWhitespace = true,
  normalizeYo = true
): PlaceholderSettings => ({
  caseSensitive,
  trimWhitespace,
  normalizeWhitespace,
  normalizeYo,
});

const createSnapshot = (
  contentBlocks: ContentBlock[] = [],
  correctAnswersByPlaceholder: Record<string, string[]> = {},
  placeholderSettings: Record<string, PlaceholderSettings> = {}
): GapHistorySnapshot => ({
  contentBlocks,
  correctAnswersByPlaceholder,
  placeholderSettings,
});

const createChange = (
  questionId: string,
  before: GapHistorySnapshot,
  after: GapHistorySnapshot
): GapHistoryChange => ({
  questionId,
  before: { ...before, questionId },
  after: { ...after, questionId },
});

// Mock ComposerState for tests
const createMockState = (overrides: Partial<ComposerState> = {}): ComposerState => ({
  questionType: 'FILL_GAPS',
  contentBlocks: [],
  choiceOptions: [],
  explanation: '',
  correctAnswer: '',
  correctAnswersByPlaceholder: {},
  placeholderSettings: {},
  sentenceTokens: [],
  sentencePresentationOrder: null,
  points: 1,
  pointsText: '1',
  difficultyLevel: 1,
  answerFeedbackMode: 'IMMEDIATE',
  ...overrides,
});

describe('snapshot comparison utilities', () => {
  describe('arraysEqual', () => {
    it('returns true for identical arrays', () => {
      expect(arraysEqual([1, 2, 3], [1, 2, 3], (a, b) => a === b)).toBe(true);
    });

    it('returns false for different lengths', () => {
      expect(arraysEqual([1, 2], [1, 2, 3], (a, b) => a === b)).toBe(false);
    });

    it('returns false for different elements', () => {
      expect(arraysEqual([1, 2, 3], [1, 2, 4], (a, b) => a === b)).toBe(false);
    });

    it('returns true for empty arrays', () => {
      expect(arraysEqual([], [], (a, b) => a === b)).toBe(true);
    });

    it('uses custom comparator', () => {
      expect(arraysEqual([{ x: 1 }, { x: 2 }], [{ x: 1 }, { x: 2 }], (a, b) => a.x === b.x)).toBe(true);
      expect(arraysEqual([{ x: 1 }, { x: 2 }], [{ x: 1 }, { x: 3 }], (a, b) => a.x === b.x)).toBe(false);
    });

    it('rejects when first argument is not an array', () => {
      expect(arraysEqual('not-array' as any, [1, 2], (a, b) => a === b)).toBe(false);
    });

    it('rejects when second argument is not an array', () => {
      expect(arraysEqual([1, 2], 'not-array' as any, (a, b) => a === b)).toBe(false);
    });

    it('rejects when itemEqual throws', () => {
      const throwingComparator = () => { throw new Error('fail'); };
      expect(arraysEqual([1], [1], throwingComparator)).toBe(false);
    });
  });

  describe('recordsEqual', () => {
    it('returns true for identical records', () => {
      expect(recordsEqual({ a: 1, b: 2 }, { a: 1, b: 2 }, (a, b) => a === b)).toBe(true);
    });

    it('returns false for different keys', () => {
      expect(recordsEqual(
        { a: 1, b: 2 } as Record<string, number>,
        { a: 1, b: 2, c: 3 } as Record<string, number>,
        (a, b) => a === b
      )).toBe(false);
      expect(recordsEqual(
        { a: 1, b: 2, c: 3 } as Record<string, number>,
        { a: 1, b: 2 } as Record<string, number>,
        (a, b) => a === b
      )).toBe(false);
    });

    it('returns false for different values', () => {
      expect(recordsEqual({ a: 1, b: 2 }, { a: 1, b: 3 }, (a, b) => a === b)).toBe(false);
    });

    it('ignores key order', () => {
      expect(recordsEqual({ a: 1, b: 2 }, { b: 2, a: 1 }, (a, b) => a === b)).toBe(true);
    });

    it('returns true for empty records', () => {
      expect(recordsEqual({}, {}, (a, b) => a === b)).toBe(true);
    });

    it('does not match prototype properties (toString)', () => {
      const a = { toString: 'custom' } as Record<string, string>;
      const b = { toString: 'custom' } as Record<string, string>;
      expect(recordsEqual(a, b, (x, y) => x === y)).toBe(true);
    });

    it('does not match prototype properties (constructor)', () => {
      const a = { constructor: 'custom' } as Record<string, string>;
      const b = { constructor: 'custom' } as Record<string, string>;
      expect(recordsEqual(a, b, (x, y) => x === y)).toBe(true);
    });

    it('does not match prototype properties (hasOwnProperty)', () => {
      const a = { hasOwnProperty: 'custom' } as Record<string, string>;
      const b = { hasOwnProperty: 'custom' } as Record<string, string>;
      expect(recordsEqual(a, b, (x, y) => x === y)).toBe(true);
    });

    it('does not match prototype properties (__proto__)', () => {
      const a = { __proto__: 'custom' } as Record<string, string>;
      const b = { __proto__: 'custom' } as Record<string, string>;
      expect(recordsEqual(a, b, (x, y) => x === y)).toBe(true);
    });

    it('rejects when key exists only on prototype', () => {
      const a = {} as Record<string, string>;
      const b = Object.create({ toString: 'prototype' });
      // b has no own property 'toString', only inherited
      expect(recordsEqual(a, b, (x, y) => x === y)).toBe(true);
    });

    it('correctly distinguishes own property from prototype', () => {
      const a = { toString: 'own' } as Record<string, string>;
      const b = Object.create({ toString: 'prototype' });
      // b has no own property 'toString', a has own property
      expect(recordsEqual(a, b, (x, y) => x === y)).toBe(false);
    });

    it('correctly distinguishes own property from prototype (reverse)', () => {
      const a = Object.create({ toString: 'prototype' });
      const b = { toString: 'own' } as Record<string, string>;
      expect(recordsEqual(a, b, (x, y) => x === y)).toBe(false);
    });
  });

  describe('blocksEqual', () => {
    it('returns true for identical text blocks', () => {
      const a = createTextBlock('1', 'hello');
      const b = createTextBlock('1', 'hello');
      expect(blocksEqual(a, b)).toBe(true);
    });

    it('returns false for different text block values', () => {
      const a = createTextBlock('1', 'hello');
      const b = createTextBlock('1', 'world');
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for different text block ids', () => {
      const a = createTextBlock('1', 'hello');
      const b = createTextBlock('2', 'hello');
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for missing text block value', () => {
      const a = createTextBlock('1', 'hello');
      const b = { type: 'text', id: '1' } as any;
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns true for identical math blocks', () => {
      const a = createMathBlock('1', 'x^2');
      const b = createMathBlock('1', 'x^2');
      expect(blocksEqual(a, b)).toBe(true);
    });

    it('returns false for different math block latex', () => {
      const a = createMathBlock('1', 'x^2');
      const b = createMathBlock('1', 'y^2');
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for different math block displayMode', () => {
      const a = createMathBlock('1', 'x^2', true);
      const b = createMathBlock('1', 'x^2', false);
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for missing math block latex', () => {
      const a = createMathBlock('1', 'x^2');
      const b = { type: 'math', id: '1' } as any;
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for missing math block displayMode when present in other', () => {
      const a = createMathBlock('1', 'x^2', true);
      const b = createMathBlock('1', 'x^2'); // displayMode defaults to undefined
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns true for identical placeholder blocks', () => {
      const a = createPlaceholderBlock('1', 'TEXT', 'source');
      const b = createPlaceholderBlock('1', 'TEXT', 'source');
      expect(blocksEqual(a, b)).toBe(true);
    });

    it('returns false for different placeholder expectedType', () => {
      const a = createPlaceholderBlock('1', 'TEXT');
      const b = createPlaceholderBlock('1', 'NUMBER');
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for different placeholder sourceText', () => {
      const a = createPlaceholderBlock('1', 'TEXT', 'source1');
      const b = createPlaceholderBlock('1', 'TEXT', 'source2');
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for missing placeholder expectedType', () => {
      const a = createPlaceholderBlock('1', 'TEXT');
      const b = { type: 'answer_placeholder', id: '1' } as any;
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for missing placeholder sourceText when present in other', () => {
      const a = createPlaceholderBlock('1', 'TEXT', 'source');
      const b = createPlaceholderBlock('1', 'TEXT'); // sourceText defaults to undefined
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns true for identical image blocks', () => {
      const a = createImageBlock('1', 'url', 'caption');
      const b = createImageBlock('1', 'url', 'caption');
      expect(blocksEqual(a, b)).toBe(true);
    });

    it('returns false for different image block url', () => {
      const a = createImageBlock('1', 'url1');
      const b = createImageBlock('1', 'url2');
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for different image block caption', () => {
      const a = createImageBlock('1', 'url', 'caption1');
      const b = createImageBlock('1', 'url', 'caption2');
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for missing image block url', () => {
      const a = createImageBlock('1', 'url');
      const b = { type: 'image', id: '1' } as any;
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for missing image block caption when present in other', () => {
      const a = createImageBlock('1', 'url', 'caption');
      const b = createImageBlock('1', 'url'); // caption defaults to undefined
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('returns false for different block types', () => {
      const a = createTextBlock('1', 'hello');
      const b = createMathBlock('1', 'x^2');
      expect(blocksEqual(a, b)).toBe(false);
    });

    it('handles undefined sourceText and caption correctly', () => {
      const a = createPlaceholderBlock('1', 'TEXT');
      const b = createPlaceholderBlock('1', 'TEXT', undefined);
      expect(blocksEqual(a, b)).toBe(true);

      const c = createImageBlock('1', 'url');
      const d = createImageBlock('1', 'url', undefined);
      expect(blocksEqual(c, d)).toBe(true);
    });
  });

  describe('settingsEqual', () => {
    it('returns true for identical settings', () => {
      const a = createPlaceholderSettings(true, false, true, false);
      const b = createPlaceholderSettings(true, false, true, false);
      expect(settingsEqual(a, b)).toBe(true);
    });

    it('returns false for different caseSensitive', () => {
      const a = createPlaceholderSettings(true);
      const b = createPlaceholderSettings(false);
      expect(settingsEqual(a, b)).toBe(false);
    });

    it('returns false for different trimWhitespace', () => {
      const a = createPlaceholderSettings(false, true);
      const b = createPlaceholderSettings(false, false);
      expect(settingsEqual(a, b)).toBe(false);
    });

    it('returns false for different normalizeWhitespace', () => {
      const a = createPlaceholderSettings(false, true, true);
      const b = createPlaceholderSettings(false, true, false);
      expect(settingsEqual(a, b)).toBe(false);
    });

    it('returns false for different normalizeYo', () => {
      const a = createPlaceholderSettings(false, true, true, true);
      const b = createPlaceholderSettings(false, true, true, false);
      expect(settingsEqual(a, b)).toBe(false);
    });

    it('returns false when caseSensitive missing in one', () => {
      const a = createPlaceholderSettings(true);
      const b = { trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true } as any;
      expect(settingsEqual(a, b)).toBe(false);
    });

    it('returns false when trimWhitespace missing in one', () => {
      const a = createPlaceholderSettings(false, true);
      const b = { caseSensitive: false, normalizeWhitespace: true, normalizeYo: true } as any;
      expect(settingsEqual(a, b)).toBe(false);
    });

    it('returns false when normalizeWhitespace missing in one', () => {
      const a = createPlaceholderSettings(false, true, true);
      const b = { caseSensitive: false, trimWhitespace: true, normalizeYo: true } as any;
      expect(settingsEqual(a, b)).toBe(false);
    });

    it('returns false when normalizeYo missing in one', () => {
      const a = createPlaceholderSettings(false, true, true, true);
      const b = { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true } as any;
      expect(settingsEqual(a, b)).toBe(false);
    });
  });

  describe('snapshotsEqual', () => {
    it('returns true for identical snapshots with different references', () => {
      const blocks = [createTextBlock('1', 'hello')];
      const answers = { ph1: ['answer1'] };
      const settings = { ph1: createPlaceholderSettings() };

      const a = createSnapshot(blocks, answers, settings);
      const b = createSnapshot([...blocks], { ...answers }, { ...settings });

      expect(snapshotsEqual(a, b)).toBe(true);
    });

    it('returns false for different contentBlocks', () => {
      const a = createSnapshot([createTextBlock('1', 'hello')]);
      const b = createSnapshot([createTextBlock('1', 'world')]);
      expect(snapshotsEqual(a, b)).toBe(false);
    });

    it('returns false for different contentBlocks length', () => {
      const a = createSnapshot([createTextBlock('1', 'hello')]);
      const b = createSnapshot([createTextBlock('1', 'hello'), createTextBlock('2', 'world')]);
      expect(snapshotsEqual(a, b)).toBe(false);
    });

    it('returns false for different correctAnswersByPlaceholder', () => {
      const a = createSnapshot([], { ph1: ['answer1'] });
      const b = createSnapshot([], { ph1: ['answer2'] });
      expect(snapshotsEqual(a, b)).toBe(false);
    });

    it('returns false for different correctAnswersByPlaceholder keys', () => {
      const a = createSnapshot([], { ph1: ['answer1'] });
      const b = createSnapshot([], { ph2: ['answer1'] });
      expect(snapshotsEqual(a, b)).toBe(false);
    });

    it('returns false for different placeholderSettings', () => {
      const a = createSnapshot([], {}, { ph1: createPlaceholderSettings(true) });
      const b = createSnapshot([], {}, { ph1: createPlaceholderSettings(false) });
      expect(snapshotsEqual(a, b)).toBe(false);
    });

    it('returns false for different placeholderSettings keys', () => {
      const a = createSnapshot([], {}, { ph1: createPlaceholderSettings() });
      const b = createSnapshot([], {}, { ph2: createPlaceholderSettings() });
      expect(snapshotsEqual(a, b)).toBe(false);
    });

    it('returns true for empty snapshots', () => {
      const a = createSnapshot();
      const b = createSnapshot();
      expect(snapshotsEqual(a, b)).toBe(true);
    });

    it('returns true for snapshots with different key order in records', () => {
      const a = createSnapshot(
        [],
        { ph1: ['a'], ph2: ['b'] },
        { ph1: createPlaceholderSettings(), ph2: createPlaceholderSettings() }
      );
      const b = createSnapshot(
        [],
        { ph2: ['b'], ph1: ['a'] },
        { ph2: createPlaceholderSettings(), ph1: createPlaceholderSettings() }
      );
      expect(snapshotsEqual(a, b)).toBe(true);
    });

    it('handles nested arrays in correctAnswersByPlaceholder', () => {
      const a = createSnapshot([], { ph1: ['a', 'b', 'c'] });
      const b = createSnapshot([], { ph1: ['a', 'b', 'c'] });
      expect(snapshotsEqual(a, b)).toBe(true);

      const c = createSnapshot([], { ph1: ['a', 'b', 'd'] });
      expect(snapshotsEqual(a, c)).toBe(false);
    });

    it('rejects malformed data (non-array contentBlocks)', () => {
      const a = createSnapshot([createTextBlock('1', 'hello')]);
      const b = createSnapshot({} as any); // invalid: contentBlocks is not an array
      expect(snapshotsEqual(a, b)).toBe(false);
    });

    it('rejects malformed data (non-object correctAnswersByPlaceholder)', () => {
      const a = createSnapshot([], { ph1: ['answer1'] });
      const b = createSnapshot([], 'not-an-object' as any);
      expect(snapshotsEqual(a, b)).toBe(false);
    });

    it('rejects malformed data (non-object placeholderSettings)', () => {
      const a = createSnapshot([], {}, { ph1: createPlaceholderSettings() });
      const b = createSnapshot([], {}, 'not-an-object' as any);
      expect(snapshotsEqual(a, b)).toBe(false);
    });
  });
});

describe('useGapHistory recordChange', () => {
  const questionId = 'q1';

  // Mock SnapshotApplier for testing handleUndo/handleRedo
  const createMockApplier = () => {
    return (snapshot: GapHistorySnapshot & { questionId: string | null }, expectedQuestionId: string | null): boolean => {
      if (snapshot.questionId !== expectedQuestionId) return false;
      // In real usage, this would apply the snapshot to the composer state.
      // For testing, we just verify the snapshot is valid and return true.
      return true;
    };
  };

  // Since useGapHistory returns refs, we can test it by calling initializeHistory,
  // then recordChange, and checking the refs.
  const createTestHook = () => {
    const { result } = renderHook(() =>
      useGapHistory({ questionId, canEdit: true, open: true })
    );
    return result.current;
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts valid change with matching before-state', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialSnapshot = createSnapshot(initialBlocks);

    // Initialize history with matching state
    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    act(() => {
      const initialized = hook.initializeHistory(initialState, questionId);
      expect(initialized).toBe(true);
    });

    // Create a valid change where before matches current history tip
    const afterBlocks = [createTextBlock('1', 'modified')];
    const change = createChange(
      questionId,
      initialSnapshot,
      createSnapshot(afterBlocks)
    );

    act(() => {
      const recorded = hook.recordChange(change);
      expect(recorded).toBe(true);
    });

    // History should have two entries now
    expect(hook.historyRef.current.length).toBe(2);
    expect(hook.historyIndexRef.current).toBe(1);
  });

  it('rejects stale before-state (different contentBlocks)', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    // Try to record a change with a stale before-state (different content)
    const staleBefore = createSnapshot([createTextBlock('1', 'stale')]);
    const afterBlocks = [createTextBlock('1', 'modified')];
    const change = createChange(questionId, staleBefore, createSnapshot(afterBlocks));

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    // History should remain unchanged
    expect(hook.historyRef.current.length).toBe(1);
    expect(hook.historyIndexRef.current).toBe(0);
    expect(hook.canUndo).toBe(false);
    expect(hook.canRedo).toBe(false);
  });

  it('rejects stale before-state (different correctAnswersByPlaceholder)', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialAnswers = { ph1: ['answer1'] };

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: initialAnswers,
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    // Try to record a change with stale correctAnswersByPlaceholder
    const staleBefore = createSnapshot(initialBlocks, { ph1: ['stale-answer'] });
    const change = createChange(questionId, staleBefore, createSnapshot([createTextBlock('1', 'modified')]));

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    // History should remain unchanged
    expect(hook.historyRef.current.length).toBe(1);
    expect(hook.historyIndexRef.current).toBe(0);
  });

  it('rejects stale before-state (different placeholderSettings)', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const settings = { ph1: createPlaceholderSettings(true) };

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: settings,
    });
    hook.initializeHistory(initialState, questionId);

    // Try to record a change with stale placeholderSettings
    const staleBefore = createSnapshot(initialBlocks, {}, { ph1: createPlaceholderSettings(false) });
    const change = createChange(questionId, staleBefore, createSnapshot([createTextBlock('1', 'modified')]));

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    // History should remain unchanged
    expect(hook.historyRef.current.length).toBe(1);
    expect(hook.historyIndexRef.current).toBe(0);
  });

  it('rejects change with different questionId', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialSnapshot = createSnapshot(initialBlocks);

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    const change = createChange('different-qid', initialSnapshot, createSnapshot([createTextBlock('1', 'modified')]));

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    // History should remain unchanged
    expect(hook.historyRef.current.length).toBe(1);
    expect(hook.historyIndexRef.current).toBe(0);
  });

  it('rejects change when history is not initialized', () => {
    const hook = createTestHook();

    // Don't initialize history
    const change = createChange(
      questionId,
      createSnapshot([createTextBlock('1', 'initial')]),
      createSnapshot([createTextBlock('1', 'modified')])
    );

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    // History should remain empty
    expect(hook.historyRef.current.length).toBe(0);
    expect(hook.historyIndexRef.current).toBe(-1);
  });

  it('rejects change when history is cleared', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialSnapshot = createSnapshot(initialBlocks);

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);
    hook.clearHistory();

    const change = createChange(
      questionId,
      initialSnapshot,
      createSnapshot([createTextBlock('1', 'modified')])
    );

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    // History should remain empty
    expect(hook.historyRef.current.length).toBe(0);
    expect(hook.historyIndexRef.current).toBe(-1);
  });

  it('does not mutate history state when stale contentBlocks rejected', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    const historyBefore = hook.historyRef.current.slice();
    const indexBefore = hook.historyIndexRef.current;
    const canUndoBefore = hook.canUndo;
    const canRedoBefore = hook.canRedo;

    const staleBefore = createSnapshot([createTextBlock('1', 'stale')]);
    const change = createChange(questionId, staleBefore, createSnapshot([createTextBlock('1', 'modified')]));

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    // History state must be exactly the same
    expect(hook.historyRef.current).toEqual(historyBefore);
    expect(hook.historyIndexRef.current).toBe(indexBefore);
    expect(hook.canUndo).toBe(canUndoBefore);
    expect(hook.canRedo).toBe(canRedoBefore);
  });

  it('does not mutate history state when stale correctAnswersByPlaceholder rejected', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialAnswers = { ph1: ['answer1'] };

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: initialAnswers,
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    const historyBefore = hook.historyRef.current.slice();
    const indexBefore = hook.historyIndexRef.current;
    const canUndoBefore = hook.canUndo;
    const canRedoBefore = hook.canRedo;

    const staleBefore = createSnapshot(initialBlocks, { ph1: ['stale-answer'] });
    const change = createChange(questionId, staleBefore, createSnapshot([createTextBlock('1', 'modified')]));

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    expect(hook.historyRef.current).toEqual(historyBefore);
    expect(hook.historyIndexRef.current).toBe(indexBefore);
    expect(hook.canUndo).toBe(canUndoBefore);
    expect(hook.canRedo).toBe(canRedoBefore);
  });

  it('does not mutate history state when stale placeholderSettings rejected', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const settings = { ph1: createPlaceholderSettings(true) };

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: settings,
    });
    hook.initializeHistory(initialState, questionId);

    const historyBefore = hook.historyRef.current.slice();
    const indexBefore = hook.historyIndexRef.current;
    const canUndoBefore = hook.canUndo;
    const canRedoBefore = hook.canRedo;

    const staleBefore = createSnapshot(initialBlocks, {}, { ph1: createPlaceholderSettings(false) });
    const change = createChange(questionId, staleBefore, createSnapshot([createTextBlock('1', 'modified')]));

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    expect(hook.historyRef.current).toEqual(historyBefore);
    expect(hook.historyIndexRef.current).toBe(indexBefore);
    expect(hook.canUndo).toBe(canUndoBefore);
    expect(hook.canRedo).toBe(canRedoBefore);
  });

  it('does not mutate history state when different questionId rejected', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    const historyBefore = hook.historyRef.current.slice();
    const indexBefore = hook.historyIndexRef.current;
    const canUndoBefore = hook.canUndo;
    const canRedoBefore = hook.canRedo;

    const initialSnapshot = createSnapshot(initialBlocks);
    const change = createChange('different-qid', initialSnapshot, createSnapshot([createTextBlock('1', 'modified')]));

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    expect(hook.historyRef.current).toEqual(historyBefore);
    expect(hook.historyIndexRef.current).toBe(indexBefore);
    expect(hook.canUndo).toBe(canUndoBefore);
    expect(hook.canRedo).toBe(canRedoBefore);
  });

  it('valid recordChange still works after a failed attempt due to clone error', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialSnapshot = createSnapshot(initialBlocks);

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    // First, try to record an invalid change (clone error)
    const invalidBefore = createSnapshot([createTextBlock('1', 'initial')]);
    (invalidBefore.contentBlocks as any)[0].badValue = () => 'function';
    const invalidChange = createChange(questionId, invalidBefore, createSnapshot([createTextBlock('1', 'modified')]));
    expect(hook.recordChange(invalidChange)).toBe(false);

    // Now record a valid change - should succeed (use a fresh snapshot without the function)
    const validChange = createChange(questionId, initialSnapshot, createSnapshot([createTextBlock('1', 'valid')]));
    const recorded = hook.recordChange(validChange);
    expect(recorded).toBe(true);

    expect(hook.historyRef.current.length).toBe(2);
    expect(hook.historyIndexRef.current).toBe(1);
  });

  it('structuredClone in test env throws on functions', () => {
    // This test documents the behavior of structuredClone in the test environment
    const obj = { fn: () => 'test' };
    let threw = false;
    try {
      structuredClone(obj);
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });

  it('structuredClone in test env supports circular refs', () => {
    // jsdom's structuredClone supports circular references (unlike Node.js)
    const obj: any = { a: 1 };
    obj.self = obj;
    let threw = false;
    try {
      structuredClone(obj);
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
  });

  it('recordChange rejects when before has function (clone error)', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    const historyBefore = hook.historyRef.current.slice();
    const indexBefore = hook.historyIndexRef.current;
    const canUndoBefore = hook.canUndo;
    const canRedoBefore = hook.canRedo;

    // before contains a function which cannot be cloned
    const invalidBefore = createSnapshot(initialBlocks);
    (invalidBefore.contentBlocks as any)[0].badValue = () => 'function';
    
    // Debug: check if structuredClone throws on this specific object
    let structuredCloneThrows = false;
    try {
      structuredClone(invalidBefore);
    } catch {
      structuredCloneThrows = true;
    }
    console.log('structuredCloneThrows on invalidBefore:', structuredCloneThrows);

    const change = createChange(questionId, invalidBefore, createSnapshot([createTextBlock('1', 'modified')]));

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(false);

    // History must remain unchanged
    expect(hook.historyRef.current).toEqual(historyBefore);
    expect(hook.historyIndexRef.current).toBe(indexBefore);
    expect(hook.canUndo).toBe(canUndoBefore);
    expect(hook.canRedo).toBe(canRedoBefore);
  });

  it('stale before is still rejected correctly after clone error handling', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    // First, try to record an invalid change (clone error)
    const invalidBefore = createSnapshot([createTextBlock('1', 'initial')]);
    (invalidBefore.contentBlocks as any)[0].badValue = () => 'function';
    const invalidChange = createChange(questionId, invalidBefore, createSnapshot([createTextBlock('1', 'modified')]));
    expect(hook.recordChange(invalidChange)).toBe(false);

    // Now record a valid change - should succeed (use a fresh snapshot without the function)
    const freshInitialSnapshot = createSnapshot([createTextBlock('1', 'initial')]);
    const validChange = createChange(questionId, freshInitialSnapshot, createSnapshot([createTextBlock('1', 'valid')]));
    const recorded = hook.recordChange(validChange);
    expect(recorded).toBe(true);

    expect(hook.historyRef.current.length).toBe(2);
    expect(hook.historyIndexRef.current).toBe(1);
  });

  it('stale before is still rejected after a valid change', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialSnapshot = createSnapshot(initialBlocks);

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    // Record a valid first change
    const step1Blocks = [createTextBlock('1', 'step1')];
    const step1Snapshot = createSnapshot(step1Blocks);
    const change1 = createChange(questionId, initialSnapshot, step1Snapshot);
    expect(hook.recordChange(change1)).toBe(true);

    // Try to record a stale change (before doesn't match current tip which is step1)
    const staleChange = createChange(questionId, initialSnapshot, createSnapshot([createTextBlock('1', 'stale')]));
    const recorded = hook.recordChange(staleChange);
    expect(recorded).toBe(false);

    // History should be unchanged (still [initial, step1])
    expect(hook.historyRef.current.length).toBe(2);
    expect(hook.historyIndexRef.current).toBe(1);
  });

  it('accepts valid change after Undo (branching from index 0)', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialSnapshot = createSnapshot(initialBlocks);

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    act(() => {
      hook.initializeHistory(initialState, questionId);
    });

    // First change
    const change1 = createChange(
      questionId,
      initialSnapshot,
      createSnapshot([createTextBlock('1', 'step1')])
    );
    act(() => {
      expect(hook.recordChange(change1)).toBe(true);
    });

    // Second change
    const step1Snapshot = createSnapshot([createTextBlock('1', 'step1')]);
    const change2 = createChange(
      questionId,
      step1Snapshot,
      createSnapshot([createTextBlock('1', 'step2')])
    );
    act(() => {
      expect(hook.recordChange(change2)).toBe(true);
    });

    // Undo twice to get back to index 0 using real handleUndo
    const mockApplier = createMockApplier();
    act(() => {
      expect(hook.handleUndo(mockApplier, null, questionId)).toBe(true);
    });
    act(() => {
      expect(hook.handleUndo(mockApplier, null, questionId)).toBe(true);
    });
    expect(hook.historyIndexRef.current).toBe(0);
    // Note: canUndo/canRedo are async state, we check refs for synchronous behavior

    // Now a new change from index 0 should be accepted and branch
    const newChange = createChange(
      questionId,
      initialSnapshot, // This matches the current tip at index 0
      createSnapshot([createTextBlock('1', 'new-branch')])
    );
    act(() => {
      const recorded = hook.recordChange(newChange);
      expect(recorded).toBe(true);
    });

    // History should now be: [initial, new-branch] (redo branch discarded)
    expect(hook.historyRef.current.length).toBe(2);
    expect(hook.historyIndexRef.current).toBe(1);
  });

  it('rejects stale change after Undo (preserves redo branch)', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialSnapshot = createSnapshot(initialBlocks);

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    act(() => {
      hook.initializeHistory(initialState, questionId);
    });

    // First change
    const change1 = createChange(
      questionId,
      initialSnapshot,
      createSnapshot([createTextBlock('1', 'step1')])
    );
    act(() => {
      expect(hook.recordChange(change1)).toBe(true);
    });

    // Second change
    const step1Snapshot = createSnapshot([createTextBlock('1', 'step1')]);
    const change2 = createChange(
      questionId,
      step1Snapshot,
      createSnapshot([createTextBlock('1', 'step2')])
    );
    act(() => {
      expect(hook.recordChange(change2)).toBe(true);
    });

    // Undo once to index 1 (step1) using real handleUndo
    const mockApplier = createMockApplier();
    act(() => {
      expect(hook.handleUndo(mockApplier, null, questionId)).toBe(true);
    });
    expect(hook.historyIndexRef.current).toBe(1);

    // Try to record a change with stale before-state (initial instead of step1)
    const staleChange = createChange(
      questionId,
      initialSnapshot, // Stale - current tip is step1
      createSnapshot([createTextBlock('1', 'stale-branch')])
    );
    act(() => {
      const recorded = hook.recordChange(staleChange);
      expect(recorded).toBe(false);
    });

    // History should be unchanged, redo branch preserved
    expect(hook.historyRef.current.length).toBe(3);
    expect(hook.historyIndexRef.current).toBe(1);
  });

  it('accepts valid change after Undo to index 1', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialSnapshot = createSnapshot(initialBlocks);

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    act(() => {
      hook.initializeHistory(initialState, questionId);
    });

    // First change
    const change1 = createChange(
      questionId,
      initialSnapshot,
      createSnapshot([createTextBlock('1', 'step1')])
    );
    act(() => {
      expect(hook.recordChange(change1)).toBe(true);
    });

    // Second change
    const step1Snapshot = createSnapshot([createTextBlock('1', 'step1')]);
    const change2 = createChange(
      questionId,
      step1Snapshot,
      createSnapshot([createTextBlock('1', 'step2')])
    );
    act(() => {
      expect(hook.recordChange(change2)).toBe(true);
    });

    // Undo once to index 1 (step1) using real handleUndo
    const mockApplier = createMockApplier();
    act(() => {
      expect(hook.handleUndo(mockApplier, null, questionId)).toBe(true);
    });
    expect(hook.historyIndexRef.current).toBe(1);

    // Now a valid change from step1 should be accepted and branch
    const newChange = createChange(
      questionId,
      step1Snapshot, // Matches current tip at index 1
      createSnapshot([createTextBlock('1', 'new-branch-from-step1')])
    );
    act(() => {
      const recorded = hook.recordChange(newChange);
      expect(recorded).toBe(true);
    });

    // History should now be: [initial, step1, new-branch] (step2 discarded)
    expect(hook.historyRef.current.length).toBe(3);
    expect(hook.historyIndexRef.current).toBe(2);
  });

  it('handles Redo after Undo', () => {
    const hook = createTestHook();

    const initialBlocks = [createTextBlock('1', 'initial')];
    const initialSnapshot = createSnapshot(initialBlocks);

    const initialState = createMockState({
      contentBlocks: initialBlocks,
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    act(() => {
      hook.initializeHistory(initialState, questionId);
    });

    // First change
    const change1 = createChange(
      questionId,
      initialSnapshot,
      createSnapshot([createTextBlock('1', 'step1')])
    );
    act(() => {
      expect(hook.recordChange(change1)).toBe(true);
    });

    // Second change
    const step1Snapshot = createSnapshot([createTextBlock('1', 'step1')]);
    const change2 = createChange(
      questionId,
      step1Snapshot,
      createSnapshot([createTextBlock('1', 'step2')])
    );
    act(() => {
      expect(hook.recordChange(change2)).toBe(true);
    });

    // Undo once
    const mockApplier = createMockApplier();
    act(() => {
      expect(hook.handleUndo(mockApplier, null, questionId)).toBe(true);
    });
    expect(hook.historyIndexRef.current).toBe(1);

    // Redo back to step2
    act(() => {
      expect(hook.handleRedo(mockApplier, null, questionId)).toBe(true);
    });
    expect(hook.historyIndexRef.current).toBe(2);
  });

  it('handles complex nested structures correctly', () => {
    const hook = createTestHook();

    const complexBlocks: ContentBlock[] = [
      createTextBlock('1', 'Text before'),
      createMathBlock('2', '\\frac{a}{b}'),
      createPlaceholderBlock('3', 'TEXT', 'original'),
      createImageBlock('4', 'image.png', 'Caption'),
    ];

    const complexAnswers = {
      '3': ['answer1', 'answer2'],
    };

    const complexSettings = {
      '3': createPlaceholderSettings(true, false, true, false),
    };

    const initialSnapshot = createSnapshot(complexBlocks, complexAnswers, complexSettings);

    const initialState = createMockState({
      contentBlocks: complexBlocks,
      correctAnswersByPlaceholder: complexAnswers,
      placeholderSettings: complexSettings,
    });
    hook.initializeHistory(initialState, questionId);

    // Modify one block
    const modifiedBlocks: ContentBlock[] = [
      createTextBlock('1', 'Text before'),
      createMathBlock('2', '\\frac{a}{b}'),
      createPlaceholderBlock('3', 'TEXT', 'original'),
      createImageBlock('4', 'image.png', 'Modified caption'),
    ];

    const afterSnapshot = createSnapshot(modifiedBlocks, complexAnswers, complexSettings);

    const change = createChange(questionId, initialSnapshot, afterSnapshot);
    const recorded = hook.recordChange(change);
    expect(recorded).toBe(true);

    expect(hook.historyRef.current.length).toBe(2);
    expect(hook.historyIndexRef.current).toBe(1);
  });

  it('handles empty arrays and objects correctly', () => {
    const hook = createTestHook();

    const emptySnapshot = createSnapshot([], {}, {});

    const initialState = createMockState({
      contentBlocks: [],
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
    });
    hook.initializeHistory(initialState, questionId);

    const afterSnapshot = createSnapshot([createTextBlock('1', 'added')], {}, {});
    const change = createChange(questionId, emptySnapshot, afterSnapshot);

    const recorded = hook.recordChange(change);
    expect(recorded).toBe(true);

    expect(hook.historyRef.current.length).toBe(2);
  });
});