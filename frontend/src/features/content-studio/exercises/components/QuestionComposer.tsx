import { useState, useEffect, useCallback, useMemo, useRef, forwardRef, useImperativeHandle, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, MenuItem, Box, Typography,
  CircularProgress, IconButton, Divider, Chip, Tooltip,
  Collapse, FormControl, FormControlLabel, Radio, RadioGroup,
  Alert,
} from '@mui/material';
import { keyframes } from '@mui/system';
import { useReducedMotion } from 'framer-motion';
import {
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  ArrowBack as ArrowBackIcon,
  ArrowUpward as ArrowUpwardIcon,
  ArrowDownward as ArrowDownwardIcon,
  DragIndicator as DragIndicatorIcon,
} from '@mui/icons-material';
import {
  Add as AddIcon, Delete as DeleteIcon,
  Code as MathIcon, Image as ImageIcon, Title as TextIcon,
  SmartDisplay as YouTubeIcon,
  CheckBoxOutlineBlank as PlaceholderIcon, Visibility as PreviewOnIcon,
  VisibilityOff as PreviewOffIcon, RadioButtonChecked as RadioIcon,
  CheckBox as CheckboxIcon, Undo as UndoIcon, Redo as RedoIcon,
  FindInPage as DocumentPreviewIcon, Check as CorrectAnswersOnIcon,
  CheckOutlined as CorrectAnswersOffIcon,
} from '@mui/icons-material';
import { ExportPdfButton } from '../../../document-export/components/ExportPdfButton';
import { DocumentPreview } from '../../../document-export/components/DocumentPreview';
import { useDocumentExport } from '../../../document-export/hooks/useDocumentExport';
import { usePdfExport } from '../../../document-export/hooks/usePdfExport';
import type { ExportAudience } from '../../../document-export/types/ExportDocument';
import { useCreateQuestion, useUpdateQuestion, useQuestion } from '../../questions/hooks/useQuestions';
import { GapCard } from './GapCard';
import { QUESTION_TYPE_LABELS } from '../../activities/constants/activityLabels';
import { QUESTION_DIFFICULTY_OPTIONS } from '../types/Exercise';
import { EquationPreview } from '../../../lesson-editor/blocks/math/MathBlock';
import { autocompleteMathCommands, detectCommandToken, replaceCommandToken } from '../../../lesson-editor/blocks/math/mathCommands';
import type { MathCommandItem } from '../../../lesson-editor/blocks/math/mathCommands';
import { MathAutocomplete } from '../../../lesson-editor/blocks/math/MathAutocomplete';
import { useMathStepEvaluation } from '../../../lesson-editor/blocks/math/useMathStepEvaluation';
import type { MathAnalysis } from '../../../lesson-editor/model/math';
import { canonicalAnswerToLatex } from '../../../lesson-editor/model/math';
import {
  getMathFinalLatex,
  getMathFinalPayload,
  hasStepsFor,
} from '../../../lesson-editor/model/math/mathAnswerView';
import { MathAnswerDisplay } from './MathAnswerDisplay';
import {
  clearUnavailableExampleSections,
  mathExampleIndexOf,
  setExampleSection,
} from './explanationSections';
import type {
  QuestionType, QuestionResponse,
  CreateQuestionRequest, UpdateQuestionRequest,
  ContentBlock, TextContentBlock, AnswerPlaceholderContentBlock, ChoiceOption,
  PlaceholderSettings, AnswerFeedbackMode, YoutubeBlockData,
} from '../../questions/types/Question';
import {
  deserializeContentBlocks, deserializeChoiceOptions,
  createYoutubeContentBlock,
  extractPlaceholderSettingsFromInputs,
  isChoiceType,
} from '../../questions/types/Question';
import { QuestionYouTubeBlock } from './youtube/QuestionYouTubeBlock';
import { QuestionYouTubeAddDialog } from './youtube/QuestionYouTubeAddDialog';
import { DIRECT_ANSWER_TYPES, isDirectAnswerType, isCanvasConditionType, buildQuestionPayloadFields, buildQuestionText, type QuestionPayloadFields } from './questionPayload';
import { makeGap } from './makeGap';
import { FillGapsInlineEditor, type FillGapsInlineEditorHandle } from './FillGapsInlineEditor';
import {
  moveBlock as moveBlockInList,
  moveFlowSegment,
  reorderBlocks,
  splitBlockFlow,
  type BlockFlowSegment,
  type BlockMoveDirection,
} from './blockOrder';
export { moveBlock, reorderBlocks } from './blockOrder';
import { SentenceBuilderEditor } from './SentenceBuilderEditor';
import { PointsField, parsePointsInput, POINTS_FIELD_ERROR } from './PointsField';
import type { SentenceToken } from '../../questions/types/Question';
import { ExplanationVisualEditor } from '../../../task-editor/components/ExplanationVisualEditor';
import { MathExampleExplanations } from './MathExampleExplanations';
import { validateSentenceTokens, isValidPresentationOrder, orderTokens } from '@/features/question-editor/lib/sentenceBuilderUtils';
import { SentenceBuilderPlayer } from '@/features/question-player/ui/SentenceBuilderPlayer';
import { contentExerciseEditRoute } from '@/app/router/routes';

const PLACEHOLDER_ANSWER_TYPES: ReadonlySet<QuestionType> = new Set(['INPUT', 'EXPRESSION', 'FILL_IN_BLANKS', 'FILL_GAPS']);
/* Canvas-rendered types (UI concern only). Whether a type's payload carries
   `content` is a CONTRACT concern and lives in `questionPayload`. */
const CONTENT_EDITOR_TYPES: ReadonlySet<QuestionType> = new Set([...DIRECT_ANSWER_TYPES, ...PLACEHOLDER_ANSWER_TYPES]);

const isContentPlaceholderType = (type: QuestionType): boolean => PLACEHOLDER_ANSWER_TYPES.has(type);

const COMPOSER_QUESTION_TYPES: readonly QuestionType[] = [
  'NUMBER', 'SHORT_TEXT', 'SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'INPUT', 'EXPRESSION', 'FILL_GAPS', 'SENTENCE_BUILDER',
];

/** Максимальная глубина истории пропусков (снимков для Undo/Redo). */
const MAX_HISTORY = 50;

/* Источник истины вставки — поле `symbol` (внутреннее представление latex, менять нельзя).
   Поле `label` — доступное название операции (tooltip + aria-label, UI-only).
   Поле `display` — визуальный символ на кнопке (по умолчанию равен `symbol`).
   Разделение symbol / display / label: внутренний оператор не меняется ради UI. */
interface MathToolItem {
  symbol: string;
  label: string;
  display?: string;
}

/* Действия: наиболее частые арифметические операции */
const MATH_ACTION_TOOLS: readonly MathToolItem[] = [
  { symbol: '+', label: 'Сложение' },
  { symbol: '−', label: 'Вычитание' },
  { symbol: '×', label: 'Умножение' },
  { symbol: '÷', label: 'Деление' },
];

/* Сравнение */
const MATH_COMPARISON_TOOLS: readonly MathToolItem[] = [
  { symbol: '=', label: 'Равно' },
  { symbol: '≠', label: 'Не равно' },
  { symbol: '<', label: 'Меньше' },
  { symbol: '>', label: 'Больше' },
  { symbol: '≤', label: 'Меньше или равно' },
  { symbol: '≥', label: 'Больше или равно' },
];

/* Дополнительно: частые конструкции (insert-строки сохранены из прежних рядов символов).
   display — визуальное математическое обозначение; технический LaTeX
   (например \frac{a}{b}) никогда не показывается пользователю как label кнопки. */
const MATH_EXTRA_TOOLS: readonly MathToolItem[] = [
  { symbol: '\\frac{a}{b}', display: '½', label: 'Дробь' },
  { symbol: 'xⁿ', display: 'x²', label: 'Степень' },
  { symbol: '√', display: '√', label: 'Корень' },
];

/* Другие символы: раскрываемая секция, чтобы не перегружать основной интерфейс.
   Содержит все остальные ранее доступные символы — ни один не потерян. */
const MATH_OTHER_SYMBOLS: readonly string[] = [
  '±', 'π', '\\infty', '\\alpha', '\\beta', '\\gamma', '\\theta', '( )', 'x²', '\\sqrt',
];

function createDefaultBlocks(): ContentBlock[] {
  return [];
}

function createDefaultChoiceOptions(): ChoiceOption[] {
  return [
    { id: crypto.randomUUID(), text: '', isCorrect: true },
    { id: crypto.randomUUID(), text: '', isCorrect: false },
  ];
}

const MATH_DOLLAR_RE = /\$([^$]+)\$/g;

function parseQuestionTextToBlocks(text: string): ContentBlock[] {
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

interface ComposerState {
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
  points: number;
  /**
   * Текст поля «Количество баллов». Хранится отдельно от `points`, потому что
   * `points` — это уже разобранное число, а в поле автор может оставить пустое
   * или промежуточное значение («0», «abc»), не откатывая поле назад.
   */
  pointsText: string;
  difficultyLevel: number;
  answerFeedbackMode: AnswerFeedbackMode;
}

/* ── Gap helpers ── */

/**
 * Ближайшее к `near` вхождение `needle` в `haystack`.
 *
 * `indexOf` находит ПЕРВОЕ вхождение, а в предложении «кот видит кота» первое
 * вхождение «кота» — это «кот»: пропуск встал бы не на то слово. Поэтому
 * перебираются все вхождения и выбирается ближайшее к позиции курсора/
 * выделения.
 */
function findClosestIndex(haystack: string, needle: string, near: number): number {
  if (!needle) return -1;
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    const distance = Math.abs(idx - near);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = idx;
    }
    idx = haystack.indexOf(needle, idx + 1);
  }
  return best;
}

interface NativeSelectionAnchor {
  blockId: string;
  /** Смещение выделения внутри текста блока. */
  offset: number;
}

/**
 * Текущее выделение браузера внутри холста: id текстового блока и смещение в
 * его тексте. Используется только как последний fallback при создании пропуска,
 * когда сохранённый диапазон выделения недоступен.
 */
function resolveNativeSelectionAnchor(): NativeSelectionAnchor | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  let node: Node | null = range.startContainer;
  let blockEl: HTMLElement | null = null;
  while (node) {
    if (node instanceof HTMLElement && node.dataset.blockId) {
      blockEl = node;
      break;
    }
    node = node.parentNode;
  }
  if (!blockEl?.dataset.blockId) return null;
  const walker = document.createTreeWalker(blockEl, NodeFilter.SHOW_TEXT, null);
  let offset = 0;
  let textNode = walker.nextNode();
  while (textNode) {
    if (textNode === range.startContainer) {
      return { blockId: blockEl.dataset.blockId, offset: offset + range.startOffset };
    }
    offset += textNode.textContent?.length ?? 0;
    textNode = walker.nextNode();
  }
  return { blockId: blockEl.dataset.blockId, offset };
}

/**
 * Активный элемент — стандартное поле ввода, в котором сочетание отмены
 * принадлежит браузеру (`input`, `textarea`, `contentEditable`).
 */
function isNativeTextEditingTarget(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return true;
  return el.isContentEditable;
}

interface GapTarget {
  block: TextContentBlock;
  start: number;
  end: number;
}

/**
 * Участок текста, который будет закрыт пропуском.
 *
 * Приоритет источников:
 *  1) сохранённый диапазон выделения — он хранит ТОЧНЫЕ смещения внутри блока,
 *     поэтому используется как есть, пока совпадает с текущим выделением;
 *  2) текущее выделение браузера — если автор изменил выделение после
 *     сохранения диапазона, доверяем тому, что выбрано СЕЙЧАС;
 *  3) ближайшее к позиции выделения вхождение текста. Поиск по ПЕРВОМУ
 *     вхождению (`indexOf`) ставил пропуск не на то слово: в предложении
 *     «кот видит кота» первое вхождение «кота» — это «кот».
 */
function resolveGapTarget(
  blocks: ContentBlock[],
  savedRange: TextSelection | null,
  selText: string,
): GapTarget | null {
  const savedBlock = savedRange
    ? blocks.find((b): b is TextContentBlock => b.id === savedRange.blockId && b.type === 'text')
    : undefined;

  if (savedBlock && savedRange) {
    const savedSlice = savedBlock.value.slice(savedRange.start, savedRange.end).trim();
    if (!selText || savedSlice === selText) {
      return { block: savedBlock, start: savedRange.start, end: savedRange.end };
    }
    // Выделение изменилось после сохранения диапазона.
    const anchor = resolveNativeSelectionAnchor();
    const idx = anchor && anchor.blockId === savedBlock.id
      ? findClosestIndex(savedBlock.value, selText, anchor.offset)
      : findClosestIndex(savedBlock.value, selText, savedRange.start);
    if (idx !== -1) {
      return { block: savedBlock, start: idx, end: idx + selText.length };
    }
  }

  if (!selText) return null;

  // Текущее выделение браузера: блок и позиция из DOM.
  const anchor = resolveNativeSelectionAnchor();
  if (anchor) {
    const block = blocks.find((b): b is TextContentBlock => b.id === anchor.blockId && b.type === 'text');
    if (block) {
      const idx = findClosestIndex(block.value, selText, anchor.offset);
      if (idx !== -1) {
        return { block, start: idx, end: idx + selText.length };
      }
    }
  }

  // Крайний fallback: первый текстовый блок, содержащий выделенный текст.
  const block = blocks.find((b): b is TextContentBlock => b.type === 'text' && b.value.includes(selText));
  if (block) {
    const idx = block.value.indexOf(selText);
    return { block, start: idx, end: idx + selText.length };
  }

  return null;
}

interface GapHistorySnapshot {
  contentBlocks: ContentBlock[];
  correctAnswersByPlaceholder: Record<string, string[]>;
  placeholderSettings: Record<string, PlaceholderSettings>;
}

