import { useState, useEffect, useCallback, useMemo, useRef, forwardRef, useImperativeHandle } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, MenuItem, Box, Typography,
  CircularProgress, IconButton, Divider, Chip, Tooltip,
  Collapse, Checkbox, FormControl, FormControlLabel, Radio, RadioGroup,
} from '@mui/material';
import { keyframes } from '@mui/system';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
} from '@mui/icons-material';
import {
  Add as AddIcon, Delete as DeleteIcon,
  Code as MathIcon, Image as ImageIcon, Title as TextIcon,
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
import { QUESTION_TYPE_LABELS } from '../../activities/constants/activityLabels';
import { QUESTION_DIFFICULTY_OPTIONS } from '../types/Exercise';
import { EquationPreview } from '../../../lesson-editor/blocks/math/MathBlock';
import type {
  QuestionType, QuestionResponse,
  CreateQuestionRequest, UpdateQuestionRequest,
  ContentBlock, AnswerPlaceholderContentBlock, ChoiceOption,
  PlaceholderSettings, AnswerFeedbackMode,
} from '../../questions/types/Question';
import {
  serializeContentBlocks, serializeChoiceOptions,
  deserializeContentBlocks, deserializeChoiceOptions,
  extractPlaceholderSettingsFromInputs,
  isChoiceType,
} from '../../questions/types/Question';
import { makeGap } from './makeGap';
import { FillGapsInlineEditor, type FillGapsInlineEditorHandle } from './FillGapsInlineEditor';

const DIRECT_ANSWER_TYPES: ReadonlySet<QuestionType> = new Set(['NUMBER', 'SHORT_TEXT']);
const PLACEHOLDER_ANSWER_TYPES: ReadonlySet<QuestionType> = new Set(['INPUT', 'EXPRESSION', 'FILL_IN_BLANKS', 'FILL_GAPS']);
const CONTENT_EDITOR_TYPES: ReadonlySet<QuestionType> = new Set([...DIRECT_ANSWER_TYPES, ...PLACEHOLDER_ANSWER_TYPES]);

const isDirectAnswerType = (type: QuestionType): boolean => DIRECT_ANSWER_TYPES.has(type);
const isContentPlaceholderType = (type: QuestionType): boolean => PLACEHOLDER_ANSWER_TYPES.has(type);

const COMPOSER_QUESTION_TYPES: readonly QuestionType[] = [
  'NUMBER', 'SHORT_TEXT', 'SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'INPUT', 'EXPRESSION', 'FILL_GAPS',
];

const MATH_SYMBOLS_ROW_1 = ['+', '−', '×', '÷', '=', '≠', '±'];
const MATH_SYMBOLS_ROW_2 = ['≤', '≥', '√', 'x²', 'xⁿ', '\\frac{a}{b}', '( )'];
const MATH_SYMBOLS_ROW_3 = ['π', '\\infty', '\\alpha', '\\beta', '\\gamma', '\\theta', '\\sqrt'];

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
  points: number;
  difficultyLevel: number;
  answerFeedbackMode: AnswerFeedbackMode;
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
    points: 1,
    difficultyLevel: 3,
    answerFeedbackMode: 'IMMEDIATE',
  };
}

