import React from 'react';
import { Box, Typography } from '@mui/material';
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
  let detail: string | null = null;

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

  return (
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
        {detail != null ? ` · ${detail}` : null}
        {authorNote}
      </Typography>
    </Box>
  );
};

export default LessonReadinessBadge;
