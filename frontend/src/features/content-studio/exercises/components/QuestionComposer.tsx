import { useState, useEffect, useCallback, useMemo, useRef, forwardRef, useImperativeHandle } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, MenuItem, Box, Typography,
  CircularProgress, IconButton, Divider, Chip, Tooltip,
} from '@mui/material';
import {
  Add as AddIcon, Delete as DeleteIcon,
  Code as MathIcon, Image as ImageIcon, Title as TextIcon,
  CheckBoxOutlineBlank as PlaceholderIcon, Visibility as PreviewOnIcon,
  VisibilityOff as PreviewOffIcon, RadioButtonChecked as RadioIcon,
  CheckBox as CheckboxIcon,
} from '@mui/icons-material';
import { useCreateQuestion, useUpdateQuestion, useQuestion } from '../../questions/hooks/useQuestions';
import { QUESTION_TYPE_LABELS } from '../../activities/constants/activityLabels';
import { QUESTION_DIFFICULTY_OPTIONS } from '../types/Exercise';
import { EquationPreview } from '../../../lesson-editor/blocks/math/MathBlock';
import type {
  QuestionType, QuestionResponse,
  CreateQuestionRequest, UpdateQuestionRequest,
  ContentBlock, AnswerPlaceholderContentBlock, ChoiceOption,
} from '../../questions/types/Question';
import {
  serializeContentBlocks, serializeChoiceOptions,
  deserializeContentBlocks, deserializeChoiceOptions,
  isChoiceType,
} from '../../questions/types/Question';

const DIRECT_ANSWER_TYPES: ReadonlySet<QuestionType> = new Set(['NUMBER', 'SHORT_TEXT']);
const PLACEHOLDER_ANSWER_TYPES: ReadonlySet<QuestionType> = new Set(['INPUT', 'EXPRESSION', 'FILL_IN_BLANKS']);
const CONTENT_EDITOR_TYPES: ReadonlySet<QuestionType> = new Set([...DIRECT_ANSWER_TYPES, ...PLACEHOLDER_ANSWER_TYPES]);

const isDirectAnswerType = (type: QuestionType): boolean => DIRECT_ANSWER_TYPES.has(type);
const isContentPlaceholderType = (type: QuestionType): boolean => PLACEHOLDER_ANSWER_TYPES.has(type);

const COMPOSER_QUESTION_TYPES: readonly QuestionType[] = [
  'NUMBER', 'SHORT_TEXT', 'SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'INPUT', 'EXPRESSION', 'FILL_IN_BLANKS',
];

const MATH_SYMBOLS_ROW_1 = ['+', '−', '×', '÷', '=', '≠', '±'];
const MATH_SYMBOLS_ROW_2 = ['≤', '≥', '√', 'x²', 'xⁿ', '\\frac{a}{b}', '( )'];
const MATH_SYMBOLS_ROW_3 = ['π', '\\infty', '\\alpha', '\\beta', '\\gamma', '\\theta', '\\sqrt'];

function createDefaultBlocks(): ContentBlock[] {
  return [{ type: 'text', id: crypto.randomUUID(), value: '' }];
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
  points: number;
  difficultyLevel: number;
}

function createEmptyState(): ComposerState {
  return {
    questionType: 'SINGLE_CHOICE',
    contentBlocks: createDefaultBlocks(),
    choiceOptions: createDefaultChoiceOptions(),
    explanation: '',
    correctAnswer: '',
    correctAnswersByPlaceholder: {},
    points: 1,
    difficultyLevel: 3,
  };
}