function createEmptyState(): ComposerState {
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

function parseQuestionToState(q: QuestionResponse): ComposerState {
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
  const isContentEditor = CONTENT_EDITOR_TYPES.has(v.questionType as QuestionType);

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

/* ═══════════════════════════════════════════════════════════════════════════
   Dark Theme Tokens (inline)
   ═══════════════════════════════════════════════════════════════════════════ */

const S = {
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

const pulseAnimation = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.4); }
  50% { box-shadow: 0 0 0 6px rgba(74, 222, 128, 0); }
`;

/* ── SENTENCE_BUILDER preview (student view, reuses SentenceBuilderPlayer) ── */
const SentenceBuilderPreview: React.FC<{
  /** Canonical tokens — the checked answer and the condition text. */
  tokens: SentenceToken[];
  /** Same tokens in the authored presentation order. */
  presentationTokens: SentenceToken[];
}> = ({ tokens, presentationTokens }) => {
  const [answer, setAnswer] = useState<{ tokenIds: string[] }>({ tokenIds: [] });
  const [result, setResult] = useState<'correct' | 'incorrect' | null>(null);

  const canonicalIds = useMemo(() => tokens.map((t) => t.id), [tokens]);
  const canonicalText = useMemo(() => tokens.map((t) => t.text).join(' '), [tokens]);

  useEffect(() => {
    setAnswer({ tokenIds: [] });
    setResult(null);
  }, [tokens]);

  const handleCheck = useCallback(() => {
    const isCorrect = JSON.stringify(answer.tokenIds) === JSON.stringify(canonicalIds);
    setResult(isCorrect ? 'correct' : 'incorrect');
  }, [answer.tokenIds, canonicalIds]);

  const handleReset = useCallback(() => {
    setAnswer({ tokenIds: [] });
    setResult(null);
  }, []);

  const handleAnswerChange = useCallback((next: { tokenIds: string[] }) => {
    setAnswer(next);
    setResult(null);
  }, []);

  if (tokens.length === 0) {
    return (
      <Box sx={{ py: 3, textAlign: 'center', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: '8px' }}>
        <Typography variant="body2" sx={{ color: S.textMuted }}>
          Введите предложение в режиме автора, чтобы увидеть предпросмотр
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box>
        <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600, display: 'block', mb: 0.5 }}>
          Условие задания
        </Typography>
        <Typography variant="body1" sx={{ color: S.textPrimary, fontWeight: 500 }}>{canonicalText}</Typography>
        <Typography variant="caption" sx={{ color: S.textMuted, display: 'block', mt: 0.25 }}>Собрать предложение · 1 балл</Typography>
      </Box>

      <SentenceBuilderPlayer
        tokens={presentationTokens}
        value={answer}
        onChange={handleAnswerChange}
        shuffle={false}
      />

      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Button
          variant="contained"
          onClick={handleCheck}
          disabled={answer.tokenIds.length !== tokens.length}
          sx={{ bgcolor: S.accent, color: '#0F172A', fontWeight: 600, textTransform: 'none', '&:hover': { bgcolor: '#3BCC6B' }, '&:disabled': { bgcolor: S.bgElevated, color: S.textMuted } }}
        >
          Проверить
        </Button>
        <Button variant="outlined" onClick={handleReset} sx={{ color: S.textSecondary, borderColor: S.border, textTransform: 'none', '&:hover': { borderColor: S.textMuted, bgcolor: S.hover } }}>
          Попробовать снова
        </Button>
      </Box>

      {result && (
        <Typography variant="body2" sx={{ fontWeight: 600, color: result === 'correct' ? S.accent : '#EF4444' }}>
          {result === 'correct' ? '✓ Правильно!' : '✗ Неверный порядок'}
        </Typography>
      )}
    </Box>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════
   Math Toolbar (Inline, per-block)
   ═══════════════════════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════════════════════
   Математический редактор (категоризированные инструменты вставки)
   Вставка выполняется существующим механизмом через onInsertSymbol —
   дублирующего состояния редактора или второго механизма вставки здесь нет.
   ═══════════════════════════════════════════════════════════════════════════ */

interface MathToolbarInlineProps {
  onInsertSymbol: (symbol: string) => void;
}

const MATH_OTHER_TOGGLE_LABEL = 'Другие математические символы';
const MATH_OTHER_TOGGLE_DISPLAY = '⋯';

const MathToolButton: React.FC<{ symbol: string; label: string; display?: string; onInsert: (symbol: string) => void }> = ({
  symbol, label, display, onInsert,
}) => (
  <Tooltip title={label} arrow placement="top">
    <Button
      size="small"
      onClick={() => onInsert(symbol)}
      // Не уводить фокус из формулы: иначе сработает onBlurMathBlock
      // и редактор схлопнется до вставки (см. «Сделать пропуск» ниже).
      onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
      aria-label={label}
      sx={{
        minWidth: 34, px: 0.75, py: 0.4, fontSize: '0.85rem',
        textTransform: 'none', justifyContent: 'center',
        border: `1px solid ${S.border}`,
        borderRadius: `${S.radius.sm}px`,
        color: S.textPrimary,
        fontFamily: 'monospace', fontWeight: 700,
        bgcolor: S.bgPrimary,
        '&:hover': { borderColor: S.accent, color: S.accent, bgcolor: S.accentSoft },
        '&:focus-visible': { borderColor: S.accent, outline: `1px solid ${S.accent}` },
      }}
    >
      {display ?? symbol}
    </Button>
  </Tooltip>
);

const MathCategoryCaption: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Typography
    variant="caption"
    sx={{ textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', color: S.textMuted, fontWeight: 600, fontSize: '0.65rem' }}
  >
    {children}
  </Typography>
);

const MathToolbarInline: React.FC<MathToolbarInlineProps> = ({ onInsertSymbol }) => {
  const [otherExpanded, setOtherExpanded] = useState(false);
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, py: 0.75 }}>
      <Box>
        <MathCategoryCaption>Действия</MathCategoryCaption>
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
          {MATH_ACTION_TOOLS.map((tool) => (
            <MathToolButton key={tool.symbol} symbol={tool.symbol} display={tool.display} label={tool.label} onInsert={onInsertSymbol} />
          ))}
        </Box>
      </Box>
      <Box>
        <MathCategoryCaption>Сравнение</MathCategoryCaption>
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
          {MATH_COMPARISON_TOOLS.map((tool) => (
            <MathToolButton key={tool.symbol} symbol={tool.symbol} display={tool.display} label={tool.label} onInsert={onInsertSymbol} />
          ))}
        </Box>
      </Box>
      <Box>
        <MathCategoryCaption>Дополнительно</MathCategoryCaption>
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
          {MATH_EXTRA_TOOLS.map((tool) => (
            <MathToolButton key={tool.symbol} symbol={tool.symbol} display={tool.display} label={tool.label} onInsert={onInsertSymbol} />
          ))}
          <Tooltip title={MATH_OTHER_TOGGLE_LABEL} arrow placement="top">
            <Button
              size="small"
              onClick={() => setOtherExpanded((prev) => !prev)}
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              aria-expanded={otherExpanded}
              aria-label={MATH_OTHER_TOGGLE_LABEL}
              sx={{
                minWidth: 34, px: 0.75, py: 0.4, fontSize: '0.85rem',
                fontFamily: 'monospace', fontWeight: 700,
                textTransform: 'none',
                border: `1px dashed ${S.borderStrong}`,
                borderRadius: `${S.radius.sm}px`,
                color: S.textPrimary,
                bgcolor: S.bgPrimary,
                '&:hover': { borderColor: S.accent, color: S.accent, bgcolor: S.accentSoft },
                '&:focus-visible': { borderColor: S.accent, outline: `1px solid ${S.accent}` },
              }}
            >
              {MATH_OTHER_TOGGLE_DISPLAY}
            </Button>
          </Tooltip>
        </Box>
        <Collapse in={otherExpanded}>
          <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
            {MATH_OTHER_SYMBOLS.map((sym) => (
              <Tooltip key={sym} title={sym} arrow placement="top">
                <Button
                  size="small"
                  onClick={() => onInsertSymbol(sym)}
                  onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                  aria-label={sym}
                  sx={{
                    minWidth: 0, px: 0.75, py: 0.15, fontSize: '0.75rem',
                    fontFamily: 'monospace', textTransform: 'none',
                    border: `1px solid ${S.border}`,
                    borderRadius: `${S.radius.sm}px`,
                    color: S.textSecondary,
                    bgcolor: S.bgPrimary,
                    '&:hover': { borderColor: S.accent, color: S.accent, bgcolor: S.accentSoft },
                  }}
                >
                  {sym}
                </Button>
              </Tooltip>
            ))}
          </Box>
        </Collapse>
      </Box>
    </Box>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════
   Block Editors
   ═══════════════════════════════════════════════════════════════════════════ */

export interface MathBlockHandle {
  insertAtCursor: (symbol: string) => void;
}

/* ── Fraction hint (UX-only, не трогает математическое выражение) ──
   Внутреннее представление \frac{a}{b} сохраняется как есть.
   Подсказка объясняет принцип работы с шаблоном: a и b — placeholders,
   которые нужно заменить своими значениями. Без LaTeX в тексте подсказки. */
export type FractionHintPart = 'numerator' | 'denominator' | 'fraction';

export const FRACTION_HINT_TEXT: Record<FractionHintPart, string> = {
  numerator: 'Замените a на числитель. Например: a → 3',
  denominator: 'Замените b на знаменатель. Например: b → 5',
  fraction: 'Замените a на числитель, а b — на знаменатель. Например: a/b → 3/5',
};

/* Определяет, находится ли курсор внутри числителя / знаменателя \frac{}{}.
   Возвращает 'fraction', если дробь есть, но курсор вне её частей (или неизвестен),
   и null, если дроби в выражении нет. */
export function getFractionHintPart(latex: string, cursor: number | null): FractionHintPart | null {
  const FRAC_RE = /\\(?:d|t)?frac(?=\s*\{)/g;
  let hasFraction = false;
  let match: RegExpExecArray | null;
  FRAC_RE.lastIndex = 0;
  while ((match = FRAC_RE.exec(latex)) !== null) {
    hasFraction = true;
    let pos = match.index + match[0].length;
    while (pos < latex.length && /\s/.test(latex[pos]!)) pos++;
    const groups: Array<{ start: number; end: number }> = [];
    for (let g = 0; g < 2; g++) {
      if (latex[pos] !== '{') break;
      let depth = 0;
      const contentStart = pos + 1;
      let i = pos;
      for (; i < latex.length; i++) {
        if (latex[i] === '{') depth++;
        else if (latex[i] === '}') {
          depth--;
          if (depth === 0) break;
        }
      }
      if (depth !== 0) break;
      groups.push({ start: contentStart, end: i });
      pos = i + 1;
      while (pos < latex.length && /\s/.test(latex[pos]!)) pos++;
    }
    if (groups.length === 2 && cursor !== null) {
      if (cursor >= groups[0]!.start && cursor <= groups[0]!.end) return 'numerator';
      if (cursor >= groups[1]!.start && cursor <= groups[1]!.end) return 'denominator';
    }
  }
  return hasFraction ? 'fraction' : null;
}

interface TextSelection {
  blockId: string;
  start: number;
  end: number;
  rect?: DOMRect;
}

/* ── Math autocomplete suggestion (UX-only, переиспользует реестр lesson-editor) ──
   Тот же источник истины, что и справочник «?» в MathBlock: typed `\prefix` →
   до 8 кандидатов из SUPPORTED_MATH_COMMANDS. Коммит ЗАМЕНЯЕТ набранный токен
   на `insertion` элемента, каретка встаёт в первый слот (для \frac{}{} — числитель). */
interface MathSuggestion {
  query: string;
  tokenStart: number;
  tokenEnd: number;
  items: readonly MathCommandItem[];
  selected: number;
}

interface BlockEditorProps {
  block: ContentBlock;
  questionType: QuestionType;
  onChange: (id: string, block: ContentBlock) => void;
  onRemove: (id: string) => void;
  onMoveUp: (blockId: string) => void;
  onMoveDown: (id: string) => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  dragHandleProps?: DragHandleProps;
  isDragging?: boolean;
  isMathFocused: boolean;
  onFocusMathBlock: (id: string) => void;
  onBlurMathBlock: () => void;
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
}

type DragHandleProps = Record<string, unknown>;

/**
 * Sortable wrapper for one condition block/segment. Drag listeners are bound
 * ONLY to the explicit handle inside the left gutter, never to the block body,
 * so iframe/play/cover/gap-input clicks remain untouched.
 */
function SortableBlockRow({
  id,
  disabled = false,
  children,
}: {
  id: string;
  disabled?: boolean;
  children: (state: { dragHandleProps: DragHandleProps; isDragging: boolean }) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled,
  });
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: 'relative',
    zIndex: isDragging ? 2 : undefined,
  };
  const dragHandleProps: DragHandleProps = {
    ...attributes,
    ...(listeners ?? {}),
  };

  return (
    <Box ref={setNodeRef} style={style} data-sortable-id={id}>
      {children({ dragHandleProps, isDragging })}
    </Box>
  );
}

function BlockOrderControls({
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  dragHandleProps,
  isDragging = false,
  testIdPrefix,
}: {
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  dragHandleProps?: DragHandleProps;
  isDragging?: boolean;
  testIdPrefix?: string;
}) {
  return (
    <Box
      data-testid={testIdPrefix ? `${testIdPrefix}-gutter` : undefined}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        pt: 0.5,
        gap: 0.25,
        flexShrink: 0,
      }}
    >
      {dragHandleProps && (
        <Box
          component="span"
          {...dragHandleProps}
          role="button"
          aria-label="Перетащить блок"
          title="Перетащить блок"
          data-testid={testIdPrefix ? `${testIdPrefix}-drag-handle` : undefined}
          className="content-block-drag-handle"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            p: 0.25,
            borderRadius: 1,
            cursor: isDragging ? 'grabbing' : 'grab',
            color: isDragging ? '#F8FAFC' : 'rgba(148,163,184,0.9)',
            opacity: isDragging ? 1 : 0,
            transition: 'opacity 120ms ease, color 120ms ease, background-color 120ms ease',
            touchAction: 'none',
            userSelect: 'none',
            '@media (hover: none)': { opacity: 1 },
            '&:hover': { color: '#F8FAFC', opacity: 1, bgcolor: 'rgba(148,163,184,0.14)' },
            '&:focus-visible': { color: '#F8FAFC', opacity: 1, outline: '1px solid #10B981' },
          }}
        >
          <DragIndicatorIcon fontSize="small" aria-hidden="true" />
        </Box>
      )}
      <IconButton
        type="button"
        size="small"
        aria-label="Переместить блок вверх"
        title="Переместить вверх"
        data-testid={testIdPrefix ? `${testIdPrefix}-move-up` : undefined}
        disabled={!canMoveUp}
        onClick={onMoveUp}
        sx={{ p: 0.15, color: S.textMuted, '&:hover': { color: S.textPrimary } }}
      >
        <ArrowUpwardIcon sx={{ fontSize: 15 }} aria-hidden="true" />
      </IconButton>
      <IconButton
        type="button"
        size="small"
        aria-label="Переместить блок вниз"
        title="Переместить вниз"
        data-testid={testIdPrefix ? `${testIdPrefix}-move-down` : undefined}
        disabled={!canMoveDown}
        onClick={onMoveDown}
        sx={{ p: 0.15, color: S.textMuted, '&:hover': { color: S.textPrimary } }}
      >
        <ArrowDownwardIcon sx={{ fontSize: 15 }} aria-hidden="true" />
      </IconButton>
    </Box>
  );
}

const BlockEditor = forwardRef<MathBlockHandle, BlockEditorProps>(({
  block, questionType, onChange, onRemove, onMoveUp, onMoveDown,
  canMoveUp = false, canMoveDown = false,
  dragHandleProps, isDragging = false,
  isMathFocused, onFocusMathBlock, onBlurMathBlock,
  focusedPlaceholderId, onFocusPlaceholder, readOnly,
  onTextSelection, placeholderIndex, onMathAnalysisChange, onMathEvaluationReset,
}, ref) => {
  const [mathInput, setMathInput] = useState(
    block.type === 'math' ? block.latex : '',
  );
  const mathInputRef = useRef<HTMLInputElement>(null);
  /* Pending delayed-blur collapse (150ms grace): kept on a ref so a
     re-focus inside the grace window can cancel it (see onBlur/onFocus). */
  const mathBlurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* Позиция каретки в LaTeX-поле — только для контекстной подсказки дроби (UX-only). */
  const [mathCursor, setMathCursor] = useState<number | null>(null);

  /* ── Inline autocomplete для ручного ввода (typed `\prefix` → подсказки) ──
     Состояние объявлено ДО первого использования: сброс при смене блока
     (useEffect ниже) вызывает сеттеры, и React Compiler требует, чтобы они
     уже были объявлены — иначе сеттеры не распознаются как стабильные
     dispatch-функции useState и ломают ручную мемоизацию. */
  const [suggestion, setSuggestion] = useState<MathSuggestion | null>(null);
  const [suggestionAnchor, setSuggestionAnchor] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (block.type === 'math') {
      setMathInput(block.latex);
      setMathCursor(null);
      setSuggestion(null);
      setSuggestionAnchor(null);
    }
  }, [block]);

  useEffect(() => {
    // A block that is opened again (or unmounted) must never inherit a
    // delayed collapse armed by its previous blur. Besides cancelling the
    // timer here, the cleanup runs on unmount as well.
    if (mathBlurTimerRef.current != null) {
      clearTimeout(mathBlurTimerRef.current);
      mathBlurTimerRef.current = null;
    }
    if (isMathFocused && mathInputRef.current) {
      const el = mathInputRef.current;
      requestAnimationFrame(() => {
        el.focus();
        const len = el.value.length;
        el.selectionStart = el.selectionEnd = len;
        setMathCursor(len);
      });
    }
    return () => {
      if (mathBlurTimerRef.current != null) {
        clearTimeout(mathBlurTimerRef.current);
        mathBlurTimerRef.current = null;
      }
    };
  }, [isMathFocused]);

  const syncMathCursor = useCallback(() => {
    const el = mathInputRef.current;
    if (el) setMathCursor(el.selectionStart ?? el.value.length);
  }, []);

  const fractionHint = useMemo(
    () => (block.type === 'math' ? getFractionHintPart(mathInput, mathCursor) : null),
    [block.type, mathInput, mathCursor],
  );

  // The `=`-gate dropped this block's step sequence → the parent drops the
  // matching explanation section. Stable callback: the hook's reset effect
  // depends on it, so an inline arrow would reset on every render.
  const handleMathEvaluationReset = useCallback(() => {
    if (block.type === 'math') onMathEvaluationReset?.(block.id);
  }, [block.id, block.type, onMathEvaluationReset]);

  // Shared `=`-stepping lifecycle (same transition logic as MathBlock):
  // explicit `=` starts the engine step sequence at step 0, repeated `=`
  // advances it. Text blocks evaluate to `''` (no `=` → no result).
  // The engine owns the steps; this hook only owns which step is displayed.
  const mathStep = useMathStepEvaluation(
    block.type === 'math' ? mathInput : '',
    { onEvaluationReset: handleMathEvaluationReset },
  );
  // Structured-model evaluation (LaTeX stays render-only; the AST computes).
  // Null for non-math blocks preserves the previous contract downstream.
  const mathAnalysis = block.type === 'math' ? mathStep.analysis : null;

  // Lift the evaluation to the parent for the right-column display only.
  // The `=`-gate/stepping stays owned by the hook; unmount clears the entry
  // so a removed block never leaves a stale result upstairs.
  useEffect(() => {
    if (block.type !== 'math' || mathAnalysis === null) return;
    onMathAnalysisChange?.(block.id, { analysis: mathAnalysis, anchored: mathStep.anchored });
    return () => {
      onMathAnalysisChange?.(block.id, null);
    };
  }, [block.id, block.type, mathAnalysis, mathStep.anchored, onMathAnalysisChange]);

  // Одноразовое подавление: сразу после программной вставки (коммит подсказки
  // или кнопка тулбара) каретка стоит после вставленной команды — select-событие
  // от неё не должно мгновенно переоткрывать попап для этой же команды.
  const suppressAutocompleteRef = useRef(false);

  const closeSuggestion = useCallback(() => {
    setSuggestion(null);
    setSuggestionAnchor(null);
  }, []);

  /* Переопределяет `\`-токен перед кареткой и обновляет попап. Читает DOM-узел
     напрямую, поэтому не гоняется с controlled-обновлением value. Попап только
     для схлопнутой каретки сразу после `\letters`; на выделении, обычном тексте
     и неизвестной команде — закрыт. */
  const syncAutocomplete = useCallback(() => {
    const el = mathInputRef.current;
    if (el == null) return;
    if (suppressAutocompleteRef.current) {
      suppressAutocompleteRef.current = false;
      setSuggestion(null);
      return;
    }
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (start !== end) {
      setSuggestion(null);
      return;
    }
    const token = detectCommandToken(el.value, start);
    if (token == null) {
      setSuggestion(null);
      return;
    }
    const items = autocompleteMathCommands(token.query);
    if (items.length === 0) {
      setSuggestion(null);
      return;
    }
    setSuggestionAnchor(el);
    setSuggestion((prev) =>
      prev != null && prev.query === token.query && prev.tokenStart === token.tokenStart
        ? prev
        : { ...token, items, selected: 0 },
    );
  }, []);

  /* Каретка + подсказка одним движением (onSelect/onClick/onKeyUp поля). */
  const syncMathCaret = useCallback(() => {
    syncMathCursor();
    syncAutocomplete();
  }, [syncMathCursor, syncAutocomplete]);

  /* Коммит подсказки: заменяет набранный токен на `insertion`, каретка — в первый
     слот (у \frac{}{} это числитель). Фокус остаётся в поле ввода. */
  const acceptSuggestion = useCallback((index: number) => {
    const el = mathInputRef.current;
    if (el == null || suggestion == null) return;
    const item = suggestion.items[index];
    if (item == null) return;
    const insertion = item.insertion ?? item.command;
    const caretInInsertion = item.insertionPlaceholders?.[0] ?? insertion.length;
    const { text: next, caret } = replaceCommandToken(
      el.value,
      suggestion.tokenStart,
      suggestion.tokenEnd,
      insertion,
      caretInInsertion,
    );
    setSuggestion(null);
    setSuggestionAnchor(null);
    suppressAutocompleteRef.current = true;
    setMathInput(next);
    onChange(block.id, { ...block, type: 'math', latex: next } as ContentBlock);
    setMathCursor(caret);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = caret;
      setMathCursor(caret);
    });
  }, [suggestion, block, onChange]);

  /* Клавиатура поля: `=` — shared stepping action (старт/шаг вычисления,
     а не вставка символа, когда поглощён); остальное — только попап подсказок. */
  const handleMathKeyDown = useCallback((event: ReactKeyboardEvent) => {
    if (event.key === '=' && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      if (mathStep.pressEquals()) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }
    if (suggestion == null) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      setSuggestion((prev) =>
        prev == null ? prev : { ...prev, selected: (prev.selected + 1) % prev.items.length },
      );
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      setSuggestion((prev) =>
        prev == null
          ? prev
          : { ...prev, selected: (prev.selected - 1 + prev.items.length) % prev.items.length },
      );
      return;
    }
    if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      event.stopPropagation();
      acceptSuggestion(suggestion.selected);
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      acceptSuggestion(suggestion.selected);
      return;
    }
    if (event.key === 'Escape') {
      event.stopPropagation();
      closeSuggestion();
    }
  }, [suggestion, acceptSuggestion, closeSuggestion, mathStep]);

  const insertAtCursor = useCallback((symbol: string) => {
    // Toolbar `=`: тот же shared stepping action, что и клавиатурный `=`
    // (старт/шаг вместо вставки символа, когда поглощён).
    if (symbol === '=' && block.type === 'math' && mathStep.pressEquals()) return;
    // Программная вставка кнопкой тулбара — не триггерит попап для вставленной команды.
    suppressAutocompleteRef.current = true;
    setSuggestion(null);
    if (mathInputRef.current) {
      const el = mathInputRef.current;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const newVal = mathInput.substring(0, start) + symbol + mathInput.substring(end);
      setMathInput(newVal);
      onChange(block.id, { ...block, type: 'math', latex: newVal } as ContentBlock);
      setMathCursor(start + symbol.length);
      setTimeout(() => {
        el.selectionStart = el.selectionEnd = start + symbol.length;
        el.focus();
      }, 0);
    } else {
      const newVal = mathInput + symbol;
      setMathInput(newVal);
      onChange(block.id, { ...block, type: 'math', latex: newVal } as ContentBlock);
      setMathCursor(newVal.length);
    }
  }, [mathInput, block, onChange, mathStep]);

  useImperativeHandle(ref, () => ({
    insertAtCursor,
  }), [insertAtCursor]);

  return (
    <Box
      data-block-id={block.id}
      data-block-type={block.type}
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 0.5,
        p: 1,
        border: '1px solid',
        borderColor: S.border,
        borderRadius: `${S.radius.sm}px`,
        bgcolor: S.bgSecondary,
        transition: 'border-color 200ms ease',
        '&:hover': { borderColor: S.borderStrong },
        '&:hover .content-block-drag-handle, &:focus-within .content-block-drag-handle': {
          opacity: 1,
        },
      }}
    >
      {!readOnly && (
        <BlockOrderControls
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          onMoveUp={() => onMoveUp(block.id)}
          onMoveDown={() => onMoveDown(block.id)}
          dragHandleProps={dragHandleProps}
          isDragging={isDragging}
          testIdPrefix={`block-order-${block.id}`}
        />
      )}

      <Box sx={{ flex: 1, minWidth: 0 }}>
        {/* ── TEXT Block ── */}
        {block.type === 'text' && (
          <TextField
            inputRef={(el: HTMLTextAreaElement | null) => {
              if (el) {
                el.dataset.blockId = block.id;
              }
            }}
            value={block.value}
            onChange={(e) => onChange(block.id, { ...block, value: e.target.value })}
            onSelect={(e) => {
              const target = e.target as HTMLTextAreaElement;
              const start = target.selectionStart ?? 0;
              const end = target.selectionEnd ?? 0;
              if (start < end) {
                onTextSelection({ blockId: block.id, start, end });
              } else {
                onTextSelection(null);
              }
            }}
            placeholder="Введите текст..."
            fullWidth
            multiline
            minRows={1}
            maxRows={8}
            variant="standard"
            InputProps={{
              disableUnderline: true,
              sx: { color: S.textPrimary, fontSize: '0.9rem' },
            }}
            disabled={readOnly}
          />
        )}

        {/* ── MATH Block ── */}
        {block.type === 'math' && (
          <Box>
            {isMathFocused && !readOnly ? (
              <Box sx={{ border: `1px solid ${S.accent}`, borderRadius: `${S.radius.md}px`, bgcolor: S.bgPrimary, p: 1.5 }}>
                <TextField
                  inputRef={mathInputRef}
                  value={mathInput}
                  onChange={(e) => {
                    // Any edit is an active interaction with this block:
                    // cancel a delayed collapse inherited from the previous
                    // blur so it cannot unmount the input mid-change.
                    if (mathBlurTimerRef.current != null) {
                      clearTimeout(mathBlurTimerRef.current);
                      mathBlurTimerRef.current = null;
                    }
                    setMathInput(e.target.value);
                    onChange(block.id, { ...block, latex: e.target.value });
                    // DOM-узел уже содержит новое значение — детектим `\`-токен сразу.
                    syncAutocomplete();
                  }}
                  onSelect={syncMathCaret}
                  onKeyUp={syncMathCaret}
                  onClick={syncMathCaret}
                  onKeyDown={handleMathKeyDown}
                  onFocus={() => {
                    // Re-focus inside the 150ms grace window cancels the
                    // pending collapse: blur → focus-back (toolbar/canvas
                    // click, programmatic refocus) must never unmount a
                    // focused, actively edited input — the delayed collapse
                    // used to fire anyway, dropping any edit dispatched in
                    // that window (and the React onChange with it).
                    if (mathBlurTimerRef.current != null) {
                      clearTimeout(mathBlurTimerRef.current);
                      mathBlurTimerRef.current = null;
                    }
                  }}
                  onBlur={() => {
                    if (mathBlurTimerRef.current != null) {
                      clearTimeout(mathBlurTimerRef.current);
                    }
                    mathBlurTimerRef.current = setTimeout(() => {
                      mathBlurTimerRef.current = null;
                      closeSuggestion();
                      onBlurMathBlock();
                    }, 150);
                  }}
                  placeholder="Введите пример, например: 10 + x = 15"
                  fullWidth
                  variant="standard"
                  inputProps={{
                    spellCheck: false,
                    'aria-label': 'Математическое выражение (LaTeX)',
                    'aria-autocomplete': 'list',
                    'aria-expanded': suggestion != null,
                  }}
                  InputProps={{
                    disableUnderline: true,
                    sx: {
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: '0.85rem',
                      color: S.accent,
                      px: 0.5,
                      py: 0.25,
                    },
                  }}
                />
                <MathAutocomplete
                  open={suggestion != null}
                  items={suggestion?.items ?? []}
                  selectedIndex={suggestion?.selected ?? 0}
                  anchorEl={suggestionAnchor}
                  onPick={acceptSuggestion}
                  onClose={closeSuggestion}
                />
                {fractionHint && (
                  <Typography
                    variant="caption"
                    data-testid="fraction-hint"
                    sx={{ display: 'block', color: S.textMuted, fontSize: '0.7rem', px: 0.5, pt: 0.5 }}
                  >
                    {FRACTION_HINT_TEXT[fractionHint]}
                  </Typography>
                )}
                {mathInput && (
                  <Box
                    onMouseDown={(e) => {
                      // Clicking the inline preview is part of editing the
                      // focused formula, not a request to collapse it.
                      e.preventDefault();
                      if (mathBlurTimerRef.current != null) {
                        clearTimeout(mathBlurTimerRef.current);
                        mathBlurTimerRef.current = null;
                      }
                      mathInputRef.current?.focus();
                    }}
                    sx={{ py: 1, display: 'flex', justifyContent: 'center', borderTop: `1px solid ${S.border}`, mt: 0.5 }}
                  >
                    <EquationPreview latex={mathInput} displayMode={block.displayMode ?? true} />
                  </Box>
                )}
              </Box>
            ) : (
              /* Blurred: clean KaTeX render */
              <Box
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (!readOnly) onFocusMathBlock(block.id);
                }}
                sx={{
                  py: mathInput ? 1.5 : 0.75,
                  px: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: 0.5,
                  borderRadius: `${S.radius.md}px`,
                  border: `1px solid transparent`,
                  cursor: readOnly ? 'default' : 'pointer',
                  minHeight: 40,
                  transition: 'border-color 150ms ease, background 150ms ease',
                  '&:hover': !readOnly ? { border: `1px dashed ${S.borderStrong}`, bgcolor: S.hover } : undefined,
                }}
              >
                {mathInput ? (
                  <EquationPreview latex={mathInput} displayMode={block.displayMode ?? true} />
                ) : !readOnly ? (
                  <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.8rem', fontStyle: 'italic' }}>
                    Нажмите, чтобы ввести пример
                  </Typography>
                ) : (
                  <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.8rem', fontStyle: 'italic' }}>
                    (пустой пример)
                  </Typography>
                )}
              </Box>
            )}
          </Box>
        )}

        {/* ── ANSWER_PLACEHOLDER Block ── */}
        {block.type === 'answer_placeholder' && (
          <Box
            onClick={() => onFocusPlaceholder(block.id)}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              py: 1,
              px: 1.5,
              bgcolor: focusedPlaceholderId === block.id ? S.accentSoft : S.bgPrimary,
              borderRadius: `${S.radius.sm}px`,
              border: `1.5px dashed ${focusedPlaceholderId === block.id ? S.accent : S.borderStrong}`,
              cursor: 'pointer',
              transition: 'all 200ms ease',
              '&:hover': {
                borderColor: S.accent,
                bgcolor: S.accentSoft,
              },
            }}
          >
            <PlaceholderIcon sx={{ fontSize: 18, color: S.accent }} />
            <Typography variant="body2" sx={{ color: S.textPrimary, fontWeight: 500, fontSize: '0.85rem' }}>
              Поле для ответа №{placeholderIndex ?? '?'}
            </Typography>
            <Chip
              label={block.expectedType === 'NUMBER' ? 'Число' : block.expectedType === 'DECIMAL' ? 'Десятичное' : block.expectedType === 'EXPRESSION' ? 'Формула' : 'Текст'}
              size="small"
              sx={{
                height: 20,
                fontSize: '0.65rem',
                bgcolor: S.bgElevated,
                color: S.textMuted,
                border: `1px solid ${S.border}`,
                ml: 'auto',
              }}
            />
            {!readOnly && (
              <TextField
                select
                size="small"
                value={block.expectedType}
                  onChange={(e) => {
                    e.stopPropagation();
                    onChange(block.id, { ...block, expectedType: e.target.value as AnswerPlaceholderContentBlock['expectedType'] });
                  }}
                onClick={(e) => e.stopPropagation()}
                sx={{
                  width: 110,
                  '& .MuiInputBase-root': { bgcolor: S.bgSecondary, borderRadius: `${S.radius.sm}px`, height: 28 },
                  '& input': { color: S.textSecondary, fontSize: '0.75rem', py: '4px !important' },
                }}
              >
                <MenuItem value="NUMBER">Число</MenuItem>
                {questionType !== 'FILL_GAPS' && <MenuItem value="EXPRESSION">Формула</MenuItem>}
                {questionType === 'FILL_GAPS' && <MenuItem value="DECIMAL">Десятичное</MenuItem>}
                <MenuItem value="TEXT">Текст</MenuItem>
              </TextField>
            )}
          </Box>
        )}

        {/* ── YOUTUBE Block ── */}
        {block.type === 'YOUTUBE' && (
          <QuestionYouTubeBlock
            block={block}
            readOnly={readOnly}
            onChange={onChange}
          />
        )}

        {/* ── IMAGE Block ── */}
        {block.type === 'image' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <TextField
              value={block.url}
              onChange={(e) => onChange(block.id, { ...block, url: e.target.value })}
              placeholder="URL изображения..."
              fullWidth
              variant="standard"
              InputProps={{
                disableUnderline: true,
                sx: { color: S.textPrimary },
              }}
              disabled={readOnly}
            />
            {block.url && (
              <Box component="img" src={block.url} alt={block.caption ?? ''} sx={{ maxWidth: '100%', maxHeight: 200, borderRadius: `${S.radius.sm}px` }} />
            )}
          </Box>
        )}
      </Box>

      {!readOnly && (
        <IconButton
          size="small"
          color="error"
          aria-label="Удалить блок"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onRemove(block.id);
          }}
          sx={{ mt: 0.5, opacity: 0.6, '&:hover': { opacity: 1 } }}
        >
          <DeleteIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
});

/* ═══════════════════════════════════════════════════════════════════════════
   Answer Panel
   ═══════════════════════════════════════════════════════════════════════════ */

interface AnswerPanelProps {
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

const AnswerPanel: React.FC<AnswerPanelProps> = ({
  questionType, contentBlocks, choiceOptions, onChoiceOptionsChange,
  correctAnswer, onCorrectAnswerChange,
  correctAnswersByPlaceholder, onCorrectAnswersByPlaceholderChange,
  placeholderSettings, onPlaceholderSettingsChange,
  onSelectGap,
  focusedPlaceholderId, readOnly, onDeletePlaceholder, gapCardRefs,
  highlightedGapId, prefersReducedMotion, showCorrectAnswers = true,
  sentenceTokens,
}) => {
  const placeholders = useMemo(
    () => contentBlocks.filter((b): b is AnswerPlaceholderContentBlock => b.type === 'answer_placeholder'),
    [contentBlocks],
  );

  const [expandedSettings, setExpandedSettings] = useState<Record<string, boolean>>({});

  const isChoice = isChoiceType(questionType);
  const isDirectAnswer = DIRECT_ANSWER_TYPES.has(questionType);

  /* ── DISPLAY view of the stored numerical answer ──
     CANONICAL VALUE ≠ DISPLAY VALUE. `correctAnswer` stays exactly what the
     Math Engine produced (`formatRational`: `10`, `7/6`, `20/2`, `-7/6`) or what
     the teacher typed; the KaTeX overlay only DERIVES a view of it
     (`canonicalAnswerToLatex` → `rationalToLatex`) and never writes back,
     never reduces and never turns a rational into floating point. The
     TextField below keeps owning the value, so the existing edit mechanism is
     untouched — the two modes are just EDIT (focused → canonical text) and
     DISPLAY (resting → rendered mathematics).

     Gated on the ANSWER FORMAT (`questionType === 'NUMBER'`), never on the
     string alone: `7/6` in a `SHORT_TEXT` answer, or any non-mathematical
     value, keeps its existing plain-text display. `null` from the adapter
     (empty, `7/0`, `Москва`) falls back to the same plain text. */
  const answerLatex = useMemo(
    () => (questionType === 'NUMBER' ? canonicalAnswerToLatex(correctAnswer) : null),
    [questionType, correctAnswer],
  );
  const [answerFocused, setAnswerFocused] = useState(false);
  const showMathAnswer = answerLatex != null && !answerFocused;

  /* ── Choice types ── */
  if (isChoice) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {questionType === 'TRUE_FALSE' ? (
            <RadioIcon sx={{ fontSize: 16, color: S.textMuted }} />
          ) : questionType === 'MULTIPLE_CHOICE' ? (
            <CheckboxIcon sx={{ fontSize: 16, color: S.textMuted }} />
          ) : (
            <RadioIcon sx={{ fontSize: 16, color: S.textMuted }} />
          )}
          <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600 }}>
            {questionType === 'TRUE_FALSE' ? 'Верное утверждение' : 'Варианты ответа'}
          </Typography>
        </Box>

        {choiceOptions.map((opt, idx) => (
          <Box
            key={opt.id}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              p: 0.75,
              borderRadius: `${S.radius.sm}px`,
              border: `1px solid ${opt.isCorrect ? S.accent : S.border}`,
              bgcolor: opt.isCorrect ? S.accentSoft : S.bgPrimary,
              transition: 'all 200ms ease',
            }}
          >
            {questionType === 'MULTIPLE_CHOICE' ? (
              <CheckboxIcon sx={{ fontSize: 16, color: opt.isCorrect ? S.accent : S.textMuted }} />
            ) : (
              <RadioIcon sx={{ fontSize: 16, color: opt.isCorrect ? S.accent : S.textMuted }} />
            )}
            <TextField
              value={opt.text}
              onChange={(e) => {
                const updated = choiceOptions.map((o) => o.id === opt.id ? { ...o, text: e.target.value } : o);
                onChoiceOptionsChange(updated);
              }}
              placeholder={questionType === 'TRUE_FALSE' ? (idx === 0 ? 'Верно' : 'Неверно') : `Вариант ${idx + 1}`}
              fullWidth
              size="small"
              disabled={readOnly || questionType === 'TRUE_FALSE'}
              sx={{
                '& .MuiInputBase-root': { bgcolor: 'transparent', borderRadius: `${S.radius.sm}px` },
                '& input': { color: S.textPrimary, fontSize: '0.85rem' },
              }}
            />
            {questionType !== 'TRUE_FALSE' && (
              <Button
                size="small"
                variant="text"
                onClick={() => {
                  const updated = choiceOptions.map((o) => o.id === opt.id ? { ...o, isCorrect: !o.isCorrect } : o);
                  onChoiceOptionsChange(updated);
                }}
                sx={{
                  minWidth: 60, textTransform: 'none', fontSize: '0.75rem',
                  color: opt.isCorrect ? S.accent : S.textMuted,
                  '&:hover': { bgcolor: S.hover },
                }}
                disabled={readOnly}
              >
                {opt.isCorrect ? '✓ Верно' : 'Неверно'}
              </Button>
            )}
            {choiceOptions.length > 2 && !readOnly && questionType !== 'TRUE_FALSE' && (
              <IconButton size="small" color="error" onClick={() => onChoiceOptionsChange(choiceOptions.filter((o) => o.id !== opt.id))} sx={{ opacity: 0.5, '&:hover': { opacity: 1 } }}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        ))}

        {!readOnly && questionType !== 'TRUE_FALSE' && (
          <Button
            size="small"
            startIcon={<AddIcon />}
            onClick={() => onChoiceOptionsChange([...choiceOptions, { id: crypto.randomUUID(), text: '', isCorrect: false }])}
            sx={{ alignSelf: 'flex-start', textTransform: 'none', color: S.accent, '&:hover': { bgcolor: S.accentSoft } }}
          >
            Добавить вариант
          </Button>
        )}
      </Box>
    );
  }

  /* ── Direct answer types (NUMBER, SHORT_TEXT) ── */
  if (isDirectAnswer) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box>
          <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600, display: 'block', mb: 0.75 }}>
            Правильный ответ *
          </Typography>
          <Box sx={{ position: 'relative' }}>
            <TextField
              value={correctAnswer}
              onChange={(e) => onCorrectAnswerChange(e.target.value)}
              onFocus={() => setAnswerFocused(true)}
              onBlur={() => setAnswerFocused(false)}
              placeholder={questionType === 'NUMBER' ? 'Например: 42' : 'Введите ответ'}
              fullWidth
              size="small"
              disabled={readOnly}
              sx={{
                '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px` },
                '& input': { color: S.textPrimary, fontFamily: 'monospace' },
              }}
            />
            {/* Display mode of the same field: the existing KaTeX path draws the
                stored answer as real mathematics. Non-interactive, so clicking it
                focuses the input underneath and hands over to edit mode.
                `inset: 1px` keeps the plate inside the outlined border, which
                stays visible. */}
            {showMathAnswer && (
              <Box aria-hidden sx={{ position: 'absolute', inset: '1px', pointerEvents: 'none' }}>
                <MathAnswerDisplay latex={answerLatex} surface={S.bgPrimary} />
              </Box>
            )}
          </Box>
          {correctAnswer.trim() && (
            <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Chip
                label="Правильный ответ задан"
                size="small"
                sx={{
                  height: 20, fontSize: '0.65rem',
                  bgcolor: S.accentSoft, color: S.accent,
                  border: `1px solid ${S.accent}`,
                }}
              />
            </Box>
          )}
        </Box>
      </Box>
    );
  }

  /* ── Placeholder answer types (INPUT, EXPRESSION, FILL_IN_BLANKS) ── */
  if (isContentPlaceholderType(questionType)) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {/* Per-placeholder correct answers */}
        {placeholders.length > 0 && showCorrectAnswers && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600 }}>
              Правильные ответы по полям
            </Typography>
            {placeholders.map((ph, idx) => {
              const answers = correctAnswersByPlaceholder[ph.id] ?? [];
              const isFocused = focusedPlaceholderId === ph.id;
              const isHighlighted = highlightedGapId === ph.id;
              return (
                <GapCard
                  key={ph.id}
                  ph={ph}
                  idx={idx}
                  isFocused={isFocused}
                  isHighlighted={isHighlighted}
                  gapCardRefs={gapCardRefs}
                  onSelectGap={onSelectGap}
                  onDeletePlaceholder={onDeletePlaceholder}
                  readOnly={readOnly}
                  answers={answers}
                  correctAnswersByPlaceholder={correctAnswersByPlaceholder}
                  onCorrectAnswersByPlaceholderChange={onCorrectAnswersByPlaceholderChange}
                  placeholderSettings={placeholderSettings}
                  onPlaceholderSettingsChange={onPlaceholderSettingsChange}
                  questionType={questionType}
                  expandedSettings={expandedSettings}
                  onToggleSettings={(id: string) => setExpandedSettings((prev) => ({ ...prev, [id]: !prev[id] }))}
                  prefersReducedMotion={prefersReducedMotion}
                />
              );
            })}
          </Box>
        )}

        {/* Empty state hint */}
        {placeholders.length === 0 && (
          <Box sx={{ p: 1.5, bgcolor: S.bgElevated, borderRadius: `${S.radius.sm}px`, border: `1px solid ${S.border}` }}>
            <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.8rem' }}>
              Добавьте блок «Ответ» в холст, чтобы связать поле ввода с правильным значением.
            </Typography>
          </Box>
        )}
      </Box>
    );
  }

  if (questionType === 'SENTENCE_BUILDER') {
    const canonicalText = sentenceTokens?.map((t) => t.text).join(' ') || '';
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box
          sx={{
            p: 1.5,
            bgcolor: S.bgElevated,
            borderRadius: `${S.radius.sm}px`,
            border: `1px solid ${S.border}`,
          }}
        >
          <Typography
            variant="caption"
            sx={{
              textTransform: 'uppercase',
              letterSpacing: 0.5,
              color: S.accent,
              fontWeight: 700,
              display: 'block',
              mb: 0.5,
            }}
          >
            Правильный ответ
          </Typography>
          {canonicalText ? (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
              {sentenceTokens?.map((token, idx) => (
                <Chip
                  key={token.id || idx}
                  label={token.text}
                  size="small"
                  sx={{
                    bgcolor: S.accentSoft,
                    color: S.accent,
                    border: `1px solid ${S.accent}`,
                    fontWeight: 600,
                    fontSize: '0.8rem',
                  }}
                />
              ))}
            </Box>
          ) : (
            <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.8rem' }}>
              Введите предложение на холсте задания слева, чтобы сформировать эталонный ответ.
            </Typography>
          )}
        </Box>

        <Typography variant="caption" sx={{ color: S.textMuted, fontSize: '0.75rem' }}>
          Эталон для автопроверки задаётся исходным предложением после «Разбить на слова» и не
          меняется перетаскиванием. Порядок предъявления ученику настраивается отдельно в списке
          слов слева.
        </Typography>
      </Box>
    );
  }

  /* ── Fallback ── */
  return (
    <Box sx={{ p: 1.5, bgcolor: S.bgElevated, borderRadius: `${S.radius.sm}px`, border: `1px solid ${S.border}` }}>
      <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.8rem' }}>
        Выберите тип вопроса для настройки ответа.
      </Typography>
    </Box>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════
   Math insight (right column) — display-only views over the lifted
   MathAnalysis. Math Engine owns the math (`result` + `steps[]`).

   Single-field contracts (no duplication):
   - ONE correct answer: `MathAnswerAssist` shows the FINAL result
     (`getMathFinalLatex/Payload` — the last step, never an intermediate)
     as a compact inline row directly above the existing answer panel, with
     NO separate «Математический результат» card and NO repeated
     «Ответ назначен / Ответ:» lines — the ПРАВИЛЬНЫЙ ОТВЕТ field itself is
     the single source of truth for the stored answer. The only write path
     is the explicit «Использовать как ответ» click, which assigns the FINAL
     result — an intermediate step can never become the answer here.
     - ONE explanation field: `MathExampleExplanations` renders one accordion
       per canvas math example (`Пример N`, positional binding) plus an
       `Общее объяснение` section, all over the EXISTING `explanation`
       state. Sections live inside the same plain string (`Пример N:`
       markers; see `explanationSections`), so storage stays the same
      `$…$` model. Each accordion offers an explicit, non-destructive
      per-example insert that writes only its own steps into its section
      (never auto-overwritten). Display per section is the single-pane
      `ExplanationVisualEditor` (task-editor): text blocks edited
      inline, formulas as visual KaTeX cards via the existing
      `EquationPreview`; parsing reuses `parseExplanation`. There is NO
      separate «Пошаговое решение» panel and NO second explanation model.
    - Generated steps never outlive their formula: the `=`-gate owns the
      lifecycle, and its existing reset (surfaced as `onEvaluationReset`)
      drops the bound section in the same tick. A second `hasEquals` watcher
      would duplicate state the hook already owns, and hiding the block with
      CSS would let the stale steps return on the next render/save/reopen.
   ═══════════════════════════════════════════════════════════════════════════ */

export interface MathInsightItem {
  blockId: string;
  /** 1-based index among math blocks (label only, shown when several). */
  index: number;
  analysis: MathAnalysis;
  /** `=`-gate anchor: false (or a non-ok status) means "nothing to show". */
  anchored: boolean;
}

export const MathAnswerAssist: React.FC<{
  items: MathInsightItem[];
  onUseAsAnswer: (value: string) => void;
  readOnly?: boolean;
}> = ({ items, onUseAsAnswer, readOnly }) => {
  const visible = items.filter(
    (item) =>
      item.anchored &&
      (item.analysis.status === 'ok' ||
        item.analysis.status === 'invalid' ||
        item.analysis.status === 'non-evaluable'),
  );
  if (visible.length === 0) return null;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {visible.map((item) => {
        const { analysis } = item;
        if (analysis.status === 'invalid') {
          return (
            <Alert key={item.blockId} data-testid="math-computed-error" severity="warning" sx={{ py: 0.25 }}>
              {analysis.message ?? 'Не удалось вычислить выражение'}
            </Alert>
          );
        }
        if (analysis.status === 'non-evaluable') {
          return (
            <Typography key={item.blockId} data-testid="math-computed-hint" variant="caption" sx={{ color: S.textMuted }}>
              {analysis.message ?? 'Выражение не вычисляется на этом этапе'}
            </Typography>
          );
        }
        const latex = getMathFinalLatex(analysis);
        const payload = getMathFinalPayload(analysis);
        if (latex == null || payload == null) return null;
        return (
          <Box key={item.blockId} data-testid="math-computed-answer" sx={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            {visible.length > 1 && (
              <Typography variant="caption" sx={{ color: S.textMuted, fontWeight: 600 }}>
                Пример {item.index}
              </Typography>
            )}
            <Typography variant="caption" sx={{ color: S.textMuted }}>
              Вычислено:
            </Typography>
            <Box data-testid="math-computed-formula" sx={{ display: 'inline-flex' }}>
              <EquationPreview latex={latex} displayMode={false} />
            </Box>
            {!readOnly && (
              <Button
                size="small"
                variant="contained"
                onClick={() => onUseAsAnswer(payload)}
                sx={{ textTransform: 'none', bgcolor: S.accent, color: '#0F172A', fontWeight: 600, '&:hover': { bgcolor: '#3BCC6B' } }}
              >
                Использовать как ответ
              </Button>
            )}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
};

const FILL_GAPS_ALLOWED_TYPES: ReadonlySet<AnswerPlaceholderContentBlock['expectedType']> = new Set(['TEXT', 'NUMBER', 'DECIMAL']);

/**
 * Neutral media blocks in FILL_GAPS. Like IMAGE, YOUTUBE is a media block of
 * the condition: it never participates in gap markers/counting, selection or
 * answerPanel state. It must not enter `FillGapsInlineEditor` (its DOM only
 * represents text/gaps/math), otherwise adding/removing media changes the
 * rich-text structure key, recreates the inline editor and gets dropped on
 * the next `onInput`.
 */
const FILL_GAPS_NEUTRAL_MEDIA_TYPES: ReadonlySet<ContentBlock['type']> = new Set(['YOUTUBE', 'image']);

export function isFillGapsNeutralMediaBlock(block: ContentBlock): boolean {
  return FILL_GAPS_NEUTRAL_MEDIA_TYPES.has(block.type);
}

/**
 * Replace one editable flow segment's blocks inside the full ordered array.
 * Neutral media segments before/after it keep their exact objects and order;
 * ids/data of untouched blocks are preserved.
 */
export function replaceFlowSegmentBlocks(
  allBlocks: ContentBlock[],
  segment: BlockFlowSegment<ContentBlock>,
  nextSegmentBlocks: ContentBlock[],
): ContentBlock[] {
  return [
    ...allBlocks.slice(0, segment.startIndex),
    ...nextSegmentBlocks,
    ...allBlocks.slice(segment.endIndex + 1),
  ];
}

const DEFAULT_PLACEHOLDER_SETTINGS: Readonly<PlaceholderSettings> = {
  caseSensitive: false,
  trimWhitespace: true,
  normalizeWhitespace: true,
  normalizeYo: true,
} as const;

function validateFillGapsState(state: ComposerState): string | null {
  const placeholders = state.contentBlocks.filter((b): b is AnswerPlaceholderContentBlock => b.type === 'answer_placeholder');
  if (placeholders.length === 0) return 'Добавьте хотя бы один блок «Ответ» на холст задания';
  for (const ph of placeholders) {
    if (!FILL_GAPS_ALLOWED_TYPES.has(ph.expectedType)) {
      return `Поле «Ответ» #${placeholders.indexOf(ph) + 1} имеет недопустимый тип «${ph.expectedType}»`;
    }
  }
  const hasUnfilled = placeholders.some((ph) => {
    const answers = state.correctAnswersByPlaceholder[ph.id];
    return !answers || answers.length === 0 || answers.every((a) => !a.trim());
  });
  if (hasUnfilled) return 'Укажите правильный ответ для каждого поля ввода на холсте';
  return null;
}

export function validateComposerState(state: ComposerState): string | null {
  if (state.questionType === 'SENTENCE_BUILDER') {
    const result = validateSentenceTokens(state.sentenceTokens);
    if (!result.isValid) {
      if (result.errors.includes('MIN_TOKENS')) return 'Добавьте минимум 2 слова';
      if (result.errors.includes('EMPTY_TOKEN')) return 'Все токены должны иметь текст';
      if (result.errors.includes('DUPLICATE_ID')) return 'ID токенов должны быть уникальны';
      return 'Токены невалидны';
    }
    return null;
  }
  if (isChoiceType(state.questionType)) {
    const validOptions = state.choiceOptions.filter((o) => o.text.trim().length > 0);
    if (validOptions.length < 2) return 'Добавьте минимум 2 варианта ответа с текстом';
    if (!validOptions.some((o) => o.isCorrect)) return 'Отметьте хотя бы один вариант как правильный';
    // Choice types also use the canvas for the question text (condition)
    if (!buildQuestionText(state.contentBlocks).trim()) return 'Добавьте условие задания';
    return null;
  }

  if (isCanvasConditionType(state.questionType)) {
    if (!buildQuestionText(state.contentBlocks).trim()) return 'Добавьте условие задания';
    if (!state.correctAnswer || !state.correctAnswer.trim()) return 'Укажите правильный ответ';
    return null;
  }

  if (state.questionType === 'FILL_GAPS') {
    return validateFillGapsState(state);
  }

  if (isContentPlaceholderType(state.questionType)) {
    const placeholders = state.contentBlocks.filter((b): b is AnswerPlaceholderContentBlock => b.type === 'answer_placeholder');
    if (placeholders.length === 0) return 'Добавьте хотя бы один блок «Ответ» на холст задания';
    const hasUnfilled = placeholders.some((ph) => {
      const answers = state.correctAnswersByPlaceholder[ph.id];
      return !answers || answers.length === 0 || answers.every((a) => !a.trim());
    });
    if (hasUnfilled) return 'Укажите правильный ответ для каждого поля ввода на холсте';
    return null;
  }

  return null;
}

interface BlockRemovalResult {
  contentBlocks: ContentBlock[];
  correctAnswersByPlaceholder: Record<string, string[]>;
  placeholderSettings: Record<string, PlaceholderSettings>;
  correctAnswer: string;
}

/**
 * Удаление блока с холста — ЧИСТАЯ функция (без побочных эффектов и без
 * мутации состояния).
 *
 * Иммутабельность: возвращаются НОВЫЕ объекты блоков. Соседние текстовые
 * блоки прежнего состояния не меняются (`value = …` по объекту из прошлого
 * состояния нарушало правило React «не мутируй state» и ломало Strict Mode).
 *
 * Пробелы и пунктуация: удалённый пропуск восстанавливает ИСХОДНЫЙ текст
 * (`sourceText` блока), а не «правильный ответ» — ответ автор может изменить
 * (синоним, несколько вариантов), и тогда предложение после удаления пропуска
 * искажалось, а при удалённом ответе слово пропадало из текста совсем.
 * Граничные пробелы соседних блоков сохраняются как есть: предложение после
 * удаления пропуска читается ровно так же, как до его создания.
 *
 * Для вопросов, загруженных с сервера, исходный текст неизвестен (бэкенд его
 * не хранит) — тогда используется первый вариант ответа.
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
  if (removed.type !== 'answer_placeholder') {
    // Neutral blocks (YOUTUBE/IMAGE/MATH/TEXT) are removed as-is: deleting
    // media must never merge or rewrite neighbouring TEXT/gap blocks.
    contentBlocks = [...blocks.slice(0, idx), ...blocks.slice(idx + 1)];
  } else if (prevBlock?.type === 'text' && nextBlock?.type === 'text') {
    // Пропуск в середине: два текстовых блока склеиваются в один.
    contentBlocks = [
      ...blocks.slice(0, idx - 1),
      { ...prevBlock, value: prevBlock.value + restoredText + nextBlock.value },
      ...blocks.slice(idx + 2),
    ];
  } else if (prevBlock?.type === 'text') {
    // Пропуск в конце: восстановленный текст дописывается к предыдущему блоку.
    contentBlocks = [
      ...blocks.slice(0, idx - 1),
      { ...prevBlock, value: prevBlock.value + restoredText },
      ...blocks.slice(idx + 1),
    ];
  } else if (nextBlock?.type === 'text') {
    // Пропуск в начале: восстановленный текст приписывается к следующему блоку.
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

  // Clear correctAnswer when removing the last math block and no other content blocks remain
  const correctAnswer =
    removed.type === 'math' && contentBlocks.length === 0 ? '' : state.correctAnswer;

  return { contentBlocks, correctAnswersByPlaceholder, placeholderSettings, correctAnswer };
}

/* ═══════════════════════════════════════════════════════════════════════════
   Question Composer (Main Component)
   ═══════════════════════════════════════════════════════════════════════════ */

interface QuestionComposerProps {
  open: boolean;
  exerciseId: number;
  questionId: string | null;
  questionIndex?: number;
  onClose: () => void;
}

export const QuestionComposer: React.FC<QuestionComposerProps> = ({
  open,
  exerciseId,
  questionId,
  questionIndex,
  onClose,
}) => {
  const isEditMode = questionId != null;
  const { data: existingQuestion, isLoading: loadingQuestion } = useQuestion(isEditMode ? questionId : null);
  const createQuestion = useCreateQuestion(exerciseId);
  const updateQuestion = useUpdateQuestion(exerciseId);

  const navigate = useNavigate();
  const [state, setState] = useState<ComposerState>(createEmptyState);
  const fillGapsSegments = useMemo(
    () => splitBlockFlow(state.contentBlocks, isFillGapsNeutralMediaBlock),
    [state.contentBlocks],
  );
  const dndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );
  const [previewMode, setPreviewMode] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [focusedPlaceholderId, setFocusedPlaceholderId] = useState<string | null>(null);
  /**
   * Подсказка «сначала выберите целевое поле» для кнопки «Использовать как
   * ответ»: при нескольких полях и отсутствии фокуса запись в первое попавшееся
   * поле перезаписала бы чужой ответ.
   */
  const [answerTargetNotice, setAnswerTargetNotice] = useState<string | null>(null);
  const [focusedMathBlockId, setFocusedMathBlockId] = useState<string | null>(null);
  const [highlightedGapId, setHighlightedGapId] = useState<string | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [textSelection, setTextSelection] = useState<TextSelection | null>(null);
  const savedTextSelectionRef = useRef<TextSelection | null>(null);
  const [mathToolbarExpanded, setMathToolbarExpanded] = useState(false);
  const [youtubeDialogOpen, setYoutubeDialogOpen] = useState(false);
  const [showCorrectAnswers, setShowCorrectAnswers] = useState(true);
  const mathEditorRefs = useRef<Map<string, MathBlockHandle>>(new Map());
  const prevBlockCountRef = useRef(state.contentBlocks.length);
  const fillGapsEditorsRef = useRef<Map<string, FillGapsInlineEditorHandle>>(new Map());
  const getFillGapsSavedRange = useCallback(() => {
    for (const editor of fillGapsEditorsRef.current.values()) {
      const range = editor.getSavedRange();
      if (range) return range;
    }
    return null;
  }, []);
  const setFillGapsMakeGapPending = useCallback((pending: boolean) => {
    for (const editor of fillGapsEditorsRef.current.values()) {
      editor.setMakeGapPending(pending);
    }
  }, []);
  const resetFillGapsEditors = useCallback(() => {
    for (const editor of fillGapsEditorsRef.current.values()) {
      editor.resetUserEdit();
      editor.setMakeGapPending(false);
    }
  }, []);
  const gapCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  /** Флаг «сохранение уже выполняется» — защита от повторного запроса. */
  const saveInFlightRef = useRef(false);

  /* Lifted math evaluations (display-only): each math BlockEditor reports its
     hook-owned `{ analysis, anchored }`; the right column renders the final
     result and the full step sequence from it. No math is recomputed here. */
  const [mathInsights, setMathInsights] = useState<Record<string, { analysis: MathAnalysis; anchored: boolean }>>({});

  const handleMathAnalysisChange = useCallback(
    (blockId: string, info: { analysis: MathAnalysis; anchored: boolean } | null) => {
      setMathInsights((prev) => {
        if (info == null) {
          if (!(blockId in prev)) return prev;
          const next = { ...prev };
          delete next[blockId];
          return next;
        }
        const current = prev[blockId];
        if (current?.analysis === info.analysis && current.anchored === info.anchored) return prev;
        return { ...prev, [blockId]: info };
      });
    },
    [],
  );

  /* The `=`-gate dropped a block's step sequence: its generated explanation
     section can no longer describe any existing formula, so it is cleared in
     the same tick. `setExampleSection(…, '')` is the existing removal
     mechanism (marker included) — no new storage format, no second state.

     Everything else is untouched by design: the formula block, `correctAnswer`,
     the `Общее объяснение` section and every OTHER example's section survive —
     only the section positionally bound to THIS block is dropped. */
  const handleMathEvaluationReset = useCallback((blockId: string) => {
    setState((prev) => {
      const index = mathExampleIndexOf(prev.contentBlocks, blockId);
      // Unknown block (already removed from the canvas) → nothing is bound.
      if (index == null) return prev;
      const next = setExampleSection(prev.explanation, index, '');
      return next === prev.explanation ? prev : { ...prev, explanation: next };
    });
  }, []);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewAudience, setPreviewAudience] = useState<ExportAudience>('STUDENT');

  const documentExport = useDocumentExport({ kind: 'exercise', audience: previewAudience });
  const pdfExport = usePdfExport();

  const handleOpenPreview = useCallback(() => {
    if (!exerciseId || !questionId) return;
    setPreviewOpen(true);
    void documentExport.fetchExerciseFromApi(exerciseId, [questionId]);
  }, [exerciseId, questionId, documentExport]);

  const handleExportPdf = useCallback(async (audience: ExportAudience) => {
    if (!exerciseId || !questionId) return;
    const doc = await documentExport.fetchExerciseForExport(exerciseId, audience, [questionId]);
    if (doc) {
      const title = existingQuestion?.currentVersion?.title || `Вопрос ${questionIndex != null ? questionIndex + 1 : ''}`;
      await pdfExport.exportPdf(doc, title);
    }
  }, [exerciseId, questionId, documentExport, pdfExport, existingQuestion, questionIndex]);

  const historyRef = useRef<GapHistorySnapshot[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncUndoRedoButtons = useCallback(() => {
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
  }, []);

  const recordHistorySnapshot = useCallback((snapshot: GapHistorySnapshot) => {
    const cloned: GapHistorySnapshot = JSON.parse(JSON.stringify(snapshot));

    if (historyIndexRef.current === 0 && historyRef.current.length > 0) {
      historyRef.current[0] = {
        contentBlocks: JSON.parse(JSON.stringify(state.contentBlocks)),
        correctAnswersByPlaceholder: JSON.parse(JSON.stringify(state.correctAnswersByPlaceholder)),
        placeholderSettings: JSON.parse(JSON.stringify(state.placeholderSettings)),
      };
    }

    const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    newHistory.push(cloned);
    // Обрезка истории до MAX_HISTORY: индекс пересчитывается ПОСЛЕ обрезки и
    // всегда указывает на последний (самый свежий) снимок, поэтому Undo/Redo
    // не расходятся с содержимым истории после вытеснения старых снимков.
    const trimmed = newHistory.length > MAX_HISTORY
      ? newHistory.slice(newHistory.length - MAX_HISTORY)
      : newHistory;
    historyRef.current = trimmed;
    historyIndexRef.current = trimmed.length - 1;
    syncUndoRedoButtons();
  }, [syncUndoRedoButtons, state.contentBlocks, state.correctAnswersByPlaceholder, state.placeholderSettings]);

  useEffect(() => {
    const prevCount = prevBlockCountRef.current;
    const currCount = state.contentBlocks.length;
    prevBlockCountRef.current = currCount;
    if (currCount > prevCount) {
      const lastBlock = state.contentBlocks[currCount - 1];
      if (lastBlock?.type === 'math') {
        setFocusedMathBlockId(lastBlock.id);
      }
    }
  }, [state.contentBlocks]);

  useEffect(() => {
    if (!open) { setSubmitError(null); setTextSelection(null); savedTextSelectionRef.current = null; setMathToolbarExpanded(false); setAnswerTargetNotice(null); setYoutubeDialogOpen(false); return; }
    setSubmitError(null);
    setTextSelection(null);
    savedTextSelectionRef.current = null;
    setAnswerTargetNotice(null);
    let initialState: ComposerState;
    if (isEditMode && existingQuestion) {
      initialState = parseQuestionToState(existingQuestion);
    } else {
      initialState = createEmptyState();
    }
    setState(initialState);
    setMathInsights({});
    const initialSnapshot: GapHistorySnapshot = {
      contentBlocks: JSON.parse(JSON.stringify(initialState.contentBlocks)),
      correctAnswersByPlaceholder: JSON.parse(JSON.stringify(initialState.correctAnswersByPlaceholder)),
      placeholderSettings: JSON.parse(JSON.stringify(initialState.placeholderSettings)),
    };
    historyRef.current = [initialSnapshot];
    historyIndexRef.current = 0;
    syncUndoRedoButtons();
  }, [open, isEditMode, existingQuestion, syncUndoRedoButtons]);

  const isSaving = createQuestion.isPending || updateQuestion.isPending;
  const showContentBlocks = CONTENT_EDITOR_TYPES.has(state.questionType);

  /* ── Block operations ── */

  /* ── Block operations ──
     Adding an Example (`math`) block is the trigger for the initial question
     setup: the existing answer format is switched to `NUMBER`
     («Числовой ответ») in the SAME state transition that creates the block —
     no effects, no DOM hacks, no second source of truth. The transition
     mirrors the manual selector switch to a non-placeholder type (orphan
     `answer_placeholder` blocks are dropped, `sentenceTokens` cleared), so
     auto-switch and manual-switch can never diverge. Text/Image blocks leave
     the format untouched; `correctAnswer` is never filled automatically. */
  const addBlock = useCallback((type: ContentBlock['type']) => {
    setState((prev) => {
      let newBlock: ContentBlock;
      switch (type) {
        case 'math':
          newBlock = { type: 'math', id: crypto.randomUUID(), latex: '' };
          break;
        case 'answer_placeholder': {
          const expectedType: AnswerPlaceholderContentBlock['expectedType'] =
            prev.questionType === 'EXPRESSION'
              ? 'EXPRESSION'
              : prev.questionType === 'NUMBER'
              ? 'NUMBER'
              : prev.questionType === 'FILL_GAPS'
              ? 'TEXT'
              : 'TEXT';
          newBlock = { type: 'answer_placeholder', id: crypto.randomUUID(), expectedType };
          break;
        }
        case 'image':
          newBlock = { type: 'image', id: crypto.randomUUID(), url: '' };
          break;
        default:
          newBlock = { type: 'text', id: crypto.randomUUID(), value: '' };
      }
      if (type === 'math') {
        return {
          ...prev,
          questionType: 'NUMBER',
          contentBlocks: [...prev.contentBlocks.filter((b) => b.type !== 'answer_placeholder'), newBlock],
          sentenceTokens: [],
          sentencePresentationOrder: null,
        };
      }
      return { ...prev, contentBlocks: [...prev.contentBlocks, newBlock] };
    });
  }, []);

  const handleAddYoutubeBlock = useCallback((data: YoutubeBlockData) => {
    setState((prev) => ({
      ...prev,
      contentBlocks: [...prev.contentBlocks, createYoutubeContentBlock(data)],
    }));
    setYoutubeDialogOpen(false);
  }, []);

  const updateBlock = useCallback((id: string, block: ContentBlock) => {
    setState((prev) => ({
      ...prev,
      contentBlocks: prev.contentBlocks.map((b) => b.id === id ? block : b),
    }));
    setTextSelection((prev) => {
      if (!prev || prev.blockId !== id) return prev;
      if (block.type !== 'text') return null;
      if (prev.start >= block.value.length || prev.end > block.value.length) return null;
      return prev;
    });
  }, []);

  const handleFillGapsSegmentChange = useCallback(
    (segment: BlockFlowSegment<ContentBlock>, nextBlocks: ContentBlock[]) => {
      setState((prev) => {
        const segments = splitBlockFlow(prev.contentBlocks, isFillGapsNeutralMediaBlock);
        // Resolve the current range by segment key (state may have changed
        // since the render that produced the callback).
        const currentSegment = segments.find((candidate) => candidate.key === segment.key)
          ?? segment;
        return {
          ...prev,
          contentBlocks: replaceFlowSegmentBlocks(prev.contentBlocks, currentSegment, nextBlocks),
        };
      });
    },
    [],
  );

  const removeBlock = useCallback((id: string) => {
    // Drop the lifted math evaluation together with the block so a removed
    // formula never leaves a stale result in the right column.
    setMathInsights((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });

    // Новое состояние вычисляется ДО вызова setState: updater остаётся
    // чистой функцией (React вызывает её дважды в Strict Mode), а запись
    // истории выполняется в основном потоке, без setTimeout и без
    // побочных эффектов внутри updater'а.
    const next = removeBlockFromState(state, id);
    if (!next) return;

    setState((prev) => ({ ...prev, ...next }));
    recordHistorySnapshot({
      contentBlocks: next.contentBlocks,
      correctAnswersByPlaceholder: next.correctAnswersByPlaceholder,
      placeholderSettings: next.placeholderSettings,
    });
  }, [state, recordHistorySnapshot]);

  const handleMoveBlock = useCallback((blockId: string, direction: BlockMoveDirection) => {
    setState((prev) => {
      const nextBlocks = moveBlockInList(prev.contentBlocks, blockId, direction);
      if (nextBlocks === prev.contentBlocks) return prev;
      return { ...prev, contentBlocks: nextBlocks };
    });
  }, []);

  const handleMoveFillGapsSegment = useCallback((segmentKey: string, direction: BlockMoveDirection) => {
    setState((prev) => {
      const segments = splitBlockFlow(prev.contentBlocks, isFillGapsNeutralMediaBlock);
      const nextBlocks = moveFlowSegment(prev.contentBlocks, segments, segmentKey, direction);
      if (nextBlocks === prev.contentBlocks) return prev;
      return { ...prev, contentBlocks: nextBlocks };
    });
  }, []);

  const handleBlocksDragEnd = useCallback((event: DragEndEvent) => {
    const activeId = String(event.active.id);
    const overId = event.over?.id != null ? String(event.over.id) : null;
    if (!overId || activeId === overId) return;

    setState((prev) => {
      const fromIndex = prev.contentBlocks.findIndex((b) => b.id === activeId);
      const toIndex = prev.contentBlocks.findIndex((b) => b.id === overId);
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return prev;
      const nextBlocks = reorderBlocks(prev.contentBlocks, fromIndex, toIndex);
      if (nextBlocks === prev.contentBlocks) return prev;
      return { ...prev, contentBlocks: nextBlocks };
    });
  }, []);

  const handleFillGapsDragEnd = useCallback((event: DragEndEvent) => {
    const activeId = String(event.active.id);
    const overId = event.over?.id != null ? String(event.over.id) : null;
    if (!overId || activeId === overId) return;

    setState((prev) => {
      const segments = splitBlockFlow(prev.contentBlocks, isFillGapsNeutralMediaBlock);
      const fromIndex = segments.findIndex((segment) => segment.key === activeId);
      const toIndex = segments.findIndex((segment) => segment.key === overId);
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return prev;
      const reorderedSegments = reorderBlocks(segments, fromIndex, toIndex);
      if (reorderedSegments === segments) return prev;
      return {
        ...prev,
        contentBlocks: reorderedSegments.flatMap((segment) => segment.blocks),
      };
    });
  }, []);

  const handleMakeGap = useCallback(() => {
    if (state.questionType !== 'FILL_GAPS') return;

    // Сохранённый диапазон выделения — основной источник истины: он содержит
    // точные смещения внутри блока (их ведёт FillGapsInlineEditor).
    const savedRange = textSelection
      ?? savedTextSelectionRef.current
      ?? getFillGapsSavedRange()
      ?? null;

    // Текст текущего выделения: если автор поменял выделение после сохранения
    // диапазона, именно он определяет, что будет закрыто пропуском.
    const selText = (window.getSelection()?.toString() || '').trim();

    // Нечего закрывать пропуском.
    if (!savedRange && !selText) return;

    const target = resolveGapTarget(state.contentBlocks, savedRange, selText);
    if (!target) {
      if (import.meta.env.DEV) {
        console.error('[MakeGap] Target text block not found for selection:', savedRange, 'text:', selText);
      }
      return;
    }

    const blockId = target.block.id;
    let start = target.start;
    let end = target.end;

    const rawSlice = target.block.value.slice(start, end);
    const cleanAnswer = rawSlice.trim();
    if (!cleanAnswer) return;

    if (rawSlice !== cleanAnswer) {
      // Выделение захватило пробелы по краям: сузить диапазон до самого слова,
      // чтобы пробелы остались в соседних текстовых блоках (и предложение
      // восстановилось при удалении пропуска).
      const cleanIdx = findClosestIndex(target.block.value, cleanAnswer, start);
      if (cleanIdx !== -1) {
        start = cleanIdx;
        end = cleanIdx + cleanAnswer.length;
      }
    }

    setFillGapsMakeGapPending(true);

    const result = makeGap(
      state.contentBlocks,
      blockId,
      start,
      end,
    );
    if (!result) {
      setFillGapsMakeGapPending(false);
      return;
    }

    const nextState = {
      contentBlocks: result.blocks,
      correctAnswersByPlaceholder: {
        ...state.correctAnswersByPlaceholder,
        [result.placeholderId]: [result.correctAnswer],
      },
      placeholderSettings: {
        ...state.placeholderSettings,
        [result.placeholderId]: { ...DEFAULT_PLACEHOLDER_SETTINGS },
      },
    };

    setState((prev) => ({ ...prev, ...nextState }));
    recordHistorySnapshot(nextState);

    setFocusedPlaceholderId(result.placeholderId);
    setTextSelection(null);
    savedTextSelectionRef.current = null;
    window.getSelection()?.removeAllRanges();

    setTimeout(() => {
      setFillGapsMakeGapPending(false);
    }, 50);
  }, [textSelection, state.contentBlocks, state.questionType, state.correctAnswersByPlaceholder, state.placeholderSettings, recordHistorySnapshot, getFillGapsSavedRange, setFillGapsMakeGapPending]);

  const handleSelectionSaved = useCallback((selection: TextSelection | null) => {
    savedTextSelectionRef.current = selection;
  }, []);

  const handleAnswerButtonClick = useCallback(() => {
    const hasSelection = textSelection
      || savedTextSelectionRef.current
      || getFillGapsSavedRange()
      || (window.getSelection()?.toString().trim().length ?? 0) > 0;

    if (state.questionType === 'FILL_GAPS' && hasSelection) {
      handleMakeGap();
    } else {
      addBlock('answer_placeholder');
    }
  }, [textSelection, state.questionType, handleMakeGap, addBlock, getFillGapsSavedRange]);

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    const targetIndex = historyIndexRef.current - 1;
    const snapshot = historyRef.current[targetIndex];
    if (!snapshot) return;

    historyIndexRef.current = targetIndex;
    syncUndoRedoButtons();

    resetFillGapsEditors();

    setState((prev) => ({
      ...prev,
      contentBlocks: JSON.parse(JSON.stringify(snapshot.contentBlocks)),
      correctAnswersByPlaceholder: JSON.parse(JSON.stringify(snapshot.correctAnswersByPlaceholder)),
      placeholderSettings: JSON.parse(JSON.stringify(snapshot.placeholderSettings)),
    }));
    setTextSelection(null);
    window.getSelection()?.removeAllRanges();
  }, [syncUndoRedoButtons, resetFillGapsEditors]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    const targetIndex = historyIndexRef.current + 1;
    const snapshot = historyRef.current[targetIndex];
    if (!snapshot) return;

    historyIndexRef.current = targetIndex;
    syncUndoRedoButtons();

    resetFillGapsEditors();

    setState((prev) => ({
      ...prev,
      contentBlocks: JSON.parse(JSON.stringify(snapshot.contentBlocks)),
      correctAnswersByPlaceholder: JSON.parse(JSON.stringify(snapshot.correctAnswersByPlaceholder)),
      placeholderSettings: JSON.parse(JSON.stringify(snapshot.placeholderSettings)),
    }));
    setTextSelection(null);
    window.getSelection()?.removeAllRanges();
  }, [syncUndoRedoButtons, resetFillGapsEditors]);

  /* ── Scroll to focused gap card on double-click navigation ── */
  useEffect(() => {
    if (focusedPlaceholderId == null) return;
    const tryScroll = () => {
      const element = gapCardRefs.current.get(focusedPlaceholderId);
      if (!element) return;
      element.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    };
    requestAnimationFrame(tryScroll);
  }, [focusedPlaceholderId, showCorrectAnswers]);

  /* Выбор целевого поля снимает требование «сначала выберите поле». */
  useEffect(() => {
    setAnswerTargetNotice(null);
  }, [focusedPlaceholderId]);

  /* ── Visual highlight with auto-clear ── */
  useEffect(() => {
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
    if (focusedPlaceholderId == null) {
      setHighlightedGapId(null);
      return;
    }
    setHighlightedGapId(focusedPlaceholderId);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedGapId(null);
      highlightTimerRef.current = null;
    }, 1600);
    return () => {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
    };
  }, [focusedPlaceholderId, showCorrectAnswers]);

  /* ── Keyboard shortcuts (capture phase to override contentEditable) ── */
  useEffect(() => {
    if (!open) return;
    const handleKeyDownCapture = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const modKey = isMac ? e.metaKey : e.ctrlKey;
      if (!modKey) return;

      // Внутри обычного поля ввода (input/textarea/contentEditable) сочетание
      // принадлежит браузеру: перехват ломал бы штатную отмену правки текста
      // (Ctrl+Z / Cmd+Z) во всех полях диалога.
      //
      // Исключение — холст FILL_GAPS (`FillGapsInlineEditor`): это
      // contentEditable, но нативный отменный в нём заблокирован самим
      // редактором, а отмену ведёт композитор (Undo/Redo по истории пропусков).
      const active = document.activeElement;
      const isComposerCanvas = active instanceof HTMLElement
        && active.closest('[data-composer-root]') != null;
      if (!isComposerCanvas && isNativeTextEditingTarget(active)) return;

      if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (!isMac && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        e.stopPropagation();
        handleRedo();
      } else if (e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        handleMakeGap();
      }
    };
    window.addEventListener('keydown', handleKeyDownCapture, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDownCapture, { capture: true });
  }, [open, handleUndo, handleRedo, handleMakeGap]);

  const insertMathSymbol = useCallback((symbol: string) => {
    if (focusedMathBlockId != null) {
      const editorRef = mathEditorRefs.current.get(focusedMathBlockId);
      if (editorRef) {
        editorRef.insertAtCursor(symbol);
        return;
      }
    } else if (symbol === '=') {
      // Unfocused toolbar `=`: route through the shared stepping transition
      // of the last math block instead of appending a raw `=`, which could
      // never advance steps and accumulated `=` on every press (stuck
      // result). Headless-safe: a consumed press touches no DOM; otherwise
      // insertAtCursor appends exactly one `=` and the `=`-gate starts fresh.
      let lastMathId: string | null = null;
      for (const b of state.contentBlocks) {
        if (b.type === 'math') lastMathId = b.id;
      }
      const editorRef = lastMathId != null ? mathEditorRefs.current.get(lastMathId) : undefined;
      if (editorRef != null) {
        editorRef.insertAtCursor(symbol);
        return;
      }
    }
    setState((prev) => {
      const lastBlock = prev.contentBlocks[prev.contentBlocks.length - 1];
      if (lastBlock?.type === 'math') {
        // Never accumulate a second `=`: with `=` already present the shared
        // gate owns stepping — a raw extra `=` could neither start nor advance.
        if (symbol === '=' && lastBlock.latex.includes('=')) return prev;
        return {
          ...prev,
          contentBlocks: prev.contentBlocks.map((b) =>
            b.id === lastBlock.id && b.type === 'math' ? { ...b, latex: b.latex + symbol } : b,
          ),
        };
      }
      return {
        ...prev,
        contentBlocks: [...prev.contentBlocks, { type: 'math', id: crypto.randomUUID(), latex: symbol }],
      };
    });
  }, [focusedMathBlockId, state.contentBlocks]);

  /* ── Explicit-only wiring: calculatedResult → correctAnswer ──
     The ONLY path from an evaluator result to the stored answer is this
     click handler. Nothing here runs automatically: no effect derives
     `correctAnswer` from `calculatedResult`, so re-evaluation (expression
     edit, reload) can never overwrite an existing answer.
     NUMBER/SHORT_TEXT fill `correctAnswer`; placeholder types
     (INPUT/EXPRESSION/...) fill the FOCUSED placeholder, creating one
     prefilled with the value when none exists yet. When several placeholders
     exist and none is focused, the author must pick the target explicitly —
     writing into an arbitrary placeholder would overwrite a foreign answer. */
  const handleUseComputedAsAnswer = useCallback((value: string) => {
    if (isDirectAnswerType(state.questionType)) {
      setState((prev) => ({ ...prev, correctAnswer: value }));
      return;
    }
    const placeholders = state.contentBlocks.filter(
      (b): b is AnswerPlaceholderContentBlock => b.type === 'answer_placeholder',
    );
    const focused = placeholders.find((p) => p.id === focusedPlaceholderId) ?? null;

    // Несколько полей и ни одно не выбрано: писать в «первое попавшееся»
    // нельзя — автор потерял бы ответ, уже введённый в другое поле. Требуем
    // явного выбора целевого поля.
    if (placeholders.length > 1 && focused == null) {
      setAnswerTargetNotice('Выберите поле «Ответ», в которое нужно записать вычисленный результат');
      return;
    }

    const target = focused ?? placeholders[0];
    if (target == null) {
      const id = crypto.randomUUID();
      // Same mapping as addBlock('answer_placeholder'): only EXPRESSION
      // questions expect EXPRESSION placeholders, the rest use TEXT here
      // (this path is unreachable for direct-answer types like NUMBER).
      const newBlock: AnswerPlaceholderContentBlock = {
        type: 'answer_placeholder',
        id,
        expectedType: state.questionType === 'EXPRESSION' ? 'EXPRESSION' : 'TEXT',
      };
      setState((prev) => ({
        ...prev,
        contentBlocks: [...prev.contentBlocks, newBlock],
        correctAnswersByPlaceholder: { ...prev.correctAnswersByPlaceholder, [id]: [value] },
      }));
      setFocusedPlaceholderId(id);
      setAnswerTargetNotice(null);
      return;
    }
    setState((prev) => ({
      ...prev,
      correctAnswersByPlaceholder: { ...prev.correctAnswersByPlaceholder, [target.id]: [value] },
    }));
    setAnswerTargetNotice(null);
  }, [state.questionType, state.contentBlocks, focusedPlaceholderId]);

  /* Right-column math items: only blocks that still exist on the canvas, in
     canvas order. Stale insights (edited-away ids) can never leak upstairs. */
  const mathItems: MathInsightItem[] = useMemo(() => {
    const result: MathInsightItem[] = [];
    let index = 0;
    for (const b of state.contentBlocks) {
      if (b.type !== 'math') continue;
      index += 1;
      const insight = mathInsights[b.id];
      if (insight == null) continue;
      result.push({ blockId: b.id, index, analysis: insight.analysis, anchored: insight.anchored });
    }
    return result;
  }, [state.contentBlocks, mathInsights]);

  /* Reopen guard: a stored `Пример N:` body is only valid while the N-th math
     block can still produce steps. `hasStepsFor` reads the CURRENT analysis, so
     this is correct on the very first render after loading — a question saved
     with a `=`-less formula (or an edited one) drops its stale section instead
     of restoring it. Deliberately NOT based on `anchored`: the anchor is
     momentarily false on mount before the hook re-anchors, which would wipe
     valid sections of every freshly opened question.

     This is the load-time half of the lifecycle; `handleMathEvaluationReset`
     covers the interactive half (the `=`-gate dropping the sequence). Both go
     through `setExampleSection(…, '')`, so the general section and every other
     example are preserved. */
  useEffect(() => {
    if (mathItems.length === 0) return;
    setState((prev) => {
      const next = clearUnavailableExampleSections(
        prev.explanation,
        mathItems.map((item) => ({ index: item.index, available: hasStepsFor(item.analysis) })),
      );
      return next === prev.explanation ? prev : { ...prev, explanation: next };
    });
  }, [mathItems]);

  /* ── Save ──
     The payload is built by `buildQuestionPayloadFields`, which derives the
     answer channel from the BACKEND contract per question type. The composer
     decides only create-vs-edit; the per-type field mapping lives in one place. */

  const handleSave = useCallback(async () => {
    // Защита от повторного запроса: `isSaving` отражает состояние мутации,
    // но между кликом и обновлением состояния React Query успевает пройти
    // целый кадр — быстрый двойной клик мог уйти двумя запросами.
    if (saveInFlightRef.current) return;

    setSubmitError(null);

    // Баллы проверяются отдельно от содержимого: пустое или недопустимое
    // значение должно дать понятное объяснение, а не просто «мёртвую»
    // кнопку сохранения.
    if (parsePointsInput(state.pointsText) === null) {
      setSubmitError(POINTS_FIELD_ERROR);
      return;
    }

    const validationError = validateComposerState(state);
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    const autoTitle = isEditMode && existingQuestion?.currentVersion
      ? existingQuestion.currentVersion.title
      : `Вопрос ${questionIndex != null ? questionIndex + 1 : 1}`;

    let payloadFields: QuestionPayloadFields;
    try {
      payloadFields = buildQuestionPayloadFields(state, autoTitle);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Ошибка формирования вопроса');
      return;
    }

    if (isEditMode && existingQuestion?.currentVersion) {
      const cv = existingQuestion.currentVersion;
      if (cv.status !== 'DRAFT') { setSubmitError('Только черновик можно редактировать'); return; }
      const payload = { ...payloadFields, expectedVersion: cv.version } as UpdateQuestionRequest;
      saveInFlightRef.current = true;
      try {
        await updateQuestion.mutateAsync({ questionId: existingQuestion.id, versionId: cv.id, data: payload });
        onClose();
      } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения'); }
      finally { saveInFlightRef.current = false; }
      return;
    }

    const payload = { ...payloadFields, exerciseId } as CreateQuestionRequest;
    saveInFlightRef.current = true;
    try {
      await createQuestion.mutateAsync(payload);
      onClose();
    } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка создания'); }
    finally { saveInFlightRef.current = false; }
  }, [state, isEditMode, existingQuestion, exerciseId, questionIndex, createQuestion, updateQuestion, onClose]);

  const handleClose = useCallback(() => { if (!isSaving) onClose(); }, [isSaving, onClose]);

  const handleBack = useCallback(() => {
    if (isSaving) return;
    // Кнопка "Назад" в QuestionComposer закрывает режим редактирования вопроса
    // и возвращает в редактор упражнения, удаляя только ?question
    // /content/exercises/26/edit?question=... -> /content/exercises/26/edit
    navigate(contentExerciseEditRoute(exerciseId));
  }, [isSaving, navigate, exerciseId]);

  const validationError = validateComposerState(state);
  const isValid = validationError === null;
  const isLoading = isEditMode && loadingQuestion;

  return (
    <>
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="lg"
      fullWidth
      fullScreen
      PaperProps={{
        sx: {
          bgcolor: S.bgPrimary,
          backgroundImage: 'none',
          border: `1px solid ${S.border}`,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.7)',
        },
      }}
    >
      {/* ── Header ── */}
      <DialogTitle
        sx={{
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          py: 1.5,
          px: 2,
          borderBottom: `1px solid ${S.border}`,
          bgcolor: S.bgSecondary,
        }}
      >
        <Tooltip title="Назад">
          <IconButton
            size="small"
            aria-label="Назад"
            onClick={handleBack}
            sx={{ color: S.textMuted, '&:hover': { bgcolor: S.hover, color: S.textPrimary } }}
          >
            <ArrowBackIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Typography variant="body1" sx={{ fontWeight: 600, color: S.textPrimary }}>
          {isEditMode ? 'Редактировать вопрос' : 'Новый вопрос'}
        </Typography>
        {isEditMode && existingQuestion?.currentVersion && (
          <Chip
            label={existingQuestion.currentVersion.status === 'PUBLISHED' ? 'Опубликовано' : 'Черновик'}
            size="small"
            sx={{
              height: 22,
              fontSize: '0.7rem',
              fontWeight: 600,
              bgcolor: existingQuestion.currentVersion.status === 'PUBLISHED' ? 'rgba(74, 222, 128, 0.15)' : S.bgElevated,
              color: existingQuestion.currentVersion.status === 'PUBLISHED' ? S.accent : S.textMuted,
              border: `1px solid ${existingQuestion.currentVersion.status === 'PUBLISHED' ? S.accent : S.border}`,
            }}
          />
        )}
        <Box sx={{ flex: 1 }} />
        {!previewMode && state.questionType === 'FILL_GAPS' && (
          <Tooltip title={showCorrectAnswers ? 'Скрыть правильные ответы' : 'Показать правильные ответы'}>
            <IconButton
              size="small"
              onClick={() => setShowCorrectAnswers(!showCorrectAnswers)}
              sx={{
                color: showCorrectAnswers ? S.accent : S.textMuted,
                '&:hover': { bgcolor: S.hover },
              }}
            >
              {showCorrectAnswers ? <CorrectAnswersOnIcon fontSize="small" /> : <CorrectAnswersOffIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        )}
        <Tooltip title={previewMode ? 'Вид автора' : 'Вид ученика'}>
          <IconButton
            size="small"
            onClick={() => setPreviewMode((prev) => !prev)}
            sx={{
              color: previewMode ? S.accent : S.textMuted,
              '&:hover': { bgcolor: S.hover },
            }}
          >
            {previewMode ? <PreviewOffIcon fontSize="small" /> : <PreviewOnIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
        {isEditMode && exerciseId && questionId && (
          <>
            <Tooltip title="Предпросмотр">
              <IconButton
                size="small"
                onClick={handleOpenPreview}
                sx={{
                  color: S.textMuted,
                  '&:hover': { bgcolor: S.hover },
                }}
              >
                <DocumentPreviewIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <ExportPdfButton
              onExport={handleExportPdf}
              isExporting={pdfExport.isExporting}
            />
          </>
        )}
        <Tooltip title="Отменить (Cmd+Z)">
          <span>
            <IconButton size="small" onClick={handleUndo} disabled={!canUndo} sx={{ color: canUndo ? S.textPrimary : S.textMuted, '&:hover': { bgcolor: S.hover } }}>
              <UndoIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Повторить (Cmd+Shift+Z)">
          <span>
            <IconButton size="small" onClick={handleRedo} disabled={!canRedo} sx={{ color: canRedo ? S.textPrimary : S.textMuted, '&:hover': { bgcolor: S.hover } }}>
              <RedoIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </DialogTitle>

      {/* ── Content ── */}
      <DialogContent sx={{ display: 'flex', gap: 0, p: 0, overflow: 'hidden', bgcolor: S.bgPrimary, minHeight: 0, flex: 1 }}>
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1, py: 8 }}>
            <CircularProgress size={24} sx={{ color: S.accent }} />
          </Box>
        ) : (
          <>
            {/* ── Left: Canvas (70%) ── */}
            <Box sx={{ flex: 7, display: 'flex', flexDirection: 'column', borderRight: `1px solid ${S.border}`, minWidth: 0, minHeight: 0 }}>
              {/* Metadata Row — скрыт в preview SENTENCE_BUILDER */}
              {!(previewMode && state.questionType === 'SENTENCE_BUILDER') && (
              <Box sx={{ p: 1, display: 'flex', gap: 1, rowGap: 0.5, flexWrap: 'wrap', alignItems: 'center', borderBottom: `1px solid ${S.border}`, bgcolor: S.bgSecondary }}>
                <Typography variant="body1" sx={{ fontWeight: 600, color: S.textPrimary, px: 0.5, whiteSpace: 'nowrap', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {isEditMode && existingQuestion?.currentVersion
                    ? existingQuestion.currentVersion.title
                    : `Вопрос ${questionIndex != null ? questionIndex + 1 : ''}`}
                </Typography>
                <Box sx={{ flex: 1 }} />
                <PointsField
                  value={state.pointsText}
                  onChange={(raw) => setState((p) => {
                    const parsed = parsePointsInput(raw);
                    // Поле хранит текст: очистка и промежуточные значения не
                    // откатываются назад. Разобранное число обновляется только
                    // для допустимого значения.
                    return {
                      ...p,
                      pointsText: raw,
                      points: parsed ?? p.points,
                    };
                  })}
                  disabled={previewMode}
                />
                <TextField
                  select
                  value={state.difficultyLevel}
                  onChange={(e) => setState((p) => ({ ...p, difficultyLevel: Number(e.target.value) }))}
                  variant="standard"
                  size="small"
                  sx={{
                    minWidth: 130,
                    '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px`, px: 0.5 },
                    '& .MuiInputBase-input': { color: S.textPrimary, fontSize: '0.8rem', py: '4px !important' },
                  }}
                  disabled={previewMode}
                >
                  {QUESTION_DIFFICULTY_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                  ))}
                </TextField>
                <Typography variant="caption" sx={{ color: S.textMuted, fontSize: '0.7rem', whiteSpace: 'nowrap' }}>
                  Формат ответа
                </Typography>
                <TextField
                  select
                  value={state.questionType}
                  onChange={(e) => {
                    const nextType = e.target.value as QuestionType;
                    setTextSelection(null);
                    savedTextSelectionRef.current = null;
                    setState((p) => {
                      // SENTENCE_BUILDER — эксклюзивный режим: только SentenceBuilderEditor, без contentBlocks/placeholders/correctAnswer
                      if (nextType === 'SENTENCE_BUILDER') {
                        return {
                          ...p,
                          questionType: nextType,
                          contentBlocks: [],
                          correctAnswer: '',
                          correctAnswersByPlaceholder: {},
                          placeholderSettings: {},
                        };
                      }
                      let blocks = p.contentBlocks;
                      if (isContentPlaceholderType(nextType)) {
                        if (nextType === 'FILL_GAPS') {
                          blocks = blocks.map((b) =>
                            b.type === 'answer_placeholder' && b.expectedType === 'EXPRESSION'
                              ? { ...b, expectedType: 'TEXT' as const }
                              : b,
                          );
                        }
                      } else {
                        blocks = blocks.filter((b) => b.type !== 'answer_placeholder');
                      }
                      return {
                        ...p,
                        questionType: nextType,
                        contentBlocks: blocks,
                        sentenceTokens: [],
                        sentencePresentationOrder: null,
                      };
                    });
                  }}
                  variant="standard"
                  size="small"
                  sx={{
                    minWidth: 140,
                    '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px`, px: 0.5 },
                    '& .MuiInputBase-input': { color: S.textPrimary, fontSize: '0.8rem', py: '4px !important' },
                  }}
                  disabled={previewMode}
                >
                  {COMPOSER_QUESTION_TYPES.map((v) => (
                    <MenuItem key={v} value={v}>{QUESTION_TYPE_LABELS[v]}</MenuItem>
                  ))}
                </TextField>
              </Box>
              )}

              {/* Canvas */}
              <Box sx={{ flex: 1, overflow: 'auto', p: 2, minWidth: 0, minHeight: 0 }}>
                {!(previewMode && state.questionType === 'SENTENCE_BUILDER') && (
                <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', mb: 1, color: S.textMuted, fontWeight: 600 }}>
                  Условие задания *
                </Typography>
                )}

                {showContentBlocks && state.questionType !== 'FILL_GAPS' && !previewMode && (
                  <Box sx={{ mb: 1, p: 1, border: `1px solid ${S.border}`, borderRadius: `${S.radius.md}px`, bgcolor: S.bgSecondary }}>
                    <Button
                      size="small"
                      startIcon={<MathIcon sx={{ fontSize: 14 }} />}
                      endIcon={mathToolbarExpanded ? <ExpandLessIcon sx={{ fontSize: 14 }} /> : <ExpandMoreIcon sx={{ fontSize: 14 }} />}
                      onClick={() => setMathToolbarExpanded((prev) => !prev)}
                      aria-expanded={mathToolbarExpanded}
                      sx={{ textTransform: 'none', color: S.textPrimary, fontSize: '0.8rem', fontWeight: 600, p: 0, '&:hover': { bgcolor: 'transparent', color: S.accent } }}
                    >
                      Математический редактор
                    </Button>
                    <Collapse in={mathToolbarExpanded}>
                      <MathToolbarInline onInsertSymbol={insertMathSymbol} />
                    </Collapse>
                  </Box>
                )}

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {state.questionType === 'SENTENCE_BUILDER' ? (
                    previewMode ? (
                      <SentenceBuilderPreview
                        tokens={state.sentenceTokens}
                        presentationTokens={orderTokens(state.sentenceTokens, state.sentencePresentationOrder)}
                      />
                    ) : (
                      <SentenceBuilderEditor
                        tokens={state.sentenceTokens}
                        presentationOrder={state.sentencePresentationOrder}
                        onChange={({ tokens: nextTokens, presentationOrder }) => setState(p => ({
                          ...p,
                          sentenceTokens: nextTokens,
                          sentencePresentationOrder: presentationOrder,
                        }))}
                      />
                    )
                  ) : state.questionType === 'FILL_GAPS' ? (
                    <DndContext
                      sensors={dndSensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleFillGapsDragEnd}
                    >
                      <SortableContext
                        items={fillGapsSegments.map((segment) => segment.key)}
                        strategy={verticalListSortingStrategy}
                      >
                        {fillGapsSegments.map((segment, segmentIndex) => {
                          const canMoveUp = segmentIndex > 0;
                          const canMoveDown = segmentIndex < fillGapsSegments.length - 1;

                          return (
                            <SortableBlockRow
                              key={segment.key}
                              id={segment.key}
                              disabled={previewMode}
                            >
                              {({ dragHandleProps, isDragging }) => {
                                if (segment.kind === 'media') {
                                  const block = segment.blocks[0];
                                  if (!block) return null;
                                  return (
                                    <BlockEditor
                                      block={block}
                                      questionType={state.questionType}
                                      onChange={updateBlock}
                                      onRemove={removeBlock}
                                      onMoveUp={() => handleMoveFillGapsSegment(segment.key, 'up')}
                                      onMoveDown={() => handleMoveFillGapsSegment(segment.key, 'down')}
                                      canMoveUp={canMoveUp}
                                      canMoveDown={canMoveDown}
                                      dragHandleProps={dragHandleProps}
                                      isDragging={isDragging}
                                      isMathFocused={false}
                                      onFocusMathBlock={setFocusedMathBlockId}
                                      onBlurMathBlock={() => setFocusedMathBlockId(null)}
                                      focusedPlaceholderId={focusedPlaceholderId}
                                      onFocusPlaceholder={setFocusedPlaceholderId}
                                      readOnly={previewMode}
                                      onTextSelection={setTextSelection}
                                    />
                                  );
                                }

                                return (
                                  <Box
                                    data-testid="fill-gaps-text-block"
                                    data-segment-key={segment.key}
                                    sx={{
                                      display: 'flex',
                                      alignItems: 'flex-start',
                                      gap: 0.5,
                                      '&:hover .content-block-drag-handle, &:focus-within .content-block-drag-handle': {
                                        opacity: 1,
                                      },
                                    }}
                                  >
                                    {!previewMode && (
                                      <BlockOrderControls
                                        canMoveUp={canMoveUp}
                                        canMoveDown={canMoveDown}
                                        onMoveUp={() => handleMoveFillGapsSegment(segment.key, 'up')}
                                        onMoveDown={() => handleMoveFillGapsSegment(segment.key, 'down')}
                                        dragHandleProps={dragHandleProps}
                                        isDragging={isDragging}
                                        testIdPrefix={`fill-gaps-order-${segment.blocks[0]?.id ?? segmentIndex}`}
                                      />
                                    )}
                                    <Box sx={{ flex: 1, minWidth: 0 }}>
                                      <FillGapsInlineEditor
                                        ref={(handle) => {
                                          if (handle) fillGapsEditorsRef.current.set(segment.key, handle);
                                          else fillGapsEditorsRef.current.delete(segment.key);
                                        }}
                                        contentBlocks={segment.blocks}
                                        focusedPlaceholderId={focusedPlaceholderId}
                                        onFocusPlaceholder={setFocusedPlaceholderId}
                                        onBlocksChange={(nextBlocks) => handleFillGapsSegmentChange(segment, nextBlocks)}
                                        onTextSelection={setTextSelection}
                                        onSelectionSaved={handleSelectionSaved}
                                        onMakeGap={handleMakeGap}
                                        readOnly={previewMode}
                                      />
                                    </Box>
                                  </Box>
                                );
                              }}
                            </SortableBlockRow>
                          );
                        })}
                      </SortableContext>
                    </DndContext>
                  ) : state.contentBlocks.length === 0 ? (
                    <Box sx={{ py: 4, textAlign: 'center' }}>
                      <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.85rem' }}>
                        Здесь пока пусто. Добавьте Текст, Пример или Картинку с помощью панели ниже.
                      </Typography>
                    </Box>
                  ) : (
                    <DndContext
                      sensors={dndSensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleBlocksDragEnd}
                    >
                      <SortableContext
                        items={state.contentBlocks.map((block) => block.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        {state.contentBlocks.map((block, idx) => (
                          <SortableBlockRow
                            key={block.id}
                            id={block.id}
                            disabled={previewMode}
                          >
                            {({ dragHandleProps, isDragging }) => (
                              <BlockEditor
                                ref={(el) => {
                                  if (block.type === 'math' && el) {
                                    mathEditorRefs.current.set(block.id, el);
                                  } else if (block.type === 'math') {
                                    mathEditorRefs.current.delete(block.id);
                                  }
                                }}
                                block={block}
                                questionType={state.questionType}
                                onChange={updateBlock}
                                onRemove={removeBlock}
                                onMoveUp={(id) => handleMoveBlock(id, 'up')}
                                onMoveDown={(id) => handleMoveBlock(id, 'down')}
                                canMoveUp={idx > 0}
                                canMoveDown={idx < state.contentBlocks.length - 1}
                                dragHandleProps={dragHandleProps}
                                isDragging={isDragging}
                                isMathFocused={focusedMathBlockId === block.id}
                                onFocusMathBlock={setFocusedMathBlockId}
                                onBlurMathBlock={() => setFocusedMathBlockId(null)}
                                focusedPlaceholderId={focusedPlaceholderId}
                                onFocusPlaceholder={setFocusedPlaceholderId}
                                readOnly={previewMode}
                                onTextSelection={setTextSelection}
                                placeholderIndex={block.type === 'answer_placeholder'
                                  ? state.contentBlocks.filter((b) => b.type === 'answer_placeholder').indexOf(block) + 1
                                  : undefined}
                                onMathAnalysisChange={handleMathAnalysisChange}
                                onMathEvaluationReset={handleMathEvaluationReset}
                              />
                            )}
                          </SortableBlockRow>
                        ))}
                      </SortableContext>
                    </DndContext>
                  )}
                </Box>

                {!previewMode && state.questionType !== 'SENTENCE_BUILDER' && (
                  <Box sx={{ display: 'flex', gap: 0.5, mt: 1.5, flexWrap: 'wrap' }}>
                    <Button size="small" startIcon={<TextIcon />} onClick={() => addBlock('text')} onMouseDown={(e: React.MouseEvent) => e.preventDefault()} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Текст
                    </Button>
                    <Button size="small" startIcon={<MathIcon />} onClick={() => addBlock('math')} onMouseDown={(e: React.MouseEvent) => e.preventDefault()} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Пример
                    </Button>
                    {isContentPlaceholderType(state.questionType) && (
                      <Button
                        size="small"
                        startIcon={<PlaceholderIcon />}
                        onClick={handleAnswerButtonClick}
                        onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                        sx={{
                          textTransform: 'none',
                          color: S.accent,
                          '&:hover': { bgcolor: S.accentSoft },
                          ...(!isValid && state.contentBlocks.every((b) => b.type !== 'answer_placeholder') && state.questionType !== 'SINGLE_CHOICE' && state.questionType !== 'MULTIPLE_CHOICE' && state.questionType !== 'TRUE_FALSE'
                            ? { animation: `${pulseAnimation} 2s ease-in-out infinite`, bgcolor: S.accentSoft, border: `1px solid ${S.accent}` }
                            : {}),
                        }}
                      >
                        Ответ
                      </Button>
                    )}
                    <Button size="small" startIcon={<ImageIcon />} onClick={() => addBlock('image')} onMouseDown={(e: React.MouseEvent) => e.preventDefault()} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Картинка
                    </Button>
                    <Button size="small" startIcon={<YouTubeIcon />} onClick={() => setYoutubeDialogOpen(true)} onMouseDown={(e: React.MouseEvent) => e.preventDefault()} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Видео
                    </Button>
                  </Box>
                )}
              </Box>
            </Box>

            {/* ── Right: Answer & Explanation Panel (30%) — editor only ── */}
            {!previewMode && (
            <Box sx={{ flex: '0 0 30%', display: 'flex', flexDirection: 'column', overflow: 'auto', bgcolor: S.bgSecondary, minHeight: 0, minWidth: 280, maxWidth: '40%' }}>
              <Box sx={{ p: 1.5, borderBottom: `1px solid ${S.border}` }}>
                <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600 }}>
                  Ответ и объяснение
                </Typography>
              </Box>
              <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
                {!previewMode && textSelection && state.questionType === 'FILL_GAPS' && (
                  <Button
                    fullWidth
                    size="small"
                    startIcon={<PlaceholderIcon />}
                    onClick={handleMakeGap}
                    onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                    sx={{
                      textTransform: 'none',
                      color: S.accent,
                      bgcolor: S.accentSoft,
                      border: `1px solid ${S.accent}`,
                      '&:hover': { bgcolor: S.accent, color: '#0F172A' },
                    }}
                  >
                    Сделать пропуск
                  </Button>
                )}
                {answerTargetNotice && (
                  <Alert
                    severity="info"
                    data-testid="answer-target-notice"
                    onClose={() => setAnswerTargetNotice(null)}
                    sx={{ py: 0.25 }}
                  >
                    {answerTargetNotice}
                  </Alert>
                )}
                <MathAnswerAssist
                  items={mathItems}
                  onUseAsAnswer={handleUseComputedAsAnswer}
                  readOnly={previewMode}
                />
                <AnswerPanel
                  questionType={state.questionType}
                  contentBlocks={state.contentBlocks}
                  choiceOptions={state.choiceOptions}
                  onChoiceOptionsChange={(opts) => setState((p) => ({ ...p, choiceOptions: opts }))}
                  correctAnswer={state.correctAnswer}
                  onCorrectAnswerChange={(v) => setState((p) => ({ ...p, correctAnswer: v }))}
                  correctAnswersByPlaceholder={state.correctAnswersByPlaceholder}
                  onCorrectAnswersByPlaceholderChange={(v) => setState((p) => ({ ...p, correctAnswersByPlaceholder: v }))}
                  placeholderSettings={state.placeholderSettings}
                  onPlaceholderSettingsChange={(v) => setState((p) => ({ ...p, placeholderSettings: v }))}
                  focusedPlaceholderId={focusedPlaceholderId}
                  readOnly={previewMode}
                  onDeletePlaceholder={removeBlock}
                  onSelectGap={setFocusedPlaceholderId}
                  gapCardRefs={gapCardRefs}
                  highlightedGapId={highlightedGapId}
                  prefersReducedMotion={prefersReducedMotion}
                  showCorrectAnswers={showCorrectAnswers}
                  sentenceTokens={state.sentenceTokens}
                />

                {/* Feedback mode — only for INPUT / FILL_GAPS */}
                {isContentPlaceholderType(state.questionType) && (
                  <>
                    <Divider sx={{ borderColor: S.border }} />
                    <Box>
                      <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600, display: 'block', mb: 0.75 }}>
                        Обратная связь
                      </Typography>
                      <FormControl disabled={previewMode} component="fieldset">
                        <RadioGroup
                          value={state.answerFeedbackMode}
                          onChange={(e) => setState((p) => ({ ...p, answerFeedbackMode: e.target.value as AnswerFeedbackMode }))}
                        >
                          {([
                            { value: 'CREATOR_ONLY' as const, label: 'Только создателю', desc: 'Ученик не видит результат проверки' },
                            { value: 'IMMEDIATE' as const, label: 'Сразу ученику', desc: 'Результат показывается сразу после отправки' },
                            { value: 'AFTER_COMPLETION' as const, label: 'После завершения задания', desc: 'Недоступно: механизм завершения задания ещё не реализован' },
                          ]).map((opt) => (
                            <Tooltip key={opt.value} title={opt.value === 'AFTER_COMPLETION' ? opt.desc : ''} placement="top">
                              <FormControlLabel
                                value={opt.value}
                                control={<Radio size="small" sx={{ color: S.textMuted, '&.Mui-checked': { color: S.accent } }} />}
                                label={
                                  <Box>
                                    <Typography variant="body2" sx={{ fontSize: '0.8rem', color: S.textPrimary, opacity: opt.value === 'AFTER_COMPLETION' ? 0.5 : 1 }}>
                                      {opt.label}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: S.textMuted, fontSize: '0.7rem' }}>
                                      {opt.desc}
                                    </Typography>
                                  </Box>
                                }
                                sx={{ mx: 0, my: 0.25, opacity: opt.value === 'AFTER_COMPLETION' ? 0.6 : 1 }}
                              />
                            </Tooltip>
                          ))}
                        </RadioGroup>
                      </FormControl>
                    </Box>
                  </>
                )}

                {state.questionType !== 'FILL_GAPS' && (
                  <>
                    <Divider sx={{ borderColor: S.border }} />

                    <Box>
                      <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600, display: 'block', mb: 0.75 }}>
                        Объяснение
                      </Typography>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      {/* ── Per-example explanation accordions (math blocks only):
                         `MathExampleExplanations` binds one `Пример N`
                         accordion + `Общее объяснение` over the same single
                         `explanation` string (see `explanationSections`).
                         Questions without math blocks keep the previous
                         single editor 1:1 (zero behavior change there).
                         SENTENCE_BUILDER keeps its tailored plain input
                         (grammar text, own hint). */}
                      {state.questionType === 'SENTENCE_BUILDER' ? (
                      <TextField
                        value={state.explanation}
                        onChange={(e) => setState((p) => ({ ...p, explanation: e.target.value }))}
                        fullWidth
                        multiline
                        rows={3}
                        placeholder={
                          'Объясните ученику грамматическое правило или перевод (например: В Present Simple после местоимения I используется глагол в начальной форме...)'
                        }
                        disabled={previewMode}
                        sx={{
                          '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px` },
                          '& textarea': {
                            color: S.textPrimary,
                            fontSize: '0.85rem',
                          },
                        }}
                      />
                      ) : state.contentBlocks.some((block) => block.type === 'math') ? (
                      <MathExampleExplanations
                        contentBlocks={state.contentBlocks}
                        mathInsights={mathInsights}
                        explanation={state.explanation}
                        onExplanationChange={(v) => setState((p) => ({ ...p, explanation: v }))}
                        focusedBlockId={focusedMathBlockId}
                        onSelectBlock={setFocusedMathBlockId}
                        prefersReducedMotion={prefersReducedMotion}
                        readOnly={previewMode}
                      />
                      ) : (
                      <Box sx={{ border: `1px solid ${S.border}`, borderRadius: `${S.radius.sm}px`, overflow: 'hidden', bgcolor: S.bgPrimary, px: 0.5, py: 0.25 }}>
                      <ExplanationVisualEditor
                        value={state.explanation}
                        onChange={(v) => setState((p) => ({ ...p, explanation: v }))}
                        readOnly={previewMode}
                      />
                      </Box>
                      )}
                      </Box>
                    </Box>
                  </>
                )}
              </Box>
            </Box>
            )}
          </>
        )}

        {!previewMode && textSelection?.rect && state.questionType === 'FILL_GAPS' && (
          <Box
            sx={{
              position: 'fixed',
              top: textSelection.rect.top - 40,
              left: textSelection.rect.left + textSelection.rect.width / 2,
              transform: 'translateX(-50%)',
              zIndex: 1300,
              pointerEvents: 'auto',
            }}
          >
            <Button
              size="small"
              startIcon={<PlaceholderIcon />}
              onClick={handleMakeGap}
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '0.75rem',
                color: '#0F172A',
                bgcolor: S.accent,
                borderRadius: '16px',
                px: 1.5,
                py: 0.25,
                boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                whiteSpace: 'nowrap',
                '&:hover': { bgcolor: '#3BCC6B' },
              }}
            >
              Сделать пропуск
            </Button>
          </Box>
        )}
      </DialogContent>

      {/* ── Sticky Footer ── */}
      <DialogActions
        sx={{
          px: 2,
          py: 1.5,
          borderTop: `1px solid ${S.border}`,
          bgcolor: S.bgSecondary,
          flexShrink: 0,
        }}
      >
        {!previewMode && textSelection && state.questionType === 'FILL_GAPS' && (
          <Button
            size="small"
            startIcon={<PlaceholderIcon />}
            onClick={handleMakeGap}
            onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
            sx={{
              textTransform: 'none',
              color: S.accent,
              bgcolor: S.accentSoft,
              border: `1px solid ${S.accent}`,
              fontWeight: 600,
              '&:hover': { bgcolor: S.accent, color: '#0F172A' },
            }}
          >
            Сделать пропуск
          </Button>
        )}
        {submitError && (
          <Typography variant="body2" sx={{ flex: 1, color: '#FCA5A5', fontSize: '0.8rem' }}>
            {submitError}
          </Typography>
        )}
        <Button
          onClick={handleClose}
          disabled={isSaving}
          sx={{ color: S.textSecondary, borderColor: S.border, '&:hover': { bgcolor: S.hover } }}
        >
          Отмена
        </Button>
        <Tooltip
          title={
            previewMode
              ? 'В режиме предпросмотра сохранение недоступно'
              : (!isValid && validationError ? validationError : '')
          }
          arrow
          placement="top"
        >
          <span>
            <Button
              variant="contained"
              onClick={handleSave}
              disabled={previewMode || !isValid || isSaving || isLoading}
              startIcon={isSaving ? <CircularProgress size={14} color="inherit" /> : undefined}
              sx={{
                bgcolor: S.accent,
                color: '#0F172A',
                fontWeight: 600,
                '&:hover': { bgcolor: '#3BCC6B' },
                '&:disabled': { bgcolor: S.bgElevated, color: S.textMuted },
              }}
            >
              {isSaving ? 'Сохранение...' : isEditMode ? 'Сохранить' : 'Создать'}
            </Button>
          </span>
        </Tooltip>
      </DialogActions>
    </Dialog>

    <QuestionYouTubeAddDialog
      open={youtubeDialogOpen}
      onClose={() => setYoutubeDialogOpen(false)}
      onAdd={handleAddYoutubeBlock}
    />

    <DocumentPreview
      open={previewOpen}
      onClose={() => setPreviewOpen(false)}
      document={documentExport.document}
      audience={previewAudience}
      onAudienceChange={(a) => {
        setPreviewAudience(a);
        if (exerciseId && questionId) {
          void documentExport.fetchExerciseFromApi(exerciseId, [questionId], a);
        }
      }}
      onExportPdf={
        documentExport.document
          ? () => {
              const title = existingQuestion?.currentVersion?.title || `Вопрос ${questionIndex != null ? questionIndex + 1 : ''}`;
              return pdfExport.exportPdf(documentExport.document!, title);
            }
          : undefined
      }
      isExporting={pdfExport.isExporting}
    />
    </>
  );
};

export default QuestionComposer;