function parseQuestionToState(q: QuestionResponse): ComposerState {
  const v = q.currentVersion;
  if (!v) return createEmptyState();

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
    points: v.points ?? 1,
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

/* ═══════════════════════════════════════════════════════════════════════════
   Math Toolbar (Inline, per-block)
   ═══════════════════════════════════════════════════════════════════════════ */

interface MathToolbarInlineProps {
  onInsertSymbol: (symbol: string) => void;
}

const MathToolbarInline: React.FC<MathToolbarInlineProps> = ({ onInsertSymbol }) => (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25, py: 0.5 }}>
    {[MATH_SYMBOLS_ROW_1, MATH_SYMBOLS_ROW_2, MATH_SYMBOLS_ROW_3].map((row, ri) => (
      <Box key={ri} sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
        {row.map((sym) => (
          <Tooltip key={sym} title={sym} arrow placement="top">
            <Button
              size="small"
              onClick={() => onInsertSymbol(sym)}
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
    ))}
  </Box>
);

/* ═══════════════════════════════════════════════════════════════════════════
   Block Editors
   ═══════════════════════════════════════════════════════════════════════════ */

export interface MathBlockHandle {
  insertAtCursor: (symbol: string) => void;
}

interface TextSelection {
  blockId: string;
  start: number;
  end: number;
  rect?: DOMRect;
}

interface BlockEditorProps {
  block: ContentBlock;
  index: number;
  total: number;
  questionType: QuestionType;
  onChange: (id: string, block: ContentBlock) => void;
  onRemove: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  isMathFocused: boolean;
  onFocusMathBlock: (id: string) => void;
  onBlurMathBlock: () => void;
  focusedPlaceholderId: string | null;
  onFocusPlaceholder: (id: string) => void;
  readOnly?: boolean;
  onTextSelection: (selection: TextSelection | null) => void;
  placeholderIndex?: number;
}

const BlockEditor = forwardRef<MathBlockHandle, BlockEditorProps>(({
  block, index, total, questionType, onChange, onRemove, onMoveUp, onMoveDown,
  isMathFocused, onFocusMathBlock, onBlurMathBlock,
  focusedPlaceholderId, onFocusPlaceholder, readOnly,
  onTextSelection, placeholderIndex,
}, ref) => {
  const [mathInput, setMathInput] = useState(
    block.type === 'math' ? block.latex : '',
  );
  const mathInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (block.type === 'math') setMathInput(block.latex);
  }, [block]);

  useEffect(() => {
    if (isMathFocused && mathInputRef.current) {
      const el = mathInputRef.current;
      requestAnimationFrame(() => {
        el.focus();
        const len = el.value.length;
        el.selectionStart = el.selectionEnd = len;
      });
    }
  }, [isMathFocused]);

  const insertAtCursor = useCallback((symbol: string) => {
    if (mathInputRef.current) {
      const el = mathInputRef.current;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const newVal = mathInput.substring(0, start) + symbol + mathInput.substring(end);
      setMathInput(newVal);
      onChange(block.id, { ...block, type: 'math', latex: newVal } as ContentBlock);
      setTimeout(() => {
        el.selectionStart = el.selectionEnd = start + symbol.length;
        el.focus();
      }, 0);
    } else {
      const newVal = mathInput + symbol;
      setMathInput(newVal);
      onChange(block.id, { ...block, type: 'math', latex: newVal } as ContentBlock);
    }
  }, [mathInput, block, onChange]);

  useImperativeHandle(ref, () => ({
    insertAtCursor,
  }), [insertAtCursor]);

  return (
    <Box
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
      }}
    >
      {!readOnly && (
        <Box sx={{ display: 'flex', flexDirection: 'column', pt: 0.5, gap: 0.25 }}>
          <IconButton size="small" disabled={index === 0} onClick={() => onMoveUp(block.id)} sx={{ p: 0 }}>
            <Typography variant="caption" sx={{ fontSize: 10, color: S.textMuted }}>▲</Typography>
          </IconButton>
          <IconButton size="small" disabled={index === total - 1} onClick={() => onMoveDown(block.id)} sx={{ p: 0 }}>
            <Typography variant="caption" sx={{ fontSize: 10, color: S.textMuted }}>▼</Typography>
          </IconButton>
        </Box>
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
                    setMathInput(e.target.value);
                    onChange(block.id, { ...block, latex: e.target.value });
                  }}
                  onBlur={() => {
                    setTimeout(() => onBlurMathBlock(), 150);
                  }}
                  placeholder="Введите формулу, например: 10 + x = 15"
                  fullWidth
                  variant="standard"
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
                {mathInput && (
                  <Box sx={{ py: 1, display: 'flex', justifyContent: 'center', borderTop: `1px solid ${S.border}`, mt: 0.5 }}>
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
                  justifyContent: 'center',
                  alignItems: 'center',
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
                    Нажмите, чтобы ввести формулу
                  </Typography>
                ) : (
                  <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.8rem', fontStyle: 'italic' }}>
                    (пустая формула)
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
  readOnly?: boolean;
  onDeletePlaceholder?: (id: string) => void;
  gapCardRefs?: React.MutableRefObject<Map<string, HTMLDivElement>>;
  highlightedGapId?: string | null;
  prefersReducedMotion?: boolean;
  showCorrectAnswers?: boolean;
}

const AnswerPanel: React.FC<AnswerPanelProps> = ({
  questionType, contentBlocks, choiceOptions, onChoiceOptionsChange,
  correctAnswer, onCorrectAnswerChange,
  correctAnswersByPlaceholder, onCorrectAnswersByPlaceholderChange,
  placeholderSettings, onPlaceholderSettingsChange,
  focusedPlaceholderId, readOnly, onDeletePlaceholder, gapCardRefs,
  highlightedGapId, prefersReducedMotion, showCorrectAnswers = true,
}) => {
  const placeholders = useMemo(
    () => contentBlocks.filter((b): b is AnswerPlaceholderContentBlock => b.type === 'answer_placeholder'),
    [contentBlocks],
  );

  const [expandedSettings, setExpandedSettings] = useState<Record<string, boolean>>({});

  const isChoice = isChoiceType(questionType);
  const isDirectAnswer = DIRECT_ANSWER_TYPES.has(questionType);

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
          <TextField
            value={correctAnswer}
            onChange={(e) => onCorrectAnswerChange(e.target.value)}
            placeholder={questionType === 'NUMBER' ? 'Например: 42' : 'Введите ответ'}
            fullWidth
            size="small"
            disabled={readOnly}
            sx={{
              '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px` },
              '& input': { color: S.textPrimary, fontFamily: 'monospace' },
            }}
          />
          {correctAnswer.trim() && (
            <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Chip
                label="✓ Автоматически связано"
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
                <motion.div
                  key={ph.id}
                  ref={(el: HTMLDivElement | null) => {
                    if (!gapCardRefs) return;
                    if (el) {
                      gapCardRefs.current.set(ph.id, el);
                    } else {
                      gapCardRefs.current.delete(ph.id);
                    }
                  }}
                  animate={
                    isHighlighted && !prefersReducedMotion
                      ? {
                          scale: 1.015,
                          boxShadow: '0 0 0 1px rgba(74,222,128,0.5), 0 0 16px rgba(74,222,128,0.12)',
                        }
                      : {
                          scale: 1,
                          boxShadow: '0 0 0 0px transparent',
                        }
                  }
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  style={{ borderRadius: `${S.radius.sm}px`, transformOrigin: 'center center' }}
                >
                  <Box
                    sx={{
                      p: 1,
                      borderRadius: `${S.radius.sm}px`,
                      border: `1px solid ${isFocused ? S.accent : S.border}`,
                      bgcolor: isFocused ? S.accentSoft : S.bgPrimary,
                      transition: 'border-color 200ms ease, background-color 200ms ease',
                    }}
                  >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.75 }}>
                    <Typography variant="body2" sx={{ color: S.textMuted, fontWeight: 600, fontSize: '0.8rem' }}>
                      #{idx + 1} Пропуск
                    </Typography>
                    {!readOnly && onDeletePlaceholder && (
                      <Tooltip title="Удалить пропуск" arrow placement="top">
                        <IconButton
                          size="small"
                          aria-label="Удалить пропуск"
                          onClick={() => onDeletePlaceholder(ph.id)}
                          sx={{ ml: 'auto', p: 0.25, color: S.textMuted, '&:hover': { color: 'error.main' } }}
                        >
                          <DeleteIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Box>
                  {answers.map((ans, ansIdx) => (
                    <Box key={ansIdx} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                      <Typography variant="caption" sx={{ color: S.textMuted, minWidth: 16, fontSize: '0.7rem' }}>
                        {ansIdx + 1}.
                      </Typography>
                      <TextField
                        value={ans}
                        onChange={(e) => {
                          const updated = { ...correctAnswersByPlaceholder };
                          const arr = [...(updated[ph.id] ?? [])];
                          arr[ansIdx] = e.target.value;
                          updated[ph.id] = arr;
                          onCorrectAnswersByPlaceholderChange(updated);
                        }}
                        placeholder={ph.expectedType === 'NUMBER' ? '42' : 'Введите ответ'}
                        fullWidth
                        size="small"
                        disabled={readOnly}
                        sx={{
                          '& .MuiInputBase-root': { bgcolor: S.bgSecondary, borderRadius: `${S.radius.sm}px`, height: 32 },
                          '& input': { color: S.textPrimary, fontFamily: 'monospace', fontSize: '0.8rem' },
                        }}
                      />
                      {answers.length > 1 && !readOnly && (
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => {
                            const updated = { ...correctAnswersByPlaceholder };
                            const arr = (updated[ph.id] ?? []).filter((_, i) => i !== ansIdx);
                            updated[ph.id] = arr;
                            onCorrectAnswersByPlaceholderChange(updated);
                          }}
                          sx={{ opacity: 0.5, '&:hover': { opacity: 1 }, p: 0 }}
                        >
                          <DeleteIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      )}
                    </Box>
                  ))}
                  {!readOnly && (
                    <Button
                      size="small"
                      startIcon={<AddIcon sx={{ fontSize: 14 }} />}
                      onClick={() => {
                        const updated = { ...correctAnswersByPlaceholder };
                        const arr = [...(updated[ph.id] ?? []), ''];
                        updated[ph.id] = arr;
                        onCorrectAnswersByPlaceholderChange(updated);
                      }}
                      sx={{ mt: 0.5, textTransform: 'none', color: S.accent, fontSize: '0.75rem', '&:hover': { bgcolor: S.accentSoft } }}
                    >
                      Добавить вариант ответа
                    </Button>
                  )}
                  {questionType === 'FILL_GAPS' && (
                    <Box sx={{ mt: 1, borderTop: `1px solid ${S.border}`, pt: 1 }}>
                      <Button
                        size="small"
                        startIcon={expandedSettings[ph.id] ? <ExpandLessIcon sx={{ fontSize: 14 }} /> : <ExpandMoreIcon sx={{ fontSize: 14 }} />}
                        onClick={() => setExpandedSettings((prev) => ({ ...prev, [ph.id]: !prev[ph.id] }))}
                        sx={{ textTransform: 'none', color: S.textMuted, fontSize: '0.75rem', p: 0, '&:hover': { bgcolor: 'transparent', color: S.textPrimary } }}
                      >
                        Настройки
                      </Button>
                      <Collapse in={expandedSettings[ph.id] ?? false}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mt: 0.75 }}>
                          {([
                            { key: 'caseSensitive' as const, label: 'Учитывать регистр' },
                            { key: 'trimWhitespace' as const, label: 'Убирать пробелы по краям' },
                            { key: 'normalizeWhitespace' as const, label: 'Нормализовать пробелы' },
                            { key: 'normalizeYo' as const, label: 'Ё → Е' },
                          ]).map(({ key, label }) => {
                            const effective = placeholderSettings[ph.id] ?? DEFAULT_PLACEHOLDER_SETTINGS;
                            return (
                              <FormControlLabel
                                key={key}
                                control={
                                  <Checkbox
                                    size="small"
                                    checked={effective[key]}
                                    onChange={(e) => {
                                      const current = placeholderSettings[ph.id] ?? DEFAULT_PLACEHOLDER_SETTINGS;
                                      onPlaceholderSettingsChange({
                                        ...placeholderSettings,
                                        [ph.id]: { ...current, [key]: e.target.checked },
                                      });
                                    }}
                                    disabled={readOnly}
                                  />
                                }
                                label={<Typography variant="caption" sx={{ fontSize: '0.75rem' }}>{label}</Typography>}
                              />
                            );
                          })}
                        </Box>
                      </Collapse>
                    </Box>
                  )}
                </Box>
                </motion.div>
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

  /* ── Fallback ── */
  return (
    <Box sx={{ p: 1.5, bgcolor: S.bgElevated, borderRadius: `${S.radius.sm}px`, border: `1px solid ${S.border}` }}>
      <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.8rem' }}>
        Выберите тип вопроса для настройки ответа.
      </Typography>
    </Box>
  );
};

const FILL_GAPS_ALLOWED_TYPES: ReadonlySet<AnswerPlaceholderContentBlock['expectedType']> = new Set(['TEXT', 'NUMBER', 'DECIMAL']);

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

function validateComposerState(state: ComposerState): string | null {
  if (isChoiceType(state.questionType)) {
    const validOptions = state.choiceOptions.filter((o) => o.text.trim().length > 0);
    if (validOptions.length < 2) return 'Добавьте минимум 2 варианта ответа с текстом';
    if (!validOptions.some((o) => o.isCorrect)) return 'Отметьте хотя бы один вариант как правильный';
    return null;
  }

  if (isDirectAnswerType(state.questionType)) {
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

  const [state, setState] = useState<ComposerState>(createEmptyState);
  const [previewMode, setPreviewMode] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [focusedPlaceholderId, setFocusedPlaceholderId] = useState<string | null>(null);
  const [focusedMathBlockId, setFocusedMathBlockId] = useState<string | null>(null);
  const [highlightedGapId, setHighlightedGapId] = useState<string | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [textSelection, setTextSelection] = useState<TextSelection | null>(null);
  const savedTextSelectionRef = useRef<TextSelection | null>(null);
  const [mathToolbarExpanded, setMathToolbarExpanded] = useState(false);
  const [showCorrectAnswers, setShowCorrectAnswers] = useState(true);
  const mathEditorRefs = useRef<Map<string, MathBlockHandle>>(new Map());
  const prevBlockCountRef = useRef(state.contentBlocks.length);
  const fillGapsEditorRef = useRef<FillGapsInlineEditorHandle>(null);
  const gapCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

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
    if (newHistory.length > 50) newHistory.shift();
    historyRef.current = newHistory;
    historyIndexRef.current = newHistory.length - 1;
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
    if (!open) { setSubmitError(null); setTextSelection(null); savedTextSelectionRef.current = null; setMathToolbarExpanded(false); return; }
    setSubmitError(null);
    setTextSelection(null);
    savedTextSelectionRef.current = null;
    let initialState: ComposerState;
    if (isEditMode && existingQuestion) {
      initialState = parseQuestionToState(existingQuestion);
    } else {
      initialState = createEmptyState();
    }
    setState(initialState);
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
  const showChoiceOptions = isChoiceType(state.questionType);
  const showContentBlocks = CONTENT_EDITOR_TYPES.has(state.questionType);

  /* ── Block operations ── */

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
      return { ...prev, contentBlocks: [...prev.contentBlocks, newBlock] };
    });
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

  const handleFillGapsBlocksChange = useCallback((blocks: ContentBlock[]) => {
    setState((p) => ({ ...p, contentBlocks: blocks }));
  }, []);

  const removeBlock = useCallback((id: string) => {
    setState((prev) => {
      const idx = prev.contentBlocks.findIndex((b) => b.id === id);
      if (idx === -1) return prev;

      const restoredWord = prev.correctAnswersByPlaceholder[id]?.[0] || '';
      const remainingAnswers = { ...prev.correctAnswersByPlaceholder };
      delete remainingAnswers[id];
      const remainingSettings = { ...prev.placeholderSettings };
      delete remainingSettings[id];

      const newBlocks = [...prev.contentBlocks];
      const prevBlock = idx > 0 ? newBlocks[idx - 1] : null;
      const nextBlock = idx < newBlocks.length - 1 ? newBlocks[idx + 1] : null;

      let finalBlocks: ContentBlock[];
      if (prevBlock?.type === 'text' && nextBlock?.type === 'text') {
        prevBlock.value = prevBlock.value + restoredWord + nextBlock.value;
        newBlocks.splice(idx, 2);
        finalBlocks = newBlocks;
      } else if (prevBlock?.type === 'text') {
        prevBlock.value += restoredWord;
        newBlocks.splice(idx, 1);
        finalBlocks = newBlocks;
      } else if (nextBlock?.type === 'text') {
        nextBlock.value = restoredWord + nextBlock.value;
        newBlocks.splice(idx, 1);
        finalBlocks = newBlocks;
      } else {
        newBlocks.splice(idx, 1);
        finalBlocks = newBlocks;
      }

      const nextState = {
        contentBlocks: finalBlocks,
        correctAnswersByPlaceholder: remainingAnswers,
        placeholderSettings: remainingSettings,
      };
      setTimeout(() => recordHistorySnapshot(nextState), 0);

      return { ...prev, ...nextState };
    });
  }, [recordHistorySnapshot]);

  const moveBlock = useCallback((fromId: string, toIndex: number) => {
    setState((prev) => {
      const fromIndex = prev.contentBlocks.findIndex((b) => b.id === fromId);
      if (fromIndex === -1) return prev;
      const blocks = [...prev.contentBlocks];
      const [moved] = blocks.splice(fromIndex, 1);
      blocks.splice(toIndex, 0, moved);
      return { ...prev, contentBlocks: blocks };
    });
  }, []);

  const handleMakeGap = useCallback(() => {
    let effectiveSelection = textSelection
      ?? savedTextSelectionRef.current
      ?? fillGapsEditorRef.current?.getSavedRange()
      ?? null;

    if (!effectiveSelection && state.questionType === 'FILL_GAPS') {
      const nativeSel = window.getSelection();
      const nativeText = nativeSel?.toString().trim() || '';
      if (nativeText && nativeSel && nativeSel.rangeCount > 0) {
        const range = nativeSel.getRangeAt(0);
        const container = range.startContainer;
        const blockEl = container instanceof HTMLElement
          ? container.closest('[data-block-id]')
          : container.parentElement?.closest('[data-block-id]');
        if (blockEl instanceof HTMLElement && blockEl.dataset.blockId) {
          const blockId = blockEl.dataset.blockId;
          const block = state.contentBlocks.find((b) => b.id === blockId && b.type === 'text');
          if (block) {
            const idx = block.value.indexOf(nativeText);
            if (idx !== -1) {
              effectiveSelection = { blockId, start: idx, end: idx + nativeText.length };
            }
          }
        }
      }
    }

    if (!effectiveSelection) return;
    if (state.questionType !== 'FILL_GAPS') return;

    const selText = (window.getSelection()?.toString() || '').trim();

    let targetBlock = state.contentBlocks.find((b) => b.id === effectiveSelection.blockId && b.type === 'text');
    let blockId = effectiveSelection.blockId;
    let start = effectiveSelection.start;
    let end = effectiveSelection.end;

    if (!targetBlock && selText) {
      targetBlock = state.contentBlocks.find((b) => b.type === 'text' && b.value.includes(selText));
      if (targetBlock && targetBlock.type === 'text') {
        blockId = targetBlock.id;
        start = targetBlock.value.indexOf(selText);
        end = start + selText.length;
      }
    }

    if (targetBlock && targetBlock.type === 'text' && selText) {
      const actualWord = targetBlock.value.slice(start, end).trim();
      if (actualWord !== selText) {
        const idx = targetBlock.value.indexOf(selText);
        if (idx !== -1) {
          start = idx;
          end = idx + selText.length;
        }
      }
    }

    if (!targetBlock || targetBlock.type !== 'text') {
      if (import.meta.env.DEV) {
        console.error('[MakeGap] Target text block not found for selection:', effectiveSelection, 'text:', selText);
      }
      return;
    }

    const rawSlice = targetBlock.value.slice(start, end);
    const cleanAnswer = rawSlice.trim();
    if (!cleanAnswer) return;

    if (rawSlice !== cleanAnswer) {
      const cleanIdx = targetBlock.value.indexOf(cleanAnswer, start);
      if (cleanIdx !== -1) {
        start = cleanIdx;
        end = cleanIdx + cleanAnswer.length;
      }
    }

    if (import.meta.env.DEV) {
      console.log('[MakeGap] resolved blockId:', blockId, 'start:', start, 'end:', end, 'selText:', selText);
      console.log('[MakeGap] contentBlocks:', state.contentBlocks.map(b => b.type === 'text' ? `TEXT(${b.value.substring(0,30)}...)` : b.type === 'answer_placeholder' ? `GAP(${b.id.substring(0,8)})` : b.type));
    }

    fillGapsEditorRef.current?.setMakeGapPending(true);

    const result = makeGap(
      state.contentBlocks,
      blockId,
      start,
      end,
    );

    if (import.meta.env.DEV) {
      console.log('[MakeGap] makeGap result:', result ? { blocks: result.blocks.length, correctAnswer: result.correctAnswer } : 'null');
    }
    if (!result) {
      fillGapsEditorRef.current?.setMakeGapPending(false);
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
      fillGapsEditorRef.current?.setMakeGapPending(false);
    }, 50);
  }, [textSelection, state.contentBlocks, state.questionType, state.correctAnswersByPlaceholder, state.placeholderSettings, recordHistorySnapshot]);

  const handleSelectionSaved = useCallback((selection: TextSelection | null) => {
    savedTextSelectionRef.current = selection;
  }, []);

  const handleAnswerButtonClick = useCallback(() => {
    const hasSelection = textSelection
      || savedTextSelectionRef.current
      || fillGapsEditorRef.current?.getSavedRange()
      || (window.getSelection()?.toString().trim().length ?? 0) > 0;

    if (state.questionType === 'FILL_GAPS' && hasSelection) {
      handleMakeGap();
    } else {
      addBlock('answer_placeholder');
    }
  }, [textSelection, state.questionType, handleMakeGap, addBlock]);

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    const targetIndex = historyIndexRef.current - 1;
    const snapshot = historyRef.current[targetIndex];
    if (!snapshot) return;

    historyIndexRef.current = targetIndex;
    syncUndoRedoButtons();

    fillGapsEditorRef.current?.resetUserEdit();
    fillGapsEditorRef.current?.setMakeGapPending(false);

    setState((prev) => ({
      ...prev,
      contentBlocks: JSON.parse(JSON.stringify(snapshot.contentBlocks)),
      correctAnswersByPlaceholder: JSON.parse(JSON.stringify(snapshot.correctAnswersByPlaceholder)),
      placeholderSettings: JSON.parse(JSON.stringify(snapshot.placeholderSettings)),
    }));
    setTextSelection(null);
    window.getSelection()?.removeAllRanges();
  }, [syncUndoRedoButtons]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    const targetIndex = historyIndexRef.current + 1;
    const snapshot = historyRef.current[targetIndex];
    if (!snapshot) return;

    historyIndexRef.current = targetIndex;
    syncUndoRedoButtons();

    fillGapsEditorRef.current?.resetUserEdit();
    fillGapsEditorRef.current?.setMakeGapPending(false);

    setState((prev) => ({
      ...prev,
      contentBlocks: JSON.parse(JSON.stringify(snapshot.contentBlocks)),
      correctAnswersByPlaceholder: JSON.parse(JSON.stringify(snapshot.correctAnswersByPlaceholder)),
      placeholderSettings: JSON.parse(JSON.stringify(snapshot.placeholderSettings)),
    }));
    setTextSelection(null);
    window.getSelection()?.removeAllRanges();
  }, [syncUndoRedoButtons]);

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
      if (modKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (!isMac && modKey && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        e.stopPropagation();
        handleRedo();
      } else if (modKey && e.shiftKey && e.key.toLowerCase() === 'g') {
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
    }
    setState((prev) => {
      const lastBlock = prev.contentBlocks[prev.contentBlocks.length - 1];
      if (lastBlock?.type === 'math') {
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
  }, [focusedMathBlockId]);

  /* ── Content → questionText for non-INPUT types ── */

  const buildQuestionText = useCallback((): string => {
    return state.contentBlocks
      .map((b) => {
        if (b.type === 'text') return b.value;
        if (b.type === 'math') return `$${b.latex}$`;
        if (b.type === 'answer_placeholder') return `[${b.id}]`;
        if (b.type === 'image') return b.caption ?? '';
        return '';
      })
      .join(' ')
      .trim();
  }, [state.contentBlocks]);

  /* ── Save ── */

  const handleSave = useCallback(async () => {
    setSubmitError(null);

    const validationError = validateComposerState(state);
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    const questionText = buildQuestionText();

    const autoTitle = isEditMode && existingQuestion?.currentVersion
      ? existingQuestion.currentVersion.title
      : `Вопрос ${questionIndex != null ? questionIndex + 1 : 1}`;

    const commonData = {
      title: autoTitle,
      questionText: questionText || autoTitle,
      explanation: state.questionType === 'FILL_GAPS' ? undefined : state.explanation.trim() || undefined,
      questionType: state.questionType,
      difficultyLevel: state.difficultyLevel,
      points: state.points,
      answerFeedbackMode: state.answerFeedbackMode,
    };

    console.log('[QuestionComposer SAVE] state.questionType:', state.questionType);
    console.log('[QuestionComposer SAVE] showChoiceOptions:', showChoiceOptions, 'showContentBlocks:', showContentBlocks);
    console.log('[QuestionComposer SAVE] isEditMode:', isEditMode);
    console.log('[QuestionComposer SAVE] commonData:', JSON.stringify(commonData, null, 2));

    if (showChoiceOptions) {
      const optionsPayload = serializeChoiceOptions(state.choiceOptions);

      if (isEditMode && existingQuestion?.currentVersion) {
        const cv = existingQuestion.currentVersion;
        if (cv.status !== 'DRAFT') { setSubmitError('Только черновик можно редактировать'); return; }
        const payload = { ...commonData, options: optionsPayload, expectedVersion: cv.version } as UpdateQuestionRequest;
        console.log('[QuestionComposer SAVE] UPDATE (choice) payload:', JSON.stringify(payload, null, 2));
        try {
          const result = await updateQuestion.mutateAsync({
            questionId: existingQuestion.id,
            versionId: cv.id,
            data: payload,
          });
          console.log('[QuestionComposer SAVE RESULT] questionType:', result.currentVersion?.questionType, 'id:', result.id);
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения'); }
      } else {
        const payload = { ...commonData, exerciseId, options: optionsPayload } as CreateQuestionRequest;
        console.log('[QuestionComposer SAVE] CREATE (choice) payload:', JSON.stringify(payload, null, 2));
        try {
          const result = await createQuestion.mutateAsync(payload);
          console.log('[QuestionComposer SAVE RESULT] questionType:', result.currentVersion?.questionType, 'id:', result.id);
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка создания'); }
      }
    } else if (showContentBlocks) {
      const contentJson = serializeContentBlocks(state.contentBlocks, {
        correctAnswersByPlaceholder: state.correctAnswersByPlaceholder,
        placeholderSettings: state.questionType === 'FILL_GAPS' ? state.placeholderSettings : undefined,
      });
      const correctAnswerPayload = isDirectAnswerType(state.questionType) && state.correctAnswer.trim()
        ? { correctAnswer: state.correctAnswer.trim() }
        : {};

      if (isEditMode && existingQuestion?.currentVersion) {
        const cv = existingQuestion.currentVersion;
        if (cv.status !== 'DRAFT') { setSubmitError('Только черновик можно редактировать'); return; }
        const payload = { ...commonData, options: [], content: contentJson, ...correctAnswerPayload, expectedVersion: cv.version } as UpdateQuestionRequest;
        console.log('[QuestionComposer SAVE] UPDATE (content) payload:', JSON.stringify(payload, null, 2));
        try {
          const result = await updateQuestion.mutateAsync({
            questionId: existingQuestion.id,
            versionId: cv.id,
            data: payload,
          });
          console.log('[QuestionComposer SAVE RESULT] questionType:', result.currentVersion?.questionType, 'id:', result.id);
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения'); }
      } else {
        const payload = { ...commonData, exerciseId, options: [], content: contentJson, ...correctAnswerPayload } as CreateQuestionRequest;
        console.log('[QuestionComposer SAVE] CREATE (content) payload:', JSON.stringify(payload, null, 2));
        try {
          const result = await createQuestion.mutateAsync(payload);
          console.log('[QuestionComposer SAVE RESULT] questionType:', result.currentVersion?.questionType, 'id:', result.id);
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка создания'); }
      }
    } else {
      if (isEditMode && existingQuestion?.currentVersion) {
        const cv = existingQuestion.currentVersion;
        if (cv.status !== 'DRAFT') { setSubmitError('Только черновик можно редактировать'); return; }
        const payload = { ...commonData, options: [], expectedVersion: cv.version } as UpdateQuestionRequest;
        console.log('[QuestionComposer SAVE] UPDATE (fallback) payload:', JSON.stringify(payload, null, 2));
        try {
          const result = await updateQuestion.mutateAsync({
            questionId: existingQuestion.id,
            versionId: cv.id,
            data: payload,
          });
          console.log('[QuestionComposer SAVE RESULT] questionType:', result.currentVersion?.questionType, 'id:', result.id);
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения'); }
      } else {
        const payload = { ...commonData, exerciseId, options: [] } as CreateQuestionRequest;
        console.log('[QuestionComposer SAVE] CREATE (fallback) payload:', JSON.stringify(payload, null, 2));
        try {
          const result = await createQuestion.mutateAsync(payload);
          console.log('[QuestionComposer SAVE RESULT] questionType:', result.currentVersion?.questionType, 'id:', result.id);
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка создания'); }
      }
    }
  }, [state, showChoiceOptions, showContentBlocks, buildQuestionText, isEditMode, existingQuestion, exerciseId, questionIndex, createQuestion, updateQuestion, onClose]);

  const handleClose = useCallback(() => { if (!isSaving) onClose(); }, [isSaving, onClose]);

  const isValid = validateComposerState(state) === null;
  const validationError = isValid ? null : validateComposerState(state);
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
            onClick={() => setPreviewMode(!previewMode)}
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
              {/* Metadata Row */}
              <Box sx={{ p: 1, display: 'flex', gap: 1, alignItems: 'center', borderBottom: `1px solid ${S.border}`, bgcolor: S.bgSecondary }}>
                <Typography variant="body1" sx={{ fontWeight: 600, color: S.textPrimary, px: 0.5, whiteSpace: 'nowrap' }}>
                  {isEditMode && existingQuestion?.currentVersion
                    ? existingQuestion.currentVersion.title
                    : `Вопрос ${questionIndex != null ? questionIndex + 1 : ''}`}
                </Typography>
                <Box sx={{ flex: 1 }} />
                <TextField
                  type="number"
                  value={state.points}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (val >= 1) setState((p) => ({ ...p, points: val }));
                  }}
                  variant="standard"
                  size="small"
                  inputProps={{ min: 1, style: { textAlign: 'center', fontSize: '0.8rem' } }}
                  sx={{
                    width: 60,
                    '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px`, px: 0.5 },
                    '& .MuiInputBase-input': { color: S.textPrimary, fontSize: '0.8rem', py: '4px !important' },
                  }}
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
                <TextField
                  select
                  value={state.questionType}
                  onChange={(e) => {
                    const nextType = e.target.value as QuestionType;
                    setTextSelection(null);
                    savedTextSelectionRef.current = null;
                    setState((p) => {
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
                      return { ...p, questionType: nextType, contentBlocks: blocks };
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

              {/* Canvas */}
              <Box sx={{ flex: 1, overflow: 'auto', p: 2, minWidth: 0, minHeight: 0 }}>
                <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', mb: 1, color: S.textMuted, fontWeight: 600 }}>
                  Условие задания *
                </Typography>

                {showContentBlocks && state.questionType !== 'FILL_GAPS' && !previewMode && (
                  <Box sx={{ mb: 0.5 }}>
                    <Button
                      size="small"
                      startIcon={<MathIcon sx={{ fontSize: 14 }} />}
                      endIcon={mathToolbarExpanded ? <ExpandLessIcon sx={{ fontSize: 14 }} /> : <ExpandMoreIcon sx={{ fontSize: 14 }} />}
                      onClick={() => setMathToolbarExpanded((prev) => !prev)}
                      sx={{ textTransform: 'none', color: S.textMuted, fontSize: '0.75rem', p: 0, '&:hover': { bgcolor: 'transparent', color: S.textPrimary } }}
                    >
                      Математические символы
                    </Button>
                    <Collapse in={mathToolbarExpanded}>
                      <MathToolbarInline onInsertSymbol={insertMathSymbol} />
                    </Collapse>
                  </Box>
                )}

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {state.questionType === 'FILL_GAPS' ? (
                    <FillGapsInlineEditor
                      ref={fillGapsEditorRef}
                      contentBlocks={state.contentBlocks}
                      focusedPlaceholderId={focusedPlaceholderId}
                      onFocusPlaceholder={setFocusedPlaceholderId}
                      onBlocksChange={handleFillGapsBlocksChange}
                      onTextSelection={setTextSelection}
                      onSelectionSaved={handleSelectionSaved}
                      onMakeGap={handleMakeGap}
                      readOnly={previewMode}
                    />
                  ) : state.contentBlocks.length === 0 ? (
                    <Box sx={{ py: 4, textAlign: 'center' }}>
                      <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.85rem' }}>
                        Здесь пока пусто. Добавьте Текст, Формулу или Картинку с помощью панели ниже.
                      </Typography>
                    </Box>
                  ) : (
                    state.contentBlocks.map((block, idx) => (
                      <BlockEditor
                        key={block.id}
                        ref={(el) => {
                          if (block.type === 'math' && el) {
                            mathEditorRefs.current.set(block.id, el);
                          } else if (block.type === 'math') {
                            mathEditorRefs.current.delete(block.id);
                          }
                        }}
                        block={block}
                        index={idx}
                        total={state.contentBlocks.length}
                        questionType={state.questionType}
                        onChange={updateBlock}
                        onRemove={removeBlock}
                        onMoveUp={(id) => {
                          const blockIdx = state.contentBlocks.findIndex((b) => b.id === id);
                          if (blockIdx > 0) moveBlock(id, blockIdx - 1);
                        }}
                        onMoveDown={(id) => {
                          const blockIdx = state.contentBlocks.findIndex((b) => b.id === id);
                          if (blockIdx < state.contentBlocks.length - 1) moveBlock(id, blockIdx + 1);
                        }}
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
                      />
                    ))
                  )}
                </Box>

                {!previewMode && (
                  <Box sx={{ display: 'flex', gap: 0.5, mt: 1.5, flexWrap: 'wrap' }}>
                    <Button size="small" startIcon={<TextIcon />} onClick={() => addBlock('text')} onMouseDown={(e: React.MouseEvent) => e.preventDefault()} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Текст
                    </Button>
                    <Button size="small" startIcon={<MathIcon />} onClick={() => addBlock('math')} onMouseDown={(e: React.MouseEvent) => e.preventDefault()} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Формула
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
                  gapCardRefs={gapCardRefs}
                  highlightedGapId={highlightedGapId}
                  prefersReducedMotion={prefersReducedMotion}
                  showCorrectAnswers={showCorrectAnswers}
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
                      <TextField
                        value={state.explanation}
                        onChange={(e) => setState((p) => ({ ...p, explanation: e.target.value }))}
                        fullWidth
                        multiline
                        rows={3}
                        placeholder={"Пошаговое решение:\n2x + 5 = 17\n2x = 12\nx = 6"}
                        disabled={previewMode}
                        sx={{
                          '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px` },
                          '& textarea': {
                            color: S.textPrimary,
                            fontSize: '0.85rem',
                            fontFamily: "'JetBrains Mono', monospace",
                          },
                        }}
                      />
                      <Typography variant="caption" sx={{ color: S.textMuted, display: 'block', mt: 0.5, fontSize: '0.7rem' }}>
                        Поддерживаются формулы: $x^2$, $\frac&#123;a&#125;&#123;b&#125;$ и др.
                      </Typography>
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
        <Tooltip title={!isValid && validationError ? validationError : ''} arrow placement="top">
          <span>
            <Button
              variant="contained"
              onClick={handleSave}
              disabled={!isValid || isSaving || isLoading}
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
