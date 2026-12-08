/**
 * AnswerPanel - Right column answer configuration panel.
 * Extracted from the monolithic QuestionComposer component.
 */

import { useState, useMemo } from 'react';
import {
  Box,
  Typography,
  TextField,
  Button,
  IconButton,
  Chip,
  Alert,
} from '@mui/material';
import {
  RadioButtonChecked as RadioIcon,
  CheckBox as CheckboxIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { GapCard } from '@/features/content-studio/exercises/components/GapCard';
import { MathAnswerDisplay } from '@/features/content-studio/exercises/components/MathAnswerDisplay';
import { canonicalAnswerToLatex } from '@/features/lesson-editor/model/math';
import type { AnswerPanelProps } from '../../types';
import type { AnswerPlaceholderContentBlock } from '@/features/content-studio/questions/types/Question';
import { isChoiceType } from '@/features/content-studio/questions/types/Question';
import { DIRECT_ANSWER_TYPES } from '@/features/content-studio/exercises/components/questionPayload';
import { isContentPlaceholderType } from '../../constants';
import { S } from '../../constants';
import { validateExpressionCorrectAnswer } from '../../utils/expressionValidation';

const AnswerPanel = ({
  questionType,
  contentBlocks,
  choiceOptions,
  onChoiceOptionsChange,
  correctAnswer,
  onCorrectAnswerChange,
  correctAnswersByPlaceholder,
  onCorrectAnswersByPlaceholderChange,
  placeholderSettings,
  onPlaceholderSettingsChange,
  focusedPlaceholderId,
  readOnly,
  onDeletePlaceholder,
  onSelectGap,
  gapCardRefs,
  highlightedGapId,
  prefersReducedMotion,
  showCorrectAnswers = true,
  sentenceTokens,
}: AnswerPanelProps) => {

  const placeholders = useMemo(
    () => contentBlocks.filter((b): b is AnswerPlaceholderContentBlock => b.type === 'answer_placeholder'),
    [contentBlocks],
  );

  const [expandedSettings, setExpandedSettings] = useState<Record<string, boolean>>({});

  const isChoice = isChoiceType(questionType);
  const isDirectAnswer = DIRECT_ANSWER_TYPES.has(questionType);

  // Client-side validation for EXPRESSION correctAnswer
  const exprValidation = useMemo(
    () => questionType === 'EXPRESSION' ? validateExpressionCorrectAnswer(correctAnswer) : { valid: true },
    [questionType, correctAnswer],
  );

  /* ── Display view of stored numerical answer ─────────────────────────
     CANONICAL VALUE ≠ DISPLAY VALUE. `correctAnswer` stays exactly what the
     Math Engine produced (`formatRational`: `10`, `7/6`, `20/2`, `-7/6`) or what
     the teacher typed; the KaTeX overlay only DERIVES a view of it
     (`canonicalAnswerToLatex` → `rationalToLatex`) and never writes back,
     never reduces and never turns a rational into floating point. The
     TextField below keeps owning the value, so the existing edit mechanism is
     untouched — the two modes are just EDIT (focused → canonical text) and
     DISPLAY (resting → rendered mathematics).

     Gated on the ANSWER FORMAT (`questionType === 'NUMBER'` or `EXPRESSION`), 
     never on the string alone: `7/6` in a `SHORT_TEXT` answer, or any non-mathematical
     value, keeps its existing plain-text display. `null` from the adapter
     (empty, `7/0`, `Москва`) falls back to the same plain text. */
  const answerLatex = useMemo(
    () => (questionType === 'NUMBER' || questionType === 'EXPRESSION' ? canonicalAnswerToLatex(correctAnswer) : null),
    [questionType, correctAnswer],
  );
  const [answerFocused, setAnswerFocused] = useState(false);
  const showMathAnswer = answerLatex != null && !answerFocused;

  /* ── Choice Types ──────────────────────────────────────────────────── */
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
                const updated = choiceOptions.map((o) => (o.id === opt.id ? { ...o, text: e.target.value } : o));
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
                  const updated = choiceOptions.map((o) => (o.id === opt.id ? { ...o, isCorrect: !o.isCorrect } : o));
                  onChoiceOptionsChange(updated);
                }}
                sx={{
                  minWidth: 60,
                  textTransform: 'none',
                  fontSize: '0.75rem',
                  color: opt.isCorrect ? S.accent : S.textMuted,
                  '&:hover': { bgcolor: S.hover },
                }}
                disabled={readOnly}
              >
                {opt.isCorrect ? '✓ Верно' : 'Неверно'}
              </Button>
            )}
            {choiceOptions.length > 2 && !readOnly && questionType !== 'TRUE_FALSE' && (
              <IconButton
                size="small"
                color="error"
                onClick={() => onChoiceOptionsChange(choiceOptions.filter((o) => o.id !== opt.id))}
                sx={{ opacity: 0.5, '&:hover': { opacity: 1 } }}
              >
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

  /* ── Direct Answer Types (NUMBER, SHORT_TEXT, EXPRESSION) ───────────────────────── */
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
              placeholder={
                questionType === 'NUMBER' 
                  ? 'Например: 42'
                  : questionType === 'EXPRESSION'
                    ? 'Например: 42 или 3/2 (1.5 — legacy-исключение)'
                    : 'Введите ответ'
              }
              fullWidth
              size="small"
              disabled={readOnly}
              error={questionType === 'EXPRESSION' && correctAnswer.trim() && !exprValidation.valid}
              helperText={
                questionType === 'EXPRESSION' && correctAnswer.trim() && !exprValidation.valid
                  ? exprValidation.error
                  : questionType === 'EXPRESSION' && !correctAnswer.trim()
                    ? 'Введите эталонный ответ (целое число, дробь или десятичная)'
                    : undefined
              }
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
          
          {/* EXPRESSION format hint */}
          {questionType === 'EXPRESSION' && (
            <Box sx={{ mt: 1 }}>
              <Typography variant="caption" sx={{ color: S.textMuted, fontSize: '0.7rem', display: 'block', mb: 0.5 }}>
                Допустимые формы: целое число (42, -7, 0), несократимая дробь (3/2, -1/2, 21/2).
                Legacy-исключения (десятичные и несокращённые): 1.5, -0.5, 15/10, 20/2, 5/1, 0/5.
                Не используйте переменные, корни, степени, LaTeX-команды.
              </Typography>
            </Box>
          )}

          {correctAnswer.trim() && (
            <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Chip
                label="Правильный ответ задан"
                size="small"
                sx={{
                  height: 20,
                  fontSize: '0.65rem',
                  bgcolor: exprValidation.valid ? S.accentSoft : '#FFF3E0',
                  color: exprValidation.valid ? S.accent : '#F57C00',
                  border: `1px solid ${exprValidation.valid ? S.accent : '#FFB74D'}`,
                }}
              />
              {!exprValidation.valid && correctAnswer.trim() && (
                <Typography variant="caption" sx={{ color: '#F57C00', fontSize: '0.7rem' }}>
                  Формат не будет принят бэкендом
                </Typography>
              )}
            </Box>
          )}
        </Box>
      </Box>
    );
  }

  /* ── Placeholder Answer Types (INPUT, EXPRESSION, FILL_IN_BLANKS) ───── */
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

  /* ── Fallback ───────────────────────────────────────────────────────── */
  return (
    <Box sx={{ p: 1.5, bgcolor: S.bgElevated, borderRadius: `${S.radius.sm}px`, border: `1px solid ${S.border}` }}>
      <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.8rem' }}>
        Выберите тип вопроса для настройки ответа.
      </Typography>
    </Box>
  );
};

export { AnswerPanel };
