/**
 * SentenceBuilderPreview - Student view preview for SENTENCE_BUILDER questions.
 * Reuses SentenceBuilderPlayer for consistent rendering.
 * Extracted from the monolithic QuestionComposer component.
 */

import { useState, useCallback, useMemo, useEffect } from 'react';
import { Box, Typography, Button } from '@mui/material';
import { SentenceBuilderPlayer } from '@/features/question-player/ui/SentenceBuilderPlayer';
import type { SentenceBuilderPreviewProps } from '../../types';
import { S } from '../../constants';

const SentenceBuilderPreview = ({ tokens, presentationTokens }: SentenceBuilderPreviewProps) => {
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
          sx={{
            bgcolor: S.accent,
            color: '#0F172A',
            fontWeight: 600,
            textTransform: 'none',
            '&:hover': { bgcolor: '#3BCC6B' },
            '&:disabled': { bgcolor: S.bgElevated, color: S.textMuted },
          }}
        >
          Проверить
        </Button>
        <Button
          variant="outlined"
          onClick={handleReset}
          sx={{
            color: S.textSecondary,
            borderColor: S.border,
            textTransform: 'none',
            '&:hover': { borderColor: S.textMuted, bgcolor: S.hover },
          }}
        >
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

export { SentenceBuilderPreview };