function parseQuestionToState(q: QuestionResponse): ComposerState {
  const v = q.currentVersion;
  if (!v) return createEmptyState();

  const isChoice = isChoiceType(v.questionType as QuestionType);
  const isContentEditor = CONTENT_EDITOR_TYPES.has(v.questionType as QuestionType);

  let contentBlocks: ContentBlock[];
  const correctAnswersByPlaceholder: Record<string, string[]> = {};

  if (isContentEditor && v.content) {
    contentBlocks = deserializeContentBlocks(v.content, v.questionType as QuestionType);
    for (const input of v.content.inputs ?? []) {
      correctAnswersByPlaceholder[input.id] = input.correctAnswers;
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
    points: v.points ?? 1,
    difficultyLevel: v.difficultyLevel ?? 3,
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
                borderRadius: S.radius.sm,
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

interface BlockEditorProps {
  block: ContentBlock;
  index: number;
  total: number;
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
}

const BlockEditor = forwardRef<MathBlockHandle, BlockEditorProps>(({
  block, index, total, onChange, onRemove, onMoveUp, onMoveDown,
  isMathFocused, onFocusMathBlock, onBlurMathBlock,
  focusedPlaceholderId, onFocusPlaceholder, readOnly,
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
        borderRadius: S.radius.sm,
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
            value={block.value}
            onChange={(e) => onChange(block.id, { ...block, value: e.target.value })}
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
              <Box sx={{ border: `1px solid ${S.accent}`, borderRadius: S.radius.md, bgcolor: S.bgPrimary, p: 1.5 }}>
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
                  borderRadius: S.radius.md,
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
              borderRadius: S.radius.sm,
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
            <Typography variant="body2" sx={{ color: S.textPrimary, fontWeight: 500, fontFamily: 'monospace', fontSize: '0.85rem' }}>
              Ответ: [{block.id}]
            </Typography>
            <Chip
              label={block.expectedType === 'NUMBER' ? 'Число' : block.expectedType === 'EXPRESSION' ? 'Формула' : 'Текст'}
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
                  '& .MuiInputBase-root': { bgcolor: S.bgSecondary, borderRadius: S.radius.sm, height: 28 },
                  '& input': { color: S.textSecondary, fontSize: '0.75rem', py: '4px !important' },
                }}
              >
                <MenuItem value="NUMBER">Число</MenuItem>
                <MenuItem value="EXPRESSION">Формула</MenuItem>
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
              <Box component="img" src={block.url} alt={block.caption ?? ''} sx={{ maxWidth: '100%', maxHeight: 200, borderRadius: S.radius.sm }} />
            )}
          </Box>
        )}
      </Box>

      {!readOnly && (
        <IconButton size="small" color="error" onClick={() => onRemove(block.id)} sx={{ mt: 0.5, opacity: 0.6, '&:hover': { opacity: 1 } }}>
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
  focusedPlaceholderId: string | null;
  readOnly?: boolean;
}

const AnswerPanel: React.FC<AnswerPanelProps> = ({
  questionType, contentBlocks, choiceOptions, onChoiceOptionsChange,
  correctAnswer, onCorrectAnswerChange,
  correctAnswersByPlaceholder, onCorrectAnswersByPlaceholderChange,
  focusedPlaceholderId, readOnly,
}) => {
  const placeholders = useMemo(
    () => contentBlocks.filter((b): b is AnswerPlaceholderContentBlock => b.type === 'answer_placeholder'),
    [contentBlocks],
  );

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
              borderRadius: S.radius.sm,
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
                '& .MuiInputBase-root': { bgcolor: 'transparent', borderRadius: S.radius.sm },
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
              '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: S.radius.sm },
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
        {placeholders.length > 0 && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600 }}>
              Правильные ответы по полям
            </Typography>
            {placeholders.map((ph, idx) => {
              const answers = correctAnswersByPlaceholder[ph.id] ?? [];
              const isFocused = focusedPlaceholderId === ph.id;
              return (
                <Box
                  key={ph.id}
                  sx={{
                    p: 1,
                    borderRadius: S.radius.sm,
                    border: `1px solid ${isFocused ? S.accent : S.border}`,
                    bgcolor: isFocused ? S.accentSoft : S.bgPrimary,
                    transition: 'all 200ms ease',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.75 }}>
                    <Typography variant="body2" sx={{ color: S.textMuted, fontFamily: 'monospace', fontSize: '0.75rem' }}>
                      #{idx + 1} [{ph.id}]
                    </Typography>
                    <Chip
                      label={ph.expectedType === 'NUMBER' ? 'Число' : ph.expectedType === 'EXPRESSION' ? 'Формула' : 'Текст'}
                      size="small"
                      sx={{ height: 18, fontSize: '0.6rem', bgcolor: S.bgElevated, color: S.textMuted, border: `1px solid ${S.border}` }}
                    />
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
                          '& .MuiInputBase-root': { bgcolor: S.bgSecondary, borderRadius: S.radius.sm, height: 32 },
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
                </Box>
              );
            })}
          </Box>
        )}

        {/* Empty state hint */}
        {placeholders.length === 0 && (
          <Box sx={{ p: 1.5, bgcolor: S.bgElevated, borderRadius: S.radius.sm, border: `1px solid ${S.border}` }}>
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
    <Box sx={{ p: 1.5, bgcolor: S.bgElevated, borderRadius: S.radius.sm, border: `1px solid ${S.border}` }}>
      <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.8rem' }}>
        Выберите тип вопроса для настройки ответа.
      </Typography>
    </Box>
  );
};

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
  const mathEditorRefs = useRef<Map<string, MathBlockHandle>>(new Map());
  const prevBlockCountRef = useRef(state.contentBlocks.length);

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
    if (!open) { setSubmitError(null); return; }
    setSubmitError(null);
    if (isEditMode && existingQuestion) {
      setState(parseQuestionToState(existingQuestion));
    } else if (!isEditMode) {
      setState(createEmptyState());
    }
  }, [open, isEditMode, existingQuestion]);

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
  }, []);

  const removeBlock = useCallback((id: string) => {
    setState((prev) => {
      const remainingAnswers = { ...prev.correctAnswersByPlaceholder };
      delete remainingAnswers[id];
      return {
        ...prev,
        contentBlocks: prev.contentBlocks.filter((b) => b.id !== id),
        correctAnswersByPlaceholder: remainingAnswers,
      };
    });
  }, []);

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
      explanation: state.explanation.trim() || undefined,
      questionType: state.questionType,
      difficultyLevel: state.difficultyLevel,
      points: state.points,
    };

    if (showChoiceOptions) {
      const optionsPayload = serializeChoiceOptions(state.choiceOptions);

      if (isEditMode && existingQuestion?.currentVersion) {
        const cv = existingQuestion.currentVersion;
        if (cv.status !== 'DRAFT') { setSubmitError('Только черновик можно редактировать'); return; }
        try {
          await updateQuestion.mutateAsync({
            questionId: existingQuestion.id,
            versionId: cv.id,
            data: { ...commonData, options: optionsPayload, expectedVersion: cv.version } as UpdateQuestionRequest,
          });
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения'); }
      } else {
        try {
          await createQuestion.mutateAsync({ ...commonData, exerciseId, options: optionsPayload } as CreateQuestionRequest);
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка создания'); }
      }
    } else if (showContentBlocks) {
      const contentJson = serializeContentBlocks(state.contentBlocks, state.correctAnswersByPlaceholder);
      const correctAnswerPayload = isDirectAnswerType(state.questionType) && state.correctAnswer.trim()
        ? { correctAnswer: state.correctAnswer.trim() }
        : {};

      if (isEditMode && existingQuestion?.currentVersion) {
        const cv = existingQuestion.currentVersion;
        if (cv.status !== 'DRAFT') { setSubmitError('Только черновик можно редактировать'); return; }
        try {
          await updateQuestion.mutateAsync({
            questionId: existingQuestion.id,
            versionId: cv.id,
            data: { ...commonData, options: [], content: contentJson, ...correctAnswerPayload, expectedVersion: cv.version } as UpdateQuestionRequest,
          });
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения'); }
      } else {
        try {
          await createQuestion.mutateAsync({ ...commonData, exerciseId, options: [], content: contentJson, ...correctAnswerPayload } as CreateQuestionRequest);
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка создания'); }
      }
    } else {
      if (isEditMode && existingQuestion?.currentVersion) {
        const cv = existingQuestion.currentVersion;
        if (cv.status !== 'DRAFT') { setSubmitError('Только черновик можно редактировать'); return; }
        try {
          await updateQuestion.mutateAsync({
            questionId: existingQuestion.id,
            versionId: cv.id,
            data: { ...commonData, options: [], expectedVersion: cv.version } as UpdateQuestionRequest,
          });
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения'); }
      } else {
        try {
          await createQuestion.mutateAsync({ ...commonData, exerciseId, options: [] } as CreateQuestionRequest);
          onClose();
        } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка создания'); }
      }
    }
  }, [state, showChoiceOptions, showContentBlocks, buildQuestionText, isEditMode, existingQuestion, exerciseId, questionIndex, createQuestion, updateQuestion, onClose]);

  const handleClose = useCallback(() => { if (!isSaving) onClose(); }, [isSaving, onClose]);

  const isValid = validateComposerState(state) === null;
  const isLoading = isEditMode && loadingQuestion;

  return (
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
      </DialogTitle>

      {/* ── Content ── */}
      <DialogContent sx={{ display: 'flex', gap: 0, p: 0, overflow: 'hidden', bgcolor: S.bgPrimary }}>
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1, py: 8 }}>
            <CircularProgress size={24} sx={{ color: S.accent }} />
          </Box>
        ) : (
          <>
            {/* ── Left: Canvas (70%) ── */}
            <Box sx={{ flex: 7, display: 'flex', flexDirection: 'column', borderRight: `1px solid ${S.border}`, minWidth: 0 }}>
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
                    '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: S.radius.sm, px: 0.5 },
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
                    '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: S.radius.sm, px: 0.5 },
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
                    setState((p) => ({
                      ...p,
                      questionType: nextType,
                      contentBlocks: isContentPlaceholderType(nextType)
                        ? p.contentBlocks
                        : p.contentBlocks.filter((b) => b.type !== 'answer_placeholder'),
                    }));
                  }}
                  variant="standard"
                  size="small"
                  sx={{
                    minWidth: 140,
                    '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: S.radius.sm, px: 0.5 },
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
              <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
                <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', mb: 1, color: S.textMuted, fontWeight: 600 }}>
                  Условие задания *
                </Typography>

                {showContentBlocks && !previewMode && (
                  <MathToolbarInline onInsertSymbol={insertMathSymbol} />
                )}

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {state.contentBlocks.map((block, idx) => (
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
                    />
                  ))}
                </Box>

                {!previewMode && (
                  <Box sx={{ display: 'flex', gap: 0.5, mt: 1.5, flexWrap: 'wrap' }}>
                    <Button size="small" startIcon={<TextIcon />} onClick={() => addBlock('text')} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Текст
                    </Button>
                    <Button size="small" startIcon={<MathIcon />} onClick={() => addBlock('math')} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Формула
                    </Button>
                    {isContentPlaceholderType(state.questionType) && (
                      <Button size="small" startIcon={<PlaceholderIcon />} onClick={() => addBlock('answer_placeholder')} sx={{ textTransform: 'none', color: S.accent, '&:hover': { bgcolor: S.accentSoft } }}>
                        Ответ
                      </Button>
                    )}
                    <Button size="small" startIcon={<ImageIcon />} onClick={() => addBlock('image')} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Картинка
                    </Button>
                  </Box>
                )}
              </Box>
            </Box>

            {/* ── Right: Answer & Explanation Panel (30%) ── */}
            <Box sx={{ flex: 3, display: 'flex', flexDirection: 'column', overflow: 'auto', bgcolor: S.bgSecondary }}>
              <Box sx={{ p: 1.5, borderBottom: `1px solid ${S.border}` }}>
                <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600 }}>
                  Ответ и объяснение
                </Typography>
              </Box>
              <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
                <AnswerPanel
                  questionType={state.questionType}
                  contentBlocks={state.contentBlocks}
                  choiceOptions={state.choiceOptions}
                  onChoiceOptionsChange={(opts) => setState((p) => ({ ...p, choiceOptions: opts }))}
                  correctAnswer={state.correctAnswer}
                  onCorrectAnswerChange={(v) => setState((p) => ({ ...p, correctAnswer: v }))}
                  correctAnswersByPlaceholder={state.correctAnswersByPlaceholder}
                  onCorrectAnswersByPlaceholderChange={(v) => setState((p) => ({ ...p, correctAnswersByPlaceholder: v }))}
                  focusedPlaceholderId={focusedPlaceholderId}
                  readOnly={previewMode}
                />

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
                      '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: S.radius.sm },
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
              </Box>
            </Box>
          </>
        )}
      </DialogContent>

      {/* ── Sticky Footer ── */}
      <DialogActions
        sx={{
          px: 2,
          py: 1.5,
          borderTop: `1px solid ${S.border}`,
          bgcolor: S.bgSecondary,
        }}
      >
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
      </DialogActions>
    </Dialog>
  );
};

export default QuestionComposer;
