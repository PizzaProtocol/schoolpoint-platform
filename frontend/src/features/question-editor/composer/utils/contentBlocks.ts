/**
 * Content block parsing and manipulation utilities.
 * Extracted from the monolithic QuestionComposer component.
 */

import type {
  ContentBlock,
  TextContentBlock,
  ChoiceOption,
  QuestionType,
  QuestionResponse,
} from '@/features/content-studio/questions/types/Question';
import { deserializeContentBlocks } from '@/features/content-studio/questions/types/Question';
import { isChoiceType } from '@/features/content-studio/questions/types/Question';
import { isDirectAnswerType } from '@/features/content-studio/exercises/components/questionPayload';
import { isContentPlaceholderType } from '../constants';
import { MATH_DOLLAR_RE } from '../constants';
import type { ComposerState, BlockRemovalResult } from '../types';
import { findClosestIndex } from './gapHelpers';

/* ── Default State Factories ──────────────────────────────────────────── */

/**
 * Creates empty content blocks array.
 * Pure function, no side effects.
 */
export function createDefaultBlocks(): ContentBlock[] {
  return [];
}

/**
 * Creates default choice options for choice-type questions.
 * Pure function, no side effects.
 */
export function createDefaultChoiceOptions(): ChoiceOption[] {
  return [
    { id: crypto.randomUUID(), text: '', isCorrect: true },
    { id: crypto.randomUUID(), text: '', isCorrect: false },
  ];
}

/**
 * Creates empty composer state with defaults.
 * Pure function, no side effects.
 */
export function createEmptyState(): ComposerState {
  return {
    questionType: 'SINGLE_CHOICE',
    contentBlocks: createDefaultBlocks(),
    choiceOptions: createDefaultChoiceOptions(),
    explanation: '',
    correctAnswer: '',
    correctAnswersByPlaceholder: {},
    placeholderSettings: {},
    sentenceTokens: [],
    sentencePresentationOrder: null,
    points: 1,
    pointsText: '1',
    difficultyLevel: 3,
    answerFeedbackMode: 'IMMEDIATE',
  };
}

/* ── Text to Blocks Parsing ───────────────────────────────────────────── */

/**
 * Parses plain question text with `$...$` math delimiters into content blocks.
 * Pure function, no side effects.
 *
 * @param text - Raw question text (may contain `$latex$` markers)
 * @returns Array of content blocks (text and math)
 */
