/**
 * Type definitions for QuestionComposer modular structure.
 * Extracted from the monolithic QuestionComposer component.
 */

import type {
  QuestionType,
  ContentBlock,
  TextContentBlock,
  ChoiceOption,
  PlaceholderSettings,
  AnswerFeedbackMode,
  SentenceToken,
} from '@/features/content-studio/questions/types/Question';
import type { MathAnalysis } from '@/features/lesson-editor/model/math/mathEngine';
import type { MathCommandItem } from '@/features/lesson-editor/blocks/math/mathCommands';

/* ── Composer State ───────────────────────────────────────────────────── */

/**
 * Complete state of the question composer.
 * Mirrors the backend contract per question type.
 */
export interface ComposerState {
  questionType: QuestionType;
  contentBlocks: ContentBlock[];
  choiceOptions: ChoiceOption[];
  explanation: string;
  correctAnswer: string;
  correctAnswersByPlaceholder: Record<string, string[]>;
  placeholderSettings: Record<string, PlaceholderSettings>;
  sentenceTokens: SentenceToken[];
  /** Authored display order; `null` = legacy random presentation. */
  sentencePresentationOrder: string[] | null;
  points: number,
  /**
   * Text of the points field. Stored separately from `points` because
   * `points` is the parsed number, while the field may hold empty or
   * intermediate values (e.g., "0", "abc") without rolling back.
   */
  pointsText: string;
  difficultyLevel: number;
  answerFeedbackMode: AnswerFeedbackMode;
}

/* ── Block Editor Props ───────────────────────────────────────────────── */

export interface BlockEditorProps {
  block: ContentBlock;
  index: number;
  total: number;
  questionType: QuestionType;
  onChange: (id: string, block: ContentBlock) => void;
  onRemove: (id: string) => void;
  onMoveToTop: (blockId: string) => void;
  onMoveDown: (id: string) => void;
  isMathFocused: boolean;
  onFocusMathBlock: (id: string) => void;
  onBlurMathBlock: () => void;
  autocompletePortalContainer?: HTMLElement | null;
  focusedPlaceholderId: string | null;
  onFocusPlaceholder: (id: string) => void;
  readOnly?: boolean;
  onTextSelection: (selection: TextSelection | null) => void;
  placeholderIndex?: number;
  /**
   * Display-only lift of the math evaluation owned by `useMathStepEvaluation`.
   * The parent renders the computed result/steps in the right column; the
   * hook (and the `=`-gate) stays the single owner — no math is recomputed
   * upstairs and nothing is written to the answer here.
   */
  onMathAnalysisChange?: (blockId: string, info: { analysis: MathAnalysis; anchored: boolean } | null) => void;
  /**
   * The `=`-gate dropped this block's step sequence (`=` deleted, or the
   * expression edited after `=`). The parent drops the matching per-example
   * explanation section in the same tick, so a step sequence can never outlive
   * the formula it was generated from.
   */
  onMathEvaluationReset?: (blockId: string) => void;
  /**
   * Autocomplete pick of a constructor entry (`opensSystemBuilder`): the
   * typed `\prefix` is consumed, no LaTeX is inserted, and the parent opens
   * the existing system-of-equations dialog.
   */
  onOpenSystemBuilder?: () => void;
}

/* ── Answer Panel Props ───────────────────────────────────────────────── */

export interface AnswerPanelProps {
  questionType: QuestionType;
  contentBlocks: ContentBlock[];
  choiceOptions: ChoiceOption[];
  onChoiceOptionsChange: (options: ChoiceOption[]) => void;
  correctAnswer: string;
  onCorrectAnswerChange: (value: string) => void;
  correctAnswersByPlaceholder: Record<string, string[]>;
  onCorrectAnswersByPlaceholderChange: (value: Record<string, string[]>) => void;
  placeholderSettings: Record<string, PlaceholderSettings>;
  onPlaceholderSettingsChange: (value: Record<string, PlaceholderSettings>) => void;
  focusedPlaceholderId: string | null;
  readOnly: boolean;
  onDeletePlaceholder: (id: string) => void;
  onSelectGap: (id: string) => void;
  gapCardRefs: React.MutableRefObject<Map<string, HTMLDivElement>>;
  highlightedGapId?: string | null;
  prefersReducedMotion?: boolean;
  showCorrectAnswers?: boolean;
  sentenceTokens?: SentenceToken[];
}

/* ── Math Toolbar ─────────────────────────────────────────────────────── */

/**
 * Math tool item: internal symbol (stable), label (tooltip/aria), display (button visual).
 * Separation of symbol / display / label: internal operator never changes for UI reasons.
 */
export interface MathToolItem {
  symbol: string;
  label: string;
  display?: string;
}

