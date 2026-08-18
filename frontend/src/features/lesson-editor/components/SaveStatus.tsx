import type { ReactNode } from 'react';
import { Box, Typography, CircularProgress, Button } from '@mui/material';
import {
  CheckCircle as CheckIcon,
  ErrorOutline as ErrorIcon,
  SyncProblem as ConflictIcon,
  CloudDone as CloudDoneIcon,
  Sync as SyncIcon,
} from '@mui/icons-material';
import type { SaveState } from '../hooks/useLessonAutosave';

interface SaveStatusProps {
  state: SaveState;
  lastError?: string | null;
  /** Когда было последнее успешное сохранение (показывается в label). */
  lastSavedAt?: Date | null;
  onRetry?: () => void;
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function SaveStatus({ state, lastError, lastSavedAt, onRetry }: SaveStatusProps): ReactNode {
  const content: ReactNode = (() => {
    switch (state) {
      case 'idle':
        return (
          <>
            <CloudDoneIcon fontSize="small" sx={{ color: 'text.disabled' }} />
            <Typography variant="caption" color="text.secondary">Готово к работе</Typography>
          </>
        );
      case 'unsaved':
        return (
          <>
            <SyncIcon fontSize="small" sx={{ color: 'text.secondary' }} />
            <Typography variant="caption" color="text.secondary">Есть несохранённые изменения…</Typography>
          </>
        );
      case 'saving':
        return (
          <>
            <CircularProgress size={14} />
            <Typography variant="caption" color="text.secondary">Сохранение…</Typography>
          </>
        );
      case 'saved':
        return (
          <>
            <CheckIcon fontSize="small" sx={{ color: 'success.main' }} />
            <Typography variant="caption" color="text.secondary">
              {lastSavedAt != null ? `Сохранено ${formatTime(lastSavedAt)}` : 'Сохранено'}
            </Typography>
          </>
        );
      case 'error':
        return (
          <>
            <ErrorIcon fontSize="small" sx={{ color: 'error.main' }} />
            <Typography variant="caption" color="error.main">
              {lastError ?? 'Ошибка сохранения'}
            </Typography>
            {onRetry && (
              <Button size="small" color="inherit" onClick={onRetry} sx={{ textTransform: 'none', minHeight: 0, p: 0.5 }}>
                Повторить
              </Button>
            )}
          </>
        );
      case 'conflict':
        return (
          <>
            <ConflictIcon fontSize="small" sx={{ color: 'warning.main' }} />
            <Typography variant="caption" color="warning.main">
              Конфликт версий — {onRetry ? 'см. диалог' : 'документ изменён в другой вкладке'}
            </Typography>
          </>
        );
    }
  })();

  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, minHeight: 22 }}>
      {content}
    </Box>
  );
}