export function parseQuestionTextToBlocks(text: string): ContentBlock[] {
  if (!text) return [{ type: 'text', id: crypto.randomUUID(), value: '' }];
  const blocks: ContentBlock[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  MATH_DOLLAR_RE.lastIndex = 0;
  while ((match = MATH_DOLLAR_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const segment = text.slice(lastIndex, match.index).trim();
      if (segment) blocks.push({ type: 'text', id: crypto.randomUUID(), value: segment });
    }
    blocks.push({ type: 'math', id: crypto.randomUUID(), latex: match[1].trim() });
    lastIndex = MATH_DOLLAR_RE.lastIndex;
  }
  if (lastIndex < text.length) {
    const remaining = text.slice(lastIndex).trim();
    if (remaining) blocks.push({ type: 'text', id: crypto.randomUUID(), value: remaining });
  }
  return blocks.length > 0 ? blocks : [{ type: 'text', id: crypto.randomUUID(), value: text }];
}

/* ── Question Response to Composer State ──────────────────────────────── */

/**
 * Converts a backend QuestionResponse into ComposerState.
 * Pure function, no side effects.
 *
 * @param q - Question response from API
 * @returns ComposerState ready for editing
 */
export function parseQuestionToState(q: QuestionResponse): ComposerState {
  const v = q.currentVersion;
  if (!v) return createEmptyState();

  // SENTENCE_BUILDER is exclusive – must not use contentBlocks / correctAnswer / placeholders
  if (v.questionType === 'SENTENCE_BUILDER') {
    const sentenceTokens = v.sentenceBuilderContent?.tokens ?? [];
    const presentationOrder = v.sentenceBuilderContent?.presentationOrder;
    return {
      questionType: 'SENTENCE_BUILDER',
      contentBlocks: [],
      choiceOptions: createDefaultChoiceOptions(),
      explanation: v.explanation || '',
      correctAnswer: '',
      correctAnswersByPlaceholder: {},
      placeholderSettings: {},
      sentenceTokens,
      // Invalid/legacy values stay `null`: the display falls back to canonical
      // order and saving does not invent a presentation order.
      sentencePresentationOrder: isValidPresentationOrder(sentenceTokens, presentationOrder)
        ? [...presentationOrder]
        : null,
      points: v.points ?? 1,
      pointsText: String(v.points ?? 1),
      difficultyLevel: v.difficultyLevel ?? 3,
      answerFeedbackMode: v.answerFeedbackMode ?? 'IMMEDIATE',
    };
  }

  const isChoice = isChoiceType(v.questionType as QuestionType);
  const isContentEditor = isContentPlaceholderType(v.questionType as QuestionType) || isDirectAnswerType(v.questionType as QuestionType);

  let contentBlocks: ContentBlock[];
  const correctAnswersByPlaceholder: Record<string, string[]> = {};
  let placeholderSettings: Record<string, PlaceholderSettings> = {};

  if (isContentEditor && v.content) {
    contentBlocks = deserializeContentBlocks(v.content);
    for (const input of v.content.inputs ?? []) {
      correctAnswersByPlaceholder[input.id] = input.correctAnswers;
    }
    if (v.questionType === 'FILL_GAPS') {
      placeholderSettings = extractPlaceholderSettingsFromInputs(v.content.inputs ?? []);
    }
  } else if (v.questionText) {
    contentBlocks = parseQuestionTextToBlocks(v.questionText);
  } else {
    contentBlocks = createDefaultBlocks();
  }

  let correctAnswer = '';
  if (!isChoice && Array.isArray(v.options) && v.options.length > 0) {
    const correctOpt = v.options.find((o) => o.correct);
    if (correctOpt) {
      correctAnswer = correctOpt.text;
    }
  }
  // Fallback to v.correctAnswer for direct-answer types (NUMBER, EXPRESSION, SHORT_TEXT)
  // where options array is empty but correctAnswer is stored on the version entity.
  if (!correctAnswer && v.correctAnswer && isDirectAnswerType(v.questionType as QuestionType)) {
    correctAnswer = v.correctAnswer;
  }

  return {
    questionType: v.questionType as QuestionType,
    contentBlocks,
    choiceOptions: isChoice ? deserializeChoiceOptions(v.options) : createDefaultChoiceOptions(),
    explanation: v.explanation || '',
    correctAnswer,
    correctAnswersByPlaceholder,
    placeholderSettings,
    sentenceTokens: v.sentenceBuilderContent?.tokens ?? [],
    sentencePresentationOrder: null,
    points: v.points ?? 1,
    pointsText: String(v.points ?? 1),
    difficultyLevel: v.difficultyLevel ?? 3,
    answerFeedbackMode: v.answerFeedbackMode ?? 'IMMEDIATE',
  };
}

/* ── Block Removal ────────────────────────────────────────────────────── */

/**
 * Removes a block from composer state — PURE function (no side effects, no mutation).
 *
 * Immutability: returns NEW block objects. Adjacent text blocks from previous
 * state are not mutated (`value = …` on an object from past state would violate
 * React's "don't mutate state" rule and break Strict Mode).
 *
 * Whitespace and punctuation: deleted gap restores the ORIGINAL text
 * (`sourceText` of the block), not the "correct answer" — the author may change
 * the answer (synonym, multiple variants), and restoring the answer would
 * distort the sentence; when answer is deleted, the word would disappear
 * entirely. Boundary spaces of adjacent blocks are preserved as-is: the
 * sentence after gap deletion reads exactly as before creation.
 *
 * For server-loaded questions, original text is unknown (backend doesn't store
 * it) — then the first answer variant is used.
 *
 * @param state - Current composer state
 * @param id - Block ID to remove
 * @returns New state parts or null if block not found
 */
export function removeBlockFromState(state: ComposerState, id: string): BlockRemovalResult | null {
  const blocks = state.contentBlocks;
  const idx = blocks.findIndex((b) => b.id === id);
  if (idx === -1) return null;

  const removed = blocks[idx];
  const restoredText = removed.type === 'answer_placeholder'
    ? (removed.sourceText ?? state.correctAnswersByPlaceholder[id]?.[0] ?? '')
    : '';

  const prevBlock = idx > 0 ? blocks[idx - 1] : null;
  const nextBlock = idx < blocks.length - 1 ? blocks[idx + 1] : null;

  let contentBlocks: ContentBlock[];
  if (prevBlock?.type === 'text' && nextBlock?.type === 'text') {
    // Gap in middle: two text blocks merge into one.
    contentBlocks = [
      ...blocks.slice(0, idx - 1),
      { ...prevBlock, value: prevBlock.value + restoredText + nextBlock.value },
      ...blocks.slice(idx + 2),
    ];
  } else if (prevBlock?.type === 'text') {
    // Gap at end: restored text appended to previous block.
    contentBlocks = [
      ...blocks.slice(0, idx - 1),
      { ...prevBlock, value: prevBlock.value + restoredText },
      ...blocks.slice(idx + 1),
    ];
  } else if (nextBlock?.type === 'text') {
    // Gap at beginning: restored text prepended to next block.
    contentBlocks = [
      ...blocks.slice(0, idx),
      { ...nextBlock, value: restoredText + nextBlock.value },
      ...blocks.slice(idx + 2),
    ];
  } else {
    contentBlocks = [...blocks.slice(0, idx), ...blocks.slice(idx + 1)];
  }

  const correctAnswersByPlaceholder = { ...state.correctAnswersByPlaceholder };
  delete correctAnswersByPlaceholder[id];
  const placeholderSettings = { ...state.placeholderSettings };
  delete placeholderSettings[id];

  return { contentBlocks, correctAnswersByPlaceholder, placeholderSettings };
}

/* ── Choice Options Deserialization ───────────────────────────────────── */

/**
 * Deserializes backend choice options to frontend format.
 * Pure function, no side effects.
 */
export function deserializeChoiceOptions(options: Array<{ id: string; text: string; correct: boolean }>): ChoiceOption[] {
  if (!options.length) {
    return createDefaultChoiceOptions();
  }
  return options.map((o) => ({
    id: o.id,
    text: o.text,
    isCorrect: o.correct,
  }));
}

/* ── Placeholder Settings Extraction ──────────────────────────────────── */

/**
 * Extracts placeholder settings from input definitions.
 * Pure function, no side effects.
 */
export function extractPlaceholderSettingsFromInputs(
  inputs: Array<{ id: string; caseSensitive: boolean; trimWhitespace?: boolean | null; normalizeWhitespace?: boolean | null; normalizeYo?: boolean | null }>,
): Record<string, PlaceholderSettings> {
  const result: Record<string, PlaceholderSettings> = {};
  for (const input of inputs) {
    result[input.id] = {
      caseSensitive: input.caseSensitive,
      trimWhitespace: input.trimWhitespace ?? true,
      normalizeWhitespace: input.normalizeWhitespace ?? true,
      normalizeYo: input.normalizeYo ?? true,
    };
  }
  return result;
}

/* ── Validation Re-exports ────────────────────────────────────────────── */

export { validateComposerState, validateFillGapsState } from './validation';
export { getFractionHintPart } from './validation';
export type { FractionHintPart } from '../types';

/* ── Explanation Sections Re-exports ──────────────────────────────────── */

export {
  splitExplanationSections,
  joinExplanationSections,
  setExampleSection,
  setGeneralSection,
  clearUnavailableExampleSections,
  mathExampleIndexOf,
  buildMathExamples,
} from './explanationSections';
export type {
  ExplanationSections,
  MathInsightEntry,
  MathExampleTarget,
  ExampleStepsAvailability,
} from '../types';