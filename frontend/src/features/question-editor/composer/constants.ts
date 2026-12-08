/**
 * Constants and theme tokens for QuestionComposer.
 * Extracted from the monolithic QuestionComposer component.
 */

import { keyframes } from '@mui/system';
import type {
  QuestionType,
  AnswerPlaceholderContentBlock,
  PlaceholderSettings,
} from '@/features/content-studio/questions/types/Question';
import type {
  MathToolItem,
  FractionHintPart,
} from './types';
import { DIRECT_ANSWER_TYPES } from '@/features/content-studio/exercises/components/questionPayload';

/* ── Theme Tokens (Dark) ──────────────────────────────────────────────── */

export const S = {
  bgPrimary: '#0D0E12',
  bgSecondary: '#161B22',
  bgElevated: '#1C2128',
  border: 'rgba(255,255,255,0.06)',
  borderStrong: 'rgba(255,255,255,0.10)',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  hover: 'rgba(255,255,255,0.06)',
  accent: '#4ADE80',
  accentSoft: 'rgba(74, 222, 128, 0.12)',
  radius: { sm: 8, md: 12, lg: 16 },
} as const;

export const pulseAnimation = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.4); }
  50% { box-shadow: 0 0 0 6px rgba(74, 222, 128, 0); }
`;

/* ── Question Type Sets ───────────────────────────────────────────────── */

/** Types that use placeholder answers (inputs on canvas). */
export const PLACEHOLDER_ANSWER_TYPES: ReadonlySet<QuestionType> = new Set([
  'INPUT',
  'EXPRESSION',
  'FILL_IN_BLANKS',
  'FILL_GAPS',
]);

/** Types rendered on the canvas (content editor). */
export const CONTENT_EDITOR_TYPES: ReadonlySet<QuestionType> = new Set([
  ...DIRECT_ANSWER_TYPES,
  ...PLACEHOLDER_ANSWER_TYPES,
]);

/** Question types available in the composer dropdown. */
export const COMPOSER_QUESTION_TYPES: readonly QuestionType[] = [
  'NUMBER',
  'SHORT_TEXT',
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
  'INPUT',
  'EXPRESSION',
  'FILL_GAPS',
  'SENTENCE_BUILDER',
];

/** Helper: checks if a type uses placeholder answers. */
export const isContentPlaceholderType = (type: QuestionType): boolean =>
  PLACEHOLDER_ANSWER_TYPES.has(type);

/* ── History Limits ───────────────────────────────────────────────────── */

/** Maximum depth of gap history (snapshots for Undo/Redo). */
export const MAX_HISTORY = 50;

/* ── Math Tools ───────────────────────────────────────────────────────── */

/**
 * Source of truth for insertion — the `symbol` field (internal LaTeX, immutable).
 * `label` — accessible operation name (tooltip + aria-label, UI-only).
 * `display` — visual symbol on the button (defaults to `symbol`).
 * Separation of symbol / display / label: internal operator never changes for UI.
 */
export const MATH_ACTION_TOOLS: readonly MathToolItem[] = [
  { symbol: '+', label: 'Сложение' },
  { symbol: '−', label: 'Вычитание' },
  { symbol: '\\cdot ', display: '·', label: 'Умножение' },
  { symbol: '÷', label: 'Деление' },
] as const;

export const MATH_COMPARISON_TOOLS: readonly MathToolItem[] = [
  { symbol: '=', label: 'Равно' },
  { symbol: '≠', label: 'Не равно' },
  { symbol: '<', label: 'Меньше' },
  { symbol: '>', label: 'Больше' },
  { symbol: '≤', label: 'Меньше или равно' },
  { symbol: '≥', label: 'Больше или равно' },
] as const;

export const MATH_EXTRA_TOOLS: readonly MathToolItem[] = [
  { symbol: '\\frac{a}{b}', display: '½', label: 'Дробь' },
  { symbol: 'xⁿ', display: 'x²', label: 'Степень' },
  { symbol: '√', display: '√', label: 'Корень' },
] as const;

export const MATH_OTHER_SYMBOLS: readonly string[] = [
  '±', 'π', '\\infty', '\\alpha', '\\beta', '\\gamma', '\\theta', '( )', 'x²', '\\sqrt',
] as const;

export const MATH_OTHER_TOGGLE_LABEL = 'Другие математические символы';
export const MATH_OTHER_TOGGLE_DISPLAY = '⋯';

/* ── Placeholder Defaults ─────────────────────────────────────────────── */

export const DEFAULT_PLACEHOLDER_SETTINGS: Readonly<PlaceholderSettings> = {
  caseSensitive: false,
  trimWhitespace: true,
  normalizeWhitespace: true,
  normalizeYo: true,
} as const;

export const FILL_GAPS_ALLOWED_TYPES: ReadonlySet<AnswerPlaceholderContentBlock['expectedType']> = new Set([
  'TEXT',
  'NUMBER',
  'DECIMAL',
]);

/* ── Fraction Hint Texts ──────────────────────────────────────────────── */

export const FRACTION_HINT_TEXT: Record<FractionHintPart, string> = {
  numerator: 'Замените a на числитель. Например: a → 3',
  denominator: 'Замените b на знаменатель. Например: b → 5',
  fraction: 'Замените a на числитель, а b — на знаменатель. Например: a/b → 3/5',
};

/* ── Regex ────────────────────────────────────────────────────────────── */

/** Matches `$...$` math delimiters in question text. */
export const MATH_DOLLAR_RE = /\$([^$]+)\$/g;

/** Matches `Пример N:` or legacy `Формула N:` section markers. */
export const EXAMPLE_SECTION_RE = /^(?:Пример|Формула) (\d+):$/;