export interface MathToolbarInlineProps {
  onInsertSymbol: (symbol: string) => void;
  onOpenSystemBuilder?: () => void;
}

/* ── Math Block Handle ────────────────────────────────────────────────── */

export interface MathBlockHandle {
  insertAtCursor: (symbol: string) => void;
  /** Insert a whole `cases` system: replaces content when it already is
   *  a system, otherwise inserts at the caret. */
  insertSystemLatex: (latex: string) => void;
}

/* ── Fraction Hint ────────────────────────────────────────────────────── */

/** UX-only hint for fraction template: which part the cursor is in. */
export type FractionHintPart = 'numerator' | 'denominator' | 'fraction';

/* ── Math Autocomplete ────────────────────────────────────────────────── */

export interface MathSuggestion {
  query: string;
  tokenStart: number;
  tokenEnd: number;
  items: readonly MathCommandItem[];
  selected: number;
}

/* ── Text Selection ───────────────────────────────────────────────────── */

export interface TextSelection {
  blockId: string;
  start: number;
  end: number;
  rect?: DOMRect;
}

export interface NativeSelectionAnchor {
  blockId: string;
  /** Selection offset inside the block's text. */
  offset: number;
}

/* ── Gap Target ───────────────────────────────────────────────────────── */

/** Text segment that will be wrapped by a gap. */
export interface GapTarget {
  block: TextContentBlock;
  start: number;
  end: number;
}

/* ── Gap History ──────────────────────────────────────────────────────── */

export interface GapHistorySnapshot {
  contentBlocks: ContentBlock[];
  correctAnswersByPlaceholder: Record<string, string[]>;
  placeholderSettings: Record<string, PlaceholderSettings>;
}

/* ── Block Removal Result ─────────────────────────────────────────────── */

export interface BlockRemovalResult {
  contentBlocks: ContentBlock[];
  correctAnswersByPlaceholder: Record<string, string[]>;
  placeholderSettings: Record<string, PlaceholderSettings>;
}

/* ── Math Insights ────────────────────────────────────────────────────── */

export interface MathInsightItem {
  blockId: string;
  /** 1-based index among math blocks (label only, shown when several). */
  index: number;
  analysis: MathAnalysis;
  /** `=`-gate anchor: false (or a non-ok status) means "nothing to show". */
  anchored: boolean;
}

/* ── Math Answer Assist Props ─────────────────────────────────────────── */

export interface MathAnswerAssistProps {
  items: MathInsightItem[];
  onUseAsAnswer: (value: string) => void;
  readOnly?: boolean;
  questionType: string;  // Made required - callers must provide questionType context
}

/* ── Sentence Builder Preview Props ───────────────────────────────────── */

export interface SentenceBuilderPreviewProps {
  /** Canonical tokens — the checked answer and the condition text. */
  tokens: SentenceToken[];
  /** Same tokens in the authored presentation order. */
  presentationTokens: SentenceToken[];
}

/* ── Explanation Sections (re-export from utils) ──────────────────────── */

export interface ExplanationSections {
  /** Free text before the first section marker (legacy single explanations). */
  general: string;
  /** Section bodies keyed by 1-based example position (raw, untrimmed). */
  byExample: Map<number, string>;
}

export interface MathInsightEntry {
  analysis: MathAnalysis;
  anchored: boolean;
}

export interface MathExampleTarget {
  blockId: string;
  /** 1-based position among math blocks (== section number). */
  index: number;
  latex: string;
  analysis: MathAnalysis | null;
  anchored: boolean;
}

export interface ExampleStepsAvailability {
  /** 1-based example position (== section number). */
  index: number;
  /** False → any stored section body for this position is now unfounded. */
  available: boolean;
}

/* ── Question Composer Props ──────────────────────────────────────────── */

export interface QuestionComposerProps {
  open: boolean;
  exerciseId: number;
  questionId: string | null;
  questionIndex?: number;
  onClose: () => void;
}

/* ── Hook Return Types ────────────────────────────────────────────────── */

export interface UseMathBlockSwitchingReturn {
  activeExampleId: string | null;
  focusedMathBlockId: string | null;
  switchActiveExample: (newBlockId: string | null) => Promise<void>;
  setActiveExample: (id: string | null) => void;
  setFocusedMathBlock: (id: string | null) => void;
}

export interface UseMathInsightsReturn {
  mathInsights: Record<string, { analysis: MathAnalysis; anchored: boolean }>;
  mathItems: MathInsightItem[];
  handleMathAnalysisChange: (blockId: string, info: { analysis: MathAnalysis; anchored: boolean } | null) => void;
  handleMathEvaluationReset: (blockId: string) => void;
  removeMathInsight: (blockId: string) => void;
}
