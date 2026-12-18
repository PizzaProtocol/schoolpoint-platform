import React from 'react';
import { Box, LinearProgress, Typography } from '@mui/material';
import { lessonProgressText, lessonProgressView } from '../readiness';
import type { LessonReadinessSummary } from '../../lessons/types/LessonReadiness';

interface LessonReadinessBadgeProps {
  /** Backend readiness summary; null/undefined renders nothing (no fake readiness). */
  summary: LessonReadinessSummary | null | undefined;
}

function exerciseWord(count: number): string {
  const abs = Math.abs(count) % 100;
  const lastDigit = abs % 10;
  if (lastDigit === 1 && abs !== 11) return 'упражнение';
  if (lastDigit >= 2 && lastDigit <= 4 && (abs < 10 || abs >= 20)) return 'упражнения';
  return 'упражнений';
}

/**
 * Compact lesson readiness indicator for dashboard rows.
 * Presentation-only: no API, no React Query, no verdict derivation —
 * `systemReady`/`authorReady` are rendered directly from the backend summary.
 * System readiness is the primary status, author confirmation is secondary.
 */
export const LessonReadinessBadge: React.FC<LessonReadinessBadgeProps> = ({ summary }) => {
  if (summary == null) {
    return null;
  }

  const { systemReady, authorReady, required, actual } = summary;

  let status: string;
  let color: 'success.main' | 'warning.main';
  let detail: string;

  if (!systemReady) {
    status = 'Не готов';
    color = 'warning.main';
    detail =
      required === 0
        ? `${actual} ${exerciseWord(actual)}`
        : `${actual} из ${required} ${exerciseWord(required)}`;
  } else if (!authorReady) {
    status = 'Ждёт подтверждения автора';
    color = 'success.main';
    detail =
      required === 0
        ? 'Упражнения не требуются'
        : `${actual} из ${required} ${exerciseWord(required)}`;
  } else {
    status = 'Готов';
    color = 'success.main';
    detail =
      required === 0
        ? 'Упражнения не требуются'
        : `${actual} из ${required} ${exerciseWord(required)}`;
  }

  const authorNote = !systemReady && authorReady ? ' · автором подтверждено' : null;
  const progress = lessonProgressView(summary);
  const requiredValue = summary.required ?? 0;
  const progressText = lessonProgressText(summary);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25, minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
        <Box
          sx={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            bgcolor: color,
            flexShrink: 0,
          }}
        />
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        >
          {status}
          {` · ${detail}`}
          {authorNote}
        </Typography>
      </Box>
      {progress != null && progressText != null && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
          <LinearProgress
            variant="determinate"
            value={requiredValue === 0 ? 0 : progress.barValue}
            sx={{ width: 56, height: 4, borderRadius: 2 }}
          />
          <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
            {progressText}
          </Typography>
        </Box>
      )}
    </Box>
  );
};

export default LessonReadinessBadge;
